export const rider='江澈', host='林栀'
export const itemNames={poster:'骑行社海报',meal:'打包餐盒',keys:'失物钥匙'}
export const anchors={
  print:[-1.55,1.65],visit:[-1.37,3.97],printInside:[0,-2],grocery:[26.8,2],noodles:[37.52,2],lunch:[37.52,-2.7],
  lost:[20.5,3.5],stall:[45,7.5],racks:[6,7],pickup:[-.1,2.8],corner:[51,5],meet:[42,6],bench:[31,6],
}
const regulars={
  '乔禾':['printInside','bench','lunch','meet'],
  '陆舟':['bench','noodles','bench','grocery'],
  '林栀':['bench','grocery','meet','meet'],
  '方圆':['grocery','lunch','bench','printInside'],
  '江澈':['racks','grocery','corner','racks'],
  '陶然':['corner','racks','grocery','corner'],
}
// Give people sharing a destination separate places to stand. Keep the doorway clear
// and reserve the meeting point itself for the two event participants.
export const streetRegulars=Object.keys(regulars)
const dailyStops={}
const assigned=new Map()
for(const [name,route] of Object.entries(regulars)){
  const points={}
  dailyStops[name]=route.map(tag=>{
    if(points[tag])return points[tag]
    const slot=assigned.get(tag)??0
    assigned.set(tag,slot+1)
    const [x,z]=anchors[tag]
    if(tag==='printInside'||tag==='lunch'){
      points[tag]=[x,z-slot*.9]
    }else{
      const dx=(slot%2===1?-1:1)*Math.ceil(slot/2)
      points[tag]=[x+dx*1.1+(tag==='meet'?1.9:0),z+Math.floor(slot/3)*.85+(tag==='corner'?2.2:0)]
    }
    return points[tag]
  })
}
// Use seconds for ordinary errands as well as the event. A clock set to sunset
// or accelerated for photography should not stop a pedestrian or speed up a bike.
const errands=new Map()
for(const [id,[name,stops]] of Object.entries(dailyStops).entries()){
  const legs=[],lane=2.9+id*.55,pace=name===rider||name==='陶然'?2.25:1.12+id*.055
  let end=0
  function visit(a,b,wait=0){
    const travel=Math.hypot(a[0]-b[0],a[1]-b[1])/pace
    if(!travel&&!wait)return
    legs.push({a,b,start:end,travel,end:end+travel+wait});end+=travel+wait
  }
  for(let lap=0;lap<3;lap++)for(let i=0;i<stops.length;i++){
    const a=stops[i],b=stops[(i+1)%stops.length]
    const exit=[a[0],lane],entry=[b[0],lane]
    visit(a,exit);visit(exit,entry);visit(entry,b,4+(id*7+i*5+lap*3)%12)
  }
  errands.set(name,{legs,period:end,offset:id*31})
}
function lerp(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
function walkPath(from,to,t){
  if(from[0]===to[0]&&from[1]===to[1])return from
  // Cross the doorway perpendicular to the facade before following the sidewalk.
  const route=[from,[from[0],Math.max(2.4,from[1])],[to[0],Math.max(2.4,to[1])],to]
  const lengths=route.slice(1).map((p,i)=>Math.hypot(p[0]-route[i][0],p[1]-route[i][1]))
  let left=t*lengths.reduce((n,v)=>n+v,0)
  for(let i=0;i<lengths.length;i++){
    if(lengths[i] && left<lengths[i])return lerp(route[i],route[i+1],left/lengths[i])
    left-=lengths[i]
  }
  return to
}
// After checking the print shop, the rider searches the public stretch to the meeting point.
const searchStart=139,searchCycle=76,legTime=30,waitTime=8
function searchPosition(seconds){
  const phase=(seconds-searchStart)%searchCycle
  const progress=Math.max(0,Math.min(1,(phase-waitTime)/legTime,(searchCycle-phase)/legTime))
  return lerp(anchors.pickup,anchors.meet,progress)
}
function findPoster(data,from,until){
  const point=itemPoint(data,'poster')
  if(until<searchStart||!point||point[2]>1.5||point[1]<1.3)return
  const [x,z]=anchors.pickup,dx=anchors.meet[0]-x,dz=anchors.meet[1]-z
  const fraction=Math.max(0,Math.min(1,((point[0]-x)*dx+(point[1]-z)*dz)/(dx*dx+dz*dz)))
  if(Math.hypot(point[0]-x-fraction*dx,point[1]-z-fraction*dz)>1.9)return
  const start=Math.max(searchStart,from)
  if(near(searchPosition(start),point,1.9))return start
  const crossings=[waitTime+fraction*legTime,searchCycle-fraction*legTime]
  for(let i=0;i<crossings.length;i++){
    const first=searchStart+crossings[i]
    crossings[i]=first+Math.max(0,Math.ceil((start-first)/searchCycle))*searchCycle
  }
  const time=Math.min(...crossings)
  if(time<=until)return time
}
export function departureTime(state){return state.finished+(state.departDelay??27)}
export function waitingForGuests(data){return !!data.ending&&data.seconds<departureTime(data)&&Object.values(data.attendees).some(a=>a.status==='expected')}
export function streetEnd(state){return departureTime(state)+54}
export function streetPosition(name,minute,state,wallSeconds=Date.now()/1000){
  const route=dailyStops[name];if(!route)return
  const time=state.seconds
  if(state.active && (name===rider||name===host) && (!state.ending||time<departureTime(state)+23)){
    const together=state.ending && time>=departureTime(state)
    if(together){
      const [x,z]=walkPath(anchors.meet,anchors.racks,Math.min(1,(time-departureTime(state))/20))
      return name===host?[x-.9,z+1.15]:[x,z]
    }
    if(name===host)return [anchors.meet[0]-.9,anchors.meet[1]+1.15]
    const print=anchors.pickup, corner=anchors.corner,meet=anchors.meet
    if(state.ending){
      return walkPath(state.riderAt??print,meet,Math.min(1,(time-state.finished)/23))
    }
    if(time<8)return print
    if(time<33)return walkPath(print,corner,(time-8)/25)
    if(time<110)return corner
    if(time<139)return walkPath(corner,print,(time-110)/29)
    return searchPosition(time)
  }
  const plan=errands.get(name),phase=(wallSeconds+plan.offset)%plan.period
  const leg=plan.legs.find(l=>phase<l.end)
  const current=leg.travel?lerp(leg.a,leg.b,Math.min(1,(phase-leg.start)/leg.travel)):leg.b
  if(state.ending&&(name===rider||name===host)&&time<streetEnd(state)){
    return walkPath(name===host?[anchors.racks[0]-.9,anchors.racks[1]+1.15]:anchors.racks,current,Math.min(1,(time-departureTime(state)-23)/30))
  }
  return current
}
const storeKey='jiading.street.v1'
export const recipient={poster:rider,meal:'陆舟',keys:'陶然'}
const home={poster:'print',meal:'lunch',keys:'lost'}
export function itemPoint(data,id){
  switch(data.items[id]){
    case 'ground':return data.dropped[id]
    case 'print':return [...anchors.print,.88]
    case 'lunch':return [anchors.lunch[0]-1.6,-1.94,.83]
    case 'lost':return [...anchors.lost,.025]
    default:return null
  }
}
const near=(a,b,r)=>a&&b&&Math.abs((a[2]??0)-(b[2]??0))<1.6&&Math.hypot(a[0]-b[0],a[1]-b[1])<=r
// An item has exactly one location. Player input and autonomous residents use the same
// transfer rules, including range, expected owner and the receiver's free hand.
export function transferItem(data,{id,from,to,at,target,receiver=false,point}){
  if(!Object.hasOwn(home,id)||data.items[id]!==from||from===to||!near(at,target,3.4))return false
  if(receiver&&Object.values(data.items).includes(to))return false
  data.items[id]=to
  if(to==='ground')data.dropped[id]=[...point]
  else delete data.dropped[id]
  return true
}
export function streetDay(storage){
  const data={active:false,seconds:0,ending:'',items:{...home},dropped:{},witness:{},favors:{},events:[],attendees:{},revision:0,run:0}
  try{const old=JSON.parse(storage.getItem(storeKey));if(old?.items && old.witness && old.dropped && old.favors)Object.assign(data,old)}catch{}
  // Completed v1 saves represented a posted poster by leaving it in the rider's hands.
  if(data.ending&&data.seconds>=data.finished+23&&data.items.poster===rider)data.items.poster='stallOwner'
  function save(){try{storage?.setItem(storeKey,JSON.stringify(data))}catch{}}
  function held(who='player'){return Object.keys(itemNames).find(id=>data.items[id]===who)}
  function emit(kind,by,uv,extra={}){
    data.events.push({seq:++data.revision,kind,by,uv:[...uv],seconds:data.seconds,wallSeconds:Date.now()/1000,...extra})
    if(data.events.length>32)data.events.shift()
    save();return true
  }
  function finish(ending,minute){
    data.riderAt=[...streetPosition(rider,minute,data)]
    data.ending=ending;data.finished=data.seconds
    data.departDelay=Object.keys(data.attendees).length?65:27
  }
  function command(cmd,who,name,at,minute){
    const {kind,id}=cmd
    if(kind==='start'||kind==='replay'){
      if(!near(at,anchors.print,18)||(kind==='start'?data.active:!data.ending||waitingForGuests(data)))return false
      Object.assign(data,{active:true,seconds:0,ending:'',witness:{},attendees:{},events:[],run:data.run+1})
      data.items.poster='print';delete data.dropped.poster;delete data.finished;delete data.riderAt
      return emit('start',rider,anchors.print)
    }
    if(kind==='joinRide'){
      const organizer=cmd.organizer
      if(!data.active||data.ending||data.attendees[who]||![host,rider].includes(organizer)||
         !near(at,streetPosition(organizer,minute,data),3.6))return false
      data.attendees[who]={name,status:'expected'}
      return emit(kind,who,at,{name,organizer,minute})
    }
    if(kind==='arrive'){
      if(!data.ending||data.items.poster!=='stallOwner'||data.seconds>departureTime(data)||
         data.attendees[who]?.status!=='expected'||!near(at,anchors.meet,5))return false
      data.attendees[who].status='arrived'
      return emit(kind,who,at,{name,minute})
    }
    if(!Object.hasOwn(home,id)||id==='poster'&&(!data.active||data.ending))return false
    const owner=data.items[id],to=kind==='stall'?'stallOwner':recipient[id]
    let target
    if(kind==='pick'){
      target=itemPoint(data,id)
      if(!transferItem(data,{id,from:owner,to:who,at,target,receiver:true}))return false
    }else if(kind==='drop'){
      target=at
      if(owner!==who||!transferItem(data,{id,from:who,to:id==='poster'&&near(at,anchors.print,2.5)?'print':'ground',at,target,point:at}))return false
    }else if(kind==='give'||kind==='stall'){
      if(kind==='stall'&&id!=='poster')return false
      target=kind==='stall'?anchors.stall:streetPosition(recipient[id],minute,data)
      if(!transferItem(data,{id,from:who,to,at,target,receiver:kind==='give'}))return false
      if(id==='poster')finish(kind==='stall'?'stall':'rider',minute)
    }else return false
    return emit(kind,who,at,{id,name,minute})
  }
  function release(who){
    if(data.attendees[who]?.status==='expected'){
      delete data.attendees[who];data.revision++;save()
    }
    const id=held(who)
    if(!id)return
    data.items[id]=home[id];delete data.dropped[id]
    emit('returnItem',who,itemPoint(data,id),{id})
  }
  function tick(dt){
    if(!data.active||(data.ending&&data.seconds>=streetEnd(data)))return
    const old=data.seconds,next=old+dt
    for(const [at,kind,place] of [[8,'left','print'],[33,'arrived','corner']]){
      if(!data.ending && old<at && next>=at){data.seconds=at;emit(kind,rider,anchors[place])}
    }
    const found=data.ending?undefined:findPoster(data,old,next)
    if(found!==undefined){
      const target=itemPoint(data,'poster'),from=data.items.poster
      if(transferItem(data,{id:'poster',from,to:rider,at:searchPosition(found),target,receiver:true})){
        data.seconds=found;finish('returned',0);emit(from==='ground'?'found':'returned',rider,target)
      }
    }
    if(data.ending&&next>=data.finished+23&&data.items.poster===rider){
      data.seconds=Math.max(old,data.finished+23)
      if(transferItem(data,{id:'poster',from:rider,to:'stallOwner',at:anchors.meet,target:anchors.stall})){
        emit('posted',rider,anchors.stall)
      }
    }
    data.seconds=next
    if(Math.floor(old/5)!==Math.floor(data.seconds/5))save()
  }
  return {data,held,command,release,tick,save}
}
