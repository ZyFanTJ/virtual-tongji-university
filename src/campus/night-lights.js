import {AdditiveBlending, BoxGeometry, CanvasTexture, Color, DoubleSide, InstancedBufferAttribute,
  InstancedMesh, MathUtils, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, PointLight} from 'three'

import {avenueLamps,avenueStation,beneathPavilion,boulevard,section} from './avenue.js'

// Anchor the poles beside the paved routes. The last strip follows the shops at You Four.
const strips=[
  [257,-291.4,397,-306.1],[407,-353,417,-294],[263,-379,198,-282],[146,-224,94,-143],
  [-163,5,-157.5,114],[-162,116,-202,130.6],[-225,161,-162,216],[235,226,309,226],
  [241,2,344,74],[369,-292,407,-269],
]
export function roomSchedule(seed) {
  const rand=n=>{const x=Math.sin(seed*12.9898+n*78.233)*43758.5453;return x-Math.floor(x)}
  const habit=rand(4)
  return [1010+rand(1)*187+(habit<.12?145:0),1290+rand(2)*245+(habit>.91?85:0),305+rand(3)*112,habit]
}
export function addNightLights(viewer,records){
  const dummy=new Object3D(),box=new BoxGeometry(),pane=new PlaneGeometry(),posts=[],bulbs=[],pools=[],rooms=[],hallGlazing=[],hallPools=[]
  const minute={value:0}, dark={value:0}
  function place(x,y,z,w,h,d,angle=0,tilt=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(tilt,angle,0,'YXZ')
    dummy.updateMatrix();return dummy.matrix.clone()
  }
  function batch(name,geometry,material,matrices){
    const mesh=new InstancedMesh(geometry,material,matrices.length)
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
    mesh.name=name;mesh.computeBoundingSphere();viewer.scene.add(mesh);return mesh
  }
  for(const [x,z,xx,zz] of strips){
    const len=Math.hypot(xx-x,zz-z),n=Math.max(2,Math.round(len/22)),dx=(xx-x)/len,dz=(zz-z)/len
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,px=x+t*(xx-x)+2.4*dz,pz=z+t*(zz-z)-2.4*dx
      const [station,lateral]=avenueStation(px,pz),road=section(boulevard,station)
      if(beneathPavilion(px,pz)||(road&&Math.abs(lateral-road[0])<road[1]))continue
      posts.push(place(px,2.35,pz,.12,4.52,.12))
      posts.push(place(px-.36*dz,4.53,pz+.36*dx,.99,.12,.22,-Math.atan2(-dx,dz)))
      const bx=px-.72*dz,bz=pz+.72*dx
      bulbs.push(place(bx,4.44,bz,.49,.12,.30,-Math.atan2(-dx,dz)))
      pools.push(place(bx,.12,bz,10,10,1,0,-Math.PI/2))
    }
  }
  const avenueStart=bulbs.length,avenuePools=[]
  for(const {x,z,dx,dz} of avenueLamps()){
    const rotation=-Math.atan2(dz,dx),bx=x+dx*1.5,bz=z+dz*1.5
    const [station]=avenueStation(x,z),height=station>=-258&&station<=-212?.32:.19
    const h=Math.abs(station)<29?8.4:11.4
    posts.push(place(x,h/2,z,.22,h,.22),place(x+.76*dx,h-.09,z+.76*dz,1.80,.17,.25,rotation))
    bulbs.push(place(bx,h-.19,bz,.98,.19,.45,rotation))
    const ramp=station>-552&&station< -491?1.43*Math.sin((station+552)*Math.PI/61)**2:0
    avenuePools.push(place(bx,height+ramp+.06,bz,29,29,1,0,-Math.PI/2))
  }
  batch('校园路灯杆',box,new MeshLambertMaterial({color:'#525d61'}),posts)
  const glass=new MeshBasicMaterial({toneMapped:false})
  batch('路灯灯罩',box,glass,bulbs)
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,31)
  for(const [t,a] of [[0,.55],[.37,.32],[.76,.08],[1,0]])gradient.addColorStop(t,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
  const poolMaterial=new MeshBasicMaterial({map:new CanvasTexture(canvas),color:'#f9c889',transparent:true,
    depthWrite:false,blending:AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1})
  const poolMesh=batch('路面光斑',new PlaneGeometry(),poolMaterial,pools)
  const avenuePool=poolMaterial.clone()
  const avenuePoolMesh=batch('中央大道路灯照明',new PlaneGeometry(),avenuePool,avenuePools)
  // Read the long wall edges from the same proxy used for LOD and collision.
  // The bespoke frontage has individually modelled balcony windows.
  for(const {data:b,proxy} of records){
    if(b.entryHall){
      const {angle,door,width,depth}=b.entryHall,c=Math.cos(angle),s=Math.sin(angle)
      const x=b.position[0]+door[0],z=b.position[2]+door[2],wing=(width-1.78)/2
      // Light behind the fixed sidelights, leaving the moving door unobstructed.
      for(const side of [-1,1])for(let bay=0;bay<2;bay++){
        const u=side*(.89+(bay+.5)*wing/2)
        hallGlazing.push(place(x+c*u+.081*s,1.74,z+s*u-.081*c,wing/2-.12,1.30,1,-angle))
      }
      for(const v of [1.4,depth*.49,depth-3.2]){
        hallPools.push(place(x-v*s,.15,z+v*c,Math.min(10,width-.8),8,1,-angle,-Math.PI/2))
      }
      continue
    }
    if(!/^(友园|朋园)\d+号/.test(b.name)||b.height<9)continue
    const [ox,,oz]=b.position
    if(b.interiors?.length){
      const a=b.interiors[0].angle,c=Math.cos(a),s=Math.sin(a)
      for(let row=0;row<6;row++)for(let col=0;col<7;col++){
        const u=-20.5+col*6.82,v=9.60
        rooms.push(place(ox+c*u+s*v,5.015+row*3.27,oz+s*u-c*v,3.57,2.18,1,-a))
      }
      continue
    }
    const pos=proxy.attributes.position,layer=proxy.attributes._facade,idx=proxy.index,seen=new Set()
    for(let k=0;k<idx.count;k+=3){
      const tri=[idx.getX(k),idx.getX(k+1),idx.getX(k+2)]
      if(!layer.getX(tri[0]))continue
      const ys=tri.map(i=>pos.getY(i)),top=Math.max(...ys),base=Math.min(...ys)
      if(top-base<b.height*.54)continue
      const edge=tri.filter(i=>pos.getY(i)>top-.015)
      if(edge.length!==2)continue
      const [i,j]=edge,x=pos.getX(i),z=pos.getZ(i),dx=pos.getX(j)-x,dz=pos.getZ(j)-z,len=Math.hypot(dx,dz)
      if(len<9)continue
      const midX=x+dx/2,midZ=z+dz/2,id=[midX,midZ,top].map(Math.round).join('/')
      if(seen.has(id))continue
      seen.add(id)
      const out=(dz*midX-dx*midZ>=0?1:-1)*.095/len
      const levels=Math.max(2,Math.round((top-base)/(b.height/(b.levels||Math.round(b.height/3.2)))))
      const cols=Math.max(2,Math.round(len/4.2))
      for(let row=0;row<levels;row++)for(let col=0;col<cols;col++){
        const t=(col+.5)/cols
        rooms.push(place(ox+x+dx*t+dz*out,base+(row+.56)*(top-base)/levels,oz+z+dz*t-dx*out,
          Math.min(1.85,len/cols*.52),1.35,1,-Math.atan2(dz,dx)))
      }
    }
  }
  const schedules=new Float32Array(rooms.length*4)
  rooms.forEach((_,i)=>schedules.set(roomSchedule(i+1),i*4))
  pane.setAttribute('roomHours',new InstancedBufferAttribute(schedules,4))
  const windows=new MeshBasicMaterial({side:DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1})
  windows.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{campusMinute:minute,darkness:dark})
    shader.vertexShader='attribute vec4 roomHours; uniform float campusMinute,darkness; varying float intensity,tint; varying vec2 paneUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float m=campusMinute<300.?campusMinute+1440.:campusMinute;
      float evening=smoothstep(roomHours.x,roomHours.x+2.,m)*(1.-smoothstep(roomHours.y,roomHours.y+1.5,m));
      float awayAt=roomHours.x+32.+roomHours.w*160.;
      if(roomHours.w>.65)evening*=1.-smoothstep(awayAt,awayAt+1.,m)*(1.-smoothstep(awayAt+12.,awayAt+13.,m));
      float dawn=smoothstep(roomHours.z,roomHours.z+2.,campusMinute)*(1.-smoothstep(425.,460.,campusMinute));
      float visit=roomHours.w>.9 ? step(roomHours.z-105.,campusMinute)*(1.-step(roomHours.z-99.,campusMinute)):0.;
      intensity=darkness*max(max(evening,dawn),visit);tint=roomHours.w;paneUv=uv;
      if(intensity<.028)transformed=vec3(0.);`)
    shader.fragmentShader='varying float intensity,tint; varying vec2 paneUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(intensity<.028)discard;
      float split=abs(paneUv.x-.52),rail=abs(paneUv.y-.73);
      float frame=smoothstep(.012,.035,split)*smoothstep(.012,.035,rail);
      float blind=mix(.32,1.,smoothstep(tint*.42,tint*.42+.05,paneUv.x));
      diffuseColor.rgb=mix(vec3(.92,.53,.23),vec3(.71,.79,.82),tint*tint)*intensity*(.55+tint*.34)*mix(.19,1.,frame)*blind*(.72+.28*paneUv.y);`)
  }
  const windowsMesh=batch('宿舍窗灯',pane,windows,rooms)
  const hallGlass=new MeshBasicMaterial({color:'#ffdc96',side:DoubleSide,transparent:true,opacity:.3,depthWrite:false,toneMapped:false})
  batch('宿舍大厅常亮侧窗',pane,hallGlass,hallGlazing)
  const hallFloorLight=poolMaterial.clone()
  hallFloorLight.opacity=.48
  batch('宿舍大厅常亮地灯光照',new PlaneGeometry(),hallFloorLight,hallPools)
  const lamps=Array.from({length:viewer.software?1:2},()=>new PointLight(0xffcf91,0,10,1.7))
  lamps.forEach(l=>viewer.scene.add(l))
  const positions=bulbs.map((m,i)=>({avenue:i>=avenueStart,x:m.elements[12],y:m.elements[13]-.12,z:m.elements[14]}))
  const off=new Color('#858d87'),on=new Color('#ffdf9e')
  function update(){
    minute.value=viewer.clock.minutes
    dark.value=1-MathUtils.smoothstep(viewer.clock.direction.y,-.20,.14)
    hallGlass.opacity=.13+.39*dark.value
    avenuePool.opacity=dark.value*.92
    windowsMesh.visible=poolMesh.visible=avenuePoolMesh.visible=dark.value>.002
    poolMaterial.opacity=dark.value*.53;glass.color.copy(off).lerp(on,dark.value)
  }
  update();document.addEventListener('campustime',update)
  viewer.onAnimationFrame(()=>{
    if(!lamps.length)return
    const eye=viewer.explorer.active?viewer.explorer.position:viewer.camera.position
    let first=null,second=null,near=500,far=500
    if(dark.value>.002 && eye.y<15)for(const p of positions){
      const d=(p.x-eye.x)**2+(p.z-eye.z)**2
      if(d>(p.avenue?500:150))continue
      if(d<near){second=first;far=near;first=p;near=d}else if(d<far){second=p;far=d}
    }
    for(const [i,p] of [first,second].entries()){
      const l=lamps[i];if(!l)continue;l.distance=p?.avenue?24:10
      l.intensity=p?dark.value*(p.avenue?118:14)*(1-MathUtils.smoothstep(i===0?near:far,p.avenue?196:49,p.avenue?500:150)):0
      if(p)l.position.set(p.x,p.y,p.z)
    }
  })
}
