import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {EventEmitter} from 'node:events'
import {readFileSync} from 'node:fs'
import {createCharacters} from '../src/campus/characters.js'
import {greetPassingResident,residentRoutine,shareObservation,stopOnRoute} from '../src/campus/resident-life.js'
import {meetPet} from '../src/campus/pet-life.js'
import {anchors,departureTime,host,rider,streetDay,streetPosition} from '../src/campus/street-day.js'
import {rememberStreetEvent} from '../src/campus/street-memories.js'
import {streetSession} from '../src/campus/street-session.js'
import {body,place,overlap} from '../src/viewer/contacts.js'
import {campusWorld} from './world-server.mjs'

function storage(){
  const items=new Map()
  return {getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value)}
}
const minute=1060
const doAt=(day,kind,id,point,who='player')=>day.command({kind,id},who,'访客',point,minute)

test('玩家和居民执行相同的动作、距离、优先级和恢复规则',()=>{
  let now=0
  const world=createCharacters({now:()=>now})
  const actors=['player','resident'].map(id=>world.register({id,controller:id}))
  for(const [i,a] of actors.entries())a.position={x:i,z:0}
  for(const [i,a] of actors.entries()){
    const b=actors[1-i]
    world.routine(a,'sketch')
    assert.ok(world.act(a,'talk',{target:b,priority:3,duration:30}))
    assert.equal(world.act(a,'wave',{target:b}),false)
    now+=31
    assert.equal(world.current(a),'sketch')
    assert.equal(world.act(a,'bind'),false)
  }
  actors[0].position.x=8
  assert.equal(world.act(actors[0],'give',{target:actors[1]}),false)
})

test('居民自己遇见同伴，挥手并记住对方；墙后的人没有参与',()=>{
  let now=0
  const world=createCharacters({now:()=>now})
  const actors=['乔禾','方圆','叶冬'].map((name,i)=>{
    const person=world.register({id:name,name})
    const a={kind:'student',person,character:person,x:i,z:0,collider:{active:true}}
    person.position=a;return a
  })
  const meet=()=>greetPassingResident(actors,world,now,(a,b)=>b!==actors[1],()=>false)
  assert.equal(meet(),undefined)
  world.observe(actors[0].character,{kind:'encounter',subject:actors[2].character.id,line:'认识的同学',weight:1})
  assert.deepEqual(meet(),[actors[0],actors[2]])
  assert.equal(world.current(actors[2].character),'wave')
  assert.equal(actors[1].character.memories.length,0)
  now=2100
  assert.equal(world.current(actors[0].character),'idle')
  assert.equal(meet(),undefined)
  assert.equal(residentRoutine(actors[0],{minutes:700},false),'sketch')
})

test('猫狗记住熟人，刚吃饱会拒绝，连续玩耍后需要休息',()=>{
  let now=1000000
  const store=storage(),options={storage:store,now:()=>now,date:()=>now}
  const world=createCharacters(options),me=world.register({id:'player'}),cat=world.register({id:'cat',species:'animal'})
  me.position={x:0,z:0};cat.position={x:1,z:0}
  const doIt=kind=>{now+=3500;return meetPet(world,me,cat,kind,true)}
  assert.match(doIt('feed'),/嚼/)
  assert.match(doIt('feed'),/吃饱/)
  assert.match(doIt('play'),/扑向/)
  assert.match(doIt('play'),/扑向/)
  assert.match(doIt('play'),/喘口气/)
  assert.equal(cat.relationships.player,3)
  const restored=createCharacters(options).register({id:'cat',species:'animal'})
  assert.equal(restored.relationships.player,3);assert.ok(restored.needs.restUntil>now)
})

test('旁观时江澈自己取回海报、交到摊位、与林栀结伴离开',()=>{
  const day=streetDay()
  assert.ok(doAt(day,'start',null,anchors.print))
  day.tick(163)
  assert.equal(day.data.ending,'returned');assert.equal(day.data.items.poster,'stallOwner')
  assert.deepEqual(day.data.events.map(e=>e.kind),['start','left','arrived','returned','posted'])
  day.tick(12)
  const a=streetPosition(rider,minute,day.data),b=streetPosition(host,minute,day.data)
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<2)
  assert.ok(Math.hypot(a[0]-anchors.meet[0],a[1]-anchors.meet[1])>4)
})

