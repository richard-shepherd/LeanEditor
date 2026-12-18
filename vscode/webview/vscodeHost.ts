/** The page's host inside VS Code: the file comes from our extension, as messages. */
import type { EditorHost, PageFile } from '../../src/editor/host.ts'
import type { FromPage, ToPage } from '../src/messages.ts'

/** Given to webview pages by VS Code. Can only be called once. */
declare function acquireVsCodeApi(): { postMessage(message: unknown): void }

export function vscodeHost(): EditorHost {
  const vscode = acquireVsCodeApi()
  const post = (message: FromPage) => vscode.postMessage(message)

  window.addEventListener('error', (event) => post({ type: 'error', message: String(event.error ?? event.message) }))
  window.addEventListener('unhandledrejection', (event) => post({ type: 'error', message: String(event.reason) }))
  // Something the page needs, such as a font, was blocked by the security policy set in extension.ts.
  document.addEventListener('securitypolicyviolation', (event) =>
    post({ type: 'error', message: `Blocked by the security policy (${event.violatedDirective}): ${event.blockedURI}` }),
  )

  /** Says what's shown, once it's drawn. Fonts only start loading when the text is laid out, after a frame. */
  async function reportShown(text: string) {
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    await document.fonts.ready
    for (const font of document.fonts) {
      if (font.status === 'error') post({ type: 'error', message: `Couldn't load the font ${font.family} (${font.style}, ${font.weight})` })
    }
    post({ type: 'shown', text })
  }

  return {
    // Editing comes in step E1.
    editable: false,
    start(page) {
      let file: PageFile | undefined
      window.addEventListener('message', (event: MessageEvent<ToPage>) => {
        const message = event.data
        if (message.type !== 'text') return
        if (!file) {
          file = { name: message.name, text: message.text }
          page.show(file)
        } else {
          file.text = message.text
          page.beforeReload(file, message.text)
          page.setText(file, message.text)
        }
        void reportShown(page.textOf(file))
      })
      post({ type: 'ready' })
    },
    edited() {},
  }
}
