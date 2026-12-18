/**
 * `npm run test:vscode`: runs `suite.ts` in a real VS Code, with no other extensions, on a copy of a
 * fixture in a temporary folder. The first run downloads that copy of VS Code into `.vscode-test/`.
 */
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { runTests } from '@vscode/test-electron'

const extension = resolve(import.meta.dirname, '..')
const fixture = resolve(extension, '../test/fixtures/Mechanics of Proof 2.2.lean')

const temp = await mkdtemp(join(tmpdir(), 'lean-editor-test-'))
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
    launchArgs: [workspace, '--disable-extensions', '--user-data-dir', join(temp, 'user-data'), '--skip-welcome', '--skip-release-notes'],
  })
} catch (e) {
  console.error(`The VS Code tests failed: ${(e as Error).message ?? e}`)
  process.exitCode = 1
} finally {
  await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}

