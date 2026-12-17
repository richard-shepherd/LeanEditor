/** Temporary: controls for trying out how the maths looks. The chosen values then go in `style.css`. */
const LOOKS = {
  /** Relative to the text around the maths. */
  size: { start: 110, css: (value: number) => `${value / 100}em` },
  /** Relative to the rest of the maths. */
  exponents: { start: 70, css: (value: number) => `${value}%` },
  /** Added to the width of the strokes, as a percentage of the maths size. Exponents get as much as full-size letters. */
  thickness: { start: 0, css: (value: number) => `${value / 100}em` },
}

const key = (name: string) => `maths-${name}`
const input = (name: string) => document.querySelector<HTMLInputElement>(`#maths-${name}`)!

export function startMathsLook(changed: () => void) {
  const bold = input('bold')
  const show = () => {
    const { style } = document.documentElement
    for (const [name, { css }] of Object.entries(LOOKS)) {
      const slider = input(name)
      document.querySelector(`#maths-${name}-value`)!.textContent = `${slider.value}%`
      style.setProperty(`--maths-${name}`, css(slider.valueAsNumber))
    }
    style.setProperty('--maths-weight', bold.checked ? 'bold' : 'normal')
    changed()
  }
  const save = () => {
    for (const name of Object.keys(LOOKS)) localStorage.setItem(key(name), input(name).value)
    localStorage.setItem(key('bold'), String(bold.checked))
    show()
  }
  for (const [name, { start }] of Object.entries(LOOKS)) {
    input(name).value = localStorage.getItem(key(name)) ?? String(start)
    input(name).addEventListener('input', save)
  }
  bold.checked = localStorage.getItem(key('bold')) === 'true'
  bold.addEventListener('input', save)
  document.querySelector('#maths-reset')!.addEventListener('click', () => {
    for (const [name, { start }] of Object.entries(LOOKS)) input(name).value = String(start)
    bold.checked = false
    save()
  })
  show()
  // The bold font is only fetched once it's used, and may change the heights of lines.
  document.fonts.addEventListener('loadingdone', changed)
}
