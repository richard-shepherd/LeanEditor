# LeanEditor — instructions for Claude

WA-style (Wolfram Alpha-style) maths entry and rendering for Lean 4 / Mathlib proofs.
Start by reading `_notes/discussion-notes.md`, especially "Where we left off". The plan for the
first build step is in `_notes/playground-plan.md`.

## Current phase
- **Building the playground**, one milestone at a time (see the plan, §8). M0 to M2
  are built (2026-12-15) and M3 is in progress (steps 1 to 3 of 6 built). M4 comes before the rest of M3, and its part 1 of 2 is built. Before starting each milestone or M3 step, give the user a summary of
  what it involves, and get their OK.
- Run `npm test` and `npm run typecheck` before committing code.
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
- Put any maths containing `^` or `~` inside backticks, e.g. `n^2 - 4n + 4`. The user's Markdown
  viewer treats `^...^` as superscript. Unicode superscripts (n²) are fine too.

## Files
- `test/fixtures/*.lean` are snapshots of the user's practice files (see its README). Read-only.
  Never modify the originals in `D:\code\Lean\Scratchpad\Scratchpad`.
