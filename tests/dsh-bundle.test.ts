import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import vm from 'node:vm'
import * as React from 'react'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const bundleDir = resolve(root, 'apps/dsh/bundle')
const pkg = JSON.parse(readFileSync(resolve(bundleDir, 'package.json'), 'utf8'))

test('bundle manifest, patch, metadata, detail image and icon meet the installable contract', async () => {
  assert.equal(pkg.name, 'dsh-gitbrain-capture')
  assert.equal(pkg.version, '0.1.0')
  assert.equal(pkg.private, true)
  assert.equal(pkg.type, 'module')
  assert.deepEqual(pkg.engines, {dsh: '0.3.0-rc.4'})
  assert.deepEqual(pkg.dsh.bundle, {patch: './cordis.patch.yml'})
  assert.deepEqual(pkg.dsh.client, {
    platform: 'web',
    immediately: true,
    inject: ['@deepseek-ai/dsh-client-ui-conversation', '@deepseek-ai/dsh-client-ui-chat'],
  })
  assert.equal(pkg.dependencies, undefined)
  assert.equal(pkg.devDependencies, undefined)
  assert.equal(existsSync(resolve(root, 'apps/dsh/package.json')), false)
  assert.equal(existsSync(resolve(bundleDir, 'node_modules')), false)
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.exports['./client'], './client.js')
  assert.equal(pkg.exports['./cordis.patch.yml'], './cordis.patch.yml')
  assert.equal(pkg.exports['./locale/*.json'], './locale/*.json')
  assert.equal(pkg.exports['./icon'], './icon.svg')
  for (const entry of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'docs', 'icon.svg', 'README.md']) {
    assert.ok(pkg.files.includes(entry), `files must cover ${entry}`)
  }
  for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'build.mjs']) {
    assert.ok(statSync(resolve(bundleDir, file)).size > 0, `${file} exists and is non-empty`)
  }
  for (const name of readdirSync(resolve(bundleDir, 'locale'))) {
    assert.match(name, /\.json$/)
    JSON.parse(readFileSync(resolve(bundleDir, 'locale', name), 'utf8'))
  }

  const patch = readFileSync(resolve(bundleDir, 'cordis.patch.yml'), 'utf8').trim().split(/\r?\n/)
  assert.deepEqual(patch, ['- insert:', '    - id: gitbrain-capture', '      name: dsh-gitbrain-capture'])

  const host = await import(pathToFileURL(resolve(bundleDir, 'index.js')).href)
  assert.deepEqual(Object.keys(host), ['apply'])
  assert.equal(typeof host.apply, 'function')
  assert.equal(host.apply(), undefined)

  for (const lang of ['en', 'zh']) {
    const locale = JSON.parse(readFileSync(resolve(bundleDir, 'locale', `${lang}.json`), 'utf8'))
    assert.equal(typeof locale.meta.title, 'string')
    assert.ok(locale.meta.title.length > 2 && locale.meta.title.length < 80)
    assert.equal(typeof locale.meta.description, 'string')
    assert.ok(locale.meta.description.length > 80)
    assert.match(locale.meta.description, /GitBrain/)
    assert.match(locale.meta.description, /model|模型/)
    assert.match(locale.meta.description, /local storage|本地存储/)
    assert.match(locale.meta.detail, /^docs\/DETAIL(?:\.[a-z]+)?\.md$/)
    const detailPath = resolve(bundleDir, locale.meta.detail)
    assert.ok(existsSync(detailPath))
    const detail = readFileSync(detailPath, 'utf8').trim().split(/\r?\n/)
    assert.equal(detail.length, 1)
    assert.match(detail[0]!, /^!\[[^\]]+\]\(preview\.svg\)$/)
  }
  const preview = readFileSync(resolve(bundleDir, 'docs/preview.svg'), 'utf8')
  assert.match(preview, /<svg[^>]*width="640"[^>]*height="300"[^>]*viewBox="0 0 640 300"/)
  for (const forbidden of [/<script\b/i, /<style\b/i, /<text\b/i, /<image\b/i, /<foreignObject\b/i, /\bon[a-z]+\s*=/i]) {
    assert.equal(forbidden.test(preview), false, `preview must not contain ${forbidden}`)
  }
  assert.ok(Buffer.byteLength(preview) < 1024 * 1024)

  const icon = readFileSync(resolve(bundleDir, 'icon.svg'), 'utf8')
  assert.ok(Buffer.byteLength(icon) <= 256 * 1024)
  assert.match(icon, /<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
  assert.match(icon, /<\/svg>\s*$/)
  for (const forbidden of [/<script\b/i, /<style\b/i, /<text\b/i, /<image\b/i, /<foreignObject\b/i, /\bon[a-z]+\s*=/i]) {
    assert.equal(forbidden.test(icon), false, `icon must not contain ${forbidden}`)
  }
})

