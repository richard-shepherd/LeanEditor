/**
 * `npm run test:vscode`: runs `suite.ts` in a real VS Code, with no other extensions, on a copy of a
 * fixture in a temporary folder. The first run downloads that copy of VS Code into `.vscode-test/`.
 */
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runTests } from '@vscode/test-electron'

const extension = resolve(import.meta.dirname, '..')
const fixture = resolve(extension, '../test/fixtures/Mechanics of Proof 2.2.lean')

/** A port that's free now, for Chromium's debugging protocol, through which the tests press keys in the page. */
const port = await new Promise<number>((resolve) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address() as { port: number }
    server.close(() => resolve(port))
  })
})

const temp = await mkdtemp(join(tmpdir(), 'lean-mn-test-'))
const workspace = join(temp, 'workspace')
try {
  await mkdir(workspace)
  await copyFile(fixture, join(workspace, 'Test.lean'))
  await runTests({
    // The user's VS Code version when this was written. Raise it from time to time.
    version: '1.148.0',
    cachePath: resolve(extension, '../.vscode-test'),
    extensionDevelopmentPath: extension,
    extensionTestsPath: resolve(extension, 'dist/test/suite.cjs'),
    // LEAN_MN_ONLY, if set, runs only the tests whose names contain it (and the first, which opens the editor).
    extensionTestsEnv: { LEAN_MN_DEBUG_PORT: String(port), LEAN_MN_ONLY: process.env.LEAN_MN_ONLY ?? '' },
    launchArgs: [workspace, `--remote-debugging-port=${port}`, '--disable-extensions', '--user-data-dir', join(temp, 'user-data'), '--skip-welcome', '--skip-release-notes'],
  })
} catch (e) {
  console.error(`The VS Code tests failed: ${(e as Error).message ?? e}`)
  process.exitCode = 1
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

