import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {Readable} from 'node:stream'
import {campusWorld} from './world-server.mjs'
import {bindAdminConsole} from '../src/ui/admin-console.js'
import {worldMinutes,realClock,clockLabel} from '../src/campus/world-settings.js'

function room(t){
  const routes=new Map(),clients=[]
  let wall=Date.UTC(2026,11,1,15,59,30)
  const connect=campusWorld({use:(path,fn)=>routes.set(path,fn)},{key:'test-room-key',now:()=>wall})
  t.after(()=>clients.forEach(c=>c.emit('close')))
  function join(){
    const events=[],stream=new EventEmitter()
    stream.write=line=>{
      const [kind,data]=line.trim().split('\n')
      events.push({kind:kind.slice(7),data:JSON.parse(data.slice(6))})
    }
    connect(stream);clients.push(stream)
    const {id,token,environment}=events[0].data
    let seq=0
    async function post(path,body,origin='http://campus.test'){
      const req=Readable.from([Buffer.from(JSON.stringify({id,token,...body}))])
      req.method='POST';req.headers={origin,host:'campus.test'};req.socket={remoteAddress:'localhost'}
      let status,data
      const res={writeHead(code){status=code;return this},end(text){data=text?JSON.parse(text):null}}
      await routes.get('/__campus/'+path)(req,res)
      return {status,data}
    }
    return {id,events,environment,post,close:()=>stream.emit('close'),
      cmd:(command,arg='',other)=>post('admin',{command,arg,...other}),
      login:()=>post('admin',{command:'login',password:'test-room-key'}),
      move:(name,x,z)=>post('world',{seq:++seq,op:'move',state:{x,y:.11,z,yaw:.2,gait:0,name,action:'idle'}})}
  }
  return {join,advance:ms=>wall+=ms}
}

test('real Shanghai time follows the wall clock through midnight, background gaps and paused overrides',()=>{
  const start=Date.UTC(2026,11,1,15,59,30)
  assert.equal(clockLabel(worldMinutes(realClock(),start)),'23:59')
  assert.equal(clockLabel(worldMinutes(realClock(),start+90000)),'00:01')
  assert.equal(worldMinutes({mode:'custom',minute:1430,since:start,rate:30},start+60000),20)
  assert.equal(worldMinutes({mode:'custom',minute:123,since:start,rate:0},start+8*3600000),123)
})

test('the chat composer consumes commands and secrets before public chat dispatch',async t=>{
  const fields=new Map()
  function element(){
    return {value:'',placeholder:'聊天',textContent:'',hidden:false,events:{},setAttribute(){},focus(){},
      addEventListener(k,fn){this.events[k]=fn},replaceChildren(){}}
  }
  const input=element(),dialog=element(),bodies=[]
  for(const id of ['commandHints','consoleReply'])fields.set(id,element())
  const previous=globalThis.document
  globalThis.document={getElementById:id=>fields.get(id),createElement:element}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const consoleUI=bindAdminConsole({input,dialog,request:async body=>{bodies.push(body);return {text:'已处理'}}})
  input.value='大家好';assert.equal(await consoleUI.submit(),false)
  input.value='/';consoleUI.suggest();assert.equal(fields.get('commandHints').hidden,false)
  input.value='/login';assert.equal(await consoleUI.submit(),true);assert.equal(input.type,'password')
  input.value='private-test';assert.equal(await consoleUI.submit(),true)
  assert.equal(input.type,'text');assert.equal(input.value,'')
  assert.deepEqual(bodies,[{command:'login',password:'private-test'}])
  assert.ok(!fields.get('consoleReply').textContent.includes('private-test'))
  input.value='/login';await consoleUI.submit();input.value='unfinished'
  dialog.events.close();assert.equal(input.value,'');assert.equal(input.type,'text')
})

