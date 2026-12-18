/**
 * `npm run test:lean`: runs `leanSuite.ts` in a real VS Code with real Lean, which the other tests
 * leave out. It needs elan with a Lean toolchain, and VS Code's Lean 4 extension installed in the
 * user's VS Code: a copy of that extension is used, in a temporary folder with a small Lean project
 * of its own (no Mathlib), so nothing of the user's is changed.
 */
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runTests } from '@vscode/test-electron'

const extension = resolve(import.meta.dirname, '..')

/** The newest Lean extension in the user's VS Code. */
const userExtensions = join(homedir(), '.vscode', 'extensions')
const leanExtension = (await readdir(userExtensions).catch(() => []))
  .filter((name) => name.startsWith('leanprover.lean4-'))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  .at(-1)
if (!leanExtension) {
  console.error(`VS Code's Lean 4 extension isn't installed in ${userExtensions}, so the Lean tests can't run.`)
  process.exit(1)
}

/** A toolchain elan already has, so nothing is downloaded. */
let toolchain: string | undefined
try {
  toolchain = execFileSync('elan', ['toolchain', 'list'], { encoding: 'utf8' })
    .split('\n')
    .map((line) => line.replace(/\s*\(.*\)\s*$/, '').trim())
    .filter((line) => line.startsWith('leanprover/lean4:'))
    .at(-1)
} catch {}
if (!toolchain) {
  console.error("elan has no Lean toolchain installed (or isn't installed), so the Lean tests can't run.")
  process.exit(1)
}

const port = await new Promise<number>((resolve) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number }
    server.close(() => resolve(port))
  })
})

const temp = await mkdtemp(join(tmpdir(), 'lean-mn-lean-test-'))
const workspace = join(temp, 'workspace')
const extensions = join(temp, 'extensions')
try {
  await mkdir(workspace)
  await writeFile(join(workspace, 'lean-toolchain'), `${toolchain}\n`)
  await writeFile(
    join(workspace, 'Test.lean'),
    `example (a b : Nat) (h : a = b) : b = a := by
  subst h
  rfl
`,
  )
  await cp(join(userExtensions, leanExtension), join(extensions, leanExtension), { recursive: true })
  console.log(`With ${leanExtension} and ${toolchain}`)
  await runTests({
    version: '1.148.0',
    cachePath: resolve(extension, '../.vscode-test'),
    extensionDevelopmentPath: extension,
    extensionTestsPath: resolve(extension, 'dist/test/leanSuite.cjs'),
    extensionTestsEnv: { LEAN_MN_DEBUG_PORT: String(port) },
    launchArgs: [
      workspace,
      `--remote-debugging-port=${port}`,
      '--extensions-dir',
      extensions,
      '--user-data-dir',
      join(temp, 'user-data'),
      '--skip-welcome',
      '--skip-release-notes',
    ],
  })
} catch (e) {
  console.error(`The Lean tests failed: ${(e as Error).message ?? e}`)
  process.exitCode = 1
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}
