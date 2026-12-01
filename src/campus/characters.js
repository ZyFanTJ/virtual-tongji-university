// Gameplay state has no dependency on input devices, the renderer or a network session.
// A controller proposes an action. Both human input and resident routines use these rules.
export const activities = {
  idle:'站着歇脚', walk:'步行', jog:'慢跑', stretch:'拉伸', bike:'骑车', car:'开车', jump:'跳跃', swim:'游泳', fly:'飞行', meal:'拿着餐盒', eat:'吃东西',
  talk:'交谈', wave:'挥手', shake:'握手', dance:'跳舞', wait:'等人', look:'观察周围', checkTime:'看时间', sketch:'画速写', photo:'拍照',
  read:'翻看笔记', service:'整理柜台', bind:'装订资料', patrol:'巡视校门', inspect:'检查车辆', point:'指路',
  take:'拿起物品', give:'递交物品', put:'放下物品', watch:'留意动静', rest:'休息', sniff:'嗅闻',
  pet:'抚摸', play:'玩球', feed:'喂食', nuzzle:'蹭手', chase:'追球',
}
export const personalGestures=['wave','sketch','photo','inspect','look','read','wait','take','give','put','feed','pet','play']
const human = Object.keys(activities).filter(k=>!['sniff','nuzzle','chase','bind','service','patrol'].includes(k))
const animal = ['idle','walk','watch','rest','eat','sniff','nuzzle','chase']
const storeKey='jiading.characters.v1'

export function createCharacters({storage,now=()=>performance.now(),date=()=>Date.now()}={}){
  const cast=new Map()
  function register(profile){
    const existing=cast.get(profile.id)
    if(existing)return existing
    let old
    try{old=JSON.parse(storage?.getItem(storeKey+'/'+profile.id))}catch{}
    const actor={...profile,capabilities:new Set(profile.species==='animal'?animal:[...human,...(profile.skills??[])]),
      routine:'idle',action:null,position:null,memories:Array.isArray(old?.memories)?old.memories.slice(-24):[],
      relationships:{...old?.relationships},milestones:{...old?.milestones},needs:{...old?.needs}}
    cast.set(actor.id,actor)
    return actor
  }
  function save(actor){
    const {memories,relationships,milestones,needs}=actor
    try{storage?.setItem(storeKey+'/'+actor.id,JSON.stringify({memories,relationships,milestones,needs}))}catch{}
  }
  function observe(actor,{kind,subject,line,source='self',weight=0,occasion,order}){
    if(occasion&&actor.memories.some(m=>m.occasion===occasion))return
    const entry={kind,subject,line,source,occasion,order,at:date()}
    if(kind==='favor'||kind==='encounter')actor.milestones[kind+'/'+subject]=entry
    actor.memories.push(entry)
    if(actor.memories.length>24)actor.memories.shift()
    if(weight&&subject)actor.relationships[subject]=Math.min(10,(actor.relationships[subject]||0)+weight)
    save(actor)
  }
  function recall(actor,subject,kind){
    return actor.memories.findLast(m=>m.subject===subject&&(!kind||m.kind===kind))??actor.milestones[kind+'/'+subject]
  }
  function current(actor){
    if(actor.action && now()>=actor.action.until)actor.action=null
    return actor.action?.kind??actor.routine
  }
  function canReach(actor,target,range){
    const a=actor.position,b=target?.position
    return !!a&&!!b&&Math.abs((a.y??0)-(b.y??0))<=1.5&&Math.hypot(a.x-b.x,a.z-b.z)<=range
  }
  function act(actor,kind,{target,range=3.6,duration=1800,priority=1}={}){
    current(actor)
    if(!actor.capabilities.has(kind)||target&&!canReach(actor,target,range)||actor.action?.priority>priority)return false
    actor.action={kind,target:target?.id,until:now()+duration,priority}
    return true
  }
  function routine(actor,kind){if(actor.capabilities.has(kind))actor.routine=kind}
  function stop(actor,kind){if(actor.action?.kind===kind)actor.action=null}
  return {register,observe,recall,current,canReach,act,routine,stop,save,date}
}
