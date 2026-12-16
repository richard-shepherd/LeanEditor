import Mathlib

/-! Mechanics of Proof 2.1 -/

-- 2.1.1
example {a b : ℝ}
    (h1 : a - 5 * b = 4)
    (h2 : b + 2 = 3)
    : a = 9 := by
  have hb : b = 1 := by linarith
  calc
    a = (a - 5 * b) + 5 * b := by ring
    _ = 4 + 5 * 1 := by rw [h1, hb]
    _ = 9 := by norm_num

example {a b : ℝ}
    (h1 : a - 5 * b = 4)
    (h2 : b + 2 = 3)
    : a = 9 :=
  have hb : b = 1 := by linarith
  calc
    a = (a - 5 * b) + 5 * b := by ring
    _ = 4 + 5 * 1 := by rw [h1, hb]
    _ = 9 := by norm_num

example {a b : ℝ}
    (h1 : a - 5 * b = 4)
    (h2 : b + 2 = 3)
    : a = 9 := by linarith

-- 2.1.2
example {m n : ℤ}
    (h1 : m + 3 <= 2 * n - 1)
    (h2 : n <= 5)
    : m <= 6 := by
  have hm : m <= 2 * n - 4 := by linarith
  calc
    m <= 2 * 5 - 4 := by linarith
    _ <= 6 := by norm_num

example {m n : ℤ}
    (h1 : m + 3 <= 2 * n - 1)
    (h2 : n <= 5)
    : m <= 6 := by
  have hm :=
    by calc
      m + 3 <= 2 * n - 1 := by rel [h1]
      _ <= 2 * 5 - 1 := by rel [h2]
      _ = 9 := by norm_num
  linarith only [hm]

example {m n : ℤ}
    (h1 : m + 3 <= 2 * n - 1)
    (h2 : n <= 5)
    : m <= 6 :=
  have hm :=
    by calc
      m + 3 <= 2 * n - 1 := by rel [h1]
      _ <= 2 * 5 - 1 := by rel [h2]
      _ = 9 := by norm_num
  by linarith only [hm]

example {m n : ℤ}
    (h1 : m + 3 <= 2 * n - 1)
    (h2 : n <= 5)
    : m <= 6 := by
  have hm := calc
    m + 3 <= 2 * n - 1 := by rel [h1]
    _ <= 2 * 5 - 1 := by rel [h2]
    _ = 9 := by norm_num
  linarith only [hm]

example {m n : ℤ}
    (h1 : m + 3 <= 2 * n - 1)
    (h2 : n <= 5)
    : m <= 6 := by
  have hm : m + 3 <= 9 := calc
    m + 3 <= 2 * n - 1 := by rel [h1]
    _ <= 2 * 5 - 1 := by rel [h2]
    _ = 9 := by norm_num
  linarith only [hm]

-- 2.1.3
example {r s : ℚ}
    (h1 : s + 3 >= r)
    (h2 : s + r <= 3)
    : r <= 3 := by
  have hr1 : r <= s + 3 := by linarith only [h1]
  have hr2 : r <= 3 - s := by linarith only [h2]
  calc
    r = (r + r) / 2 := by ring
    _ <= ((s + 3) + (3 - s)) / 2 := by rel [hr1, hr2]
    _ = 3 := by ring

example {r s : ℚ}
    (h1 : s + 3 >= r)
    (h2 : s + r <= 3)
    : r <= 3 := by
  have ha1 : r <= 3 + (-s) := by linarith only [h2]
  have ha2 : -s <= 3 - r := by linarith only [h1]
  have ha3 : r <= 3 + (3 - r) := by linarith only [ha1, ha2]
  have ha4 : 2 * r <= 6 := by linarith only [ha3]
  linarith only [ha4]

-- 2.1.4
example {t : ℝ}
    (h1 : t ^ 2 = 3 * t)
    (h2 : t ≥ 1)
    : t ≥ 2 := by
  have ha1 : t * t = 3 * t := by linarith only [h1]
  have ha2 : t ≠ 0 := by linarith only [h2]
  have ha3 : t = 3 := mul_right_cancel₀ ha2 ha1
  linarith only [ha3]

