// The dsh build deliberately uses runtime.harness() without a vector model.
// Do not ship Web's ONNX worker or attempt downloads from the host's origin.
export function localBge(){return {close(){}}}
export function cached(){throw Error('dsh 插件仅启用关键词检索。')}
export async function clearVectors(){/* This build never creates a vector store. */}
