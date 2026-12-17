/** Temporary: a slider for trying out sizes for the maths, relative to the text around it. The chosen size then goes in `style.css`. */
const DEFAULT = 120
const KEY = 'maths-size'

export function startMathsSize(resized: () => void) {
  const slider = document.querySelector<HTMLInputElement>('#maths-size')!
  const value = document.querySelector('#maths-size-value')!
  const show = () => {
    value.textContent = `${slider.value}%`
    document.documentElement.style.setProperty('--maths-size', `${slider.valueAsNumber / 100}em`)
    resized()
  }
  const changed = () => {
    localStorage.setItem(KEY, slider.value)
    show()
  }
  slider.value = localStorage.getItem(KEY) ?? String(DEFAULT)
  slider.addEventListener('input', changed)
  document.querySelector('#maths-size-reset')!.addEventListener('click', () => {
    slider.value = String(DEFAULT)
    changed()
  })
  show()
}