-- 2.1.5
example {a b : ℝ}
    (h1 : a ^ 2 = b ^ 2 + 1)
    (h2 : a ≥ 0)
    : a ≥ 1 :=
  have ha1 : a ^ 2 ≥ 1 ^ 2 := calc
    a ^ 2 = b ^ 2 + 1 := h1
    _ >= 1 := by norm_num; positivity
    _ = 1 ^ 2 := by norm_num
  le_of_pow_le_pow_left₀ (by norm_num) h2 ha1

-- 2.1.6
example {x y : ℤ}
    (h1 : x + 3 ≤ 2)
    (h2 : y + 2 * x ≥ 3)
    : y > 3 := by
  have hx : x ≤ -1 := by linarith only [h1]
  have hy : y ≥ 3 - 2 * x := by linarith only [h2]
  calc
    y ≥ 3 - 2 * x := hy
    _ ≥ 3 - 2 * -1 := by rel [hx]  -- chain stays ≥ as -2x gets larger as x gets smaller
    _ > 3 := by norm_num

-- 2.1.7
example {a b : ℝ}
    (h1 : -b ≤ a)
    (h2 : a ≤ b)
    : a ^ 2 ≤ b ^ 2 := by
  have h3 : 0 ≤ a + b := by linarith only [h1]
  have h4 : 0 ≤ b - a := by linarith only [h2]
  have h5 : 0 ≤ (a + b) * (b - a) := by positivity
  calc
    a ^ 2 = b ^ 2 - (b ^ 2 - a ^ 2) := by ring
    _ = b ^ 2 - (a + b) * (b - a) := by ring
    _ ≤ b ^ 2 := by linarith only [h5]

example {a b : ℝ}
    (h1 : -b ≤ a)
    (h2 : a ≤ b)
    : a ^ 2 ≤ b ^ 2 := by
  have h3 : 0 ≤ a + b := by linarith only [h1]
  have h4 : 0 ≤ b - a := by linarith only [h2]
  have h5 : 0 ≤ (a + b) * (b - a) := by positivity
  calc
    a ^ 2 ≤ a ^ 2 + (a + b) * (b - a) := le_add_of_nonneg_right h5
    _ = b ^ 2 := by ring

-- 2.1.8
example {a b : ℝ}
    (h1 : a ≤ b)
    : a ^ 3 ≤ b ^ 3 := by
  have h2 : 0 ≤ b - a := by linarith only [h1]
  have h3 : 0 ≤ ((b - a) * ((b - a) ^ 2 + 3 * (b + a) ^ 2)) / 4 := by positivity
  calc
    a ^ 3 ≤ a ^ 3 + ((b - a) * ((b - a) ^ 2 + 3 * (b + a) ^ 2)) / 4 := le_add_of_nonneg_right h3
    _ = b ^ 3 := by ring

example {a b : ℝ}
    (h1 : a ≤ b)
    : a ^ 3 ≤ b ^ 3 := by
  have h2 : 0 ≤ b - a := by linarith only [h1]
  have h3 : b ^ 3 - a ^ 3 = (b - a) * (a ^ 2 + a * b + b ^ 2) := by ring
  have h4 : b ^ 3 - a ^ 3 = ((b - a) * ((b - a) ^ 2 + 3 * (b + a) ^ 2)) / 4 := by ring
  have h5 : 0 ≤ b ^ 3 - a ^ 3 := by rw [h4]; positivity
  calc
    a ^ 3 ≤ a ^ 3 + (b ^ 3 - a ^ 3) := le_add_of_nonneg_right h5
    _ = b ^ 3 := by ring

