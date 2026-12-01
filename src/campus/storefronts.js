import {AdditiveBlending, CanvasTexture, Color, Float32BufferAttribute, InstancedMesh, MathUtils,
  Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace, TextureLoader} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {assetURL} from './assets.js'
import {shopIsOpen,shopProfile} from './shop-directory.js'
import panels from './shopfronts.json'

export function addStorefronts(viewer,buildings){
  const byId=new Map(buildings.map(b=>[b.id,b]))
  const signs=panels.map(panel=>{
    const building=byId.get(panel.building),[x,y,z]=panel.center
    const nx=Math.sin(panel.yaw),nz=Math.cos(panel.yaw)
    return {...panel,building,profile:shopProfile(panel.name,building.id),nx,nz,
      x:x+building.position[0],y:y+building.position[1],z:z+building.position[2],floor:y>5?2:1}
  })
  const loader=new TextureLoader(),batches=[]
  for(const file of new Set(signs.map(s=>s.atlas))){
    const group=signs.filter(s=>s.atlas===file)
    const geometries=group.map(s=>{
      const plane=new PlaneGeometry(s.width,s.height),[u0,v0,u1,v1]=s.uv
      plane.attributes.uv.set([u0,v0,u1,v0,u0,v1,u1,v1])
      plane.setAttribute('color',new Float32BufferAttribute(new Float32Array(12),3))
      return plane.rotateY(s.yaw).translate(s.x+.018*s.nx,s.y,s.z+.018*s.nz)
    })
    const geometry=mergeGeometries(geometries)
    const map=loader.load(assetURL('textures/'+file),()=>{mesh.visible=true;viewer.invalidate()})
    map.colorSpace=SRGBColorSpace;map.flipY=false;map.anisotropy=4
    const mesh=new Mesh(geometry,new MeshBasicMaterial({map,vertexColors:true,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    mesh.visible=false;mesh.name='沿街灯箱 · '+file;viewer.scene.add(mesh)
    batches.push({group,colors:geometry.attributes.color})
  }

  // A broad pool on the pavement and a softer wash beneath the sign. These are
  // anchored in the scene and also work with the low-cost software renderer.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,32)
  for(const [at,alpha] of [[0,.85],[.35,.62],[.76,.15],[1,0]])gradient.addColorStop(at,'rgba(255,255,255,'+alpha+')')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
  const spill=new MeshBasicMaterial({map:new CanvasTexture(canvas),transparent:true,blending:AdditiveBlending,
    toneMapped:false,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
  const placements=[],pose=new Object3D()
  function place(s,offset,y,width,height,floor,tint,strength,profile){
    pose.position.set(s.x+offset*s.nx,y,s.z+offset*s.nz)
    pose.rotation.set(floor?-Math.PI/2:0,s.yaw,0,'YXZ')
    pose.scale.set(width,height,1);pose.updateMatrix()
    placements.push({matrix:pose.matrix.clone(),color:new Color(tint),strength,profile})
  }
  const fronts=new Set()
  for(const s of signs){
    const key=s.building.id+'/'+s.name
    if(fronts.has(key))continue
    fronts.add(key)
    if(s.floor===1){
      place(s,2.15,.24,s.width*1.8,10,true,0xffcc8e,.85,s.profile)
      place(s,.09,s.y-1.18,s.width*.98,2.15,false,0xffe6b0,.40,s.profile)
    }else place(s,.08,s.y-.42,s.width,1.6,false,0xffda9e,.36,s.profile)
  }
  // Continuous public arcade lighting reaches the stretches between named shops.
  for(const b of buildings.filter(b=>b.style==='retail')){
    const s=signs.find(s=>s.building===b&&s.floor===1)
    if(!s)continue
    const offset=(s.x-b.position[0])*s.nx+(s.z-b.position[2])*s.nz
    for(let u=-b.size[0]/2+4;u<b.size[0]/2;u+=8){
      place({...s,x:b.position[0]+u*s.nz,z:b.position[2]-u*s.nx},offset+4,.23,17,13,true,0xffcf9c,.43,null)
    }
  }
  const pools=new InstancedMesh(new PlaneGeometry(),spill,placements.length)
  placements.forEach((p,i)=>pools.setMatrixAt(i,p.matrix))
  pools.name='商铺橱窗与步行街照明';viewer.scene.add(pools)
  const color=new Color()
  function update(){
    const minute=viewer.clock.minutes,dark=1-MathUtils.smoothstep(viewer.clock.direction.y,-.16,.18)
    for(const {group,colors} of batches){
      group.forEach((s,i)=>{
        const level=shopIsOpen(s.profile,minute)?1+.55*dark:.66-.60*dark
        for(let j=0;j<4;j++)colors.setXYZ(i*4+j,level,level,level)
      })
      colors.needsUpdate=true
    }
    placements.forEach((p,i)=>{
      const on=!p.profile||shopIsOpen(p.profile,minute)
      pools.setColorAt(i,color.copy(p.color).multiplyScalar(on?dark*p.strength:0))
    })
    pools.instanceColor.needsUpdate=true;pools.visible=dark>.005
    viewer.invalidate()
  }
  update();document.addEventListener('campustime',update)
  return signs
}
