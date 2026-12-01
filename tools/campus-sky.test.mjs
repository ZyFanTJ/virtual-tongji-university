import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Color,DirectionalLight,FogExp2,HemisphereLight,Scene} from 'three'
import {observer,skyAt,skyBearing,skyConditions,stars,observingTargets} from '../src/campus/astronomy.js'
import {customClock,parseShanghaiInput,shanghaiInput,worldTimestamp} from '../src/campus/world-settings.js'
import {worldTime} from '../src/campus/world-time.js'
import {adminWorld} from './admin-world.mjs'

const observe=local=>skyAt(parseShanghaiInput(local))
const altitude=v=>Math.asin(v.y)*180/Math.PI
const azimuth=v=>(Math.atan2(v.x,-v.z)*180/Math.PI+360)%360
const localStar=(hip,sky)=>stars.find(s=>s.hip===hip).equatorial.clone().applyMatrix3(sky.rotation)

test('catalog and horizon match the model, Polaris stays north, Sirius changes season and hour',()=>{
  const site=JSON.parse(readFileSync(new URL('../public/campus/campus.json',import.meta.url)))
  assert.deepEqual(site.originWGS84,[observer.longitude,observer.latitude])
  const winter=observe('2026-12-01T22:00'),summer=observe('2026-06-01T22:00')
  for(const sky of [winter,summer]){
    const pole=localStar(11767,sky)
    assert.ok(Math.abs(altitude(pole)-observer.latitude)<1)
    assert.ok(Math.min(azimuth(pole),360-azimuth(pole))<1)
  }
  const sirius=localStar(32349,winter)
  assert.equal(skyBearing(sirius),'东南 15°')
  assert.ok(localStar(32349,summer).y<0)
  assert.ok(localStar(32349,observe('2026-12-02T02:00')).x<0)
  assert.equal(observingTargets(winter,skyConditions(winter,'clear'))[0].name,'天狼星')
  assert.deepEqual(observingTargets(winter,skyConditions(winter,'rain')),[])
})

test('solar noon and lunar phases agree with Shanghai December 2026 almanac',()=>{
  // timeanddate.com/sun/china/shanghai?month=12&year=2026 and /moon/phases/china/shanghai?year=2026
  const noon=observe('2026-12-01T11:42')
  assert.ok(Math.abs(altitude(noon.sun.direction)-37)<.2)
  assert.ok(Math.abs(azimuth(noon.sun.direction)-180)<1)
  assert.deepEqual(observingTargets(noon,skyConditions(noon,'clear')),[])
  assert.ok(observe('2026-12-09T08:51').moon.fraction<.005)
  assert.ok(observe('2026-12-24T09:28').moon.fraction>.995)
})

test('admin date survives rate changes, midnight, snapshots, HH:MM edits and pause',async()=>{
  let now=Date.UTC(2026,11,1)
  const peer={admin:true},packets=[]
  const admin=adminWorld(new Map([['p',peer]]),(_,type,data)=>{if(type==='environment')packets.push(data)},{now:()=>now})
  const set=arg=>admin.execute('p',peer,{command:'time',arg},'local')
  const local=()=>shanghaiInput(worldTimestamp(admin.snapshot().clock,now))
  await set('2028-02-29 23:59')
  await set('rate 120');now+=1000
  assert.equal(local(),'2028-03-01T00:01')
  await set('pause');now+=86400000
  assert.equal(local(),'2028-03-01T00:01')
  assert.equal(shanghaiInput(worldTimestamp(packets.at(-1).clock,now)),local())
  await set('7:15')
  assert.equal(local(),'2028-03-01T07:15')
  await assert.rejects(set('2027-02-29 12:00'))
  assert.equal(local(),'2028-03-01T07:15')
  await set('real');assert.equal(local(),shanghaiInput(now))
  assert.equal(parseShanghaiInput('2026-12-01T22:00'),Date.UTC(2026,11,1,14))
})

test('personal observation survives shared clock updates and rejoins the correct sky and weather',t=>{
  globalThis.document=Object.assign(new EventTarget(),{body:{classList:{toggle(){}}}})
  t.after(()=>{delete globalThis.document})
  t.mock.method(globalThis,'setInterval',()=>0)
  const scene=new Scene()
  scene.background=new Color();scene.fog=new FogExp2()
  const clock=worldTime(scene,new DirectionalLight(),new HemisphereLight(),{shadowMap:{}},()=>{})
  const shared=parseShanghaiInput('2026-12-01T12:00'),selected=parseShanghaiInput('2027-06-01T22:00')
  function sync(time,weather){
    const now=Date.now()
    clock.sync({clock:customClock(time,0,now),weather,serverTime:now})
  }
  const points=scene.children.find(child=>child.isPoints)
  sync(shared,'clear');assert.equal(points.visible,false)
  clock.observe(selected);assert.equal(points.visible,true)
  assert.equal(clock.instant,shared);assert.equal(clock.label(),'12:00')
  sync(shared+86400000,'rain')
  assert.equal(clock.sky.instant,selected);assert.equal(points.visible,false)
  clock.observe(null);assert.equal(clock.sky.instant,shared+86400000)
  assert.equal(clock.preview,null)
})
