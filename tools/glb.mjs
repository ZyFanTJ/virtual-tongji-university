export function unpack(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'glTF') throw Error('需要二进制 glTF 2.0 文件')
  const end = 20 + buffer.readUInt32LE(12)
  return [JSON.parse(buffer.toString('utf8', 20, end)), buffer.subarray(end + 8)]
}
export function pack(json, bin) {
  const encoded = Buffer.from(JSON.stringify(json))
  const jsonSize = Math.ceil(encoded.length / 4) * 4
  const binSize = Math.ceil(bin.length / 4) * 4
  const out = Buffer.alloc(28 + jsonSize + binSize)
  out.write('glTF'); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8)
  out.writeUInt32LE(jsonSize, 12); out.write('JSON', 16)
  out.fill(32, 20, 20 + jsonSize); encoded.copy(out, 20)
  out.writeUInt32LE(binSize, 20 + jsonSize); out.write('BIN\0', 24 + jsonSize)
  bin.copy(out, 28 + jsonSize)
  return out
}
