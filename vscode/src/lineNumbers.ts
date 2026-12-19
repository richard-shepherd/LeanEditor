/** The line numbers' settings (`leanMN.lineNumbers.*`), and the command that turns them on and off. */
import * as vscode from 'vscode'
import type { LineNumbersLook } from '../../src/editor/host.ts'

const SHOWN: LineNumbersLook['show'][] = ['on', 'off', 'relative', 'interval']

/** The key in the extension's global state for how they were shown before being turned off. */
const LAST_SHOWN = 'leanMN.lineNumbers.lastShown'

/**
 * A colour from our settings as CSS: the id of a VS Code theme colour, such as `editorLineNumber.foreground`,
 * which VS Code gives webviews as a variable, or otherwise a CSS colour as written. Empty means none.
 */
export function settingColour(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  return /^[a-zA-Z]+(\.[a-zA-Z]+)+$/.test(trimmed) ? `var(--vscode-${trimmed.replaceAll('.', '-')})` : trimmed
}

/** How the line numbers look, from the settings. */
export function lineNumbersLook(): LineNumbersLook {
  const settings = vscode.workspace.getConfiguration('leanMN.lineNumbers')
  const show = settings.get<string>('show', 'on')
  const colour = settingColour(settings.get<string>('color'))
  const cursorColour = settingColour(settings.get<string>('cursorLineColor'))
  return {
    show: SHOWN.find((s) => s === show) ?? 'on',
    size: settings.get<number>('size', 0.85),
    ...(colour && { colour }),
    ...(cursorColour && { cursorColour }),
  }
}

/**
 * Turns the line numbers off, or back on as they were shown before, in the settings where they're set
 * (the workspace's if it sets them, otherwise the user's), so the choice is kept.
 */
export async function toggleLineNumbers(state: vscode.Memento) {
  const settings = vscode.workspace.getConfiguration('leanMN.lineNumbers')
  const current = lineNumbersLook().show
  let next: LineNumbersLook['show'] = 'off'
  if (current === 'off') {
    const last = state.get<string>(LAST_SHOWN)
    next = SHOWN.find((s) => s === last && s !== 'off') ?? 'on'
  } else await state.update(LAST_SHOWN, current)
  const set = settings.inspect<string>('show')
  const target = set?.workspaceValue !== undefined ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global
  await settings.update('show', next, target)
}
