import type { IncomingMessage, ServerResponse } from 'node:http'
import type { SaveRequest, SaveResult } from '../src/ui/fileUpdate.ts'
import type { OpenFile } from './openFile.ts'

const MAX_BYTES = 20_000_000

/** Handles `/api/file`: GET streams the file's updates as server-sent events, and POST saves new text. */
export async function handleFile(req: IncomingMessage, res: ServerResponse, file: OpenFile | null) {
  if (!isFromOwnPage(req)) return void res.writeHead(403).end()
  if (!file) {
    // Tells the browser not to try again.
    return void res.writeHead(204).end()
  }
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    res.on('close', file.subscribe((update) => res.write(`data: ${JSON.stringify(update)}\n\n`)))
    return
  }
  if (req.method !== 'POST') return void res.writeHead(405).end()
  const request = await readRequest(req)
  if (!request) return void res.writeHead(400).end()
  const result: SaveResult = await file.save(request)
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result))
}

/**
 * Any website open in the browser can send requests to this server. Without this check, one could
 * change the Lean file, and Lean runs code from the files it checks.
 */
function isFromOwnPage({ headers, method, socket }: IncomingMessage): boolean {
  const { host, origin } = headers
  if (host !== `127.0.0.1:${socket.localPort}` && host !== `localhost:${socket.localPort}`) return false
  return origin === `http://${host}` || (method === 'GET' && origin === undefined)
}

async function readRequest(req: IncomingMessage): Promise<SaveRequest | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > MAX_BYTES) return null
    chunks.push(chunk)
  }
  try {
    const { version, text } = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Partial<SaveRequest>
    return typeof version === 'number' && typeof text === 'string' ? { version, text } : null
  } catch {
    return null
  }
}
