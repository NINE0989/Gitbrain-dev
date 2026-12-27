import { copyFile, cp, mkdir, readdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const dest = resolve(process.argv[2] || join(here, 'dist', 'GitBrain 体验库'))
// Never overwrite a vault already used for exploration.
await mkdir(dest)
for (const name of await readdir(join(here, 'demo'))) {
  if (name.startsWith('.')) continue
  await cp(join(here, 'demo', name), join(dest, name === 'config' ? '.obsidian' : name), {
    recursive: true,
    filter: (path) => !path.endsWith('.DS_Store')
  })
}
const plugin = join(dest, '.obsidian/plugins/gitbrain')
await mkdir(plugin, { recursive: true })
for (const file of ['main.js', 'manifest.json', 'styles.css'])
  await copyFile(join(here, 'dist', file), join(plugin, file))
console.log(dest)
