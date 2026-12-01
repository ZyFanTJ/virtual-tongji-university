import {Box3,MathUtils,BoxGeometry,BufferAttribute,Color,CylinderGeometry,Group,Mesh,MeshLambertMaterial,Vector3} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {body,place,touchesCircle} from './contacts.js'
import {fadeNearCamera} from './near-camera-fade.js'

export function fitSedan(model){
  const bounds=new Box3().setFromObject(model),size=bounds.getSize(new Vector3()),mid=bounds.getCenter(new Vector3())
  const frame=new Group()
  model.position.set(-mid.x,-bounds.min.y,-mid.z)
  model.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true})
  frame.add(model);frame.scale.set(1.82/size.x,1.48/size.y,4.08/size.z)
  frame.rotation.y=Math.PI
  return frame
}

export function carModel(loadSedan,invalidate=()=>{}){
  const car=new Group(),paint=new MeshLambertMaterial({vertexColors:true})
  const exteriorPaint=fadeNearCamera(paint.clone())
  const shell=[],cabin=[]
  function add(parts,geo,color,x,y,z){
    const tint=new Color(color),rgb=new Float32Array(geo.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i)
    geo.setAttribute('color',new BufferAttribute(rgb,3));parts.push(geo.translate(x,y,z))
  }
  function box(parts,c,x,y,z,w,h,d){add(parts,new BoxGeometry(w,h,d),c,x,y,z)}
  const blue='#447d89',trim='#374348',glass='#7697a2'
  box(shell,trim,0,.37,0,1.74,.20,3.98)
  box(shell,blue,0,.64,0,1.80,.42,4.04)
  box(shell,blue,0,.86,-1.26,1.72,.13,1.48);box(shell,blue,0,.87,1.41,1.69,.16,.95)
  box(shell,'#303a3b',0,.68,-2.025,.87,.17,.035)
  for(const side of [-1,1]){
    box(shell,'#f5ebc9',side*.65,.75,-2.03,.35,.15,.045)
    box(shell,'#b94c42',side*.68,.74,2.03,.31,.16,.04)
    box(shell,blue,side*.95,1.02,-.48,.19,.13,.23)
    for(const z of [-1.25,1.25]){
      add(shell,new CylinderGeometry(.35,.35,.19,12).rotateZ(Math.PI/2),'#2a3031',side*.84,.35,z)
      add(shell,new CylinderGeometry(.18,.18,.035,8).rotateZ(Math.PI/2),'#a6b2ae',side*.94,.35,z)
    }
    box(cabin,glass,side*.765,1.17,.15,.08,.49,1.66)
    box(cabin,trim,side*.80,1.18,.10,.08,.58,.09)
    box(shell,'#504c43',side*.37,.92,.36,.48,.56,.26)
  }
  box(cabin,blue,0,1.51,.18,1.56,.12,1.65)
  add(cabin,new BoxGeometry(1.46,.69,.08).rotateX(-.49),glass,0,1.18,-.78)
  add(cabin,new BoxGeometry(1.48,.68,.08).rotateX(.48),glass,0,1.18,1.1)
  box(shell,trim,0,.96,-.59,1.52,.19,.33)
  const roof=new Mesh(mergeGeometries(cabin),exteriorPaint)
  const fallback=new Mesh(mergeGeometries(shell),exteriorPaint)
  car.add(fallback,roof);
  let sedan,requested=false,external=true
  const wheels=[]
  function visibility(){
    fallback.material=external?exteriorPaint:paint
    fallback.visible=!sedan||!external
    roof.visible=!sedan&&external
    if(sedan)sedan.visible=external
  }
  function requestModel(){
    if(requested||!loadSedan)return
    requested=true
    loadSedan().then(model=>{
      sedan=fitSedan(model)
      model.traverse(node=>{
        if(node.name.startsWith('wheel-'))wheels.push({node,base:node.quaternion.clone(),front:node.name.includes('front')})
      })
      car.add(sedan);visibility();invalidate(true)
    }).catch(()=>{requested=false})
  }
  car.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true})
  return {car,requestModel,wheels,view(value){external=value;visibility()}}
}

