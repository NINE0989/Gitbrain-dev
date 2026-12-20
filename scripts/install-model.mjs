import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const root = new URL('../apps/web/public/models/bge-zh-75c43b0/', import.meta.url)
const revision = '75c43b069aac4d136ba6bc1122f995fedcfd2781'
const files = {
  'tokenizer.json': '48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26',
  'tokenizer_config.json': 'e6f3b96db926a37d4039995fbf5ad17de158dfb8f6343d607e4dbaad18d75f5a',
  'onnx/model_int8.onnx': 'b9837c19ce154ff0726d398ee77abbc03a7faf0476c6f93016c84e531be7ebb5'
}

await mkdir(root, { recursive: true })
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
for (const [path, expected] of Object.entries(files)) {
  const file = path.split('/').at(-1)
  const dest = new URL(file, root)
  if (digest(await readFile(dest).catch(() => '')) === expected) continue
  const local = process.argv[2]
  const bytes = local ? await readFile(local + '/' + file)
    : await fetch('https://huggingface.co/Xenova/bge-small-zh-v1.5/resolve/' + revision + '/' + path,
      { signal: AbortSignal.timeout(180000) }).then(async response => {
      if (!response.ok) throw Error(file + ': HTTP ' + response.status)
      return Buffer.from(await response.arrayBuffer())
    })
  if (digest(bytes) !== expected) throw Error(file + ' 校验失败')
  await writeFile(dest, bytes)
}
console.log('已校验本地 BGE 中文模型，重新构建后预览版生效。')
