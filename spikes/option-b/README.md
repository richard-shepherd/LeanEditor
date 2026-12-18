# Option B spike (throwaway)

Does a VS Code **custom editor** over a `.lean` file still get Lean's support, with no
normal text editor open on the file? Background: "Host options analysis" in
`_notes/discussion-notes.md`.

The editor is a plain textarea with a side panel showing, at the cursor:
- **goals**, asked for directly from the Lean server through the Lean extension's
  client (`$/lean/plainGoal` and `$/lean/plainTermGoal`);
- **hover** text (`vscode.executeHoverProvider`);
- the file's **diagnostics** (`vscode.languages.getDiagnostics`), updated as Lean sends them;
- **status**: whether a Lean client was found, and how many normal text editors show the file
  (should be 0 for a fair test).

Plain JavaScript, no build step, no packages. Not part of `npm test` or the typecheck.

## Running it

```
code --extensionDevelopmentPath="D:\code\LeanEditor\spikes\option-b" "D:\code\Lean\Scratchpad"
```

A second VS Code window opens, titled "[Extension Development Host]". In it:

1. **Use a copy** of a practice file, so the originals aren't touched: in the Explorer, copy
   one (e.g. `Mechanics of Proof 2.2.lean`) and paste it next to itself.
2. Close any normal tab showing the copy. Right-click it, **Open With… → LeanEditor spike**.
3. Wait for Lean to check the file, then look at the side panel:
   - Status: "Lean client found", and "Normal text editors showing this file: 0".
   - Diagnostics: any errors or warnings in the file (or 0 if it's clean; add a mistake to see).
   - Click inside a proof, after `by`: goals should appear. Click on a name: hover text.
4. Type a mistake, such as changing a number in a hypothesis. Do the diagnostics and goals
   update? Then undo it (Ctrl+Z) and save (Ctrl+S).
5. Open the infoview (Ctrl+Shift+Enter). It's not expected to follow this editor's cursor.

Messages are also logged in the Output panel, under "LeanEditor spike". Delete the copy afterwards.
