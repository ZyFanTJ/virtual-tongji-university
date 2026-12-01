import {AstroTime, Equator, Illumination, KM_PER_AU, Observer, Rotation_EQJ_HOR} from 'astronomy-engine'
import {MathUtils, Matrix3, Vector3} from 'three'
import catalog from './bright-stars.json' with {type:'json'}

// public/campus/campus.json, originWGS84. The model uses east / up / south.
export const observer=new Observer(31.28652,121.20945,0)
const radians=Math.PI/180
const names=new Map([
  [11767,'北极星'],[32349,'天狼星'],[30438,'老人星'],[69673,'大角星'],[91262,'织女星'],
  [24608,'五车二'],[24436,'参宿七'],[37279,'南河三'],[27989,'参宿四'],[97649,'牛郎星'],
  [21421,'毕宿五'],[65474,'角宿一'],[80763,'心宿二'],[102098,'天津四'],[113368,'北落师门'],
  [37826,'北河三'],[49669,'轩辕十四'],
])
export const planets=[
  ['Mercury','水星',.72],['Venus','金星',.65],['Mars','火星',1.43],
  ['Jupiter','木星',.83],['Saturn','土星',1.04],
]
export const stars=catalog.map(([hip,ra,dec,magnitude,bv])=>{
  const r=ra*radians,d=dec*radians
  return {hip,name:names.get(hip),magnitude,bv:bv??.65,
    equatorial:new Vector3(Math.cos(d)*Math.cos(r),Math.cos(d)*Math.sin(r),Math.sin(d))}
})
const guideStars=stars.filter(star=>star.name)

export function skyAt(instant){
  const time=new AstroTime(new Date(instant))
  const [a,b,c]=Rotation_EQJ_HOR(time,observer).rot
  // Astronomy Engine's horizontal components are north, west, up.
  const rotation=new Matrix3().set(-a[1],-b[1],-c[1], a[2],b[2],c[2], -a[0],-b[0],-c[0])
  function body(key){
    const {vec,dist}=Equator(key,time,observer,false,true)
    const equatorial=new Vector3(vec.x,vec.y,vec.z).normalize()
    return {equatorial,direction:equatorial.clone().applyMatrix3(rotation),distanceKm:dist*KM_PER_AU}
  }
  const sun=body('Sun'),moon=body('Moon')
  moon.fraction=Illumination('Moon',time).phase_fraction
  moon.radius=1737.4/moon.distanceKm
  return {instant,rotation,sun,moon,planets:planets.map(([key,name,bv])=>({
    ...body(key),name,bv,magnitude:Illumination(key,time).mag,
  }))}
}

export function skyConditions(sky,weather){
  const sunHeight=sky.sun.direction.y
  const dark=1-MathUtils.smoothstep(sunHeight,Math.sin(-16*radians),Math.sin(-2*radians))
  const moonlight=sky.moon.fraction*Math.max(0,sky.moon.direction.y)
  const transmission=({clear:1,cloudy:.36,fog:0,rain:0})[weather]??1
  return {transmission,limit:-3.5+8.4*dark-.8*moonlight-(1-transmission)*2.3,dark}
}
export function skyBearing(direction){
  const degrees=(Math.atan2(direction.x,-direction.z)/radians+360)%360
  return ['北','东北','东','东南','南','西南','西','西北'][Math.round(degrees/45)%8]+' '+Math.round(Math.asin(MathUtils.clamp(direction.y,-1,1))/radians)+'°'
}
export function observingTargets(sky,conditions){
  if(!conditions.transmission||!conditions.dark)return []
  const candidates=guideStars.map(s=>({...s,direction:s.equatorial.clone().applyMatrix3(sky.rotation)}))
  return [...candidates,...sky.planets].filter(({direction,magnitude})=>
    direction.y>.045 && magnitude<conditions.limit-.25/Math.max(.12,direction.y)+.25
  ).sort((a,b)=>a.magnitude-b.magnitude).slice(0,3)
}
