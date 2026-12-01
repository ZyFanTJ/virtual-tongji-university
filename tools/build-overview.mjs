import { pack, unpack } from './glb.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { BufferGeometry, BufferAttribute } from 'three'

const root = new URL('../public/campus/', import.meta.url)
const output = new URL('overview.glb', root)
const catalog = JSON.parse(await readFile(new URL('campus.json', root)))
const requested = process.argv[2]
if (requested && !catalog.buildings.some(b => b.id === requested)) throw Error('未知建筑 ' + requested)
const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 16)
const atlasBytes=await readFile(new URL('textures/overview-facades.json',root))
const atlas=JSON.parse(atlasBytes)
const version = hash(Buffer.concat([await readFile(fileURLToPath(import.meta.url)),atlasBytes]))
const trim = /^(Mullion|Ivory trim|coping|Aluminium)$/i
async function simplifyBuilding(source) {
  const [asset, bin] = unpack(source)
  // The offline pass reads geometry and representative colours only.
  for (const material of asset.materials ?? []) {
    const pbr = material.pbrMetallicRoughness ??= {}
    const tint = material.extras?.overviewTint
    const texture=asset.textures?.[pbr.baseColorTexture?.index]
    const layer=texture ? atlas.images.indexOf(asset.images[texture.source].uri) : 0
    material.extras={...material.extras,facadeLayer:Math.max(0,layer)}
    if (layer<=0 && tint && pbr.baseColorTexture) {
      const factor = pbr.baseColorFactor ?? [1, 1, 1, 1]
      pbr.baseColorFactor = [...tint.map((v, i) => v * factor[i]), factor[3]]
    }
    for (const key of Object.keys(pbr)) if (key.endsWith('Texture')) delete pbr[key]
    for (const key of Object.keys(material)) if (key.endsWith('Texture')) delete material[key]
    delete material.extensions
  }
  const bytes = pack(asset, bin)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  scene.updateMatrixWorld(true)
  const meshes = []
  scene.traverse(object => { if (!object.isMesh)return
    for(let p=object;p;p=p.parent)if(p.userData.roomStorey!==undefined)return
    meshes.push(object) })
  const positions = [], colors = [], indices = [], layers=[], uvs=[]
  for (const mesh of meshes) {
    const original = mesh.geometry
    const position = original.getAttribute('position').clone().applyMatrix4(mesh.matrixWorld)
    const input = new BufferGeometry().setAttribute('position', position)
    const layer=mesh.material.userData.facadeLayer
    if (layer && original.attributes.uv) input.setAttribute('uv',original.attributes.uv)
    if (original.attributes.color) input.setAttribute('color',original.attributes.color)
    input.setIndex(original.index)
    const welded = mergeVertices(input, 0.001)
    const pos = welded.attributes.position.array
    const faces = Uint32Array.from(welded.index.array)
    const fine=trim.test(mesh.material.name)
    const goal=Math.min(faces.length,Math.max(48,Math.floor(faces.length*(fine?.14:.42)/3)*3))
    // Stair treads also support the player's feet, independently of display LOD.
    const simplified=mesh.material.name.toLowerCase()==='granite' ? faces :
      MeshoptSimplifier.simplify(faces,pos,3,goal,fine?.025:.004)[0]
    const used = new Map()
    const rgb = mesh.material.color.toArray().map(v => Math.round(255 * Math.max(0, Math.min(1, v))))
    for (const old of simplified) {
      if (!used.has(old)) {
        used.set(old, positions.length / 3)
        positions.push(pos[old * 3], pos[old * 3 + 1], pos[old * 3 + 2])
        const color=welded.attributes.color, uv=welded.attributes.uv
        colors.push(...(color?[rgb[0]*color.getX(old),rgb[1]*color.getY(old),rgb[2]*color.getZ(old)]:rgb))
        uvs.push(uv?.getX(old)??0,uv?.getY(old)??0)
        layers.push(uv?layer:0)
      }
      indices.push(used.get(old))
    }
  }
  if (!indices.length) throw Error('建筑精模没有可用三角形')
  const p = new Float32Array(positions)
  const attr = new BufferAttribute(p, 3)
  const geometry = new BufferGeometry().setAttribute('position', attr)
  geometry.computeBoundingBox()
  return { position: Buffer.from(p.buffer), color: Buffer.from(new Uint8Array(colors).buffer),
    uv:Buffer.from(new Float32Array(uvs).buffer),layer:Buffer.from(layers),
    index: Buffer.from(new Uint32Array(indices).buffer), min: geometry.boundingBox.min.toArray(), max: geometry.boundingBox.max.toArray() }
}
let previous, oldBin
try { [previous, oldBin] = unpack(await readFile(output)) } catch (error) { if (error.code !== 'ENOENT') throw error }
const existing = new Map(previous?.nodes.map(n => [n.name, n]))
const result = { asset: { version: '2.0', generator: 'Tongji campus overview', copyright: '© OpenStreetMap contributors. See campus.json for sources.' },
  scene: 0, scenes: [{ nodes: [],extras:{facadeAtlas:{size:atlas.size,columns:atlas.columns,count:atlas.images.length,path:atlas.path}} }], nodes: [], meshes: [], materials: [{ name: 'overview', doubleSided: true }],
  buffers: [], bufferViews: [], accessors: [] }
