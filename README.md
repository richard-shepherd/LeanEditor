# LeanMN

Write Lean 4 / Mathlib proofs in **mathematical notation** (MN): the maths is drawn as it would be
on paper, and typed in the way Wolfram Alpha accepts it, while the file stays ordinary Lean.

Early days: for now this is a local web page that shows a Lean file with the MN drawn in place. The maths and the
text around it can be edited, and changes are saved to the file. It also picks up changes made in
another editor, such as VS Code.

Next, it becomes a VS Code extension: another way to open a `.lean` file, with Lean's errors and goals
shown alongside the maths. An experiment showed this works (`spikes/option-b/`). The plan is in
`_notes/extension-plan.md`. So far (step E3), the file can be edited in the extension, with Lean checking it as it's typed, its errors shown in place, Lean's infoview following the cursor, Lean's hover info, and its ✓✓ marks and icons in the gutter: see "The VS Code extension" below. Next are settings, polish and packaging (E4).

- Click some maths to edit it. The Lean it gives is shown underneath as you type.
- Type maths as you'd write it, such as `3ab` or `x^2/2`, or as plain Lean. Letters next to each other are multiplied if they're
  declared variables, and otherwise make one name. `f x` applies a function.
- Space, Tab or → leaves an exponent or fraction. `<=`, `\le`, `\and` and so on give symbols.
- Typing where maths belongs, such as a calc step or after `(h : `, opens a maths field. `:` or `)` ends it and carries on in the text.
- Ctrl+M opens a maths field anywhere else, or turns the selected text into maths. In comments, maths is stored in backticks, as in
  `` `a ^ 2 = 0` ``, and drawn. In other code it goes back to plain Lean afterwards.
- Ctrl+L switches some maths to plain Lean, until the cursor leaves it.
- Lean's abbreviations work in the text, such as `\R` for ℝ.
- Enter, clicking away or arrowing out keeps the change. Esc cancels it. End goes to the end of the maths, and again to the end of the
  line. Home does the same at the start. Ctrl+Z undoes, and Ctrl+Y redoes.
- A dotted red underline marks maths that has no Lean version, such as an empty fraction, so isn't in the file. Rest the mouse on it to
  see why. Other mistakes are left for Lean to report.
- An orange wavy underline marks whatever is past 100 characters of Lean, which is Mathlib's limit. (In VS Code, this
  warning comes from Lean's own linter instead, if the project turns it on.)
- Rest the mouse on any maths to see its Lean source.
- The controls at the top change how the maths looks: its size, the size of exponents, the thickness of the strokes, bold and italic.
  The browser remembers them. They're temporary, and will become settings.
- Faint vertical lines show the indentation, as in VS Code.
- You can scroll past the end of the file, to type at a comfortable height.

## Using it with VS Code
Open the same file in both. Changes made here are saved after a moment, even while some maths is still being edited, and VS Code then shows Lean's errors and goals for them.
VS Code only loads them by itself if it has no unsaved changes of its own, so turn on its auto-save (File > Auto Save). If the file
changes in both places at once, you're asked which version to keep. The practice examples are never saved.

The saved file always ends with one newline, and has no spaces at the ends of lines, as Lean prefers. The page keeps what you typed.

## Running it
Needs Node 24 or later, and Microsoft Edge for the tests.

```
npm install
npm start                             # shows the test fixtures
npm start -- D:\path\to\File.lean     # opens your file
npm test
npm run typecheck
```

Then open http://127.0.0.1:5173/. The page `/expressions.html` lists each expression as source next to
its rendered form, with a reason for any left as text. Set the `PORT` environment variable to use another port.

## The VS Code extension
```
npm run build:vscode                  # builds it into vscode/dist
code --extensionDevelopmentPath="$PWD\vscode" "D:\code\Lean\Scratchpad"   # in PowerShell, from this folder
npm run test:vscode                   # builds it, and runs its tests in a real VS Code
npm run test:lean                     # the same with real Lean (slower; needs elan and the Lean extension)
```

`_run-vs.cmd` runs the first two. Or press F5 in VS Code with this folder open, which builds it and opens the Scratchpad
project. Either way, a second window
opens, titled "[Extension Development Host]". In it, open a `.lean` file and click the **Reopen with LeanMN** button
at the top right of its tab (or right-click the file and choose **Open With… → LeanMN**). **Reopen as Text** goes back.
Edits go into VS Code's document, so saving, auto-save and the tab's unsaved dot are VS Code's own, and Lean checks the
text as it's typed. Changes made elsewhere (the text editor, Claude, git) come into the page. Problems in the page are logged in the Output
panel, under "LeanMN".

Resting the mouse on a tactic, lemma or name shows Lean's info about it, as in VS Code: its signature and documentation.
On drawn maths, it shows the maths' Lean source instead. Lean's errors, warnings and infos are wavy underlines, as in VS Code: rest the mouse on one to read it. A message about part of
some maths underlines all of it. While a maths field is open, its line's underlines wait until it's closed. An orange bar left of
the line numbers marks the lines Lean is still checking (red where it stopped). Beside it are Lean's icons, as in VS Code:
✓✓ where a proof is finished, error and warning icons (with a line through the lines an error spans), and 🛠 at the end of
the line where unsolved goals are. They follow the Lean extension's settings (`lean4.goalsAccomplishedDecorationKind`,
`lean4.showDiagnosticGutterDecorations`, `lean4.showUnsolvedGoalsDecoration`), and the icons are the Lean extension's own.

The **LeanMN Infoview** opens beside the editor, the first time a LeanMN tab is active (unless the Lean extension's
`lean4.infoview.autoOpen` setting is off). It's Lean's own infoview, the Lean extension's copy, following the cursor in
LeanMN: goals, messages, and hovering over terms. In an open maths field, its cursor is at the end of the maths. **LeanMN:
Toggle Infoview** (Ctrl+Shift+Enter, as in the Lean extension) closes and reopens it. Its settings are the Lean
extension's (`lean4.infoview.*`), shared with the standard infoview, which stays for text editors.

The Lean extension only starts Lean once a Lean file is shown in a text editor. So if VS Code opens with only LeanMN tabs,
LeanMN shows the file briefly in a text editor, behind the infoview, until Lean has started. If that fails, the
infoview says Lean isn't running, with a **Start Lean** button.

Undo is the page's: use Ctrl+Z and Ctrl+Y. Undo in VS Code's Edit menu undoes the document directly, one edit at a time,
and the page follows.

`npm run test:vscode` downloads its own copy of VS Code into `.vscode-test/` the first time. It runs with no other
extensions, so not Lean: Lean's errors and progress are made up by the tests. `npm run test:lean` uses real Lean: a copy of the
Lean extension from your VS Code, and a small project of its own in a temporary folder, with a toolchain elan already has. The tests press keys in the page through Chromium's debugging port, with Playwright, so keys
go through VS Code's own handling as they would for a person.

- `src/core/`: the conversion core (lexer, parser, Lean printer, LaTeX output, LaTeX to Lean, range scanner)
- `src/editor/`: the whole-file view. `page.ts` is the editor, and `host.ts` its link to whatever hosts it: the playground
  (`playgroundHost.ts`) or VS Code
- `vscode/`: the VS Code extension (`src/`), its page (`webview/`), the infoview's page (`infoview/`) and its tests (`test/`)
- `src/demo/`: the expression list
- `src/ui/`: parts shared by both pages
- `server/`: the local server
- `spikes/`: throwaway experiments, not part of the tests or the typecheck
- `_notes/`: discussion notes and the plan