test('private console binds privileges to one live session and rejects incorrect credentials and origins',async t=>{
  const r=room(t),a=r.join(),b=r.join()
  assert.equal((await a.cmd('players')).status,403)
  assert.equal((await a.cmd('login','',{password:'bad'})).status,403)
  assert.equal((await a.login()).status,200)
  assert.equal((await a.post('admin',{command:'players'},'https://elsewhere.test')).status,403)
  assert.equal((await b.cmd('players')).status,403)
  assert.equal((await a.cmd('players','',{token:'invalid'})).status,403)
  assert.equal((await a.cmd('logout')).status,200)
  assert.equal((await a.cmd('announce','私信')).status,403)
  assert.ok(!b.events.some(e=>e.kind==='announcement'))
  a.close();assert.equal((await a.cmd('players')).status,403)
})

test('announcements, weather, time and resident controls reach peers and current settings reach late joiners',async t=>{
  const r=room(t),a=r.join(),b=r.join()
  await a.login();await a.cmd('weather','rain');await a.cmd('time','18:30')
  r.advance(60000)
  assert.match((await a.cmd('time')).data.text,/18:31/)
  await a.cmd('time','pause');r.advance(180000)
  assert.match((await a.cmd('time')).data.text,/18:31/)
  await a.cmd('npc','pause 周师傅')
  const c=r.join()
  assert.equal(c.environment.weather,'rain')
  assert.deepEqual(c.environment.paused,['周师傅'])
  assert.equal(c.environment.clock.rate,0)
  for(const p of [a,b])assert.deepEqual(p.events.filter(e=>e.kind==='environment').at(-1).data.paused,['周师傅'])
  assert.equal((await a.cmd('npc','pause 乔禾')).status,400)
  assert.deepEqual((await a.cmd('npc','near')).data,{inspect:'near'})
  await a.cmd('npc','resume all');await a.cmd('time','real')
  const announce='今晚七点在满天星集合'
  await a.cmd('announce',announce)
  assert.equal((await a.cmd('announce','a'.repeat(161))).status,400)
  assert.equal((await a.cmd('weather','unknown')).status,400)
  for(const p of [a,b,c]){
    assert.deepEqual(p.events.filter(e=>e.kind==='environment').at(-1).data.clock,realClock())
    assert.deepEqual(p.events.filter(e=>e.kind==='environment').at(-1).data.paused,[])
    const notices=p.events.filter(e=>e.kind==='announcement'&&e.data.kind==='admin')
    assert.equal(notices.length,1);assert.equal(notices[0].data.text,announce)
  }
})

test('teleports finish only after the intended client confirms a landing, including same-name disambiguation',async t=>{
  const r=room(t),a=r.join(),b=r.join(),c=r.join()
  await a.login();await a.move('访客',10,20);await b.move('访客',25,26)
  const list=(await a.cmd('players')).data.text
  assert.match(list,/已入场 2 人 · 菜单中 1 人/)
  assert.match((await a.cmd('where','#'+b.id.slice(0,8))).data.text,/25.0, 0.1, 26.0/)
  assert.equal((await a.cmd('bring','访客')).status,400)
  const result=a.cmd('bring','#'+b.id.slice(0,8))
  await new Promise(resolve=>setImmediate(resolve))
  const {dest,ticket}=b.events.find(e=>e.kind==='teleport').data
  assert.equal(dest.x,10);assert.equal(dest.z,20)
  assert.equal((await c.post('admin',{ack:ticket,landed:dest})).status,400)
  assert.equal((await b.post('admin',{ack:ticket,landed:{...dest,x:11}})).status,200)
  assert.match((await result).data.text,/11.0/)
  const own=a.cmd('tp','@4')
  await new Promise(resolve=>setImmediate(resolve))
  const event=a.events.find(e=>e.kind==='teleport').data
  assert.equal(event.dest.x,286);assert.equal(event.dest.z,-294)
  await a.post('admin',{ack:event.ticket,landed:null})
  assert.match((await own).data.text,/未完成/)
  const canceled=a.cmd('bring','#'+b.id.slice(0,8))
  await new Promise(resolve=>setImmediate(resolve))
  b.close();assert.match((await canceled).data.text,/离线/)
})