test('玩家介入改变结局；独占、放下、接手、邀约和赴约均验证距离',()=>{
  const day=streetDay(),point=anchors.print
  assert.ok(doAt(day,'start',null,point))
  assert.ok(day.command({kind:'joinRide',organizer:rider},'A','小林',point,minute))
  assert.ok(doAt(day,'pick','poster',point,'A'))
  assert.equal(doAt(day,'pick','keys',anchors.lost,'A'),false)
  assert.equal(doAt(day,'pick','poster',point,'B'),false)
  day.tick(140)
  assert.equal(day.data.ending,'')
  assert.ok(doAt(day,'drop','poster',[14,5,0],'A'))
  assert.equal(doAt(day,'pick','poster',point,'B'),false)
  assert.ok(doAt(day,'pick','poster',[14,5,0],'B'))
  assert.equal(doAt(day,'stall','poster',point,'B'),false)
  assert.ok(doAt(day,'stall','poster',anchors.stall,'B'))
  assert.equal(day.data.ending,'stall');assert.equal(day.data.items.poster,'stallOwner')
  assert.equal(doAt(day,'arrive',null,point,'A'),false)
  assert.ok(doAt(day,'arrive',null,anchors.meet,'A'))
  assert.equal(day.data.attendees.A.status,'arrived')
  assert.equal(doAt(day,'arrive',null,anchors.meet,'A'),false)
  assert.ok(departureTime(day.data)>day.data.finished+30)
})

test('只有目击者与当事人知道交接；隔天仍认得真正帮忙的玩家',()=>{
  const store=storage();let date=0
  const world=createCharacters({storage:store,date:()=>date})
  const player=world.register({id:'player'}),cast=[host,'薛宁','周师傅'].map(name=>{
    const character=world.register({id:name,name})
    return {person:character,character}
  })
  const e={seq:4,kind:'stall',id:'poster',name:'访客',by:'A'}
  rememberStreetEvent(world,player,cast,e,'A','ride/1',a=>a.person.name==='薛宁')
  assert.equal(world.recall(cast[0].character,'ride/1','poster').source,'self')
  assert.equal(world.recall(cast[1].character,'ride/1','poster').source,'seen')
  assert.equal(world.recall(cast[2].character,'ride/1','poster'),undefined)
  const stranger=createCharacters(),other=stranger.register({id:'player'}),observer=stranger.register({id:host,name:host})
  rememberStreetEvent(stranger,other,[{person:observer,character:observer}],e,'B','ride/1',()=>true)
  assert.equal(stranger.recall(observer,'player','favor'),undefined)
  for(let i=0;i<35;i++)world.observe(cast[0].character,{kind:'sighting',subject:'学生',line:'路过'})
  date+=86400000
  const restored=createCharacters({storage:store,date:()=>date})
  assert.match(restored.recall(restored.register({id:host}),'player','favor').line,/海报/)
})

test('兼容旧版拿在手里的道具与已完成的海报事件',()=>{
  const saved=storage(),old={active:true,seconds:200,ending:'returned',finished:139,items:{poster:rider,meal:'player',keys:'lost'},dropped:{},witness:{},favors:{[host]:'谢谢你'}}
  saved.setItem('jiading.street.v1',JSON.stringify(old))
  const day=streetDay(saved)
  assert.equal(day.held(),'meal');assert.equal(day.data.items.poster,'stallOwner')
  assert.equal(day.data.favors[host],'谢谢你')
})

test('断线客户端暂停写入；同步不会覆盖单机存档或重复记忆',async()=>{
  let t=0
  const s=storage(),seen=[],c=streetSession(s,e=>seen.push(e.kind),()=>t)
  await c.command({kind:'start'},anchors.print,'我',minute)
  const offline=s.getItem('jiading.street.v1')
  const d=streetDay();doAt(d,'start',null,anchors.print)
  const packet=()=>({room:'shared',state:structuredClone(d.data)})
  c.connect('A',()=>false,packet());doAt(d,'pick','poster',anchors.print,'A')
  c.sync(packet());c.sync(packet());assert.equal(c.held(),'poster')
  assert.deepEqual(seen,['start','start','pick'])
  t+=3000;c.tick(3);assert.equal(c.data.seconds,3)
  c.disconnect();assert.equal(await c.command({kind:'drop',id:'poster'},anchors.print,'我',minute),false)
  c.save();assert.equal(s.getItem('jiading.street.v1'),offline)
})

