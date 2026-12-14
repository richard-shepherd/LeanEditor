import Mathlib

/-! Proof by Calculation 1.4 -/

-- 1.4.1
example {x y : ℤ}
    (h1 : x + 3 <= 2)
    (h2 : y + 2 * x >= 3)
    : y > 3 :=
  calc
    y = (y + 2 * x) - 2 * x := by ring  -- 1
    _ >= 3 - 2 * x := by rel [h2]  -- 2
    _ = 3 - 2 * (x + 3) + 6 := by ring  -- 3
    _ >= 3 - 2 * 2 + 6 := by rel [h1]  -- 4
    _ > 3 := by norm_num  -- 5

-- 1.4.2
example {r s : ℚ}
    (h1 : s + 3 >= r)
    (h2 : s + r <= 3)
    : r <= 3 :=
  calc
    r = ((s + r) + r - s) / 2 := by ring  -- 1
    _ <= (3 + r - s) / 2 := by rel [h2]  -- 2
    _ <= (3 + (s + 3) - s) / 2 := by rel [h1]  -- 3
    _ = 3 := by ring  -- 4

-- 1.4.3
example {x y : ℝ}
    (h1 : y <= x + 5)
    (h2 : x <= -2)
    : x + y < 2 :=
  calc
    x + y <= x + (x + 5) := by rel [h1]
    _ <= -2 + (-2 + 5) := by rel [h2]
    _ < 2 := by norm_num

-- 1.4.4
example {u v x y A B : ℝ}
    (_h1 : 0 < A)
    (h2 : A <= 1)
    (h3 : B >= 1)
    (h4 : x <= B)
    (h5 : y <= B)
    (h6 : 0 <= u)
    (h7 : u < A)
    (h8 : 0 <= v)
    (h9 : v < A)
    : (u * y) + (v * x) + (u * v) < 3 * A * B :=
  calc
    (u * y) + (v * x) + (u * v) <= (u * B) + (v * B) + (u * v) := by rel [h5, h4]  -- 1
    _ <= (A * B) + (A * B) + (A * v) := by rel [h7, h9]  -- 2
    _ <= (A * B) + (A * B) + (1 * v) := by rel [h2]  -- 3
    _ <= (A * B) + (A * B) + (B * v) := by rel [h3]  -- 4
    _ < (A * B) + (A * B) + (B * A) := by rel [h9]  -- 5
    _ = 3 * A * B := by ring  -- 6

-- 1.4.5
example {t : ℝ}
    (h1 : t >= 10)
    : t ^ 2 - 3 * t + 17 >= 5 :=
  calc
    t ^ 2 - 3 * t + 17 =  t * t - 3 * t + 17 := by ring
    _ >= 10 * t - 3 * t + 17 := by rel [h1]
    _ = 7 * t + 17 := by ring
    _ >= 7 * 10 + 17 := by rel [h1]
    _ >= 5 := by norm_num

-- 1.4.6
example {n : ℤ}
    (h1 : n >= 5)
    : n ^ 2 > 2 * n + 11 :=
  calc
    n ^ 2 = n * n := by ring
    _ >= 5 * n := by rel [h1]
    _ = 3 * n + 2 * n := by ring
    _ >= 3 * 5 + 2 * n := by rel [h1]
    _ = 2 * n + 15 := by ring
    _ > 2 * n + 11 := by norm_num

-- 1.4.7
example {m n : ℤ}
    (h1 : m ^ 2 + n <= 2)
    : n <= 2 :=
  calc
    n = (m ^ 2 + n) - m ^ 2 := by ring
    _ <= 2 - m ^ 2 := by rel [h1]
    _ <= 2 := by norm_num; positivity

example {m n : ℤ}
    (h1 : m ^ 2 + n <= 2)
    : n <= 2 :=
  calc
    n <= m ^ 2 + n := by norm_num; positivity
    _ <= 2 := by rel [h1]

-- 1.4.8
example {x y : ℝ}
    (h1 : x ^ 2 + y ^ 2 <= 1)
    : (x + y) ^ 2 < 3 :=
  calc
    (x + y) ^ 2 <= (x + y) ^ 2 + (x - y) ^ 2 := by norm_num; positivity
    _ = 2 * (x ^ 2 + y ^ 2) := by ring
    _ <= 2 * 1 := by rel [h1]
    _ < 3 := by norm_num1

-- 1.4.9
example {a b : ℚ}
    (_h1 : a >= 0)
    (h2 : b >= 0)
    (h3: a + b <= 8)
    : 3 * a * b + a <= 7 * b + 72 :=
  calc
    3 * a * b + a = 3 * (a + b) * b  - 3 * b ^ 2 + (a + b) - b := by ring
    _ <= 3 * 8 * b - 3 * b ^ 2 + 8 - b := by rel [h3]
    _ = (-3 * b ^ 2) + 23 * b + 8 := by ring
    _ = -1/3 * (3 * b - 8) ^ 2 - 128/3 + 7 * b + 72 := by ring
    _= 7 * b + 72 - (128/3 + ((3 * b - 8) ^ 2) / 3) := by ring
    _ <= 7 * b + 72 := by norm_num; positivity