example {a b : ℝ}
    (h1 : a ≤ b)
    : a ^ 3 ≤ b ^ 3 := by
  have h2 : 0 ≤ b - a := by linarith only [h1]
  have h3 : b ^ 3 - a ^ 3 = (b - a) * ((a + b / 2) ^ 2 + (3 / 4) * b ^ 2) := calc
    b ^ 3 - a ^ 3 = (b - a) * (a ^ 2 + a * b + b ^ 2) := by ring
    _ = (b - a) * ((a + b / 2) ^ 2 + (3 / 4) * b ^ 2) := by ring  -- completing the square
  have h4 : 0 ≤ b ^ 3 - a ^ 3 := by rw [h3]; positivity
  calc
    a ^ 3 ≤ a ^ 3 + (b ^ 3 - a ^ 3) := le_add_of_nonneg_right h4
    _ = b ^ 3 := by ring

/--
To show a^3 ≤ b^3 we will calculate it as:
  a^3 ≤ a^3 + (b^3 - a^3)
To do this we will need to show that (b^3 - a^3) is non-negative.
-/
example {a b : ℝ}
    (h1 : a ≤ b)
    : a ^ 3 ≤ b ^ 3 := by
  --
  -- We factor b^3-a^3, aiming for a product whose factors are each visibly ≥ 0, such as
  -- squares and sums of squares.
  -- Note that ring could prove h2 in one step. This version shows the working.
  have h2 : b ^ 3 - a ^ 3 = (b - a) * ((a + b / 2) ^ 2 + (3 / 4) * b ^ 2) := calc
    b ^ 3 - a ^ 3 = (b - a) * (a ^ 2 + a * b + b ^ 2) := by ring
    _ = (b - a) * ((a + b / 2) ^ 2 + (3 / 4) * b ^ 2) := by ring  -- completing the square
  --
  -- The remaining factor in h2 which is not obviously non-negative is (b-a), but we can
  -- show this from h1...
  have h3 : 0 ≤ b - a := by linarith only [h1]
  --
  -- We can now show that b^3-a^3 is non-negative...
  have h4 : 0 ≤ b ^ 3 - a ^ 3 := by rw [h2]; positivity
  --
  -- We can now show that a^3 ≤ a^3 + (b^3-a^3) because we have shown that
  -- (b^3-a^3) is non-negative above, and this then resolves to a^3 ≤ b^3...
  calc
    a ^ 3 ≤ a ^ 3 + (b ^ 3 - a ^ 3) := le_add_of_nonneg_right h4
    _ = b ^ 3 := by ring

-- 2.1.9.1
/--
To show that x = 2 from x^2 = 4 we will show that x^2 = 2^2 then
cancel the squares. This will only work if we can show that
x is non-negative.
-/
example {x : ℚ}
    (h1 : x ^ 2 = 4)
    (h2 : x > 1)
    : x = 2 := by
  --
  -- We show that x is non-negative...
  have h3 : 0 ≤ x := by linarith only [h2]
  --
  -- We restate h1 as x^2 = 2^2...
  have h4 : x ^ 2 = 2 ^ 2 := by linarith only [h1]
  --
  -- We cancel the squares, leaving x = 2...
  exact (sq_eq_sq₀ h3 (by norm_num)).mp h4

-- 2.1.9.2
/--
We rearrange as a square and 'cancel' the squares to find n.
(Note to Claude: The comment above is not quite right and was caught in review.
I have not changed it here, as I fixed it in the reworked version below.)
-/
example {n : ℤ}
    (h1 : n ^ 2 + 4 = 4 * n)
    : n = 2 := by
  have h2 : (n - 2) ^ 2 = 0 := by linarith only [h1]
  have h3 : n - 2 = 0 := sq_eq_zero_iff.mp h2
  linarith only [h3]

/--
From n^2 + 4 = 4n, show that n = 2.

~ We rearrange as n^2 - 4n + 4 = 0
~ This is the square (n - 2)^2 = 0
~ Since the square is zero, n-2 = 0
~ So: n = 2
-/
example {n : ℤ}
    (h1 : n ^ 2 + 4 = 4 * n)
    : n = 2 := by
  --
  -- We rearrange as n^2 - 4n + 4 = 0...
  have h2 : n ^ 2 - 4 * n + 4 = 0 := by linarith only [h1]
  --
  -- This is the square (n - 2)^2 = 0...
  have h3 : (n - 2) ^ 2 = 0 := by calc
    (n - 2) ^ 2 = n ^ 2 - 4 * n + 4 := by ring
    _ = 0 := h2
  --
  -- Since the square is zero, n-2 = 0...
  have h4 : n - 2 = 0 := sq_eq_zero_iff.mp h3
  --
  -- So: n = 2.
  linarith only [h4]

