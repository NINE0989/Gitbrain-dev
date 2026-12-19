import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  format: 'cjs',
  bundle: true,
  target: 'es2022',
  external: ['obsidian']
})
await copyFile('manifest.json', 'dist/manifest.json')
