import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { brotliCompressSync, gzipSync, constants } from 'node:zlib'

const types = new Set(['.js','.css','.glb','.json','.html','.bin','.txt'])
async function compressDirectory(dir) {
  for (const entry of await readdir(dir,{withFileTypes:true})) {
    const path = join(dir,entry.name)
    if (entry.isDirectory()) { await compressDirectory(path); continue }
    if (!types.has(extname(path))) continue
    const input = await readFile(path)
    if (input.length < 1024) continue
    const br = brotliCompressSync(input,{params:{[constants.BROTLI_PARAM_QUALITY]:5}})
    const gzip = gzipSync(input,{level:6})
    if (br.length < input.length*.95) await writeFile(path+'.br',br)
    if (gzip.length < input.length*.95) await writeFile(path+'.gz',gzip)
  }
}
await compressDirectory('dist')
