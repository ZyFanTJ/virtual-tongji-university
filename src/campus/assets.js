import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const root = new URL(import.meta.env.BASE_URL + 'campus/', document.baseURI)
export const assetURL = path => new URL(path, root).href
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const pool = new Map()
const ownership = new WeakMap()

// Share a GPU texture across GLBs only when the image, sampler and UV transform match.
export async function loadModel(path) {
  const url = assetURL(path)
  const { scene, parser } = await loader.loadAsync(url)
  const materials = new Set()
  scene.traverse(obj => {
    if (obj.isMesh) {
      obj.receiveShadow = true
      for (const m of [].concat(obj.material)) materials.add(m)
    }
  })
  const replaced = new Map(), used = new Set()
  for (const m of materials) {
    for (const [slot, tex] of Object.entries(m)) {
      if (!tex?.isTexture) continue
      if (replaced.has(tex)) { m[slot] = replaced.get(tex); continue }
      const index = parser.associations.get(tex)?.textures
      const image = parser.json.images?.[parser.json.textures?.[index]?.source]
      if (!image?.uri || image.uri.startsWith('data:')) continue
      tex.updateMatrix()
      const key = [new URL(image.uri, url).href, tex.colorSpace, tex.channel, tex.wrapS, tex.wrapT,
        tex.magFilter, tex.minFilter, tex.flipY, tex.matrix.elements].join('|')
      let entry = pool.get(key)
      if (!entry) {
        tex.anisotropy = 4
        entry = { key, texture: tex, refs: 0 }
        pool.set(key, entry)
      } else if (entry.texture !== tex) {
        tex.dispose()
      }
      used.add(entry)
      replaced.set(tex, entry.texture)
      m[slot] = entry.texture
    }
  }
  for (const entry of used) entry.refs++
  ownership.set(scene, used)
  return scene
}
export function releaseModel(scene) {
  const geometries = new Set(), materials = new Set(), textures = new Set()
  scene.traverse(obj => {
    if (!obj.isMesh) return
    geometries.add(obj.geometry)
    for (const m of [].concat(obj.material)) materials.add(m)
  })
  for (const m of materials) {
    for (const tex of Object.values(m)) if (tex?.isTexture) textures.add(tex)
    m.dispose()
  }
  for (const geo of geometries) geo.dispose()
  for (const entry of ownership.get(scene) ?? []) {
    textures.delete(entry.texture)
    if (--entry.refs === 0) { pool.delete(entry.key); entry.texture.dispose() }
  }
  for (const tex of textures) tex.dispose()
  ownership.delete(scene)
}
export async function getCatalog() {
  const response = await fetch(assetURL('campus.json'))
  if (!response.ok) throw Error('校园索引 ' + response.status)
  return response.json()
}
export function download(url, filename) {
  const link = document.createElement('a')
  link.href = url; link.download = filename; link.click()
}
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  download(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
