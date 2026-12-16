// Protect Quest Edition settings, shortcuts and updates from other editions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FROZEN_EXE, identityProblems } from '../scripts/community/check-release-identity.mts'

// Read as text, the way enginePackaging.test.mts reads this file: no YAML parser is a direct
// dependency of this repo.
const builderLines = readFileSync('electron-builder.yml', 'utf8').split(/\r?\n/)

/** The lines of one top-level block, comments and blanks dropped, indentation off. */
function block(key: string): string[] {
  const start = builderLines.indexOf(`${key}:`)
  assert.notEqual(start, -1, `electron-builder.yml has no top-level ${key}`)
  const end = builderLines.findIndex((line, i) => i > start && /^\S/.test(line) && !line.startsWith('#'))
  return builderLines
    .slice(start + 1, end === -1 ? undefined : end)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
}

/** The value of a `key: value` line among `lines`, or undefined. */
function value(lines: readonly string[], key: string): string | undefined {
  const prefix = `${key}: `
  return lines.find((line) => line.startsWith(prefix))?.slice(prefix.length)
}

const builder = {
  appId: value(builderLines, 'appId'),
  productName: value(builderLines, 'productName'),
  executableName: value(builderLines, 'executableName'),
  publish: block('publish'),
  nsis: {
    guid: value(block('nsis'), 'guid'),
    oneClick: value(block('nsis'), 'oneClick'),
    perMachine: value(block('nsis'), 'perMachine'),
    shortcutName: value(block('nsis'), 'shortcutName'),
    artifactName: value(block('nsis'), 'artifactName')
  }
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string; productName?: string }
const channelTs = readFileSync('src/main/channel.ts', 'utf8')
const installer = readFileSync('build/installer.nsh', 'utf8')

test('the ids existing installs depend on have not moved', () => {
  assert.equal(builder.appId, 'com.cadetmedia.eqcompanion.quest')
  assert.equal(builder.executableName, 'EQ Companion Quest Edition')
  assert.equal(`${String(builder.executableName)}.exe`, FROZEN_EXE)
  assert.equal(builder.nsis.guid, undefined, 'a set guid replaces the one made from appId')
  assert.deepEqual(builder.publish, [
    '- provider: generic',
    'url: https://github.com/cadetmedia/everquest-companion-AI/releases/download/quest-stable/',
    'channel: quest'
  ])
  assert.equal(pkg.name, 'eq-companion-quest')
  assert.equal(pkg.productName, undefined, 'a productName here would change app.getName()')
  assert.match(channelTs, /^const PROD_DIR_NAME = 'eq-companion-quest'/m)
})

test('the one-click per-user shape that puts the install folder under the package name', () => {
  assert.equal(builder.nsis.oneClick, 'true')
  assert.equal(builder.nsis.perMachine, 'false')
})

test('players see the Quest Edition name', () => {
  assert.equal(builder.productName, 'EQ Companion Quest Edition')
  assert.equal(builder.nsis.shortcutName, 'EQ Companion Quest Edition')
  assert.equal(builder.nsis.artifactName, 'EQ-Companion-Quest-Setup-${version}.${ext}')
  assert.match(installer, /reinstall \$\{PRODUCT_NAME\}\./)
})

test("the installer's literal folders still match the package and the settings folder", () => {
  assert.doesNotMatch(installer, /eqLeaveSharedFolder|everquest-companion-test|EQ Legends Companion TEST/)
  assert.ok(installer.includes('RMDir /r "$APPDATA\\eq-companion-quest"'))
})

// ---- the release script's guard ----------------------------------------------------------------

const VERSION = '0.1.55'
const EXE = `EQ-Companion-Quest-Setup-${VERSION}.exe`
const GOOD_UPDATE_CONFIG = [
  'provider: generic',
  'url: https://github.com/cadetmedia/everquest-companion-AI/releases/download/quest-stable/',
  'channel: quest',
  'updaterCacheDirName: eq-companion-quest-updater',
  ''
].join('\n')
const GOOD_TEST_YML = [
  `version: ${VERSION}`,
  'files:',
  `  - url: ${EXE}`,
  '    sha512: abc',
  '    size: 1',
  `path: ${EXE}`,
  'sha512: abc',
  "releaseDate: '2026-11-23T00:00:00.000Z'",
  ''
].join('\n')

