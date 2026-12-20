import { Tokenizer } from '@huggingface/tokenizers'
import * as ort from 'onnxruntime-web/wasm'

export async function encoder(weights: Uint8Array, vocab: object, config: object) {
  ort.env.wasm.numThreads = 1
  const tokenizer = new Tokenizer(vocab, config)
  const model = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] })
  return async (text: string, query: boolean) => {
    const input = (query ? '为这个句子生成表示以用于检索相关文章：' : '') + text
    const { ids } = tokenizer.encode(input, { add_special_tokens: true })
    if (ids.length > 512) ids.splice(511, ids.length - 512)
    const tensor = (numbers: number[]) => new ort.Tensor('int64', BigInt64Array.from(numbers.map(BigInt)), [1, ids.length])
    const output = await model.run({
      input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)), token_type_ids: tensor(ids.map(() => 0))
    })
    // BGE uses the final-layer CLS token followed by L2 normalisation.
    const cls = (output.last_hidden_state!.data as Float32Array).slice(0, 512)
    const norm = Math.hypot(...cls)
    if (!norm || cls.length !== 512) throw Error('模型输出异常')
    return cls.map(x => x / norm)
  }
}
