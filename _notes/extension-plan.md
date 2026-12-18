# LeanEditor — VS Code Extension Plan

Drafted 2026-12-18 (session 11), after the Option B spike (`spikes/option-b/`) and the user's choice of
Option B. Background: `discussion-notes.md`, "Decisions / answers (session 11)". **Status: agreed by the user
2026-12-18, including a separate infoview panel (E3). E0 is built (session 12); E1 is next.** Items marked **(suggested)** are Claude's choices, open to change.

## 1. Goal
A VS Code extension that adds **another way to open a `.lean` file**: our editor, with the maths drawn
and typed as MN, as in the playground. Lean's errors are shown in place, and the standard infoview,
hosted by us, follows our cursor. The normal text editor stays available, and VS Code, the Lean
extension and Claude in VS Code keep working as usual.

## 2. Non-goals (for now)
- Publishing on the Marketplace. A `.vsix` file installed locally is enough until it's ready.
- Replacing the Lean extension. We depend on it, and use its connection to Lean.
- Claude seeing the selection in our editor (low priority, see the notes).
- Goals drawn in MN (a possible extra later).

## 3. Architecture
```
VS Code
├─ Lean extension (leanprover.lean4) ── Lean server (checks the file)
│     ▲ its client: requests, diagnostics, RPC
├─ Our extension (extension host, Node)
│     ├─ custom editor provider for *.lean ── the document (VS Code's TextDocument)
│     └─ infoview panel provider
├─ Our editor (webview): the playground page, CodeMirror + MathLive
└─ Infoview (webview): @leanprover/infoview
```
- **The page gets one small interface to its host (suggested name `EditorHost`):** load the text,
  send edits, receive changes from elsewhere, receive errors, report the cursor. Two versions:
  - **VS Code:** messages to and from our extension, which works on the `TextDocument`.
  - **Playground:** our existing server, as now. The playground stays, as the test harness for the page
    and for quick experiments.
- **The document belongs to VS Code.** Saving, dirty state, auto-save, "file changed on disk" and
  conflicts are VS Code's, so `FileSync` and the server's versioning are only used by the playground.
- **Edits are sent as changes, not whole texts**, so undo, Lean's checking and Claude's diff view see
  small edits.
- **Tidy saving** (one final newline, no trailing spaces): VS Code's own settings
  `files.insertFinalNewline` and `files.trimTrailingWhitespace` do this, and the Lean extension turns
  them on for Lean files. So `tidy.ts` may not be needed in the extension (to check).
- **Lean access** goes through the Lean extension's exports, as in the spike:
  `allFeatures()` → `clientProvider` → client `sendRequest` / `sendNotification`, plus its diagnostics.
  This isn't a documented API, so it's kept in one module, and checked when the Lean extension updates.
- **Building (done this way in E0):** the extension's code bundled with esbuild (VS Code needs one CommonJS file),
  and the webview pages with Vite, as now. Everything stays in this repo, with the extension in
  `vscode/`, importing from `src/`.

## 4. Tests
- **Unit tests**: unchanged.
- **Browser tests** (`test/browser.test.ts`): unchanged, against the playground. They cover the page,
  which is the same page in both hosts.
- **New: tests in a real VS Code** (`@vscode/test-electron`), for the connections: the custom editor
  opens, edits reach the document, outside edits reach the page, errors arrive. Kept few. Anything that
  needs Lean (Mathlib takes a while to load) in a separate, slower command (suggested `npm run test:vscode`).
- The user tries each step on real proofs, as before.

## 5. Steps
Each one ends with something the user can try.

- **E0 — Setup and the host interface.** *Built (session 12).*
  - The `vscode/` folder, build scripts, and a way to run it (`code --extensionDevelopmentPath`, or F5
    from VS Code).
  - Split the page's link to the server out behind `EditorHost`. The playground works exactly as
    before, and all tests pass.
  - A first test in a real VS Code.
  - *To try:* nothing new in the playground. The extension opens a `.lean` file and shows the text
    (read-only).