/** A build folder as electron-builder leaves it; `change` then breaks one thing. */
function withBuild(change: (dir: string) => void, check: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-release-identity-'))
  try {
    mkdirSync(join(dir, 'win-unpacked', 'resources'), { recursive: true })
    writeFileSync(join(dir, 'win-unpacked', FROZEN_EXE), '')
    writeFileSync(join(dir, 'win-unpacked', 'resources', 'app-update.yml'), GOOD_UPDATE_CONFIG)
    writeFileSync(join(dir, 'quest.yml'), GOOD_TEST_YML)
    change(dir)
    check(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const updateConfig = (dir: string): string => join(dir, 'win-unpacked', 'resources', 'app-update.yml')
const problemsIn = (dir: string, exe = EXE): string[] =>
  identityProblems({ dir, version: VERSION, exe, requireUnpacked: true })

test('the guard passes a build with its identity intact', () => {
  withBuild(
    () => undefined,
    (dir) => assert.deepEqual(problemsIn(dir), [])
  )
})

test('the guard reads a CRLF update file the same way', () => {
  withBuild(
    (dir) => writeFileSync(updateConfig(dir), GOOD_UPDATE_CONFIG.replace(/\n/g, '\r\n')),
    (dir) => assert.deepEqual(problemsIn(dir), [])
  )
})

const BROKEN: readonly (readonly [string, (dir: string) => void, RegExp])[] = [
  ['the channel moved', (d) => writeFileSync(updateConfig(d), GOOD_UPDATE_CONFIG.replace('channel: quest', 'channel: latest')), /channel is latest/],
  ['the channel is gone', (d) => writeFileSync(updateConfig(d), GOOD_UPDATE_CONFIG.replace('channel: quest\n', '')), /channel is undefined/],
  ['the feed moved', (d) => writeFileSync(updateConfig(d), GOOD_UPDATE_CONFIG.replace('cadetmedia', 'jmoyers')), /url is/],
  ['the provider moved', (d) => writeFileSync(updateConfig(d), GOOD_UPDATE_CONFIG.replace('generic', 'github')), /provider is github/],
  ['the updater cache moved', (d) => writeFileSync(updateConfig(d), GOOD_UPDATE_CONFIG.replace('-quest-updater', '-ce-updater')), /updaterCacheDirName/],
  ['a publisher name appeared', (d) => writeFileSync(updateConfig(d), `${GOOD_UPDATE_CONFIG}publisherName: someone\n`), /publisherName/],
  ['app-update.yml is missing', (d) => rmSync(updateConfig(d)), /app-update\.yml/],
  ['the exe was renamed', (d) => rmSync(join(d, 'win-unpacked', FROZEN_EXE)), /executableName changed/],
  ['win-unpacked is missing', (d) => rmSync(join(d, 'win-unpacked'), { recursive: true }), /cannot be published/],
  ['quest.yml is missing', (d) => rmSync(join(d, 'quest.yml')), /did not write its update file/],
  ['quest.yml names another version', (d) => writeFileSync(join(d, 'quest.yml'), GOOD_TEST_YML.replace(`version: ${VERSION}`, 'version: 0.1.54')), /names version 0\.1\.54/],
  ['quest.yml path names another installer', (d) => writeFileSync(join(d, 'quest.yml'), GOOD_TEST_YML.replace(`path: ${EXE}`, 'path: other.exe')), /has path other\.exe/],
  ['quest.yml files[0] names another installer', (d) => writeFileSync(join(d, 'quest.yml'), GOOD_TEST_YML.replace(`- url: ${EXE}`, '- url: other.exe')), /files\[0\]\.url other\.exe/]
]

for (const [name, change, expected] of BROKEN) {
  test(`the guard stops a build when ${name}`, () => {
    withBuild(change, (dir) => {
      const problems = problemsIn(dir)
      assert.ok(problems.some((p) => expected.test(p)), problems.join(' | ') || 'no problem reported')
    })
  })
}

test('the guard stops an installer name with a space', () => {
  const spaced = `everquest companion-ce-Setup-${VERSION}.exe`
  withBuild(
    (dir) => writeFileSync(join(dir, 'quest.yml'), GOOD_TEST_YML.replaceAll(EXE, spaced)),
    (dir) => assert.ok(problemsIn(dir, spaced).some((p) => /has a space/.test(p)))
  )
})

test('a dry run may lack win-unpacked; a publish may not', () => {
  withBuild(
    (dir) => rmSync(join(dir, 'win-unpacked'), { recursive: true }),
    (dir) => {
      assert.deepEqual(identityProblems({ dir, version: VERSION, exe: EXE, requireUnpacked: false }), [])
      assert.equal(identityProblems({ dir, version: VERSION, exe: EXE, requireUnpacked: true }).length, 1)
    }
  )
})
