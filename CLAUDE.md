# LeanMN — instructions for Claude

WA-style (Wolfram Alpha-style) math entry and rendering for Lean 4 / Mathlib proofs.
Start by reading `_notes/discussion-notes.md`, especially "Where we left off". The plan for the
first build step is in `_notes/playground-plan.md`.

## Current phase
- **The playground is in use.** M0 to M2, most of M3, and M4 are built (see the plan, §8). The user
  is trying it on real proofs, and his feedback still matters.
- **The host is chosen: a VS Code extension with a custom editor (Option B)**, after the spike in
  `spikes/option-b/` (session 11). Its plan is `_notes/extension-plan.md`: E0 to E3 are built (sessions 12, 13,
  15 and 16), with Lean's hover info and its ✓✓ marks and gutter icons after them (sessions 16 to 18,
  tried and approved by the user). Session 19 drew math in comments with a side missing (`≤ 1`). Next: his
  feedback, then E4 (settings, polish, packaging), starting with a summary for his OK. The code is in `vscode/`. Keep the playground working: it's the test harness for the page.
- The user tries the extension with `_run-vs.cmd`, which builds it and opens his Scratchpad project
  in an Extension Development Host window.
- Before starting each milestone, step or other sizeable piece of work, give the user a summary of
  what it involves, and get his OK.
- Run `npm test` and `npm run typecheck` before committing code, and `npm run test:vscode` too when
  the change touches the extension or the page's link to its host. `npm run test:lean` (real Lean, slower) when it
  touches the infoview, starting Lean, or `vscode/src/lean.ts`, and after the Lean extension updates.
- Keep `_notes/discussion-notes.md` up to date after each discussion turn: decisions, open
  questions, the log, and "Where we left off".

## Git
- Claude **commits locally** at sensible points, such as a finished chunk of work, a milestone
  step, or a notes update. Write clear messages. No need to ask first.
- Claude **never pushes**. The user reviews the commits (`git log -p origin/main..`, or VS Code)
  and pushes them.
- **Remind the user to push** at natural break points: end of a milestone, before a pause or the
  end of a session, or when several commits have built up. Say how many commits are unpushed
  (`git status -sb`).

## Writing notes (Markdown)
- Put any math containing `^` or `~` inside backticks, e.g. `n^2 - 4n + 4`. The user's Markdown
  viewer treats `^...^` as superscript. Unicode superscripts (n²) are fine too.

## Files
- `test/fixtures/*.lean` are snapshots of the user's practice files (see its README). Read-only.
  Never modify the originals in `D:\code\Lean\Scratchpad\Scratchpad`.
