import {command,keyName} from './keymap.js'
import {touchLayout} from './touch-input.js'
import {respond,portrait} from '../campus/residents.js'
import {activities} from '../campus/characters.js'
import {activityLine,companyLabel} from '../campus/resident-life.js'

const nearbyLines = {
  market: '想找吃的？秋谷苑小食堂就在友园 4 号楼底商对面。沿着门头走，还能看到粉面馆和天然果汁吧。',
  star: '你也来看仰望星空？抬头看看，站近和站远看起来很不一样。',
  lake: '我喜欢沿济海散步。想去图书馆的话，可以先到湖边认认方向。',
  field: '这里是田径场。绕着跑道慢跑一圈，弯道出来就能看见直道了。',
  academic: '这一带是教学区。我第一次来还绕了一圈才找到要去的楼。',
  front: '这边靠近校前区，换到俯瞰视角就很好认路了。',
}
export function residentConversation(viewer,street,characters,player,dialogueController){
  const dialog=document.getElementById('conversation')
  const ask=document.getElementById('askNearby'), speech=document.getElementById('speech')
  const poster=document.getElementById('askPoster')
  const join=document.getElementById('joinResident')
  const meet=document.getElementById('meetRide')
  const topics=[ask,document.getElementById('askLife'),document.getElementById('askPast'),poster,join,meet]
  let nearest=null, speaking=null, turn=null
  viewer.explorer.addInteraction(()=>{
    if(!nearest)return null
    const p=viewer.explorer.position,distance=Math.hypot(nearest.x-p.x,nearest.z-p.z)
    return distance<=3.6&&street.sight(nearest,p,3.6)?{distance,label:nearest.kind==='guard'?'向门卫周师傅问路':nearest.person.name+' · '+activities[characters.current(nearest.character)],use:talk}:null
  })
  function talk() {
    if (!nearest || !viewer.explorer.active || viewer.explorer.flying || document.querySelector('dialog[open]')) return
    if(!characters.act(player,'talk',{target:nearest.character,duration:Infinity,priority:3}))return
    speaking=nearest; speaking.pausedAt=performance.now();speaking.greeted=true;street.speaking(speaking)
    speaking.beforeTalk=speaking.character.routine
    characters.act(speaking.character,'talk',{target:player,duration:Infinity,priority:3})
    dialog.querySelector('form[method=dialog] button').textContent=touchLayout.matches?'再见':keyName('KeyF')+' · 再见'
    const person=speaking.person
    document.getElementById('speaker').textContent=person.name
    document.getElementById('npcRole').textContent=person.role
    document.getElementById('npcMood').textContent=person.trait+' · '+activities[speaking.beforeTalk]
    meet.hidden=!street.canInvite(person.name)
    join.textContent=companyLabel(speaking.beforeTalk)??'挥手道别'
    portrait(document.querySelector('#npcPortrait canvas'),speaking.appearance)
    ask.hidden=false
    poster.hidden=!street.active
    ask.textContent=speaking.shop ? speaking.shop.kind==='print'?'问问打印服务':'打包一份' : speaking.kind==='guard'?'满天星怎么走？':'问问附近'
    nearest=null; viewer.explorer.pauseInput()
    dialog.showModal()
    if (document.pointerLockElement) document.exitPointerLock()
    reply('hello'); viewer.invalidate()
  }
  async function reply(topic){
    if(!speaking||turn)return
    if(topic==='nearby'&&speaking.shop&&!speaking.shop.trading){
      speech.textContent='今天这个时段已经打烊了，店里的营业时间是 '+speaking.shop.profile.hours+'。'
      return
    }
    const request=new AbortController()
    turn=request
    for(const button of topics)button.disabled=true
    speech.textContent='…'
    const observation={minutes:viewer.clock.minutes,position:{x:speaking.x,z:speaking.z},
      witnessed:street.witnessReply(speaking),favor:street.favor(speaking.person.name),
      invitation:street.canInvite(speaking.person.name)?'我们在面馆旁的摊位集合。等海报送到，你要一起来吗？':'',
      activity:activityLine(speaking.beforeTalk),recent:speaking.character.memories.findLast(m=>m.kind==='sighting'&&characters.date()-m.at<180000)?.line,
      memory:characters.recall(speaking.character,player.id,'encounter')?.line,
      greeting:speaking.greeting,shop:speaking.shop?.name,nearby:speaking.reply??nearbyLines[speaking.place]}
    const reply=await respond(speaking.person,topic,observation,dialogueController,request.signal)
    if(request.signal.aborted||!dialog.open)return
    speech.textContent=reply
    if(topic==='hello'){
      const last=characters.recall(speaking.character,player.id,'met')
      if(!last||characters.date()-last.at>600000){
        characters.observe(speaking.character,{kind:'met',subject:player.id,line:'和'+player.name+'打过招呼。',weight:1})
      }
    }
    if(topic==='nearby'&&speaking.kind==='guard'){
      characters.observe(speaking.character,{kind:'encounter',subject:player.id,line:'上回你问满天星怎么走，后来找到那条小吃街了吗？',weight:1})
      speaking.pointAfter=true
    }
    if(topic==='nearby' && speaking.shop && speaking.shop.kind!=='print'){
      viewer.explorer.addMeal();ask.hidden=true
    }
    turn=null
    for(const button of topics)button.disabled=false
  }
  ask.onclick=()=>reply('nearby')
  poster.onclick=()=>reply('poster')
  document.getElementById('askLife').onclick=()=>reply('life')
  document.getElementById('askPast').onclick=()=>reply('past')
  meet.onclick=async()=>{
    const a=speaking
    if(!a)return
    meet.disabled=true
    const ok=await street.joinRide(a.person.name)
    if(speaking===a){
      meet.disabled=false;meet.hidden=ok||!street.canInvite(a.person.name)
      speech.textContent=ok?'说好了，海报送到后在摊位旁碰面。':'这次没约上，稍后再看看集合情况。'
    }
  }
  join.onclick=()=>{
    if(!speaking)return
    const a=speaking,kind=companyLabel(a.beforeTalk)?a.beforeTalk:'wave'
    dialog.close()
    // The close event is queued by the browser. Release the conversation before starting the shared action.
    characters.stop(player,'talk');characters.stop(a.character,'talk')
    const duration=kind==='wave'?2000:6500
    if(!characters.act(player,kind,{target:a.character,duration}))return
    characters.act(a.character,kind,{target:player,duration})
    if(kind!=='wave'){
      a.companyUntil=performance.now()+duration;a.companion=player.position
      const line='上回我们一起'+activities[kind]+'，还记得吗？'
      characters.observe(a.character,{kind:'encounter',subject:player.id,line,weight:1})
      characters.observe(player,{kind:'encounter',subject:a.character.id,line:'和'+a.person.name+'一起'+activities[kind]+'。'})
    }
    viewer.explorer.tell(a.person.name+'和你一起'+activities[kind]+'。')
    viewer.invalidate()
  }
  dialog.addEventListener('close',()=>{
    turn?.abort();turn=null
    if (!speaking) return
    speaking.rested=(speaking.rested??0)+(performance.now()-speaking.pausedAt)*.001
    characters.stop(player,'talk');characters.stop(speaking.character,'talk')
    if(speaking.pointAfter&&!speaking.character.action){characters.act(speaking.character,'point',{duration:2800})}
    speaking.pointAfter=false
    speaking.pausedAt=null; speaking=null;street.speaking(null)
    viewer.explorer.resumeMouseLook(); viewer.invalidate()
  })
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented||command(e.code)!=='KeyF'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||
        e.target.closest?.('input,textarea,[contenteditable=true]')) return
    if (dialog.open) { e.preventDefault(); dialog.close() }
  })
  return {get speaker(){return speaking},select(a){nearest=a},
    leaveForMeeting(){if(speaking&&dialog.open){viewer.explorer.tell(speaking.person.name+'看了看时间，要去集合了。');dialog.close()}}}
}
