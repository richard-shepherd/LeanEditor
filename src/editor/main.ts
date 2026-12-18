/** The playground page: the editor, hosted by our own server. */
import { startPage } from './page.ts'
import { playgroundHost } from './playgroundHost.ts'

startPage(playgroundHost())
