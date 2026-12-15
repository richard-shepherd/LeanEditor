# LeanEditor

Wolfram Alpha-style maths entry and rendering for Lean 4 / Mathlib proofs. Early days: for now
this is a read-only demo that lists the maths in a Lean file, as source and rendered.

Needs Node 24 or later.

```
npm install
npm start                             # shows the test fixtures
npm start -- D:\path\to\File.lean     # shows your file too
npm test
npm run typecheck
```

Then open http://127.0.0.1:5173/. Set the `PORT` environment variable to use another port.

- `src/core/`: the conversion core (lexer, parser, Lean printer, LaTeX output, range scanner)
- `src/demo/`: the demo page
- `server/`: the local server
- `_notes/`: discussion notes and the plan
