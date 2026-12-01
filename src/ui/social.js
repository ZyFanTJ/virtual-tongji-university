import {command,keyName,editing} from './keymap.js'
import {touchLayout} from './touch-input.js'

export function playerInteractions(viewer,nearby,perform){
  const dialog=document.querySelector('#social'),target=document.querySelector('#socialTarget'),toast=document.querySelector('#socialInvite')
  const feedback=document.querySelector('#socialFeedback'),buttons=dialog.querySelector('.socialChoices')
  const inviteBox=document.createElement('div');inviteBox.className='socialChoices';inviteBox.hidden=true;buttons.after(inviteBox)
  const note=document.createElement('span'),accept=document.createElement('button'),reject=document.createElement('button')
  accept.textContent='接受邀请';reject.textContent='婉拒';inviteBox.append(note,accept,reject)
  let invite=null,busy=false,lastOptions=''
  function refresh(){
    const players=nearby(),signature=JSON.stringify(players.map(p=>[p.id,p.name]))
    if(lastOptions!==signature){
      lastOptions=signature;const old=target.value
      target.replaceChildren(new Option('周围所有人',''))
      for(const p of players)target.add(new Option(p.name,p.id))
      if(players.some(p=>p.id===old))target.value=old
    }
    const other=players.find(p=>p.id===target.value)
    const handshake=buttons.querySelector('[value=shake]')
    handshake.disabled=!other||other.distance>1.65
    handshake.title='靠近到 1.65 米以内即可邀请握手'
    if(!busy)feedback.textContent=other?other.distance.toFixed(1)+' 米'+(other.distance>1.65?' · 再靠近一些可以握手。':''):'可向周围挥手或独自跳舞。'
  }
  viewer.explorer.addInteraction(()=>{
    if(!['walk','idle'].includes(viewer.explorer.networkState()?.action))return null
    const player=nearby()[0]
    return player&&player.distance<=3.6?{distance:player.distance,label:'与'+player.name+'互动',use:()=>open(player.id)}:null
  })
  function open(id=''){
    const menu=document.querySelector('#movementSettings')
    if(menu.open)menu.close()
    if(!viewer.explorer.active){viewer.explorer.tell('请先进入步行视图');return}
    if(document.querySelector('dialog[open]'))return
    viewer.explorer.pauseInput();refresh();target.value=id;refresh();dialog.showModal()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  document.getElementById('openSocial').onclick=()=>open()
  toast.onclick=()=>open();target.onchange=refresh
  const ticker=setInterval(()=>{if(dialog.open&&!busy)refresh()},700)
  window.addEventListener('pagehide',e=>{if(!e.persisted)clearInterval(ticker)})
  document.addEventListener('keydown',e=>{
    if(command(e.code)!=='KeyH'||e.repeat||editing(e)||e.altKey||e.ctrlKey||e.metaKey)return
    if(dialog.open){e.preventDefault();dialog.close();return}
    if(viewer.explorer.active&&!document.querySelector('dialog[open]')){e.preventDefault();open()}
  })
  async function run(payload,success){
    if(busy)return
    busy=true
    try{
      const ok=await perform(payload)
      if(ok){dialog.close();if(success)viewer.explorer.tell(success)}
      else viewer.explorer.tell('互动未开始，请确认双方站在附近且已停稳')
    }finally{busy=false}
  }
  buttons.onclick=e=>{
    const kind=e.target.closest('button')?.value;if(!kind)return
    run({command:'act',kind,target:target.value||null},target.value&&kind!=='wave'?'已向对方发出邀请':'')
  }
  accept.onclick=()=>{if(invite)run({command:'accept',invitation:invite.id})}
  reject.onclick=()=>{if(invite)run({command:'reject',invitation:invite.id})}
  function clear(){invite=null;toast.hidden=inviteBox.hidden=true}
  dialog.addEventListener('close',()=>viewer.explorer.resumeMouseLook())
  return {clear,receive(data){
    if(data.type==='clear'){if(data.id===invite?.id)clear();return}
    if(data.type==='note'){viewer.explorer.tell(data.message);return}
    if(data.type!=='invite')return
    invite=data;const line=data.name+' 邀请你'+(data.kind==='shake'?'握手':'一起跳舞')
    note.textContent=line;toast.firstElementChild.textContent=touchLayout.matches?line:line+' · '+keyName('KeyH')+' 查看'
    toast.hidden=inviteBox.hidden=false
  }}
}