export function campusCar(scene,walls,loadSedan,invalidate=()=>{}){
  const model=carModel(loadSedan,invalidate),{car,wheels}=model,hull=body('car')
  car.visible=false;scene.add(car)
  let roll=0,lastImpact=-Infinity,contactTime=0
  let escapeDir=null,lastEscape=-Infinity,contact=null
  const lastClear=new Vector3()
  const parkedHit=(x,z,lo,hi,r)=>!driving&&touchesCircle(hull,x,z,lo,hi,r)
  walls.addObstacle(parkedHit)
  let driving=false,speed=0,heading=0,travelHeading=0,steering=0,fuel=100,gear=1,rpm=850,reverseHold=0
  const ratios=[0,8.5,15,21,26,31]
  function chase(current,target,amount){return current+MathUtils.clamp(target-current,-amount,amount)}
  function fits(x,y,z,angle,flat=walls.openRoad(x,z,y)){
    // Check the enclosing circle first. Only nearby actors, cars or doors need
    // the five capsule probes. Static geometry and wheel heights remain exact.
    const nearby=walls.dynamicBlocked(x,z,y+.17,y+1.58,hull.half+hull.r,parkedHit)
    if(flat&&!nearby)return true
    const sin=Math.sin(angle),cos=Math.cos(angle)
    for(const along of [-1.21,-.61,0,.61,1.21]){
      const cx=x+along*sin,cz=z+along*cos
      if(nearby&&walls.dynamicBlocked(cx,cz,y+.17,y+1.58,hull.r,parkedHit))return false
      if(flat)continue
      if(walls.cameraBlocked(cx,cz,y+.17,y+1.58,hull.r))return false
      for(const side of [-.68,.68]){
        const floor=walls.floorAt(cx+side*cos,cz-side*sin,y+.26)
        if(floor<y-.46||floor>y+.23)return false
      }
    }
    return true
  }
  function pose(p){
    place(hull,p.x,p.y,p.z,heading);car.position.copy(p);car.rotation.y=heading;car.visible=true
  }
  function visibleFrom(p,spot){
    const dx=spot.x-p.x,dz=spot.z-p.z,steps=Math.ceil(Math.hypot(dx,dz)/.25)
    if(steps>16||Math.abs(spot.y-p.y)>1.1)return false
    for(let i=1;i<steps;i++){
      const t=i/steps,y=p.y+(spot.y-p.y)*t+1
      if(walls.cameraBlocked(p.x+dx*t,p.z+dz*t,y-.1,y+.12,.12))return false
    }
    return true
  }
  function parkingSpot(p,yaw){
    for(const radius of [2.5,3.4,4.8,6])for(const offset of [Math.PI/2,-Math.PI/2,0,Math.PI,Math.PI/4,-Math.PI/4]){
      const angle=yaw+offset,x=p.x+radius*Math.sin(angle),z=p.z+radius*Math.cos(angle)
      const y=walls.floorAt(x,z,p.y+.24)
      if(Math.abs(p.y-y)<.4&&fits(x,y,z,yaw))return {x,y,z,yaw}
    }
    return null
  }
  function showParked(spot){
    park();heading=travelHeading=spot.yaw
    pose(new Vector3(spot.x,spot.y,spot.z));model.requestModel()
  }
  function hide(){park();hull.active=false;car.visible=false}
  function mount(p,spot){
    model.requestModel();driving=true;speed=0;heading=travelHeading=spot.yaw
    contact=null;escapeDir=null;contactTime=steering=reverseHold=0;p.set(spot.x,spot.y,spot.z);lastClear.copy(p);pose(p);return true
  }
  function park(){driving=false;speed=steering=0;model.view(true);car.rotation.x=car.rotation.z=0}
  function exitPoint(p){
    for(const [side,end] of [[-1.48,0],[1.48,0],[-1.48,.85],[1.48,.85],[-1.48,-.85],[1.48,-.85],[0,2.62],[0,-2.62]]){
      const x=p.x+side*Math.cos(heading)+end*Math.sin(heading),z=p.z-side*Math.sin(heading)+end*Math.cos(heading)
      const y=walls.floorAt(x,z,p.y+.28)
      if(Math.abs(y-p.y)>.45||walls.blocked(x,z,y+.26,y+1.72,.28,parkedHit))continue
      if(visibleFrom(p,{x,y,z}))return {x,y,z}
    }
    return false
  }
  // Sum capsule penetration only on contact. Binary searches also work for the
  // mesh walls, room colliders and moving traffic, which expose circle queries.
  function pressure(x,y,z,angle){
    const sin=Math.sin(angle),cos=Math.cos(angle)
    let depth=0
    for(const d of [-1.21,-.61,0,.61,1.21]){
      const cx=x+d*sin,cz=z+d*cos
      if(!walls.blocked(cx,cz,y+.17,y+1.58,hull.r,parkedHit))continue
      let lo=0,hi=hull.r
      for(let k=0;k<7;k++){
        const r=(lo+hi)*.5
        if(walls.blocked(cx,cz,y+.17,y+1.58,r,parkedHit))hi=r
        else lo=r
      }
      depth+=hull.r-lo
    }
    return depth
  }
  function driveTo(p,dx,dz,angle){
    const x=p.x+dx,z=p.z+dz,flat=walls.openRoad(x,z,p.y)
    const y=flat?p.y:walls.floorAt(x,z,p.y+.23)
    if(Math.abs(y-p.y)>.23||!fits(x,y,z,angle,flat))return false
    p.set(x,y,z);lastClear.copy(p);escapeDir=null;return true
  }
  function resolve(p,dx,dz,angle,dt){
    if(driveTo(p,dx,dz,angle))return {angle,grip:1}
    if(angle!==heading&&driveTo(p,dx,dz,heading))return {angle:heading,grip:1}
    const now=performance.now(),travel=Math.hypot(dx,dz)
    const embedded=!fits(p.x,p.y,p.z,heading)
    const before=embedded?pressure(p.x,p.y,p.z,heading):0
    if(embedded||!contact||now-contact.time>110||Math.hypot(p.x-contact.x,p.z-contact.z)>.36){
      const probe=before?p:{x:p.x+dx,y:p.y,z:p.z+dz},h=.055
      contact={time:now,x:p.x,z:p.z,
        nx:pressure(probe.x-h,p.y,probe.z,heading)-pressure(probe.x+h,p.y,probe.z,heading),
        nz:pressure(probe.x,p.y,probe.z-h,heading)-pressure(probe.x,p.y,probe.z+h,heading)}
    }
    let {nx,nz}=contact
    const length=Math.hypot(nx,nz)
    if(length>.0001){
      nx/=length;nz/=length
      if(before){
        // A moving obstacle can start a tick inside the hull. Ease outward
        // while penetration decreases on the next movement attempt.
        const push=Math.min(.07,3*dt),x=p.x+nx*push,z=p.z+nz*push
        const y=walls.floorAt(x,z,p.y+.23)
        if(Math.abs(y-p.y)<.23&&pressure(x,y,z,heading)<before)p.set(x,y,z)
      }
      const normal=Math.min(0,dx*nx+dz*nz)
      const tx=dx-normal*nx,tz=dz-normal*nz
      if(Math.hypot(tx,tz)>.0001&&driveTo(p,tx,tz,heading))return {angle:heading,grip:Math.min(1,Math.hypot(tx,tz)/travel)}
    }
    // A hull pushed fully inside a moving collider can have a flat gradient.
    // Choose a short way out that never increases penetration, then take it
    // in small steps. Prefer the last clear pose and the driver's input.
    if(before>0&&length<.0001){
      if(!escapeDir&&now-lastEscape>250){
        lastEscape=now
        const angles=[Math.atan2(lastClear.x-p.x,lastClear.z-p.z),Math.atan2(dx,dz),
          ...Array.from({length:8},(_,i)=>i*Math.PI/4)]
        let shortest=Infinity
        for(const a of angles){
          const x=Math.sin(a),z=Math.cos(a);let previous=before
          for(let d=.10;d<=2.8&&d<shortest;d+=.12){
            const px=p.x+x*d,pz=p.z+z*d,y=walls.floorAt(px,pz,p.y+.23)
            if(Math.abs(y-p.y)>.23)break
            const depth=pressure(px,y,pz,heading)
            if(depth>previous+.001)break
            if(!depth&&fits(px,y,pz,heading)){shortest=d;escapeDir={x,z};break}
            previous=depth
          }
        }
      }
      if(escapeDir){
        const step=Math.min(.055,dt*2.5),x=p.x+escapeDir.x*step,z=p.z+escapeDir.z*step
        const y=walls.floorAt(x,z,p.y+.23)
        if(Math.abs(y-p.y)<=.23&&pressure(x,y,z,heading)<=before+.001)p.set(x,y,z)
        else escapeDir=null
      }
    }
    // Steps and drop-offs have no horizontal contact normal.
    const axes=Math.abs(dx)>Math.abs(dz)?[[dx,0],[0,dz]]:[[0,dz],[dx,0]]
    for(const [x,z] of axes)if(Math.hypot(x,z)>.0001&&driveTo(p,x,z,heading))return {angle:heading,grip:Math.hypot(x,z)/travel}
    return {angle:heading,grip:0}
  }
  function integrate(p,dt,input,steer,brake,scale){
    const previous=speed,abs=Math.abs(speed)
    steering=MathUtils.damp(steering,steer,steer?5.6:9,dt)
    contactTime=Math.max(0,contactTime-dt)
    if(contactTime&&speed*input<0)speed=0
    const opposing=speed*input<-.08
    if(input<0 && speed<.12)reverseHold+=dt
    else reverseHold=0
    const traction=input>0?6.8*Math.max(.12,1-abs/(31*scale)):2.7
    if(brake||opposing)speed=chase(speed,0,(brake?13.5:10)*dt)
    else if(input&&fuel>0&&(input>0||reverseHold>.32||contactTime>0)){
      speed+=input*traction*dt
      speed=MathUtils.clamp(speed,-4.8*scale,31*scale)
    }
    speed=chase(speed,0,(.24+.0018*abs*abs)*dt)
    const lock=.58/(1+abs*.079)
    const forwardGear=Math.min(5,1+ratios.slice(1,-1).filter(v=>abs>v*scale).length)
    gear=speed<-.10?'R':forwardGear
    rpm=Math.round(MathUtils.damp(rpm,900+Math.min(1,abs/(scale*(gear==='R'?5:ratios[gear])))*3700+(input?420:0),7,dt))
    car.rotation.z=MathUtils.damp(car.rotation.z,-steering*Math.min(.052,abs*.003),6,dt)
    car.rotation.x=MathUtils.damp(car.rotation.x,MathUtils.clamp((speed-previous)/dt*.003,-.035,.027),5,dt)
    const distance=speed*dt,steps=Math.max(1,Math.ceil(Math.abs(distance)/.14)),s=distance/steps
    let turn=0
    for(let i=0;s!==0&&i<steps;i++){
      const delta=-s*Math.tan(steering*lock)/2.55,angle=heading+delta
      travelHeading+=(angle-travelHeading)*(1-Math.exp(-(brake?5:12)*dt/steps))
      const hit=resolve(p,-Math.sin(travelHeading)*s,-Math.cos(travelHeading)*s,angle,dt/steps)
      turn+=hit.angle-heading;heading=hit.angle
      if(hit.grip<.999){
        contactTime=.38
        const loss=1-hit.grip,now=performance.now()
        if(loss*Math.abs(speed)>2&&now-lastImpact>500){document.dispatchEvent(new Event('campusimpact'));lastImpact=now}
        speed*=Math.exp(-loss*12*dt/steps)
        travelHeading=heading
      }
      const moved=s*hit.grip;roll+=moved/.34;fuel=Math.max(0,fuel-Math.abs(moved)*(.0008+(input>0?.00035:0)))
    }
    for(const {node,base,front} of wheels){
      node.quaternion.copy(base);if(front)node.rotateY(-steering*lock);node.rotateX(roll)
    }
    pose(p);return turn
  }
  function step(p,dt,input,steer,brake,scale){
    const slices=Math.max(1,Math.ceil(dt*90));let turn=0
    for(let i=0;i<slices;i++)turn+=integrate(p,dt/slices,input,steer,brake,scale)
    return turn
  }
  return {hull,mount,exitPoint,park,step,parkingSpot,visibleFrom,showParked,hide,
    get spot(){return hull.active?{x:hull.x,y:hull.y,z:hull.z,yaw:heading}:null},
    stop(){speed=0},view(third){model.view(third||!driving)},refuel(){if(Math.abs(speed)>.15)return false;fuel=100;return true},
    get instruments(){return {kind:'car',kmh:Math.abs(speed)*3.6,gear,rpm,fuel}},
    get kmh(){return Math.round(Math.abs(speed)*3.6)},get moving(){return Math.abs(speed)>.01},get heading(){return heading}}
}