-- 2.1.9.3
/--
Show y≤1 from xy=1, x≥1

We show this by:
a) x≠0
b) y=1/x allowed as x≠0
c) y≤1/1 from x≥1
d) So: y≤1
-/
example {x y : ℚ}
    (h1 : x * y = 1)
    (h2 : x ≥ 1)
    : y ≤ 1 := by
  --
  -- a) We show that x≠0...
  have hx_ne : x ≠ 0 := by positivity  -- (from h2)
  calc
    --
    -- b) y=1/x allowed as x≠0.
    -- Note: field_simp can work out that x≠0 from h2 without hx_ne, but hx_ne is left in
    --       for clarity anyway
    y = (x * y) / x := by field_simp
    _ = 1 / x := by rw [h1]
    --
    -- c) y≤1/1 from x≥1...
    _ ≤ 1 / 1 := by rel [h2]
    --
    -- d) QED
    _ = 1 := by norm_num

/--
Show y≤1 from xy=1, x≥1

We show this by:
a) x≠0
b) y=1/x allowed as x≠0
c) y≤1/1 from x≥1
d) So: y≤1
-/
example {x y : ℚ}
    (h1 : x * y = 1)
    (h2 : x ≥ 1)
    : y ≤ 1 := by
  --
  have hx_ne : x ≠ 0 := by positivity  -- a) x≠0 (proved from h2)
  calc
    y = (x * y) / x := by field_simp  -- b) y=1/x
    _ = 1 / x := by rw [h1]
    --
    _ ≤ 1 / 1 := by rel [h2]  -- c) y≤1/1
    --
    _ = 1 := by norm_num  -- d) y≤1

/--
Show y≤1 from xy=1, x≥1

We show this by:
a) x≠0
b) y=1/x (allowed as x≠0)
c) y≤1/1 from x≥1
d) So: y≤1

This version uses more 'have' steps than the first version.
-/
example {x y : ℚ}
    (h1 : x * y = 1)
    (h2 : x ≥ 1)
    : y ≤ 1 := by
  --
  -- a) We show that x≠0...
  have hx_ne : x ≠ 0 := by positivity  -- (from h2)
  --
  -- b) y=1/x (allowed as x≠0)...
  have hy1 : y = 1 / x := by calc
    y = (x * y) / x := by field_simp
    _ = 1 / x := by rw [h1]
  --
  -- c) y ≤ 1/1 from x≥1...
  have hy2 : y ≤ 1 / 1 := by rw [hy1]; rel [h2]
  --
  -- d) So: y≤1...
  linarith only [hy2]

/--
Show y≤1 from xy=1, x≥1

We prove this as:
~ y=1*y
~ y≤xy (as x≥1 from h2)
~ y≤1  (as xy=1 from h1)

But the second step only works if y is non-negative. So the proof
needs to show that first. In fact we can show that y is positive
which is stronger:

a) We show that y>0 from x>0 (from h2) and xy>0 (from h1)
b) y=1*y, so y≤xy as x≥1 (h2) and y>0 (from step a)
c) So y≤1 from h1.
-/
example {x y : ℚ}
    (h1 : x * y = 1)
    (h2 : x ≥ 1)
    : y ≤ 1 := by
  --
  -- a) y>0 from x>0 and xy>0...
  have hx_pos : x > 0 := by linarith only [h2]
  have hxy_pos : x * y > 0 := by linarith only [h1]
  have hy_pos : y > 0 := (mul_pos_iff_of_pos_left hx_pos).mp hxy_pos
  calc
    --
    -- b) y≤xy as x≥1 and y>0...
    y = 1 * y := by ring
    _ ≤ x * y := by rel [h2]  -- implicitly uses hy_pos
    --
    -- c) So y≤1...
    _ = 1 := h1