const chunks = []
let size = 0, rebuilt = 0, total = 0
function append(bytes, type, componentType, count, options = {}) {
  const pad = (4 - size % 4) % 4
  chunks.push(Buffer.alloc(pad), bytes); size += pad
  const view = result.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length }) - 1
  size += bytes.length
  return result.accessors.push({ bufferView: view, componentType, count, type, ...options }) - 1
}
function reuse(node) {
  const prim = previous.meshes[node.mesh].primitives[0]
  const pos = previous.accessors[prim.attributes.POSITION]
  const data = index => {
    const view = previous.bufferViews[previous.accessors[index].bufferView]
    return oldBin.subarray(view.byteOffset, view.byteOffset + view.byteLength)
  }
  return { position: data(prim.attributes.POSITION), color: data(prim.attributes.COLOR_0),
    uv:data(prim.attributes.TEXCOORD_0),layer:data(prim.attributes._FACADE),
    index: data(prim.indices), min: pos.min, max: pos.max }
}
await MeshoptSimplifier.ready
for (const b of catalog.buildings) {
  const old = existing.get(b.id)
  const skip = requested && b.id !== requested && old?.extras.version === version
  const source = skip ? null : await readFile(new URL(b.model, root))
  const sourceHash = skip ? old.extras.sourceHash : hash(source)
  let low
  if (old?.extras.sourceHash === sourceHash && old.extras.version === version) low = reuse(old)
  else {
    low = await simplifyBuilding(source)
    rebuilt++
  }
  const vertices = low.position.length / 12
  const POSITION = append(low.position, 'VEC3', 5126, vertices, { min: low.min, max: low.max })
  const COLOR_0 = append(low.color, 'VEC3', 5121, vertices, { normalized: true })
  const TEXCOORD_0=append(low.uv,'VEC2',5126,vertices)
  const _FACADE=append(low.layer,'SCALAR',5121,vertices)
  const indices = append(low.index, 'SCALAR', 5125, low.index.length / 4)
  total += low.index.length / 12
  const mesh = result.meshes.push({ primitives: [{ attributes: { POSITION, COLOR_0,TEXCOORD_0,_FACADE }, indices, material: 0 }] }) - 1
  const node = result.nodes.push({ name: b.id, mesh, extras: { buildingId: b.id, sourceHash, version } }) - 1
  result.scenes[0].nodes.push(node)
}
result.buffers.push({ byteLength: size })
if (rebuilt || existing.size !== result.nodes.length || previous?.nodes.some((n,i) => n.name !== result.nodes[i].name)) {
  const temporary = new URL('overview.' + process.pid + '.tmp', root)
  await writeFile(temporary, pack(result, Buffer.concat(chunks)))
  await rename(temporary, output)
}
console.log('鸟瞰模型：' + result.nodes.length + ' 栋，' + total + ' 个三角形，本次重建 ' + rebuilt + ' 栋')
