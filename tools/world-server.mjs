import {adminWorld} from './admin-world.mjs'
import {socialWorld} from './social-world.mjs'
import {streetWorld} from './street-world.mjs'
import {personalGestures} from '../src/campus/characters.js'
import {randomUUID} from 'node:crypto'
import {lookOf} from '../src/campus/appearance.js'
import {body,place,overlap} from '../src/viewer/contacts.js'

const actions=new Set(['idle','walk','jump','fly','swim','bike','car','meal','eat'])
const finite=(v,max)=>Number.isFinite(v)&&Math.abs(v)<=max
function position(p){
  if(!p||!finite(p.x,20000)||!finite(p.z,20000)||!finite(p.y,1200)||!finite(p.yaw,100000))return null
  return {x:p.x,y:p.y,z:p.z,yaw:p.yaw}
}
function playerState(s){
  const p=position(s)
  if(!p||typeof s.name!=='string'||!s.name.trim()||s.name.length>32||!actions.has(s.action)||!finite(s.gait,32))return null
  return {...p,name:s.name.trim(),look:lookOf(s.look),action:s.action,gait:s.gait,doing:personalGestures.includes(s.doing)?s.doing:undefined}
}
const closeTo=(a,b,r)=>a&&b&&Math.abs(a.y-b.y)<1.5&&Math.hypot(a.x-b.x,a.z-b.z)<=r
const send=(res,event,data)=>res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')

export function campusWorld(middleware,adminOptions){
  const peers=new Map(),cars=new Map(),playersChanged=new Set(),carsChanged=new Set()
  const admin=adminWorld(peers,send,adminOptions)
  middleware.use('/__campus/admin',admin.handler)
  const social=socialWorld(peers,send)
  const street=streetWorld(packet=>{for(const p of peers.values())send(p.res,'street',packet)})
  function rows(keys,map,get){
    return Array.from(keys,id=>[id,map.has(id)?get(map.get(id)):null])
  }
  const visible=p=>p.state
  const carRow=c=>({x:c.x,y:c.y,z:c.z,yaw:c.yaw,driver:c.driver})
  function flush(){
    social.tick()
    street.tick()
    if(!playersChanged.size&&!carsChanged.size)return
    const packet={players:rows(playersChanged,peers,visible),cars:rows(carsChanged,cars,carRow)}
    playersChanged.clear();carsChanged.clear()
    const line='event: world\ndata: '+JSON.stringify(packet)+'\n\n'
    const selfOnly=packet.players.length===1&&!packet.cars.length?packet.players[0][0]:null
    for(const [id,{res}] of peers)if(id!==selfOnly)res.write(line)
  }
  let timer
  middleware.use('/__campus/world',async(req,res)=>{
    const end=status=>res.writeHead(status,{'Cache-Control':'no-store'}).end()
    if(req.method!=='POST')return end(405)
    try{
      if(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host)return end(403)
      const chunks=[];let n=0
      for await(const chunk of req){n+=chunk.length;if(n>2000)return end(413);chunks.push(chunk)}
      const {id,token,seq,state,op,vehicle,spot,gesture}=JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const peer=peers.get(id)
      if(!peer||peer.token!==token)return end(403)
      if(seq===peer.seq&&peer.reply){res.writeHead(peer.reply.status,{'Content-Type':'application/json'}).end(peer.reply.body);return}
      if(!Number.isSafeInteger(seq)||seq<=peer.seq)return end(409)
      const s=playerState(state)
      if(!s)return end(400)
      peer.seq=seq;peer.reply=null
      const car=cars.get(vehicle)
      if(op==='park'){
        const p=position(spot)
        if(!closeTo(p,s,7)||peer.seat||cars.get(id)?.driver)return end(409)
        const bounds=place(body('car'),p.x,p.y,p.z,p.yaw)
        for(const [key,c] of cars)if(key!==id&&overlap(bounds,place(body('car'),c.x,c.y,c.z,c.yaw)))return end(409)
        cars.set(id,{...p,driver:null});carsChanged.add(id)
      }else if(op==='enter'){
        if(!car||car.driver||peer.seat||!closeTo(car,s,3.85))return end(409)
        peer.seat=vehicle;car.driver=id;carsChanged.add(vehicle)
      }else if(op==='exit'){
        const p=position(spot)
        if(!car||car.driver!==id||!closeTo(p,s,4.5))return end(409)
        Object.assign(car,p,{driver:null});peer.seat=null;carsChanged.add(vehicle)
      }else if(op!=='move'&&op!=='social'&&op!=='street')return end(400)
      if(peer.seat){
        const occupied=cars.get(peer.seat)
        if(op==='enter'||s.action!=='car')Object.assign(s,position(occupied))
        else Object.assign(occupied,position(s))
        s.action='car';s.vehicle=peer.seat
      }else if(s.action==='car')s.action='idle'
      s.stamp=Math.round(performance.now())
      peer.state=s;playersChanged.add(id);social.update(id)
      if(op!=='move')flush()
      if(op==='social'&&!social.act(id,gesture))return end(409)
      if(op==='street'&&!street.act(id,s,gesture))return end(409)
      peer.reply=op==='enter'?{status:200,body:JSON.stringify(position(car))}:{status:204}
      res.writeHead(peer.reply.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(peer.reply.body)
    }catch{if(!res.headersSent)end(400)}
  })
  const instances=new Map()
  return function connect(res,instance){
    if(typeof instance!=='string'||!/^[-a-zA-Z0-9]{12,80}$/.test(instance))instance=null
    if(instance)instances.get(instance)?.replace()
    const id=randomUUID(),token=randomUUID()
    peers.set(id,{res,token,state:null,seat:null,seq:-1})
    street.tick()
    send(res,'welcome',{id,token,environment:admin.snapshot(),players:rows(peers.keys(),peers,visible),cars:rows(cars.keys(),cars,carRow),street:street.snapshot()})
    social.sync(res)
    if(!timer){timer=setInterval(flush,80);timer.unref()}
    function disconnect(){
      if(!peers.has(id))return
      if(instance&&instances.get(instance)?.id===id)instances.delete(instance)
      const p=peers.get(id);peers.delete(id);admin.disconnect(id);social.leave(id);street.leave(id);playersChanged.add(id)
      if(p.seat){const c=cars.get(p.seat);c.driver=null;carsChanged.add(p.seat);if(!peers.has(p.seat))cars.delete(p.seat)}
      if(cars.has(id)&&!cars.get(id).driver){cars.delete(id);carsChanged.add(id)}
      flush()
      if(!peers.size){clearInterval(timer);timer=null;cars.clear()}
    }
    if(instance)instances.set(instance,{id,replace(){disconnect();res.end()}})
    res.once('close',disconnect)
  }
}
