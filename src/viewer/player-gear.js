import { BoxGeometry, BufferAttribute, Color, Group, InstancedMesh, Object3D, Mesh, MeshLambertMaterial, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { figure } from './figure.js'
import { fadeNearCamera } from './near-camera-fade.js'

export const activities=[
  {id:'walk',label:'步行',icon:'🥾'},
  {id:'bike',label:'骑车',icon:'🚲'},
  {id:'meal',label:'用餐',icon:'🍱'},
  {id:'car',label:'汽车',icon:'🚗'},
]
export const mealSeconds=1.65
const firstBite=.22,biteInterval=.265
export function biteNumber(seconds){
  return Math.max(0,Math.min(5,1+Math.floor((seconds-firstBite)/biteInterval)))
}
export function eatingPose(seconds){
  const envelope=Math.min(1,seconds/.21,Math.max(0,mealSeconds-seconds)/.24)
  return envelope*(.86+.14*Math.cos((seconds-firstBite)*2*Math.PI/biteInterval))
}
function coloredPart(geo,color) {
  const values=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<values.length;i+=3)color.toArray(values,i)
  return geo.setAttribute('color',new BufferAttribute(values,3))
}
let bikeTemplate
export function bicycle(){
  if(bikeTemplate)return bikeTemplate.clone(true)
  const material=fadeNearCamera(new MeshLambertMaterial({vertexColors:true}))
  const rider=[],cycle=[]
  for(const p of figure('bike',0)){
    const geometry=p.wheel?new TorusGeometry(1,.095,4,12).rotateY(Math.PI/2):new BoxGeometry()
    geometry.scale(p.w,p.h,p.d).rotateX(p.tilt).translate(p.x,p.y,p.z)
    ;(p.vehicle?cycle:rider).push(coloredPart(geometry,p.color))
  }
  const ride=new Group(),body=new Mesh(mergeGeometries(rider),material)
  ride.add(body,new Mesh(mergeGeometries(cycle),material));ride.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true});bikeTemplate=ride;return ride.clone(true)
}
export function playerGear(scene,camera){
  const material=new MeshLambertMaterial({vertexColors:true})
  const ride=bicycle(),body=ride.children[0]
  scene.add(ride)
  const trayParts=[]
  for(const [x,y,z,w,h,d,color] of [
    [0,0,0,.28,.06,.19,0x87573c],[-.057,.046,0,.137,.045,.16,0xf5e5c3],
    [.078,.048,.04,.075,.04,.06,0xb96c35],[.076,.055,-.036,.086,.05,.063,0x6e904d],
    [.088,.089,0,.009,.009,.24,0xd5ae77],[.111,.089,0,.009,.009,.24,0xd5ae77],
  ])trayParts.push(coloredPart(new BoxGeometry(w,h,d).translate(x,y,z),new Color(color)))
  const tray=new Mesh(mergeGeometries(trayParts),material)
  const hand=tray.clone()
  scene.add(camera,tray);camera.add(hand)
  const crumbs=new InstancedMesh(new BoxGeometry(),new MeshLambertMaterial(),9)
  crumbs.frustumCulled=false
  const fleck=new Object3D(),crumbTints=['#ecd7a6','#f2e6c7','#a8673c','#71904a']
  for(let i=0;i<crumbs.count;i++)crumbs.setColorAt(i,new Color(crumbTints[i%4]))
  scene.add(crumbs)
  function hide(){ride.visible=tray.visible=hand.visible=crumbs.visible=false}
  hide()
  return {hide,pose(feet,yaw,third,riding,holding,seconds,lean=0){
    ride.visible=riding;body.visible=false
    if(riding){ride.position.copy(feet);ride.rotation.set(0,yaw+Math.PI,-lean,'YXZ')}
    hand.visible=holding&&!third;tray.visible=holding&&third;crumbs.visible=false
    if(!holding)return
    const lift=eatingPose(seconds),reach=.32+lift*1.82
    hand.position.set(.23-lift*.14,-.27+lift*.16,-.48+lift*.18)
    hand.rotation.set(.12+lift*.38,0,-.10*lift)
    const side=.27-.10*lift,forward=.13+.52*Math.sin(reach)
    tray.position.set(feet.x+side*Math.cos(yaw)-forward*Math.sin(yaw),feet.y+1.33-.52*Math.cos(reach),feet.z-side*Math.sin(yaw)-forward*Math.cos(yaw))
    tray.rotation.set(.25*lift,yaw,0,'YXZ')
    const bite=biteNumber(seconds),age=seconds-firstBite-(bite-1)*biteInterval
    if(!bite||age<0||age>.25)return
    crumbs.visible=true
    const parent=third?scene:camera
    if(crumbs.parent!==parent)parent.add(crumbs)
    if(third){crumbs.position.set(feet.x,feet.y+1.50,feet.z);crumbs.rotation.y=yaw}
    else {crumbs.position.set(.08,-.12,-.34);crumbs.rotation.y=0}
    for(let i=0;i<crumbs.count;i++){
      const dir=i*2.40+bite*1.37,reach=age*(.42+(i%4)*.31)
      const y=age*(.38+(i%3)*.23)-4.8*age*age
      const size=(third?.038:.017)*(1+(i%3)*.17)*(1-age/.26)
      fleck.position.set(Math.cos(dir)*reach,y,-(third?.27:0)+Math.sin(dir)*reach*.6)
      fleck.rotation.set(dir+age*5,dir*.35,age*3);fleck.scale.set(size,size*.71,size)
      fleck.updateMatrix();crumbs.setMatrixAt(i,fleck.matrix)
    }
    crumbs.instanceMatrix.needsUpdate=true
  }}
}
