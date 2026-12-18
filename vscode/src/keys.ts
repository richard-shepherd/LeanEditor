/** Keys our pages deal with themselves, before VS Code sees them. */

/**
 * Ctrl+Shift+Enter (Cmd on a Mac), the Lean extension's key for its infoview, toggles ours in our pages.
 * Fixed for now: it becomes a setting in E4.
 */
export const isToggleInfoview = (event: KeyboardEvent) =>
  event.key === 'Enter' && event.shiftKey && !event.altKey && (navigator.platform.startsWith('Mac') ? event.metaKey : event.ctrlKey)
