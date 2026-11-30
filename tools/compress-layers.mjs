import { readFile, writeFile, rename } from 'node:fs/promises'
import { MeshoptEncoder } from 'meshoptimizer'
import { pack, unpack } from './glb.mjs'

// The two shared layers have one tightly packed accessor per buffer view.
// Preserve the editable building GLBs and their original vertex data.
await MeshoptEncoder.ready
for (const name of ['ground', 'trees']) {
  const file = new URL('../public/campus/' + name + '.glb', import.meta.url)
  const input = await readFile(file)
  const [asset, bin] = unpack(input)
  const ext = 'EXT_meshopt_compression'
  if (asset.extensionsRequired?.includes(ext)) continue
  const chunks = []
  let cursor = 0
  const indices = new Set(asset.meshes.flatMap(m => m.primitives.map(p => p.indices)))
  const attributes = new Map(asset.accessors.map((a, i) => [a.bufferView, { a, i }]))
  if (asset.accessors.length !== asset.bufferViews.length || attributes.size !== asset.bufferViews.length)
    throw Error(name + ' 的数据布局已改变，需按新布局导出')
  for (const [index, view] of asset.bufferViews.entries()) {
    const { a, i } = attributes.get(index)
    const stride = view.byteLength / a.count
    const mode = indices.has(i) ? 'TRIANGLES' : 'ATTRIBUTES'
    const raw = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)
    const encoded = MeshoptEncoder.encodeGltfBuffer(raw, a.count, stride, mode)
    const pad = (4 - cursor % 4) % 4
    chunks.push(Buffer.alloc(pad), encoded); cursor += pad
    view.buffer = 1
    view.extensions = { [ext]: { buffer: 0, byteOffset: cursor, byteLength: encoded.length,
      byteStride: stride, count: a.count, mode } }
    cursor += encoded.length
  }
  const originalSize = asset.buffers[0].byteLength
  asset.buffers = [{ byteLength: cursor }, { byteLength: originalSize, extensions: { [ext]: { fallback: true } } }]
  asset.extensionsUsed = [...new Set([...(asset.extensionsUsed ?? []), ext])]
  asset.extensionsRequired = [...new Set([...(asset.extensionsRequired ?? []), ext])]
  const packed = pack(asset, Buffer.concat(chunks))
  const temp = new URL(name + '.' + process.pid + '.tmp', file)
  await writeFile(temp, packed); await rename(temp, file)
  console.log(name + ': ' + input.length + ' → ' + packed.length + ' bytes')
}