- **E1 — Our editor in VS Code.**
  - The playground page in the custom editor, with MN, typing, comments, everything as now.
  - Edits go to the document, and changes from elsewhere (Claude, the text editor, git) come in.
    Edits are sent as small changes, not whole texts (`host.edited` will need to pass them). Dirty
    state, Ctrl+S and auto-save are VS Code's. The extension has to tell its own edits apart from
    changes made elsewhere, so they don't come back to the page. Maths being typed in an open field
    reaches the document as in the playground, so Lean sees it at once.
  - Undo: one history, so Ctrl+Z works the same whether the change was ours or not (to work out:
    VS Code and CodeMirror each have their own). Likely: ours handles the keys, and VS Code's
    Undo/Redo commands are passed to it. Changes made elsewhere stay undo steps, as in the playground.
  - Keys: check ours against VS Code's. Ctrl+M is VS Code's "Toggle Tab Key Moves Focus", Ctrl+L is
    "Expand Line Selection", and both should be ours inside our editor. Also check Ctrl+/ and Tab.
  - Colours and the editor font from the VS Code theme where possible, or ours for now. The temporary
    controls for the maths stay until E4.
  - Commands: "Reopen with LeanEditor" / "Reopen as text". Our editor is offered for `.lean` files
    but isn't the default **(suggested)**, so the user chooses when to use it.
  - Tidy saving: check that the Lean extension's settings (final newline, no trailing spaces) make
    `tidy.ts` unnecessary here.
  - Tests in VS Code: typing reaches the document, undo, and a change from elsewhere while maths is
    being typed.
  - *To try:* open a practice file (a copy at first, as this is the first step that changes files)
    with our editor and write proofs, with the normal infoview no use yet. Lean's errors show in
    VS Code's Problems panel and the red tab title.
- **E2 — Lean's errors in place.**
  - Errors, warnings and infos underlined in the text and on the maths, with the message on hover.
  - Lean's progress (the orange bar in VS Code's gutter) shown in our gutter.
  - The long-line warning comes from Lean's linter instead of our own check (`longLines.ts`).
  - *To try:* make mistakes, and see Lean's errors where they are.
- **E3 — The infoview.**
  - `@leanprover/infoview` in its own panel, separate from our editor, like the standard one: a tab in
    another editor group, which can be moved, put in its own window, closed and reopened (user's
    request). A side bar or bottom panel view could be an option later.
  - A "Toggle infoview" command. Its key binding takes over the Lean extension's toggle key only while
    our editor is active, so the same key works in both editors, and the user can rebind it.
  - Its host interface (`EditorApi`) implemented through our extension and the Lean extension's
    client: requests, notifications, RPC sessions (for interactive goals and widgets).
  - It follows our cursor. Its actions, such as "Try this", edit our document.
  - Version: the infoview package has to suit the Lean extension and Lean versions in use. lean4web is
    the example to follow.
  - *To try:* work on proofs with goals following the cursor, hovering over terms in the goals.
- **E4 — Settings, polish, packaging.**
  - The temporary controls for how the maths looks become VS Code settings, and so do colours (or the
    theme's), maths in comments, and the live preview.
  - Our keys become remappable VS Code key bindings.
  - A `.vsix` for installing in the user's normal VS Code, not only the development window.
  - *To try:* use it day to day in place of the playground.

Playground work not yet done (M3 step 4 multi-line input, more notation, the typing checks in the
browser test, lining up comments) can fit between any of these steps, as it's in the shared page.

## 6. Risks and open questions
- **The Lean extension's internals** (`allFeatures`, `clientProvider`) may change in an update. Kept in
  one module, with a clear message if they're missing.
- **Undo** with two histories (E1). Probably ours handles keys in the page, and VS Code's commands are
  routed to it, but it needs trying.
- **Keys VS Code takes first**: some key presses go to VS Code before the webview sees them.
- **The infoview's host interface** isn't documented much beyond its type definitions and the
  existing hosts (VS Code's, lean4web's). E3 is the least certain step.
- ~~**MathLive in a webview**: its fonts and styles need the webview's security policy set to allow them.~~
  Done in E0 (`pageHtml` in `vscode/src/extension.ts`), and `npm run test:vscode` fails if anything is blocked.
- **Claude in VS Code**: whether it's told when the open file changes (only the start of a
  conversation was tested).