test('两条游戏连接同时拾取，仅一个成功；重试不重复交接，掉线归还道具',async()=>{
  let handler
  const connect=campusWorld({use(path,fn){if(path==='/__campus/world')handler=fn}})
  assert.equal(typeof handler,'function')
  function client(name){
    const stream=new EventEmitter(),messages=[]
    stream.write=line=>{
      const [event,data]=line.trim().split('\n')
      messages.push({type:event.slice(7),...JSON.parse(data.slice(6))})
    }
    connect(stream,null)
    const {id,token}=messages.find(m=>m.type==='welcome')
    let seq=0
    const catalog=JSON.parse(readFileSync(new URL('../public/campus/campus.json',import.meta.url)))
    const b=catalog.buildings.find(b=>b.interiors?.some(s=>s.kind==='print')),shop=b.interiors.find(s=>s.kind==='print')
    const [u,v]=anchors.print,angle=Math.PI-shop.angle
    const state={name,x:b.position[0]+shop.door[0]+Math.cos(angle)*u+Math.sin(angle)*v,z:b.position[2]+shop.door[2]-Math.sin(angle)*u+Math.cos(angle)*v,y:.12,yaw:0,action:'idle',gait:0}
    async function post(kind,repeat=false){
      const payload={id,token,seq:repeat?seq:++seq,op:'street',state,gesture:{kind,id:'poster',minute,run:kind==='start'?0:1}}
      const req=Readable.from([Buffer.from(JSON.stringify(payload))])
      req.headers={origin:'http://campus.test',host:'campus.test'};req.method='POST'
      let status
      const res={writeHead(code){status=code;return this},end(){}}
      await handler(req,res);return status
    }
    return {id,stream,post,messages}
  }
  const a=client('甲'),b=client('乙')
  try{
    assert.equal(await a.post('start'),204)
    const statuses=await Promise.all([a.post('pick'),b.post('pick')])
    assert.deepEqual(statuses.toSorted(),[204,409])
    const winner=statuses[0]===204?a:b,other=winner===a?b:a
    assert.equal(await winner.post('pick',true),204)
    const latest=c=>c.messages.filter(m=>m.type==='street').at(-1).state
    assert.equal(latest(a).items.poster,winner.id);assert.equal(latest(b).items.poster,winner.id)
    winner.stream.emit('close')
    assert.equal(latest(other).items.poster,'print');assert.equal(await other.post('pick'),204)
  }finally{a.stream.emit('close');b.stream.emit('close')}
})

test('路过相遇时传递亲眼所见的消息，听者保留来源，新目击优先',()=>{
  const world=createCharacters(),[clerk,student,other]=['店员','同学','路人'].map(name=>world.register({id:name,name}))
  const story='room/1'
  world.observe(clerk,{kind:'poster',subject:story,line:'江澈取走了海报。',source:'seen',order:3,occasion:'shared/3'})
  shareObservation(world,clerk,student,story)
  assert.match(world.recall(student,story,'poster').line,/店员刚才跟我说/)
  assert.equal(world.recall(student,story,'poster').source,'heard')
  shareObservation(world,student,other,story)
  assert.equal(world.recall(other,story,'poster'),undefined)
  world.observe(student,{kind:'poster',subject:story,line:'海报已经挂好了。',source:'seen',order:4})
  shareObservation(world,clerk,student,story)
  assert.equal(world.recall(student,story,'poster').order,4)
})

test('车辆在固定地点停靠后续行，不依赖帧率',()=>{
  assert.deepEqual(stopOnRoute(28,0,100,2,6),{distance:50,waiting:true})
  assert.deepEqual(stopOnRoute(31,0,100,2,6),{distance:50,waiting:false})
  assert.equal(stopOnRoute(32,0,100,2,6).distance,52)
})

test('玩家半路放下海报，江澈沿街寻找；放在远处的物品不会被远距离取走',()=>{
  for(const [point,found] of [[[18,4,0],true],[[88,-18,0],false]]){
    const d=streetDay()
    doAt(d,'start',null,anchors.print);doAt(d,'pick','poster',anchors.print)
    doAt(d,'drop','poster',point)
    d.tick(215)
    assert.equal(d.data.events.some(e=>e.kind==='found'),found)
    assert.equal(d.data.items.poster,found?'stallOwner':'ground')
  }
})

test('傍晚散步出生时可以拿到海报，玩家与赶来取件的自行车有独立站位',()=>{
  const [x,z]=anchors.visit,[bx,bz]=anchors.pickup,[tx,tz]=anchors.print
  const player=place(body('student'),x,.12,z,0)
  assert.ok(Math.hypot(tx-x,tz-z,.88)<2.7)
  for(let i=0;i<16;i++){
    assert.equal(overlap(player,place(body('bike'),bx,.12,bz,i*Math.PI/8)),false)
  }
  const clearance=Math.hypot(Math.max(0,Math.abs(bx-tx)-.55),Math.max(0,Math.abs(bz-tz)-.365))
  assert.ok(clearance>body('bike').r+body('bike').half)
})
