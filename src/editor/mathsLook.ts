/** Temporary: controls for trying out how the maths looks. The chosen values then go in `style.css`. */
const LOOKS = {
  /** Relative to the text around the maths. */
  size: { start: 110, css: (value: number) => `${value / 100}em` },
  /** Relative to the rest of the maths. */
  exponents: { start: 70, css: (value: number) => `${value}%` },
  /** Added to the width of the strokes, as a percentage of the maths size. Exponents get as much as full-size letters. */
  thickness: { start: 1, css: (value: number) => `${value / 100}em` },
}

const CHECKBOXES = {
  bold: { start: false, css: (on: boolean) => ({ '--maths-weight': on ? 'bold' : 'normal' }) },
  /** Only affects variables. The upright font has no small Greek letters, so those stay italic. */
  italic: {
    start: true,
    css: (on: boolean) => ({ '--maths-letters': on ? 'KaTeX_Math' : 'KaTeX_Main, KaTeX_Math', '--maths-slant': on ? 'italic' : 'normal' }),
  },
}

const key = (name: string) => `maths-${name}`
const input = (name: string) => document.querySelector<HTMLInputElement>(`#maths-${name}`)!

export function startMathsLook(changed: () => void) {
  const show = () => {
    const { style } = document.documentElement
    for (const [name, { css }] of Object.entries(LOOKS)) {
      const slider = input(name)
      document.querySelector(`#maths-${name}-value`)!.textContent = `${slider.value}%`
      style.setProperty(`--maths-${name}`, css(slider.valueAsNumber))
    }
    for (const [name, { css }] of Object.entries(CHECKBOXES)) {
      for (const [property, value] of Object.entries(css(input(name).checked))) style.setProperty(property, value)
    }
    changed()
  }
  const save = () => {
    for (const name of Object.keys(LOOKS)) localStorage.setItem(key(name), input(name).value)
    for (const name of Object.keys(CHECKBOXES)) localStorage.setItem(key(name), String(input(name).checked))
    show()
  }
  for (const [name, { start }] of Object.entries(LOOKS)) {
    input(name).value = localStorage.getItem(key(name)) ?? String(start)
    input(name).addEventListener('input', save)
  }
  for (const [name, { start }] of Object.entries(CHECKBOXES)) {
    input(name).checked = (localStorage.getItem(key(name)) ?? String(start)) === 'true'
    input(name).addEventListener('input', save)
  }
  document.querySelector('#maths-reset')!.addEventListener('click', () => {
    for (const [name, { start }] of Object.entries(LOOKS)) input(name).value = String(start)
    for (const [name, { start }] of Object.entries(CHECKBOXES)) input(name).checked = start
    save()
  })
  show()
  // The bold font is only fetched once it's used, and may change the heights of lines.
  document.fonts.addEventListener('loadingdone', changed)
}
