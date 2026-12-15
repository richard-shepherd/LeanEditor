/** Local server: serves the page, and the Lean file named on the command line. */
import { readFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { basename, resolve } from 'node:path'
import { createServer as createViteServer } from 'vite'
import type { FileUpdate } from '../src/ui/fileUpdate.ts'
import { watchFile } from './watchFile.ts'

const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT ?? 5173)

const path = process.argv[2] ? resolve(process.argv[2]) : null
if (path) {
  try {
    await readFile(path)
  } catch (e) {
    console.error(`Can't open the file: ${(e as Error).message}`)
    process.exit(1)
  }
}

/** Streams the file to the page as server-sent events: its text now, and again after each change. */
function streamFile(res: ServerResponse) {
  if (!path) {
    // Tells the browser not to try again.
    res.writeHead(204).end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
  const send = (update: FileUpdate) => res.write(`data: ${JSON.stringify(update)}\n\n`)
  const name = basename(path)
  const stop = watchFile(
    path,
    (text) => send({ name, text }),
    (error) => send({ name, error }),
  )
  res.on('close', stop)
}

const server = createServer((req, res) => {
  if (req.url === '/api/file') streamFile(res)
  else vite.middlewares(req, res)
})
// Sharing the HTTP server lets Vite's hot-reload socket use the same port.
const vite = await createViteServer({
  root: resolve(import.meta.dirname, '..'),
  server: { middlewareMode: true, hmr: { server } },
})

server.on('error', (e) => {
  console.error(`Can't start the server: ${e.message}`)
  process.exit(1)
})
server.listen(PORT, HOST, () => {
  console.log(`LeanEditor is running at http://${HOST}:${PORT}/`)
  console.log(path ? `File: ${path}` : 'No file given, so only the test fixtures are shown.')
})
