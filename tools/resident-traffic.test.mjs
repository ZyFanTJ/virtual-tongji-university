import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'meshoptimizer'
import {body,overlap} from '../src/viewer/contacts.js'
import {createWallIndex} from '../src/viewer/walls.js'
import {residentMover} from '../src/campus/resident-motion.js'
import {residentPath,routes} from '../src/campus/resident-routes.js'
import {resident} from '../src/campus/residents.js'
import {streetPosition} from '../src/campus/street-day.js'

const flat={floorAt:()=>.11}
const pedestrian=id=>({appearance:id,collider:body('student'),proposal:body('student'),yaw:0})
function step(move,a,x,z,t,speed=1.4){
  const old=a.collider.active?[a.x,a.z]:null
  a.x=x;a.z=z
  assert.ok(move(a,.1,t*100,speed))
  if(old)assert.ok(Math.hypot(a.x-old[0],a.z-old[1])<=speed*.1+.00001,'resident moved farther than a single step')
}

test('a pedestrian goes around a solid obstruction without crossing it or jumping',()=>{
  const a=pedestrian(1)
  const obstacle=b=>Math.abs(b.x)<.5+b.r&&Math.abs(b.z)<1.3+b.r
  const move=residentMover(flat,obstacle)
  step(move,a,-3,0,0)
  for(let i=1;i<=160;i++){
    step(move,a,3,0,i)
    assert.ok(!obstacle(a.collider))
  }
  assert.ok(Math.hypot(a.x-3,a.z)<.03)
})

test('oncoming pedestrians can pass each other on the same line',()=>{
  const pair=[pedestrian(1),pedestrian(2)]
  const move=residentMover(flat,(p,a)=>pair.some(b=>a!==b&&overlap(b.collider,p)))
  step(move,pair[0],-3,0,0);step(move,pair[1],3,0,0)
  for(let i=1;i<=160;i++){
    step(move,pair[0],3,0,i);step(move,pair[1],-3,0,i)
    assert.ok(!overlap(pair[0].collider,pair[1].collider))
  }
  assert.ok(pair[0].x>2.9&&pair[1].x< -2.9)
})

test('routes give every roaming resident a distinct identity and continuous personal itinerary',()=>{
  const ids=new Set(),byKind={},samples=new Set()
  for(const route of routes)for(const kind of route.kinds){
    const i=byKind[kind]??0;byKind[kind]=i+1
    const person=resident(kind,i,route.place)
    assert.ok(!ids.has(person.id));ids.add(person.id)
    const path=residentPath(route,ids.size,kind,20788),a={}
    let prev,travel=0,waiting=0
    for(let t=0;t<600;t+=.5){
      path.sample(t,a)
      if(t===0)samples.add(a.x.toFixed(3)+','+a.z.toFixed(3))
      if(prev){
        const step=Math.hypot(a.x-prev[0],a.z-prev[1])
        assert.ok(step<=path.speed*.5+1e-5)
        travel+=step
      }
      if(!a.walking)waiting++
      prev=[a.x,a.z]
    }
    assert.ok(travel>50&&waiting>0)
  }
  assert.equal(samples.size,ids.size)
  assert.equal(ids.size,45)
})

test('all six storefront regulars leave their stop even when the campus clock is paused',()=>{
  const state={active:false,seconds:0}
  for(const name of ['乔禾','陆舟','林栀','方圆','江澈','陶然']){
    let previous,travel=0,still=0,longest=0
    for(let t=0;t<180;t++){
      const p=streetPosition(name,775,state,1800000000+t)
      if(previous){
        const d=Math.hypot(p[0]-previous[0],p[1]-previous[1])
        assert.ok(d<=2.25+.0001)
        travel+=d;still=d<.001?still+1:0;longest=Math.max(longest,still)
      }
      previous=p
    }
    assert.ok(travel>35&&longest<=16,name)
  }
})

test('each running lane clears the actual track fence for a full circuit',async()=>{
  const model=await readFile(new URL('../public/campus/arrival.glb',import.meta.url))
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const {scene}=await loader.parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.length),'')
  const walls=createWallIndex()
  scene.getObjectByName('操场铁护栏').traverse(part=>{
    if(part.isMesh)walls.addGeometry(part.geometry,part.position)
  })
  const field=routes.find(r=>r.place==='field')
  const firstId=routes.slice(0,routes.indexOf(field)).reduce((n,r)=>n+r.kinds.length,0)
  const footprint=body('student'),point={}
  for(const [i,kind] of field.kinds.entries()){
    const path=residentPath(field,firstId+i,kind,20789)
    for(let t=0;t<300;t+=.1){
      path.sample(t,point)
      assert.ok(!walls.cameraBlocked(point.x,point.z,.43,1.83,footprint.r),`runner ${i} hits the fence at ${point.x}, ${point.z}`)
    }
  }
})

