import Mathlib

/-! Proof by Calculation 1.5 -/


-- 1.5.1
example {x : ℤ}
    (h1 : x + 4 = 2)
    : x = -2 := by linarith [h1]

-- 1.5.2
example {a b : ℤ}
    (h1 : a - 2 * b = 1)
    : a = 2 * b + 1 := by linarith [h1]

-- 1.5.3
example {x y : ℚ}
    (h1 : x = 2)
    (h2 : y ^ 2 = -7)
    : x + y ^ 2 = -5 := by linarith [h1, h2]

example {x y : ℚ}
    (h1 : x = 2)
    (h2 : y ^ 2 = -7)
    : x + y * y = -5 := by linarith [h1, h2]

example {x y : ℚ}
    (h1 : x = 2)
    (h2 : y ^ 2 = -7)
    : x + y * y = -5 := by linarith

-- 1.5.4
example {s t : ℝ}
    (h1 : t = 4 - s * t)
    : t + s * t > 0 := by linarith

-- 1.5.5
example {m n : ℝ}
    (h1 : m <= 8 - n)
    : 10 > m + n := by linarith

-- 1.5.6
example {w : ℚ}
    (h1 : 3 * w + 1 = 4)
    : w = 1 := by linarith
