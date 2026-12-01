// The first playable frame uses the source triangles with plain materials.
// Keep the original models and textures for progressive display and export.
import {readFile, writeFile, rename} from 'node:fs/promises'
import {MeshoptEncoder} from 'meshoptimizer'
import {edit} from './edit-model.mjs'
import {pack} from './glb.mjs'
import {groundLayers} from '../src/campus/ground-layers.js'

const ext = 'EXT_meshopt_compression'
const output = new URL('../public/campus/arrival.glb', import.meta.url)
const gltf = {
  asset:{version:'2.0', generator:'Jiading arrival terrain'}, scene:0, scenes:[{nodes:[]}],
  nodes:[], meshes:[], materials:[], buffers:[], accessors:[], bufferViews:[],
  extensionsUsed:[ext], extensionsRequired:[ext],
}
await MeshoptEncoder.ready
let encodedSize = 0, decodedSize = 0
const chunks = []
function append(array, stride, count, type, componentType, mode, bounds={}) {
  const raw = new Uint8Array(array.buffer,array.byteOffset,array.byteLength)
  const bytes = MeshoptEncoder.encodeGltfBuffer(raw,count,stride,mode)
  const padding = (4-encodedSize%4)%4
  chunks.push(Buffer.alloc(padding),bytes)
  encodedSize += padding
  decodedSize = Math.ceil(decodedSize/4)*4
  const bufferView = gltf.bufferViews.push({buffer:1,byteOffset:decodedSize,byteLength:raw.length,
    target:mode==='TRIANGLES'?34963:34962,extensions:{[ext]:{
      buffer:0,byteOffset:encodedSize,byteLength:bytes.length,byteStride:stride,count,mode,
    }}})-1
  encodedSize += bytes.length
  decodedSize += raw.length
  return gltf.accessors.push({bufferView,count,type,componentType,...bounds})-1
}
for (const file of groundLayers) {
  const {g,read} = edit(file)
  const materialOffset = gltf.materials.length
  for (const material of g.materials) {
    const base = material.pbrMetallicRoughness?.baseColorFactor ?? [1,1,1,1]
    const tint = material.extras?.overviewTint ?? (material.pbrMetallicRoughness?.baseColorTexture ? [.4,.43,.36] : [1,1,1])
    const net = material.alphaMode === 'MASK'
    gltf.materials.push({name:material.name,doubleSided:material.doubleSided,
      alphaMode:net?'BLEND':'OPAQUE',pbrMetallicRoughness:{
        baseColorFactor:[base[0]*tint[0],base[1]*tint[1],base[2]*tint[2],net ? 0.24 : base[3]],
        metallicFactor:0,roughnessFactor:1,
      }})
  }
  const nodes=[]
  for (const id of g.scenes[g.scene??0].nodes) {
    const node=g.nodes[id]
    if(node.children||node.mesh===undefined)throw Error('Unexpected ground layer hierarchy: '+file)
    const primitives=g.meshes[node.mesh].primitives.map(p=>{
      const a=g.accessors[p.attributes.POSITION],positions=read(p.attributes.POSITION),indices=read(p.indices)
      const POSITION=append(positions,12,a.count,'VEC3',5126,'ATTRIBUTES',{min:a.min,max:a.max})
      const index=append(indices,indices.BYTES_PER_ELEMENT,indices.length,'SCALAR',g.accessors[p.indices].componentType,'TRIANGLES')
      return {attributes:{POSITION},indices:index,material:materialOffset+p.material}
    })
    const mesh=gltf.meshes.push({primitives})-1
    nodes.push(gltf.nodes.push({...node,mesh})-1)
  }
  gltf.scenes[0].nodes.push(gltf.nodes.push({name:file.split('.')[0],extras:{groundLayer:file},children:nodes})-1)
}
gltf.buffers=[{byteLength:encodedSize},{byteLength:decodedSize,extensions:{[ext]:{fallback:true}}}]
const result=pack(gltf,Buffer.concat(chunks))
const old=await readFile(output).catch(e=>{if(e.code!=='ENOENT')throw e})
if(!old?.equals(result)){
  const temp=new URL('arrival.'+process.pid+'.tmp',output)
  await writeFile(temp,result)
  await rename(temp,output)
}
console.log('入场地形：'+result.length+' bytes')