test('client.js registers one factory, requires only react, has no host/storage imports, and disposes slots cleanly', () => {
  const source = readFileSync(resolve(bundleDir, 'client.js'), 'utf8')
  assert.equal((source.match(/__ModuleLoader__\.load\s*\(/g) ?? []).length, 1)
  const loaded: Array<{id: string; factory(require: (name: string) => unknown): unknown}> = []
  vm.runInNewContext(source, {window: {__ModuleLoader__: {load(definition: typeof loaded[number]) {
    loaded.push(definition)
  }}}}, {filename: 'apps/dsh/bundle/client.js'})
  assert.equal(loaded.length, 1)
  const definition = loaded[0]!
  assert.equal(definition.id, pkg.name)
  assert.equal(typeof definition.factory, 'function')
  const required: string[] = []
  const plugin = definition.factory((name: string) => {
    required.push(name)
    if (name === 'react') return React
    throw new Error(`unexpected host runtime require: ${name}`)
  }) as {inject: string[]; apply(ctx: unknown): void}
  assert.deepEqual(required, ['react'])
  assert.equal(plugin.inject.length, 1)
  assert.equal(plugin.inject[0], 'slots')
  assert.equal(typeof plugin.apply, 'function')

  const runtimeRequires = [...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map(match => match[1])
  assert.deepEqual(runtimeRequires, ['react'])
  for (const absent of [
    'react/jsx-runtime', 'react-dom', '@deepseek-ai/', '@gitbrain/', 'localStorage',
    'sessionStorage', 'indexedDB', 'XMLHttpRequest', 'WebSocket', 'console.',
  ]) {
    assert.equal(source.includes(absent), false, `client.js must not contain ${absent}`)
  }

  for (let cycle = 0; cycle < 2; cycle++) {
    const registrations = new Map<string, {options: Record<string, unknown>; component: unknown}>()
    const disposed: string[] = []
    const effects: Array<() => void> = []
    const ctx = {
      slots: {
        inject(_key: string, callback: () => () => void) {
          const dispose = callback()
          return () => { dispose() }
        },
        register(options: {name: string; id: string}, component: unknown) {
          assert.equal(registrations.has(options.id), false)
          registrations.set(options.id, {options, component})
          let done = false
          return () => {
            if (done) return
            done = true
            disposed.push(options.id)
            registrations.delete(options.id)
          }
        },
      },
      effect(callback: () => () => void) {
        effects.push(callback())
        return () => { for (const dispose of effects) dispose() }
      },
    }
    plugin.apply(ctx)
    assert.equal(registrations.size, 2)
    const selection = registrations.get('gitbrain.capture.selection')
    const overlay = registrations.get('gitbrain.capture.overlay')
    assert.ok(selection && overlay)
    assert.equal(selection.options.name, 'conversation.chat.selection-actions')
    assert.equal(selection.options.order, 100)
    assert.equal(selection.options.label, '摘到 GitBrain')
    assert.equal(typeof selection.component, 'function')
    assert.equal(overlay.options.name, 'shell.overlay')
    assert.equal(overlay.options.order, 100)
    assert.equal(typeof overlay.component, 'function')
    assert.equal(effects.length, 1)
    effects[0]!()
    assert.equal(registrations.size, 0)
    assert.deepEqual(disposed.sort(), ['gitbrain.capture.overlay', 'gitbrain.capture.selection'])
  }
})

test('client.js matches a fresh build byte-for-byte', () => {
  const before = readFileSync(resolve(bundleDir, 'client.js'))
  const result = spawnSync(process.execPath, [resolve(bundleDir, 'build.mjs'), '--check'], {
    cwd: root, encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  assert.match(result.stdout, /client\.js reproducible: \d+ bytes sha256=[0-9a-f]{64}/)
  const after = readFileSync(resolve(bundleDir, 'client.js'))
  assert.deepEqual(after, before)
})
