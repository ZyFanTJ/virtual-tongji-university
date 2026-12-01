import {streetDay,streetEnd} from './street-day.js'

// Keep the local save separate from a shared room. Only the authority commits
// item transfers; the client extrapolates elapsed time between snapshots.
export function streetSession(storage,onEvent,now=()=>performance.now()){
  const local=streetDay(storage)
  let model=local,send=null,owner='player',online=false,revision=local.data.revision
  let sample=0,seconds=0,pending=false,room='',serverClockOffset=0
  function consume(historical=false){
    if(revision===model.data.revision)return
    for(const e of model.data.events)if(e.seq>revision){revision=e.seq;onEvent(e,owner,historical)}
    revision=model.data.revision
  }
  function sync(packet,historical=false){
    if(!online)return
    if(room!==packet.room){room=packet.room;revision=0}
    if(packet.state.revision<revision)return
    if(Number.isFinite(packet.wallSeconds))serverClockOffset=packet.wallSeconds-Date.now()/1000
    Object.assign(model.data,packet.state);seconds=model.data.seconds;sample=now();consume(historical)
  }
  return {get wallSeconds(){return Date.now()/1000+(online?serverClockOffset:0)},get data(){return model.data},get shared(){return online},get attendance(){return model.data.attendees[owner]?.status},get story(){return (room||'local')+'/'+model.data.run},held:()=>model.held(owner),
    connect(id,request,packet){
      online=true;owner=id;send=request;model=streetDay();sync(packet,true)
    },
    disconnect(){if(online){send=null;seconds=model.data.seconds;sample=now()}},
    sync,
    async command(cmd,at,name,minute){
      if(pending)return false
      if(!online){
        const ok=model.command(cmd,owner,name,at,minute);consume();return ok
      }
      if(!send)return false
      pending=true
      try{return await send({...cmd,minute,run:model.data.run})}finally{pending=false}
    },
    tick(dt){
      if(!online){model.tick(dt);consume();return}
      if(send&&model.data.active){
        const limit=model.data.ending?streetEnd(model.data):Infinity
        model.data.seconds=Math.min(limit,seconds+(now()-sample)/1000)
      }
    },
    save:()=>{if(!online)local.save()},
  }
}
