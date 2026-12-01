export const rider='江澈', host='林栀'
export const itemNames={poster:'骑行社海报',meal:'打包餐盒',keys:'失物钥匙'}
export const anchors={
  print:[-1.55,1.65],printInside:[0,-2],grocery:[26.8,2],noodles:[37.52,2],lunch:[37.52,-2.7],
  lost:[20.5,3.5],stall:[45,7.5],racks:[6,7],pickup:[-.25,2.3],corner:[51,5],meet:[42,6],bench:[31,6],
}
const regulars={
  '乔禾':['printInside','bench','lunch','meet'],
  '陆舟':['bench','noodles','bench','grocery'],
  '林栀':['bench','grocery','meet','meet'],
  '方圆':['grocery','lunch','bench','printInside'],
  '江澈':['racks','grocery','corner','racks'],
  '陶然':['corner','racks','grocery','corner'],
}
const clockStops=[0,365,440,665,705,965,1010,1130,1200,1440]
function lerp(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
function walkPath(from,to,t){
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
export function streetPosition(name,minute,state){
  const route=regulars[name];if(!route)return
  const time=state.seconds
  if(state.active && (name===rider||name===host) && (!state.ending||time<state.finished+50)){
    if(name===host)return anchors.meet
    const print=anchors.pickup, corner=anchors.corner,meet=anchors.meet
    if(state.ending){
      return walkPath(state.riderAt??print,meet,Math.min(1,(time-state.finished)/23))
    }
    if(time<8)return print
    if(time<33)return walkPath(print,corner,(time-8)/25)
    if(time<110)return corner
    if(time<139)return walkPath(corner,print,(time-110)/29)
    return print
  }
  const delay=Object.keys(regulars).indexOf(name)*3, m=(minute+1440-delay)%1440
  const stops=[route[0],route[0],route[1],route[1],route[2],route[2],route[3],route[3],route[0],route[0]]
  const i=clockStops.findIndex((v,k)=>k>0&&m<v)-1
  const current=walkPath(anchors[stops[i]],anchors[stops[i+1]],(m-clockStops[i])/(clockStops[i+1]-clockStops[i]))
  if(state.ending&&(name===rider||name===host)&&time<state.finished+80){
    return walkPath(anchors.meet,current,(time-state.finished-50)/30)
  }
  return current
}
const storeKey='jiading.street.v1'
export function streetDay(storage){
  let data={active:false,seconds:0,ending:'',items:{poster:'print',meal:'lunch',keys:'lost'},dropped:{},witness:{},favors:{}}
  try{const old=JSON.parse(storage.getItem(storeKey));if(old?.items && old.witness && old.dropped && old.favors)Object.assign(data,old)}catch{}
  function save(){try{storage.setItem(storeKey,JSON.stringify(data))}catch{}}
  function start(){
    if(data.active)return false
    data.active=true;data.seconds=0;save();return true
  }
  function replay(){
    if(!data.ending)return false
    data.active=false;data.ending='';data.items.poster='print';data.witness={}
    delete data.dropped.poster;delete data.finished;delete data.riderAt
    return start()
  }
  function held(){return Object.keys(itemNames).find(id=>data.items[id]==='player')}
  function move(id,from,to,point){
    if(data.items[id]!==from || (to==='player' && held()))return false
    data.items[id]=to
    if(to==='ground')data.dropped[id]=point
    else delete data.dropped[id]
    save();return true
  }
  function remember(names,line){
    for(const name of names){
      const entries=data.witness[name]??=[]
      if(entries.at(-1)!==line)entries.push(line)
      if(entries.length>5)entries.shift()
    }
    save()
  }
  function finish(ending,at,from){
    if(!data.active||data.ending||!move('poster',from,ending==='stall'?'stallOwner':rider))return false
    data.ending=ending;data.finished=data.seconds;data.riderAt=[...at]
    if(ending!=='returned')data.favors[ending==='stall'?host:rider]='上次多亏你把海报送到了。下回一起骑车呀！'
    save();return true
  }
  function tick(dt,events){
    if(!data.active||(data.ending&&data.seconds>=data.finished+81))return
    const old=data.seconds,next=old+dt
    for(const [at,kind,place] of [[8,'left','print'],[33,'arrived','corner']]){
      if(!data.ending && old<at && next>=at){data.seconds=at;events(kind,anchors[place])}
    }
    data.seconds=next
    if(data.seconds>=139 && !data.ending && data.items.poster==='print'){
      if(finish('returned',anchors.pickup,'print'))events('returned',anchors.print)
    }
    if(Math.floor(old/5)!==Math.floor(data.seconds/5))save()
  }
  return {data,start,replay,move,held,remember,finish,tick,save}
}