-- 1.4.10
example {a b c : ℝ}
    : a ^ 2 * (a ^ 6 + 8 * b ^ 3 * c ^ 3) <= (a ^ 4 + b ^ 4 + c ^ 4) ^ 2 :=
  calc
    a ^ 2 * (a ^ 6 + 8 * b ^ 3 * c ^ 3) =
      ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        2 * a ^ 4 * b ^ 4 +
        2 * a ^ 4 * c ^ 4 +
        b ^ 8 +
        2 * b ^ 4 * c ^ 4 +
        c ^ 8 -
        8 * a ^ 2 * b ^ 3 * c ^ 3
      )
      := by ring
    _ = ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        (b ^ 4 - c ^ 4) ^ 2
        + 4 * (b ^ 4 * c ^ 4)
        + 2 * a ^ 4 * (b ^ 4 + c ^ 4)
        - 8 * a ^ 2 * b ^ 3 * c ^ 3
      )
      := by ring
    _ = ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        (b ^ 4 - c ^ 4) ^ 2
        + 4 * (b ^ 4 * c ^ 4)
        + 2 * a ^ 4 * ((b ^ 2 - c ^ 2) ^ 2 + 2 * b ^2 * c ^ 2)
        - 8 * a ^ 2 * b ^ 3 * c ^ 3
      )
      := by ring
    _ = ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        (b ^ 4 - c ^ 4) ^ 2
        + 2 * a ^ 4 * (b ^ 2 - c ^ 2) ^ 2
        + 4 * b ^ 4 * c ^ 4
        + 4 * a ^ 4 * b ^ 2 * c ^ 2
        - 8 * a ^ 2 * b ^ 3 * c ^ 3
      )
      := by ring
    _ = ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        (b ^ 4 - c ^ 4) ^ 2
        + 2 * a ^ 4 * (b ^ 2 - c ^ 2) ^ 2
        + 4 * b ^ 2 * c ^ 2
        *
        (
          b ^ 2 * c ^ 2
          - 2 * a ^ 2 * b * c
          + a ^ 4
        )
      )
      := by ring
    _ = ((a ^ 4 + b ^ 4 + c ^ 4) ^ 2) -
      (
        (b ^ 4 - c ^ 4) ^ 2
        + 2 * a ^ 4 * (b ^ 2 - c ^ 2) ^ 2
        + 4 * b ^ 2 * c ^ 2 * (b * c - a ^ 2) ^ 2
      )
      := by ring
    _ <= (a ^ 4 + b ^ 4 + c ^ 4) ^ 2 := by norm_num; positivity

-- 1.4.11.1
example {x y : ℤ}
    (h1 : x + 3 >= 2 * y)
    (h2 : 1 <= y)
    : x >= -1 :=
  calc
    x = (x + 3) - 3 := by ring
    _ >= 2 * y - 3 := by rel [h1]
    _ >= 2 * 1 - 3 := by rel [h2]
    _ >= -1 := by norm_num

-- 1.4.11.2
example {a b : ℚ}
    (h1 : 3 <= a)
    (h2 : a + 2 * b >= 4)
    : a + b >= 3 :=
  calc
    a + b = (a + 2 * b) / 2 + a / 2 := by ring
    _ >= 4 / 2 + 3 / 2 := by rel [h1, h2]
    _ >= 3 := by norm_num

-- 1.4.11.3
example {x : ℤ}
    (h1 : x >= 9)
    : x ^ 3 - 8 * x ^ 2 + 2 * x >= 3 :=
  calc
    x ^ 3 - 8 * x ^ 2 + 2 * x = x * (x ^ 2 - 8 * x + 2) := by ring
    _ = x * ((x - 4) ^ 2 - 14) := by ring
    _ >= 9 * ((9 - 4) ^ 2 - 14) := by rel [h1]
    _ >= 3 := by norm_num

-- 1.4.11.4
example {n : ℤ}
    (h1 : n >= 10)
    : n ^ 4 - 2 * n ^ 2 > 3 * n ^ 3 :=
  calc
    n ^ 4 - 2 * n ^ 2 =  n * n ^ 3 - 2 * n ^ 2 := by ring
    _ >= 10 * n ^ 3 - 2 * n ^ 2 := by rel [h1]
    _ = 3 * n ^ 3 + 7 * n ^ 3 - 2 * n ^ 2 := by ring
    _ = 3 * n ^ 3 + n * n * (7 * n - 2) := by ring
    _ >= 3 * n ^ 3 + 10 * 10 * (7 * 10 - 2) := by rel [h1]
    _ > 3 * n ^ 3 := by norm_num

-- 1.4.11.5
example {n : ℤ}
    (h1 : n >= 5)
    : n ^ 2 - 2 * n + 3 > 14 :=
  calc
    n ^ 2 - 2 * n + 3 = (n - 1) ^ 2 + 2 := by ring
    _ >= (5 - 1) ^ 2 + 2 := by rel [h1]
    _ > 14 := by norm_num

-- 1.4.11.6
example {x : ℚ}
    : x ^ 2 - 2 * x >= -1 :=
  calc
    x ^ 2 - 2 * x = (x - 1) ^ 2 - 1 := by ring
    _ >= -1 := by norm_num; positivity

-- 1.4.11.7
example {a b : ℝ}
    : a ^ 2 + b ^ 2 >= 2 * a * b :=
  calc
    a ^ 2 + b ^ 2 = (a - b) ^ 2 + 2 * a * b := by ring
    _ >= 2 * a * b := by norm_num; positivity
