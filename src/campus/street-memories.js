import {host,itemNames,recipient} from './street-day.js'

// An event can be public while a character's knowledge of it is private.
export function rememberStreetEvent(characters,player,actors,e,owner,story,saw){
  const mine=e.by===owner,subject=mine?player.id:e.by,who=e.name??e.by
  const occasion=story+'/'+e.seq
  const name=itemNames[e.id],recipientName=e.kind==='stall'?host:recipient[e.id]
  const lines={start:'江澈把骑行社海报落在打印店门口了。',left:'江澈刚从打印店往面馆方向骑过去。',
    arrived:'江澈停在面馆那头的街角看时间。',found:'江澈沿着去摊位的路找了一圈，在路边拾回了海报。',returned:'江澈自己折回来，把海报取走了。',posted:'江澈到了集合点，和林栀把海报挂了起来。',
    joinRide:who+'答应来骑行社摊位集合。',arrive:who+'按约到了集合点。',
    pick:who+'拿起了'+name+'。',drop:who+'放下了'+name+'。',give:who+'把'+name+'交给了'+recipientName+'。',
    stall:who+'把海报送到了骑行社摊位。',returnItem:name+'已经放回原处。'}
  const line=lines[e.kind]
  if(!line)return
  // Evaluate a past event at its own time; only observers with a clear view learn it.
  for(const a of actors){
    const person=a.person,participant=person.name===e.by||e.kind==='give'&&person.name===recipientName||
      (e.kind==='stall'||e.kind==='posted'||e.kind==='arrive')&&person.name===host||e.organizer===person.name
    if(!participant&&!saw(a))continue
    if(a.character.memories.some(m=>m.occasion===occasion))continue
    if(!e.id||e.id==='poster')characters.observe(a.character,{kind:'poster',subject:story,line,occasion,order:e.seq,source:participant?'self':'seen'})
    if(mine&&(e.kind==='give'||e.kind==='stall')&&person.name===recipientName){
      const thanks={poster:'上次是你送的骑行社海报。今天也来一起骑吗？',meal:'谢谢你捎来的那份晚饭，当时面还是热的。',keys:'上次你帮我找回了钥匙，工具柜总算能打开了。'}
      characters.observe(a.character,{kind:'favor',subject,line:thanks[e.id],weight:3})
      characters.act(a.character,'wave',{duration:2200})
    }
    if(mine&&e.kind==='arrive'&&person.name===host){
      characters.observe(a.character,{kind:'encounter',subject:player.id,line:'那次骑行社集合，你还真的准时来了！',weight:2})
      characters.act(a.character,'wave',{duration:1900})
    }
    if(e.by===person.name&&['posted','returned','found'].includes(e.kind))characters.act(a.character,e.kind==='posted'?'give':'take')
  }
  if(mine){
    const kind={pick:'take',drop:'put',give:'give',stall:'give'}[e.kind]
    if(kind){characters.act(player,kind);characters.observe(player,{kind,subject:recipientName,line})}
  }
  return line
}
