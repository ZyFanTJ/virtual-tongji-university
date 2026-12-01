import {Color,MeshBasicMaterial,Vector2} from 'three'
import {outdoorTint,solarDirection} from './world-time.js'

export const waterLevel=-1.22,riverbed=-4.1
// Index the actual triangles so islands, dry entrances and shoreline bends remain dry.
export function waterMask(geo){
  const cells=new Map(),size=28,point=geo.attributes.position,index=geo.index
  const key=(x,z)=>x*65536+z
  for(let j=0;j<(index?.count??point.count);j+=3){
    const i=index?index.getX(j):j,b=index?index.getX(j+1):j+1,c=index?index.getX(j+2):j+2
    const x=point.getX(i),z=point.getZ(i),ux=point.getX(b)-x,uz=point.getZ(b)-z,vx=point.getX(c)-x,vz=point.getZ(c)-z
    const det=ux*vz-uz*vx
    if(Math.abs(det)<.00001)continue
    const tri={x,z,ux,uz,vx,vz,det}
    for(let cx=Math.floor((x+Math.min(0,ux,vx))/size);cx<=Math.floor((x+Math.max(0,ux,vx))/size);cx++)
      for(let cz=Math.floor((z+Math.min(0,uz,vz))/size);cz<=Math.floor((z+Math.max(0,uz,vz))/size);cz++){
        const id=key(cx,cz);if(!cells.has(id))cells.set(id,[]);cells.get(id).push(tri)
      }
  }
  function contains(x,z){
    const tris=cells.get(key(Math.floor(x/size),Math.floor(z/size)))
    if(!tris)return false
    for(const t of tris){
      const dx=x-t.x,dz=z-t.z,u=(dx*t.vz-dz*t.vx)/t.det,v=(t.ux*dz-t.uz*dx)/t.det
      if(u>=0&&v>=0&&u+v<=1)return true
    }
    return false
  }
  contains.hasCell=(x,z)=>cells.has(key(Math.floor(x/size),Math.floor(z/size)))
  return contains
}
export function animateWater(viewer,mesh,contains){
  const clock={value:0},wake={value:new Vector2(100000,100000)},sky={value:new Color()}
  const material=new MeshBasicMaterial({map:mesh.material.map})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{waveTime:clock,swimmer:wake,waterSky:sky,daylight:outdoorTint,sunDir:solarDirection})
    shader.vertexShader='varying vec3 waterPosition;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nwaterPosition=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 waterPosition; uniform float waveTime; uniform vec2 swimmer; uniform vec3 waterSky,daylight,sunDir;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=waterPosition.xz;
      vec3 eye=normalize(cameraPosition-waterPosition);
      float dist=distance(cameraPosition,waterPosition);
      float closeDetail=1.-smoothstep(32.,140.,dist);
      float swell=sin(dot(p,vec2(.81,.38))+waveTime*1.35);
      float fine=sin(dot(p,vec2(-2.21,3.15))-waveTime*2.3)*closeDetail;
      vec2 slope=vec2(.043*swell+.033*fine,.058*cos(dot(p,vec2(-.43,.75))+waveTime*.95)-.021*fine);
      vec2 delta=p-swimmer;float r=length(delta);
      if(r<3.5)slope+=delta/max(r,.01)*cos(r*9.-waveTime*5.)*.18*(1.-smoothstep(.1,3.5,r));
      vec3 n=normalize(vec3(slope.x,1.,slope.y));
      float fres=.10+.67*pow(1.-clamp(dot(n,eye),0.,1.),3.);
      float sheen=pow(max(dot(reflect(-sunDir,n),eye),0.),52.)*smoothstep(-.04,.2,sunDir.y);
      float textureTone=clamp(dot(diffuseColor.rgb,vec3(.24,.60,.16))*2.2,.30,1.15);
      vec3 deep=vec3(.045,.168,.145)*daylight*(.71+.42*textureTone);
      diffuseColor.rgb=mix(deep,waterSky*(.84+.07*swell),fres)+vec3(1.,.84,.61)*sheen*.68;
    `)
  }
  mesh.material=material
  viewer.onAnimationFrame(now=>{
    clock.value=(now*.001)%4096;sky.value.copy(viewer.scene.fog.color)
    const p=viewer.explorer.position,eye=viewer.camera.position
    if(viewer.explorer.swimming)wake.value.set(p.x,p.z);else wake.value.set(100000,100000)
    return eye.y<24&&(contains(eye.x,eye.z)||contains(eye.x+10,eye.z)||contains(eye.x-10,eye.z)||contains(eye.x,eye.z+10)||contains(eye.x,eye.z-10))
  })
}
