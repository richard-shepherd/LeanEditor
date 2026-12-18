// Throwaway spike for Option B (see _notes/discussion-notes.md, "Host options analysis").
// A custom editor over a .lean file: a plain textarea, plus what we can get from Lean
// without a normal text editor open on the file:
//   1. Does the Lean extension still check the file?  (errors appear)
//   2. Can we read the errors?                         (vscode.languages.getDiagnostics)
//   3. Can we get goals at our own cursor?             ($/lean/plainGoal via the Lean extension's client)
//   4. Do hovers work?                                 (vscode.executeHoverProvider)
// Plain JavaScript, no build step, no packages.

const vscode = require('vscode');

let log;

function activate(context) {
  log = vscode.window.createOutputChannel('LeanEditor spike');
  context.subscriptions.push(
    log,
    vscode.window.registerCustomEditorProvider('leanEditorSpike.view', new SpikeEditor(), {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );
  log.appendLine('Spike activated.');
}

// The Lean extension's exports: { allFeatures(): Promise<{ clientProvider, infoProvider, ... }> }.
// allFeatures waits until a Lean project is active, so it gets a time limit.
async function findLeanClient(uri) {
  const ext = vscode.extensions.getExtension('leanprover.lean4');
  if (!ext) return { error: 'Lean extension not installed' };
  const exports = await ext.activate();
  const features = await Promise.race([
    exports.allFeatures(),
    new Promise((resolve) => setTimeout(() => resolve(undefined), 30000)),
  ]);
  if (!features) return { error: 'Lean extension features not ready after 30 s' };
  const clients = features.clientProvider.getClients();
  const filePath = uri.fsPath.toLowerCase();
  const client =
    clients.find((c) => {
      const folder = c.getClientFolder();
      const p = (folder.fsPath ?? '').toLowerCase();
      return p && filePath.startsWith(p);
    }) ?? (clients.length === 1 ? clients[0] : undefined);
  if (!client) return { error: `No Lean client for this file (${clients.length} clients)` };
  return { client };
}

class SpikeEditor {
  async resolveCustomTextEditor(document, panel) {
    const uri = document.uri;
    const crlf = document.eol === vscode.EndOfLine.CRLF;
    const post = (msg) => panel.webview.postMessage(msg);
    const status = (text) => {
      log.appendLine(text);
      post({ type: 'status', text });
    };

    panel.webview.options = { enableScripts: true };
    panel.webview.html = page();

    let lastSent = document.getText();
    let client;

    const sendDiagnostics = () => {
      const diags = vscode.languages.getDiagnostics(uri).map((d) => ({
        line: d.range.start.line + 1,
        col: d.range.start.character + 1,
        severity: ['error', 'warning', 'info', 'hint'][d.severity],
        message: d.message,
      }));
      post({ type: 'diagnostics', diags });
    };

    const textEditorsOnFile = () =>
      vscode.window.visibleTextEditors.filter((e) => e.document.uri.toString() === uri.toString()).length;

    const subs = [
      vscode.languages.onDidChangeDiagnostics((e) => {
        if (e.uris.some((u) => u.toString() === uri.toString())) sendDiagnostics();
      }),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== uri.toString()) return;
        const text = e.document.getText();
        if (text === lastSent) return; // our own edit coming back
        lastSent = text;
        post({ type: 'text', text });
        status('Change from elsewhere shown.');
      }),
    ];
    panel.onDidDispose(() => subs.forEach((s) => s.dispose()));

    panel.webview.onDidReceiveMessage(async (msg) => {
      if (msg.type === 'ready') {
        post({ type: 'text', text: document.getText() });
        sendDiagnostics();
        status(`Opened ${uri.fsPath}. Normal text editors showing this file: ${textEditorsOnFile()}.`);
        const found = await findLeanClient(uri);
        if (found.error) return status(found.error);
        client = found.client;
        status(`Lean client found for ${client.getClientFolder().fsPath}. Running: ${client.isRunning()}.`);
      } else if (msg.type === 'edit') {
        let text = msg.text;
        if (crlf) text = text.replace(/\r?\n/g, '\r\n');
        if (text === document.getText()) return;
        lastSent = text;
        const edit = new vscode.WorkspaceEdit();
        edit.replace(uri, new vscode.Range(0, 0, document.lineCount, 0), text);
        await vscode.workspace.applyEdit(edit);
      } else if (msg.type === 'save') {
        await document.save();
        status('Saved.');
      } else if (msg.type === 'cursor') {
        const position = { line: msg.line, character: msg.character };
        const where = `line ${msg.line + 1}, col ${msg.character + 1}`;
        let goals = '(no Lean client)';
        if (client) {
          try {
            const params = { textDocument: { uri: uri.toString() }, position };
            const t0 = Date.now();
            const [plain, term] = await Promise.all([
              client.sendRequest('$/lean/plainGoal', params),
              client.sendRequest('$/lean/plainTermGoal', params).catch(() => null),
            ]);
            goals =
              (plain?.goals?.length ? plain.goals.join('\n\n') : plain ? 'No goals' : '(none here)') +
              (term?.goal ? `\n\nExpected type:\n${term.goal}` : '') +
              `\n\n[${Date.now() - t0} ms]`;
          } catch (err) {
            goals = `Request failed: ${err?.message ?? err}`;
          }
        }
        let hover = '';
        try {
          const hovers = await vscode.commands.executeCommand(
            'vscode.executeHoverProvider',
            uri,
            new vscode.Position(msg.line, msg.character),
          );
          hover = (hovers ?? [])
            .flatMap((h) => h.contents)
            .map((c) => (typeof c === 'string' ? c : c.value))
            .join('\n---\n');
        } catch (err) {
          hover = `Hover failed: ${err?.message ?? err}`;
        }
        post({ type: 'goals', where, goals, hover });
      }
    });
  }
}

