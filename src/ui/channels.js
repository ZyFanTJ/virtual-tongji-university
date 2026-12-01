import {bindAdminConsole} from './admin-console.js'
import {bindAnnouncements} from './announcements.js'
import {profile} from '../campus/player-profile.js'
import {bindWorld} from '../viewer/multiplayer.js'
import {channels,validMessage} from '../campus/channel-message.js'
import {command,keyName} from './keymap.js'
import {touchLayout} from './touch-input.js'

export function bindChannels(viewer,actors,street,pets,characters,setConnection){
  const dialog=document.querySelector('#channels'),openButton=document.querySelector('#openChannels')
  const list=dialog.querySelector('ol'),form=dialog.querySelector('form'),input=form.querySelector('input'),nav=dialog.querySelector('nav')
  const dock=document.querySelector('#chatDock'),feed=dock.querySelector('ol')
  function paintDock(){
    const messages=history.filter(m=>m.channel===current).slice(-3)
    dock.dataset.empty=String(!messages.length)
    dock.querySelector('[data-channel]').textContent=(current==='nearby'?'附近频道 · 45 m':channels[current]+'频道')+(hiddenCount?' · '+hiddenCount:'')
    const lines=messages.map(m=>{
      const row=document.createElement('li'),who=document.createElement('b')
      who.textContent=m.sender;row.dataset.role=m.role;row.append(who,document.createTextNode(m.text));return row
    })
    if(!lines.length){const empty=document.createElement('li');empty.textContent='暂无消息';lines.push(empty)}
    feed.replaceChildren(...lines)
  }
  const endpoint=new URL(import.meta.env.BASE_URL+'__campus/chat',document.baseURI)
  const tab=typeof BroadcastChannel==='function'?new BroadcastChannel('jiading.channel.v1'):null
  const history=[],seen=new Set(),unread={campus:0,nearby:0,cycling:0}
  const id=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2)
  let current='campus',serverOnline=false,lastReply=0,hiddenCount=0
  const pending=new Map()
  async function deliver(m){
    if(!serverOnline)return
    try{const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m)})
      if(result.ok||result.status===400)pending.delete(m.id)
    }catch{}
  }
  const streamURL=new URL(endpoint);streamURL.searchParams.set('instance',id())
  const stream=new EventSource(streamURL)
  const request=bindWorld(viewer,stream,new URL('world',endpoint),street,(state,rtt)=>{
    const connected=state==='online',flush=connected&&!serverOnline
    serverOnline=connected
    setConnection(state,rtt)
    if(flush)for(const m of pending.values())deliver(m)
  })
  const consoleUI=bindAdminConsole({input,dialog,request,actors,pets,characters,viewer})
  bindAnnouncements(stream)
  stream.onmessage=e=>{try{receive(JSON.parse(e.data))}catch{}}
  if(tab)tab.onmessage=e=>receive(e.data)
  window.addEventListener('pagehide',e=>{if(!e.persisted){stream.close();tab?.close()}})
  function nearby(m){const p=viewer.explorer.position;return viewer.explorer.active&&Math.hypot(m.x-p.x,m.z-p.z)<=45}
  function receive(m){
    if(!validMessage(m)||seen.has(m.id))return
    seen.add(m.id);if(seen.size>480)seen.delete(seen.values().next().value)
    if(m.channel==='nearby'&&!nearby(m))return
    history.push(m);if(history.length>180)history.shift()
    if(current!==m.channel){unread[m.channel]++;hiddenCount++}
    paintDock();if(dialog.open)paint()
  }
  function publish(channel,sender,role,line,x,z,messageId=id()){ 
    const m={id:messageId,channel,sender,role,text:line,x,z,at:Date.now()}
    receive(m);tab?.postMessage(m)
    pending.set(m.id,m);if(pending.size>64)pending.delete(pending.keys().next().value)
    deliver(m)
  }
  function paint(){
    for(const b of nav.children){
      b.setAttribute('aria-pressed',String(b.value===current))
      b.textContent=channels[b.value]+(unread[b.value]?' · '+unread[b.value]:'')
    }
    list.replaceChildren()
    for(const m of history.filter(m=>m.channel===current)){
      const li=document.createElement('li'),who=document.createElement('b'),line=document.createElement('span')
      who.textContent=m.sender;line.textContent=m.text;li.dataset.role=m.role;li.append(who,line);list.append(li)
    }
    if(!list.children.length){
      const li=document.createElement('li');li.className='empty'
      li.textContent=current==='nearby'?'在步行视图中，附近 45 米内的角色能收到消息。':'这个频道还没有消息。';list.append(li)
    }
    list.scrollTop=list.scrollHeight
  }
  function select(channel){
    current=channel
    if(!history.some(m=>m.channel===channel)){
      const available=actors.filter(a=>!a.asleep&&(channel!=='cycling'||a.kind==='bike')&&(channel!=='nearby'||a.collider.active&&nearby(a)))
      if(available.length){
        const slot=Math.floor(Date.now()/300000),a=available[slot%available.length]
        publish(channel,a.person.name,'npc',a.person.habit,a.x,a.z,'hello-'+channel+'-'+slot+'-'+a.person.id)
      }
    }
    hiddenCount=Math.max(0,hiddenCount-unread[channel]);unread[channel]=0;paint();paintDock()
  }
  for(const [key,label] of Object.entries(channels)){
    const b=document.createElement('button');b.type='button';b.value=key;b.textContent=label;b.onclick=()=>select(key);nav.append(b)
  }
  function open(){
    if(document.querySelector('dialog[open]'))return
    viewer.explorer.pauseInput();dialog.showModal()
    if(document.pointerLockElement)document.exitPointerLock()
    select(current);if(!touchLayout.matches)input.focus()
  }
  openButton.onclick=open;dialog.querySelector('header button').onclick=()=>dialog.close()
  dialog.addEventListener('close',()=>{paintDock();viewer.explorer.resumeMouseLook()})
  document.addEventListener('keydown',e=>{
    const slash=e.key==='/'&&command(e.code)===e.code
    if((slash||command(e.code)==='KeyT')&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select,[contenteditable=true]')&&!document.querySelector('dialog[open]')){e.preventDefault();open();input.focus();if(slash){input.value='/';consoleUI.suggest()}}
  })
  function label(){dock.querySelector('kbd').textContent=keyName('KeyT');openButton.title=keyName('KeyT')+' · 聊天或切换频道'}
  label();paintDock();document.addEventListener('campuskeys',label)
  form.onsubmit=async e=>{
    e.preventDefault();if(await consoleUI.submit())return
    const text=input.value.trim();if(!text)return
    if(current==='nearby'&&!viewer.explorer.active){input.setCustomValidity('请先选择出生点进入校园。');input.reportValidity();input.setCustomValidity('');return}
    const p=viewer.explorer.position,channel=current;input.value=''
    publish(channel,profile.name,'player',text,p.x,p.z)
    const candidates=actors.filter(a=>!a.asleep&&(channel!=='cycling'||a.kind==='bike')&&
      (channel!=='nearby'||a.collider.active&&nearby(a)))
    if(!candidates.length||Date.now()-lastReply<1800)return
    const a=candidates.find(a=>text.includes(a.person.name))??candidates[Math.floor(Math.random()*candidates.length)]
    lastReply=Date.now()
    const line=/海报|骑行社集合/.test(text)&&street.active?street.witnessReply(a):/食堂|吃饭|饿/.test(text)?'友园四号楼对面就是秋谷苑小食堂。':
      /骑|车|路线/.test(text)?(a.kind==='bike'?'我常沿济海绕一圈。到商业街记得慢下来，人多。':a.person.habit):
      /过去|以前|故事/.test(text)?a.person.past:/你好|大家好|在吗/.test(text)?'你好，我是'+a.person.name+'。'+a.person.habit:
      a.person.habit
    setTimeout(()=>publish(channel,a.person.name,'npc',line,a.x,a.z),600+Math.random()*750)
  }
}

