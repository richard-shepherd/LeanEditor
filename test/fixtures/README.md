# Test fixtures

Snapshot copies of the user's *Mechanics of Proof* practice files, taken on 2026-12-14 from
`D:\code\Lean\Scratchpad\Scratchpad`. They are the corpus for round-trip tests: every maths
range in them must survive Lean text → tree → Lean text unchanged.

- Treat these as **read-only**. Tests read them and never write to them.
- The originals keep changing as the user works through the book. Refresh the snapshot
  deliberately (re-copy and commit), never by editing these files directly.
