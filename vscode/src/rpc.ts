/**
 * Calls between our extension and the infoview's page, in both directions, over webview messages. The
 * same as the Lean extension's own (`Rpc` in vscode-lean4), so the infoview behaves as it does there.
 *
 * Calls wait until both sides are ready: each side, once it has registered its methods, says
 * `initialize` every 50 ms until the other side answers `initialized`.
 */

type Methods = Record<string, (...args: any[]) => unknown>

type Message =
  | { kind: 'initialize' | 'initialized' }
  | { kind?: undefined; seqNum: number; name: string; args: unknown[] }
  | { kind?: undefined; seqNum: number; name?: undefined; result?: unknown; exception?: unknown }

export class Rpc {
  private readonly send: (message: Message) => void
  private methods: Methods = {}
  private seqNum = 0
  private readonly pending = new Map<number, { resolve(value: unknown): void; reject(reason: unknown): void }>()
  private isRegistered = false
  private resolveReady!: () => void
  private readonly ready = new Promise<void>((resolve) => (this.resolveReady = resolve))
  private announcing: ReturnType<typeof setInterval> | undefined

  constructor(send: (message: any) => void) {
    this.send = send
  }

  /** The methods the other side can call. Then says it's ready, until the other side is too. */
  register(methods: Methods) {
    if (this.isRegistered) throw new Error('The RPC methods are already registered')
    this.methods = { ...methods }
    this.isRegistered = true
    this.announcing = setInterval(() => this.send({ kind: 'initialize' }), 50)
    this.send({ kind: 'initialize' })
  }

  received(message: Message) {
    if (message.kind === 'initialize') return this.send({ kind: 'initialized' })
    if (message.kind === 'initialized') {
      if (this.isRegistered) {
        clearInterval(this.announcing)
        this.resolveReady()
      }
      return
    }
    if (message.kind !== undefined || message.seqNum === undefined) return
    if (message.name === undefined) {
      const pending = this.pending.get(message.seqNum)
      this.pending.delete(message.seqNum)
      if ('exception' in message && message.exception !== undefined) pending?.reject(message.exception)
      else pending?.resolve(message.result)
      return
    }
    const { seqNum, name, args } = message
    void this.ready.then(async () => {
      try {
        const method = this.methods[name]
        if (!method) throw new Error(`Unknown RPC method ${name}`)
        this.send({ seqNum, result: await method(...args) })
      } catch (e) {
        this.send({ seqNum, exception: serialisable(e) })
      }
    })
  }

  async invoke(name: string, args: unknown[]): Promise<unknown> {
    await this.ready
    const seqNum = ++this.seqNum
    return new Promise((resolve, reject) => {
      this.pending.set(seqNum, { resolve, reject })
      this.send({ seqNum, name, args })
    })
  }

  /** The other side's methods, as an object of functions. */
  api<T>(): T {
    return new Proxy({}, { get: (_, name) => (...args: unknown[]) => this.invoke(String(name), args) }) as T
  }

  dispose() {
    clearInterval(this.announcing)
  }
}

/** An error as plain data, keeping its fields, such as the `code` of Lean's errors, which the infoview reads. */
function serialisable(e: unknown): unknown {
  if (e === undefined) return 'error'
  if (typeof e !== 'object' || e === null || Array.isArray(e)) return e
  const plain: Record<string, unknown> = {}
  for (const name of Object.getOwnPropertyNames(e)) plain[name] = (e as Record<string, unknown>)[name]
  return plain
}
