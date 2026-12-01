import { createServer } from 'node:http'
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { campusChannels } from '../../tools/chat-server.mjs'

const dist = fileURLToPath(new URL('../../dist/', import.meta.url))
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.mid': 'audio/midi',
}
const files = new Map()
function indexDirectory(relative) {
  for (const entry of readdirSync(join(dist, relative), { withFileTypes: true })) {
    const key = relative + entry.name
    if (entry.isDirectory()) indexDirectory(key + '/')
    if (!entry.isFile() || /\.(br|gz)$/.test(entry.name)) continue
    const path = join(dist, key)
    const { size, mtimeMs } = statSync(path)
    const variants = {}
    for (const [encoding, suffix] of [['br','.br'],['gzip','.gz']]) {
      if (existsSync(path+suffix)) variants[encoding] = {path:path+suffix,size:statSync(path+suffix).size}
    }
    files.set('/' + key, { path, size, variants, etag: `W/"${size}-${mtimeMs}"` })
  }
}
indexDirectory('')
files.set('/', files.get('/index.html'))

function serveFile(req, res, path) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  }
  let key
  try { key = decodeURIComponent(path) } catch { return res.writeHead(400).end() }
  const file = files.get(key)
  if (!file) return res.writeHead(404).end()
  const accepted = new Map()
  for (const value of (req.headers['accept-encoding'] || '').toLowerCase().split(',')) {
    const [name, weight] = value.trim().split(/\s*;\s*q=/)
    accepted.set(name, weight === undefined ? 1 : Number(weight))
  }
  const quality = name => accepted.get(name) ?? accepted.get('*') ?? 0
  const encoding = !req.headers.range && Object.keys(file.variants)
    .filter(name => quality(name)>0).sort((a,b)=>quality(b)-quality(a))[0]
  const representation = encoding ? file.variants[encoding] : file
  const { size } = representation
  const etag = encoding ? file.etag.slice(0,-1)+'-'+encoding+'"' : file.etag
  const headers = {
    'Content-Type': contentTypes[extname(file.path)] || 'application/octet-stream',
    'Cache-Control': key.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Accept-Ranges': 'bytes', ETag: etag,
  }
  if (Object.keys(file.variants).length) headers.Vary = 'Accept-Encoding'
  if (encoding) headers['Content-Encoding'] = encoding
  if (req.headers['if-none-match'] === etag) return res.writeHead(304, headers).end()
  let start = 0, end = size - 1, status = 200
  const range = req.method === 'GET' && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  if (range && (range[1] || range[2]) && !req.headers['if-range']) {
    if (range[1]) {
      start = Number(range[1])
      if (range[2]) end = Math.min(end, Number(range[2]))
    } else {
      start = Math.max(0, size - Number(range[2]))
    }
    if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
    status = 206
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  res.writeHead(status, { ...headers, 'Content-Length': end - start + 1 })
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = createReadStream(representation.path, { start, end })
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

const routes = new Map()
const middlewares = { use(path, handler) { routes.set(path, handler) } }
campusChannels().configureServer({ middlewares })
const server = createServer((req, res) => {
  const query = req.url.indexOf('?')
  const path = query < 0 ? req.url : req.url.slice(0, query)
  const handler = routes.get(path.replace(/\/$/, ''))
  const missing = () => res.writeHead(404).end()
  if (!handler) return serveFile(req, res, path)
  req.url = '/' + (query < 0 ? '' : req.url.slice(query))
  Promise.resolve(handler(req, res, missing)).catch(() => {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  })
})
if (process.env.CAMPUS_SOCKET) server.listen(process.env.CAMPUS_SOCKET)
else server.listen(6000, '0.0.0.0')
