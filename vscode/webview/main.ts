/** The page in VS Code: the editor, hosted by our extension. */
import { startPage } from '../../src/editor/page.ts'
import { vscodeHost } from './vscodeHost.ts'

startPage(vscodeHost())
