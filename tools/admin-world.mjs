import {createHash,randomUUID,timingSafeEqual} from 'node:crypto'
import {spawnPoints} from '../src/campus/spawns.js'
import {streetRegulars} from '../src/campus/street-day.js'
import {residentNames} from '../src/campus/residents.js'
import {customClock,parseShanghaiInput,realClock,shanghaiInput,weatherNames,worldTimestamp} from '../src/campus/world-settings.js'

const denied=(text,status=403)=>Object.assign(new Error(text),{status})
const digest=s=>createHash('sha256').update(s).digest()
const coords=s=>[s.x,s.y,s.z].map(x=>x.toFixed(1)).join(', ')
const line=(id,p)=>p.state?p.state.name+'  #'+id.slice(0,8)+'  ('+coords(p.state)+')  '+p.state.action:'尚未入场'
export function adminWorld(peers,send,{key=process.env.CAMPUS_ADMIN_KEY,now=Date.now}={}){
  const secret=key?digest(key):null,attempts=new Map(),pending=new Map(),paused=new Set()
  let clock=realClock(),weather='clear'
  const snapshot=()=>({clock,weather,paused:[...paused],serverTime:now()})
  function broadcast(type,data){for(const p of peers.values())send(p.res,type,data)}
  function announce(text,kind='system'){
    broadcast('announcement',{id:randomUUID(),kind,text})
  }
  function update(text){
    broadcast('environment',snapshot());announce(text)
    return {text}
  }
  const online=()=>[...peers].filter(([,p])=>p.state)
  function target(value){
    const list=online().filter(([id,p])=>value.startsWith('#')?id.startsWith(value.slice(1).toLowerCase()):p.state.name===value)
    if(!value||!list.length)throw Error('找不到已入场的玩家。输入 /players 查看。')
    if(list.length>1)throw Error('匹配到多名玩家，请使用 /players 中的 #ID。')
    return list[0]
  }
  function login(peer,password,ip){
    if(!secret)throw denied('此服务尚未配置管理员密钥。',503)
    const t=now()
    for(const [address,a] of attempts)if(a.until<=t)attempts.delete(address)
    const attempt=attempts.get(ip)??{count:0,until:t+60000}
    if(attempt.count>=5)throw denied('尝试过于频繁，请在一分钟后重试。',429)
    if(typeof password!=='string'||!timingSafeEqual(secret,digest(password))){
      attempt.count++;attempts.set(ip,attempt);throw denied('管理员密钥不正确。')
    }
    attempts.delete(ip);peer.admin=true
    return {text:'已登录管理员控制台。输入 /help 查看指令。'}
  }
  function teleport(id,p,dest){
    if(p.seat)throw Error('请先让待传送玩家停车并下车。')
    if(pending.has(id))throw Error('该玩家还有一次传送尚未完成。')
    const ticket=randomUUID()
    return new Promise(resolve=>{
      const finish=text=>{clearTimeout(timer);pending.delete(id);resolve({text})}
      const timer=setTimeout(()=>finish('玩家未确认传送，请重试。'),5500)
      pending.set(id,{ticket,finish})
      send(p.res,'teleport',{ticket,dest})
    })
  }
  function changeTime(arg){
    const t=now(),instant=worldTimestamp(clock,t),local=shanghaiInput(instant)
    if(!arg)return {text:'校园时间 '+local.replace('T',' ')+' · '+(clock.mode==='real'?'上海实时':clock.rate+' 倍速')}
    if(arg==='real')clock=realClock()
    else if(arg==='pause')clock=customClock(instant,0,t)
    else if(/^rate (0|1|30|120)$/.test(arg))clock=customClock(instant,Number(arg.slice(5)),t)
    else{
      const match=/^(?:(\d{4}-\d\d-\d\d)[ T])?([01]?\d|2[0-3]):([0-5]\d)$/.exec(arg)
      const selected=match?parseShanghaiInput((match[1]??local.slice(0,10))+'T'+match[2].padStart(2,'0')+':'+match[3]):NaN
      if(!Number.isFinite(selected))throw Error('用法 /time [YYYY-MM-DD] HH:MM、/time real、/time pause 或 /time rate 0|1|30|120。')
      clock=customClock(selected,1,t)
    }
    return update(clock.mode==='real'?'校园时间已恢复为上海实时。':'校园时间已调至 '+shanghaiInput(worldTimestamp(clock,t)).replace('T',' ')+' · '+clock.rate+' 倍速。')
  }
  async function execute(id,peer,body,ip){
    if(body.ack){
      const job=pending.get(id)
      if(!job||job.ticket!==body.ack)throw Error('传送请求已失效。')
      if(body.landed&&['x','y','z'].every(k=>Number.isFinite(body.landed[k]))){
        job.finish('已传送 '+peer.state.name+' 至 ('+coords(body.landed)+')。')
      }else job.finish('传送未完成。请待玩家下车、完成交互，或换一个可落脚的位置。')
      return {}
    }
    const cmd=body.command,arg=typeof body.arg==='string'?body.arg.trim():''
    if(cmd==='login')return login(peer,body.password,ip)
    if(!peer.admin)throw denied('请先输入 /login 登录管理员控制台。')
    if(cmd==='logout'){peer.admin=false;return {text:'已退出管理员控制台。'}}
    if(cmd==='players'){
      const list=online()
      return {text:'已入场 '+list.length+' 人 · 菜单中 '+(peers.size-list.length)+' 人\n'+list.map(([k,p])=>line(k,p)).join('\n')}
    }
    if(cmd==='where')return {text:arg?line(...target(arg)):peer.state?line(id,peer):'尚未入场。'}
    if(cmd==='places')return {text:spawnPoints.map(([name,x,z],i)=>'@'+(i+1)+' '+name+'  ('+x+', '+z+')').join('\n')}
    if(cmd==='tp'||cmd==='bring'){
      if(!peer.state)throw Error('请先进入校园。')
      let who=id,p=peer,dest
      if(cmd==='bring'){
        const selected=target(arg)
        who=selected[0];p=selected[1]
        if(who===id)throw Error('你已经在这里。')
        dest=peer.state
      }else if(/^@[1-5]$/.test(arg)){
        const [,x,z,yaw]=spawnPoints[Number(arg[1])-1];dest={x,y:.11,z,yaw}
      }else if(/^-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?$/.test(arg)){
        const [x,z]=arg.split(/\s+/).map(Number)
        if(Math.abs(x)>840||Math.abs(z)>805)throw Error('位置超出校园地图范围。')
        dest={x,z,y:.11,yaw:peer.state.yaw}
      }else dest=target(arg)[1].state
      const {x,y,z,yaw}=dest
      return teleport(who,p,{x,y,z,yaw})
    }
    if(cmd==='time')return changeTime(arg)
    if(cmd==='weather'){
      if(!arg)return {text:'校园天气 · '+weatherNames[weather]}
      if(!Object.hasOwn(weatherNames,arg))throw Error('可选天气 clear、cloudy、fog、rain。')
      weather=arg;return update('校园天气已切换为'+weatherNames[weather]+'。')
    }
    if(cmd==='announce'){
      if(!arg||Array.from(arg).length>160||/[\u0000-\u001f\u007f]/u.test(arg))throw Error('公告需为 1–160 字的单行文本。')
      announce(arg,'admin');return {text:'公告已发送。'}
    }
    if(cmd==='npc'){
      const control=/^(pause|resume)\s+(.+)$/.exec(arg)
      if(!control)return {inspect:arg}
      const [,op,name]=control
      if(name!=='all'&&!residentNames.includes(name))throw Error('查无此居民。输入 /npc all 查看姓名。')
      if(streetRegulars.includes(name))throw Error('该居民参与友四剧情调度，可以查询状态。')
      const names=name==='all'?residentNames.filter(n=>!streetRegulars.includes(n)):[name]
      for(const n of names){if(op==='pause')paused.add(n);else paused.delete(n)}
      broadcast('environment',snapshot())
      return {text:(op==='pause'?'已暂停':'已恢复')+(name==='all'?names.length+' 名常驻居民':name)+'的日常行动。'}
    }
    throw Error('未知指令。输入 /help 查看用法。')
  }
  async function handler(req,res){
    const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(data))
    if(req.method!=='POST')return reply(405,{text:'需要 POST 请求。'})
    try{
      if(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host)return reply(403,{text:'来源不匹配。'})
      const chunks=[];let size=0
      for await(const c of req){size+=c.length;if(size>4096)return reply(413,{text:'请求过长。'});chunks.push(c)}
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8')),p=peers.get(body.id)
      if(!p||p.token!==body.token)return reply(403,{text:'联机会话已断开，请重新连接。'})
      const result=await execute(body.id,p,body,req.socket?.remoteAddress??'local')
      reply(200,result)
    }catch(e){reply(e.status??400,{text:e instanceof SyntaxError?'指令格式无效。':e.message})}
  }
  return {snapshot,handler,execute,disconnect(id){pending.get(id)?.finish('目标玩家已离线。')}}
}
