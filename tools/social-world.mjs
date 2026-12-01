import {randomUUID} from 'node:crypto'

const duration={wave:2300,shake:2400,dance:8200}
const available=p=>p&&!p.seat&&p.state&&['idle','walk'].includes(p.state.action)&&p.state.gait<.32
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function socialWorld(peers,send){
  const invites=new Map(),playing=new Map()
  const notify=(id,data)=>{const p=peers.get(id);if(p)send(p.res,'social',data)}
  function removeInvite(inv){
    invites.delete(inv.id);notify(inv.to,{type:'clear',id:inv.id})
  }
  function stop(g){
    if(!g)return
    for(const m of g.members)playing.delete(m.id)
    for(const p of peers.values())send(p.res,'social',{type:'stop',id:g.id,members:g.members})
  }
  function packet(g){const now=Date.now();return {type:'start',id:g.id,kind:g.kind,members:g.members,elapsed:now-g.start,remaining:g.end-now}}
  function start(kind,ids,target){
    const members=ids.map(id=>{
      const a=peers.get(id).state,b=peers.get(ids.find(peer=>peer!==id)??target)?.state
      return {id,x:a.x,z:a.z,y:a.y,yaw:b?Math.atan2(a.x-b.x,a.z-b.z):a.yaw,distance:b?distance(a,b):0}
    })
    const now=Date.now(),g={id:randomUUID(),kind,start:now,end:now+duration[kind],members}
    for(const id of ids){stop(playing.get(id));playing.set(id,g)}
    for(const p of peers.values())send(p.res,'social',packet(g))
  }
  function nearby(id,target,kind){
    const a=peers.get(id),b=peers.get(target)
    return id!==target&&available(a)&&available(b)&&Math.abs(a.state.y-b.state.y)<.75&&distance(a.state,b.state)<=(kind==='shake'?1.65:8)
  }
  return {
    act(id,cmd){
      if(!cmd||typeof cmd!=='object')return false
      if(cmd.command==='accept'||cmd.command==='reject'){
        const inv=invites.get(cmd.invitation)
        if(!inv||inv.to!==id)return false
        removeInvite(inv)
        if(cmd.command==='reject'){notify(inv.from,{type:'note',message:'对方婉拒了邀请'});return true}
        if(inv.expires<Date.now()||!nearby(id,inv.from,inv.kind))return false
        start(inv.kind,[inv.from,id]);return true
      }
      if(cmd.command!=='act'||!Object.hasOwn(duration,cmd.kind)||!available(peers.get(id)))return false
      const target=cmd.target,kind=cmd.kind
      if(target&&!nearby(id,target,kind)||kind==='shake'&&!target)return false
      if(kind==='wave'||!target){start(kind,[id],target);return true}
      for(const inv of [...invites.values()])if(inv.from===id)removeInvite(inv)
      if([...invites.values()].some(inv=>inv.to===target))return false
      const inv={id:randomUUID(),from:id,to:target,kind,expires:Date.now()+14000}
      invites.set(inv.id,inv);notify(target,{type:'invite',id:inv.id,from:id,kind,name:peers.get(id).state.name});return true
    },
    update(id){
      const g=playing.get(id);if(!g)return
      const a=peers.get(id),m=g.members.find(m=>m.id===id)
      if(!available(a)||distance(m,a.state)>.28||Math.abs(m.y-a.state.y)>.25)stop(g)
    },
    tick(){
      const now=Date.now()
      for(const inv of invites.values())if(inv.expires<=now)removeInvite(inv)
      for(const g of playing.values())if(g.end<=now)for(const m of g.members)playing.delete(m.id)
    },
    sync(res){for(const g of new Set(playing.values()))if(g.end>Date.now())send(res,'social',packet(g))},
    leave(id){stop(playing.get(id));for(const inv of invites.values())if(inv.from===id||inv.to===id)removeInvite(inv)}
  }
}
