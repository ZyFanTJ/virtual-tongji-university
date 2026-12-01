import {activities} from '../campus/characters.js'

const commands=[
  ['help','','查看指令'],['login','','登录管理台'],['players','','在线人数与位置'],['where','玩家','查询坐标'],
  ['places','','查看传送点'],['tp','目标','传送到玩家、@点位或 X Z'],['bring','玩家','拉到我身边'],
  ['time','real','调整日期与时间，如 /time 2026-12-01 22:00'],['weather','clear','查询或调整天气'],['npc','near','查询居民或暂停日常行动'],
  ['announce','公告内容','全服公告'],['logout','','退出管理员'],
]
const help=commands.map(([cmd,arg,desc])=>'/'+cmd+(arg?' '+arg:'')+'　'+desc).join('\n')
const area={market:'满天星',star:'仰望星空',academic:'教学区',front:'校前区',field:'田径场',lake:'济海'}
function inspect(actors,pets,world,viewer,filter){
  const p=viewer.explorer.position
  const rows=actors.map(a=>({name:a.person.name,role:a.person.role,area:a.shop?.name??area[a.place]??'校园',
    active:a.collider.active,point:a.collider,character:a.character,sleep:a.asleep}))
  for(const pet of pets)rows.push({name:pet.character.name,role:'校园动物',area:'满天星',active:pet.root.visible,
    point:pet.root.position,character:pet.character})
  const active=rows.filter(r=>r.active)
  if(!filter)return '居民 '+actors.length+' 人 · 动物 '+pets.length+' 只 · 当前视野活动 '+active.length+'\n/npc near 附近 45 米　/npc all 名册　/npc 姓名 详情\n/npc pause 姓名　/npc resume 姓名'
  const results=rows.filter(r=>filter==='all'||(filter==='near'?r.active&&Math.hypot(r.point.x-p.x,r.point.z-p.z)<=45:r.name.includes(filter)))
  if(!results.length)return '没有匹配的角色。'
  return results.map(r=>{
    const state=viewer.pausedResidents?.has(r.name)?'管理员暂停':r.sleep?'休息中':!r.active?'视野外':activities[world.current(r.character)]??'活动中'
    const pos=r.active?'　('+[r.point.x,r.point.y,r.point.z].map(v=>v.toFixed(1)).join(', ')+')':''
    return r.name+' · '+r.role+' · '+r.area+' · '+state+pos
  }).join('\n')
}
export function bindAdminConsole({input,dialog,request,actors,pets,characters,viewer}){
  const hints=document.getElementById('commandHints'),reply=document.getElementById('consoleReply')
  let password=false,revision=0
  const placeholder=input.placeholder
  function passwordMode(value){
    password=value;input.value='';input.type=value?'password':'text'
    input.placeholder=value?'输入管理员密钥，回车登录':placeholder
    input.autocomplete=value?'current-password':'off'
    input.setAttribute('aria-label',value?'管理员密钥':'消息或指令')
    hints.hidden=true
  }
  function show(text){reply.hidden=false;reply.textContent=text;reply.scrollTop=0}
  function suggest(){
    const value=input.value
    const matches=commands.filter(([k])=>('/'+k).startsWith(value))
    hints.hidden=password||!value.startsWith('/')||!matches.length
    if(hints.hidden)return
    hints.replaceChildren(...matches.slice(0,6).map(([cmd,arg,desc])=>{
      const b=document.createElement('button');b.type='button';b.textContent='/'+cmd+' '+desc
      b.onclick=()=>{input.value='/'+cmd+(arg?' ':'');suggest();input.focus()}
      return b
    }))
  }
  input.addEventListener('input',suggest)
  dialog.addEventListener('close',()=>{revision++;passwordMode(false);reply.hidden=true})
  return {suggest,async submit(){
    const raw=input.value.trim()
    if(!password&&!raw.startsWith('/'))return false
    const ticket=++revision
    let body
    if(password){
      body={command:'login',password:input.value};passwordMode(false)
    }else{
      const [,cmd,arg='']=/^\/([^\s]*)\s*([\s\S]*)$/.exec(raw)
      input.value='';hints.hidden=true
      if(cmd===''||cmd==='help'){show(help);return true}
      if(cmd==='login'){passwordMode(true);show('输入启动终端显示的密钥，或服务端配置的密钥。');input.focus();return true}
      body={command:cmd.toLowerCase(),arg}
    }
    show('正在执行…')
    const result=await request(body)
    if(revision===ticket)show(Object.hasOwn(result,'inspect')?inspect(actors,pets,characters,viewer,result.inspect):result.text)
    return true
  }}
}