function page() {
  const nonce = Math.random().toString(36).slice(2);
  return /* html */ `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { margin: 0; display: grid; grid-template-columns: 1fr 26rem; height: 100vh;
         font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
  textarea { box-sizing: border-box; width: 100%; height: 100%; resize: none; border: none; padding: 8px;
             font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size);
             background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); tab-size: 2; }
  aside { overflow: auto; padding: 0 10px; border-left: 1px solid var(--vscode-panel-border); font-size: 12px; }
  h3 { margin: 12px 0 4px; font-size: 12px; text-transform: uppercase; opacity: .7; }
  pre { white-space: pre-wrap; margin: 0; font-family: var(--vscode-editor-font-family); }
  .error { color: var(--vscode-errorForeground); }
  .warning { color: var(--vscode-editorWarning-foreground); }
</style></head>
<body>
  <textarea id="src" spellcheck="false"></textarea>
  <aside>
    <h3>Goals at cursor <span id="where"></span></h3><pre id="goals">Click in the text.</pre>
    <h3>Hover at cursor</h3><pre id="hover"></pre>
    <h3>Diagnostics (<span id="count">0</span>)</h3><div id="diags"></div>
    <h3>Status</h3><pre id="status"></pre>
  </aside>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const src = document.getElementById('src');
  let editTimer, cursorTimer;
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'text') {
      if (src.value !== m.text.replace(/\\r\\n/g, '\\n')) {
        const s = src.selectionStart;
        src.value = m.text;
        src.selectionStart = src.selectionEnd = Math.min(s, src.value.length);
      }
    } else if (m.type === 'diagnostics') {
      document.getElementById('count').textContent = m.diags.length;
      const box = document.getElementById('diags');
      box.replaceChildren(...m.diags.map((d) => {
        const p = document.createElement('pre');
        p.className = d.severity;
        p.textContent = d.line + ':' + d.col + ' ' + d.severity + ': ' + d.message;
        p.style.marginBottom = '6px';
        return p;
      }));
    } else if (m.type === 'goals') {
      document.getElementById('where').textContent = '(' + m.where + ')';
      document.getElementById('goals').textContent = m.goals;
      document.getElementById('hover').textContent = m.hover;
    } else if (m.type === 'status') {
      const s = document.getElementById('status');
      s.textContent = (s.textContent ? s.textContent + '\\n' : '') + m.text;
    }
  });
  src.addEventListener('input', () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => vscode.postMessage({ type: 'edit', text: src.value }), 300);
  });
  src.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 's') { e.preventDefault(); vscode.postMessage({ type: 'save' }); }
  });
  const sendCursor = () => {
    clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => {
      const before = src.value.slice(0, src.selectionStart).split('\\n');
      vscode.postMessage({ type: 'cursor', line: before.length - 1, character: before[before.length - 1].length });
    }, 150);
  };
  document.addEventListener('selectionchange', sendCursor);
  src.addEventListener('keyup', sendCursor);
  src.addEventListener('click', sendCursor);
  vscode.postMessage({ type: 'ready' });
</script>
</body></html>`;
}

module.exports = { activate, deactivate() {} };
