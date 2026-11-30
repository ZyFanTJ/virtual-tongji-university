import fs from 'node:fs'
import { MeshoptDecoder } from 'meshoptimizer'
import { pack, unpack } from './glb.mjs'

const root = new URL('../public/campus/', import.meta.url)
const file = name => new URL(name,root)

await MeshoptDecoder.ready

// Append regular glTF buffer views even when the untouched source is compressed.
export function edit(name, fresh=false) {
  const [g,bin] = fresh ? [{asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name,mesh:0}],
    meshes:[{primitives:[]}],materials:[],buffers:[{}],accessors:[],bufferViews:[]},Buffer.alloc(0)] : unpack(fs.readFileSync(file(name)))
  const chunks=[bin]; let offset=bin.length
  function accessor(array,type,bounds={}) {
    const pad=(4-offset%4)%4
    chunks.push(Buffer.alloc(pad)); offset+=pad
    const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength)
    const view=g.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1
    chunks.push(bytes);offset+=bytes.length
    const dim={SCALAR:1,VEC2:2,VEC3:3}[type]
    return g.accessors.push({bufferView:view,count:array.length/dim,type,componentType:array instanceof Float32Array?5126:array instanceof Uint32Array?5125:5123,...bounds})-1
  }
  function read(i) {
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],e=v.extensions?.EXT_meshopt_compression
    let bytes
    if(e){
      bytes=new Uint8Array(e.count*e.byteStride)
      MeshoptDecoder.decodeGltfBuffer(bytes,e.count,e.byteStride,bin.subarray(e.byteOffset,e.byteOffset+e.byteLength),e.mode,e.filter)
    }else bytes=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
    const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    return new T(bytes.buffer,bytes.byteOffset+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3}[a.type]))
  }
  function write(){
    g.buffers[0].byteLength=offset
    fs.writeFileSync(file(name),pack(g,Buffer.concat(chunks)))
  }
  return {g,accessor,read,write}
}

