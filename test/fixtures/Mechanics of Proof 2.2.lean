import Mathlib

/-! Mechanics of Proof 2.2 -/

-- 2.2.1
/--
From 3x=2 show that x≠1.

We show that x=2/3, and that this is not 1!
-/
example {x : ℚ}
    (h1 : 3 * x = 2)
    : x ≠ 1 := by
  calc
    x = (3 * x) / 3 := by ring
    _ = 2 / 3 := by rw [h1]
    _ ≠ 1 := by norm_num

/--
From 3x=2 show that x≠1.

We show that x=2/3, so x<1, and then use a lemma to show that this implies x≠1.
(We do not really need to use the lemma as the version above shows, but
these are just examples to learn things!)
-/
example {x : ℚ}
    (h1 : 3 * x = 2)
    : x ≠ 1 := by
  have hx : x < 1 := calc
    x = (3 * x) / 3 := by ring
    _ = 2 / 3 := by rw [h1]
    _ < 1 := by norm_num
  exact ne_of_lt hx

/--
(Course version using a lemma applied to the goal.)

From 3x=2 show that x≠1.

By ne_of_lt, it suffices to show that x<1. We show that x=2/3, which is
less than 1.
-/
example {x : ℚ}
    (h1 : 3 * x = 2)
    : x ≠ 1 := by
  apply ne_of_lt  -- The goal is now x<1 (which implies x≠1)
  calc
    x = (3 * x) / 3 := by ring
    _ = 2 / 3 := by rw [h1]
    _ < 1 := by norm_num

-- 2.2.2
/--
For real y, show that y^2+1≠0.

We will do this the course way with a lemma applied to the goal. In this case
y^2+1≥1, which is greater than zero, so we will find a lemma that proves ≠ from >.
-/
example {y : ℝ}
    : y ^ 2 + 1 ≠ 0 := by
  apply ne_of_gt
  have hy1 : y ^ 2 ≥ 0 := by positivity
  calc
    y ^ 2 + 1 ≥ 0 + 1 := by rel [hy1]
    _ > 0 := by norm_num

/--
For real y, show that y^2+1≠0.

We apply the ne_of_gt lemma to the goal, so we then need to prove y^2+1>0.
positivity can prove this as y^2≥0 and 1>0, so the sum is >0.
-/
example {y : ℝ}
    : y ^ 2 + 1 ≠ 0 := by
  apply ne_of_gt
  positivity

/--
For real y, show that y^2+1≠0.

We can prove this directly with positivity as y^2≥0 and 1>0, so the
sum is >0 which implies ≠0.
-/
example {y : ℝ}
    : y ^ 2 + 1 ≠ 0 := by positivity

-- 2.2.3
/--
From a^2+b^2=0 show a^2=0.

This is my version of the proof, not the course's version.
a) a^2 and b^2 are both non-negative
b) The only way for two non-negative numbers to sum to zero is if they are both zero
c) So: a^2 = 0
-/
example {a b : ℝ}
    (h1 : a ^ 2 + b ^ 2 = 0)
    : a ^ 2 = 0 := by
  --
  -- a) We show that both a^2 and b^2 are non-negative...
  have ha : a ^ 2 ≥ 0 := by positivity
  have hb : b ^ 2 ≥ 0 := by positivity
  --
  -- b) a^2 and b^2 are non-negative and sum to zero, so they must both be zero...
  have hab : a ^ 2 = 0 ∧ b ^ 2 = 0 := (add_eq_zero_iff_of_nonneg ha hb).mp h1
  --
  -- c) We extract the left part of the conjunction, ie that a^2=0...
  exact hab.left

/--
From a^2+b^2=0 show a^2=0.

Not exactly the course proof, but a version of its logic.
a) We show that a^2≥0
b) We show that a^2≤0
c) So: a^2=0
-/
example {a b : ℝ}
    (h1 : a ^ 2 + b ^ 2 = 0)
    : a ^ 2 = 0 := by
  --
  -- a) We show that a^2≥0...
  have ha1 : a ^ 2 ≥ 0 := by positivity
  --
  -- b) We show that a^2≤0, as a^2=0-b^2 and b^2 is non-negative...
  have hb : b ^ 2 ≥ 0 := by positivity
  have ha2 : a ^ 2 ≤ 0 := calc
    a ^ 2 = (a ^ 2 + b ^ 2) - b ^ 2 := by ring
    _ = 0 - b ^ 2 := by rw [h1]
    _ ≤ 0 - 0 := by rel [hb]
    _ = 0 := by norm_num
  --
  -- c) From a^2≤0 and a^2≥0 we show that a^2=0...
  exact le_antisymm ha2 ha1

/--
From a^2+b^2=0 show a^2=0.

a) We show that a^2≥0
b) We show that a^2≤0
c) So: a^2=0

This is a variation of the proof above with the same steps, but doing step b) differently.
-/
example {a b : ℝ}
    (h1 : a ^ 2 + b ^ 2 = 0)
    : a ^ 2 = 0 := by
  --
  -- a) We show that a^2≥0...
  have ha1 : a ^ 2 ≥ 0 := by positivity
  --
  -- b) We show that a^2≤0, as a^2≤a^2+b^2 and a^2+b^2=0 (h1)...
  have hb : b ^ 2 ≥ 0 := by positivity
  have ha2 : a ^ 2 ≤ 0 := calc
    a ^ 2 ≤ a ^ 2 + b ^ 2 := by linarith only [hb]
    _ = 0 := h1
  --
  -- c) From a^2≤0 and a^2≥0 we show that a^2=0...
  exact le_antisymm ha2 ha1

/--
For real `a`,`b` if `a ^ 2 + b ^ 2 = 0` show that `a ^ 2 = 0`.

Course version: applying the lemma first and then solving the new goals.

a) We apply le_antisymm: This leaves us with two goals: `a ^ 2 ≤ 0` and `a ^ 2 ≥ 0`
   and *the order matters*. We need to close the goals in the order resulting
   from applying the lemma.
b) We show that `a ^ 2 ≤ 0`.
c) We show that `a ^ 2 ≥ 0`.
-/
example {a b : ℝ}
    (h1 : a ^ 2 + b ^ 2 = 0)
    : a ^ 2 = 0 := by
  apply le_antisymm  -- a) We now have two goals: `a ^ 2 ≤ 0` and `a ^ 2 ≥ 0`.
  --
  -- b) We show that `a ^ 2 ≤ 0`...
  · change a ^ 2 ≤ 0  -- Optional: states the goal for the reader, and Lean checks it
    have hb : b ^ 2 ≥ 0 := by positivity
    calc
      a ^ 2 ≤ a ^ 2 + b ^ 2 := by linarith only [hb]
      _ = 0 := h1
  --
  -- c) We show that `a ^ 2 ≥ 0`...
  · change a ^ 2 ≥ 0  -- Optional: the same goal, written as >=
    positivity
