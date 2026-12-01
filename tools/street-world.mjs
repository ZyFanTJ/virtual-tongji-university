import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {streetDay,streetEnd} from '../src/campus/street-day.js'

function printDoor(){
  let catalog
  for(const path of ['../public/campus/campus.json','../dist/campus/campus.json']){
    try{catalog=JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));break}catch{}
  }
  for(const b of catalog.buildings){
    const shop=b.interiors?.find(s=>s.kind==='print')
    if(shop)return {x:b.position[0]+shop.door[0],z:b.position[2]+shop.door[2],angle:Math.PI-shop.angle}
  }
  throw Error('Missing campus print shop')
}
export function streetWorld(broadcast,now=()=>performance.now()){
  const day=streetDay(),room=randomUUID(),door=printDoor()
  let last=now(),lastSync=last
  function snapshot(){return {room,state:day.data,wallSeconds:Date.now()/1000}}
  function tick(){
    const t=now(),revision=day.data.revision,dt=Math.max(0,t-last)/1000
    last=t;day.tick(dt)
    if(revision!==day.data.revision||day.data.active&&(!day.data.ending||day.data.seconds<streetEnd(day.data))&&t-lastSync>10000){
      lastSync=t;broadcast(snapshot())
    }
  }
  return {tick,snapshot,act(id,player,cmd){
    if(!cmd||cmd.run!==day.data.run||!Number.isInteger(cmd.minute)||cmd.minute<0||cmd.minute>=1440||!['idle','walk','meal'].includes(player.action))return false
    const x=player.x-door.x,z=player.z-door.z,c=Math.cos(door.angle),s=Math.sin(door.angle)
    const at=[c*x-s*z,s*x+c*z,player.y-.12+.025]
    tick()
    if(!day.command(cmd,id,player.name,at,cmd.minute))return false
    broadcast(snapshot());return true
  },leave(id){const rev=day.data.revision;day.release(id);if(rev!==day.data.revision)broadcast(snapshot())}}
}
