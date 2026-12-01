import {BoxGeometry,BufferAttribute,BufferGeometry,Color} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Bake one primitive per finish, including independent walkable faces in the GLB.
export function batches(asset,mesh,useMeshUV=false){
  const {g,accessor}=asset,groups=new Map()
  function add(key,geo){
    if(!groups.has(key))groups.set(key,[])
    if(!geo.attributes.uv)geo.setAttribute('uv',new BufferAttribute(new Float32Array(geo.attributes.position.count*2),2))
    groups.get(key).push(geo)
  }
  function box(key,x,y,z,w,h,d,rotation=0){
    add(key,new BoxGeometry(w,h,d).rotateY(rotation).translate(x,y,z))
  }
  function quad(key,a,b,c,d){
    const geo=new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array([...a,...b,...c,...d]),3))
    geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();add(key,geo)
  }
  function finish(){
    for(const [key,parts] of groups){
      const geo=mergeGeometries(parts);geo.computeBoundingBox()
      let material=g.materials.findIndex(m=>m.name===key)
      if(material<0){
        material=g.materials.push({name:key,pbrMetallicRoughness:{baseColorFactor:[...new Color(key).toArray(),1],roughnessFactor:.85,metallicFactor:0}})-1
      }
      const texture=g.materials[material].pbrMetallicRoughness?.baseColorTexture
      const extra={}
      if(texture){
        const pos=geo.attributes.position,uv=new Float32Array(pos.count*2)
        if(useMeshUV)uv.set(geo.attributes.uv.array)
        else for(let i=0;i<pos.count;i++){uv[i*2]=pos.getX(i)/10;uv[i*2+1]=pos.getZ(i)/10}
        extra.TEXCOORD_0=accessor(uv,'VEC2')
      }
      mesh.primitives.push({attributes:{...extra,POSITION:accessor(geo.attributes.position.array,'VEC3',{min:geo.boundingBox.min.toArray(),max:geo.boundingBox.max.toArray()}),NORMAL:accessor(geo.attributes.normal.array,'VEC3')},indices:accessor(geo.index.array,'SCALAR'),material})
    }
  }
  return {add,box,quad,finish}
}

// Remove convex volumes from existing surfaces, keeping texture coordinates at
// cut edges. Untouched triangles continue to use their original indexed vertices.
export function cut(asset,prim,volumes){
  const {g,read,accessor}=asset,ix=read(prim.indices),names=Object.keys(prim.attributes)
  const arrays=names.map(k=>read(prim.attributes[k])),sizes=names.map(k=>Number(g.accessors[prim.attributes[k]].type.at(-1)))
  const coords=arrays[names.indexOf('POSITION')],dst=arrays.map(a=>Array.from(a)),indices=[]
  let changed=false
  for(let i=0;i<ix.length;i+=3){
    const original=Array.from(ix.subarray(i,i+3))
    const p=original.map(k=>({k,xyz:Array.from(coords.subarray(k*3,k*3+3))}))
    let pieces=[p]
    for(const planes of volumes){
      const next=[]
      for(const poly of pieces){
        if(planes.some(fn=>poly.every(v=>fn(v.xyz)<=.00001))){next.push(poly);continue}
        let inside=poly
        for(const fn of planes){
          const outside=[],keep=[]
          for(let j=0;j<inside.length;j++){
            const a=inside[(j+inside.length-1)%inside.length],b=inside[j],da=fn(a.xyz),db=fn(b.xyz)
            if((da>0)!==(db>0)){
              const t=da/(da-db),k=dst[0].length/sizes[0]
              for(let n=0;n<dst.length;n++)for(let l=0;l<sizes[n];l++){
                const av=dst[n][a.k*sizes[n]+l],bv=dst[n][b.k*sizes[n]+l]
                dst[n].push(av+(bv-av)*t)
              }
              const v={k,xyz:a.xyz.map((v,l)=>v+(b.xyz[l]-v)*t)};outside.push(v);keep.push(v)
            }
            ;(db>0?keep:outside).push(b)
          }
          if(outside.length>=3)next.push(outside)
          inside=keep;if(inside.length<3)break
        }
      }
      pieces=next
    }
    if(pieces.length!==1||pieces[0]!==p)changed=true
    for(const poly of pieces)for(let j=1;j+1<poly.length;j++)indices.push(poly[0].k,poly[j].k,poly[j+1].k)
  }
  if(!changed)return
  for(const [n,k] of names.entries()){
    const orig=g.accessors[prim.attributes[k]]
    prim.attributes[k]=accessor(new Float32Array(dst[n]),orig.type,orig.min?{min:orig.min,max:orig.max}:{})
  }
  const Index=dst[0].length/sizes[0]>65535?Uint32Array:Uint16Array
  prim.indices=accessor(new Index(indices),'SCALAR')
}
