import {avenuePoint} from './avenue.js'

// Centre lines are in the same metre coordinates as the campus roads. Junctions
// are shared, but each resident chooses their own turning points and stopping places.
export const routes=[
  {place:'market',points:[[257,-291.4],[304,-296.3],[349,-301],[397,-306.1]],kinds:['student','student','bike','student','student']},
  {place:'market',points:[[407,-353],[412,-324],[417,-294]],kinds:['cart','bike']},
  {place:'market',points:[[263,-379],[239,-342],[217,-311],[198,-282]],kinds:['bike','cart']},
  {place:'star',points:[[146,-224],[130,-198],[111,-165],[94,-143]],kinds:['cart','bike']},
  {place:'lake',points:[[-163,5],[-161,44],[-159,83],[-157.5,114]],kinds:['student','bike','student']},
  {place:'lake',points:[[-162,116],[-183,121],[-202,130.6]],kinds:['cart']},
  {place:'academic',points:[[-225,161],[-197,185],[-162,216]],kinds:['cart','bike']},
  {place:'front',points:[[235,226],[267,226],[309,226]],kinds:['student','student','bike']},
  {place:'front',points:[[241,2],[285,33],[344,74]],kinds:['cart','bike']},
  {place:'market',points:[[261,-293],[291,-296],[327,-300],[360,-303.5],[391,-306.5]],kinds:['student','student','student','student']},
  {place:'front',points:[avenuePoint(-551,-7),avenuePoint(-532,-7),avenuePoint(-510,-7),avenuePoint(-491,-9)],kinds:['student','student','student','bike']},
  {place:'star',points:[avenuePoint(-73,7),avenuePoint(-52,7),avenuePoint(-30,6),avenuePoint(-15,6)],kinds:['student','student','student']},
  {place:'lake',points:[[-164,15],[-162.5,59],[-161,92],[-160,111],[-181,119]],kinds:['student','student','student']},
  {place:'academic',points:[[-236,155],[-214,172],[-190,192],[-166,212]],kinds:['student','student']},
  {place:'front',points:[[133,227],[166,227],[205,227],[244,227],[270,227]],kinds:['student','student','bike']},
  {place:'field',circuit:true,points:[[153,-413],[137.4,-390.1],[138.3,-385.7],[136.9,-378.5],[138.9,-365.4],[142.4,-358.4],[147.4,-351.3],[156.3,-343.3],[166.8,-337.4],[177.3,-334.6],[190.5,-337.2],[204.1,-343.5],[271,-443.9],[266.9,-448.9],[265,-458.4],[259.8,-469.1],[253.6,-475.9],[247.3,-480.8],[239.1,-485.1],[230.4,-487.1],[223.5,-487.3],[212.2,-485.1],[204.1,-488],[183.1,-457.1]],kinds:['student','student','student','student']},
]

function random(seed){
  let state=seed>>>0
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
}
const between=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
function lane(points,width,closed){
  return points.map((p,i)=>{
    const a=points[i-1]??(closed?points.at(-1):p),b=points[i+1]??(closed?points[0]:p)
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
    return [p[0]+width*dz/length,p[1]-width*dx/length]
  })
}
export function residentPath(spec,id,kind,day=Math.floor(Date.now()/86400000)){
  const choose=random(Math.imul(id+1,2654435761)^day)
  const {points,circuit}=spec,cycling=kind==='bike',bus=kind==='cart'
  const speed=(bus?4.2:cycling?3.6:spec.place==='field'?2.45:1.28)*(.83+choose()*.35)
  const width=(bus ? .95 : cycling ? .7 : .55)+choose()*(bus ? .3 : .9)
  const legs=[]
  let duration=0
  const stopActions=bus?['wait','checkTime']:cycling?['inspect','look']:spec.place==='field'?['stretch','checkTime']:['interest','interest','look','checkTime']
  function leg(a,b,wait=0){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(length<.001)return
    const time=length/speed
    const activity=wait?stopActions[Math.floor(choose()*stopActions.length)]:null
    legs.push({a,b,activity,start:duration,time,end:duration+time+wait,angle:Math.atan2(b[0]-a[0],b[1]-a[1])})
    duration+=time+wait
  }
  const home=between(points[0],points[1],choose()*.35)
  for(let lap=0;lap<4;lap++){
    const turn=between(points.at(-1),points.at(-2),bus?0:choose()*.8)
    const line=circuit?points:[home,...points.slice(1,-1),turn]
    const out=lane(line,width,circuit)
    const back=circuit?[]:lane(line,-width,false).reverse()
    const stops=new Set([bus?0:1+Math.floor(choose()*(out.length-1)),out.length-1])
    const both=[...out,...back]
    for(let i=0;i<both.length;i++){
      const to=(i+1)%both.length
      const wait=stops.has(to) && (bus||choose()>.24) ? (bus?6:2)+choose()*(bus?6:9) : 0
      leg(both[i],both[to],wait)
    }
  }
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
  const cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2
  const reach=Math.max(...points.map(p=>Math.hypot(p[0]-cx,p[1]-cz)))+width
  const offset=choose()*duration
  let index=0
  return {cx,cz,reach,speed,sample(seconds,actor){
    const t=((seconds+offset)%duration+duration)%duration
    if(t<legs[index].start||t>=legs[index].end)index=legs.findIndex(l=>t<l.end)
    const l=legs[index],progress=Math.min(1,(t-l.start)/l.time)
    actor.x=l.a[0]+(l.b[0]-l.a[0])*progress
    actor.z=l.a[1]+(l.b[1]-l.a[1])*progress
    actor.yaw=l.angle;actor.walking=progress<1
    actor.stopActivity=actor.walking?null:l.activity
  }}
}

