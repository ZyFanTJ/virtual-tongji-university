import {BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3} from 'three'

export const outdoorTint={value:new Color(1,1,1)}
export const solarDirection={value:new Vector3()}
export const localLamp={value:new Vector3(0,-500,0)}, lampStrength={value:0}
const storage='jiading.clock.v1'
export function worldTime(scene,sun,hemi,renderer,invalidate){
  let minutes=14*60,rate=0
  try{const v=JSON.parse(localStorage.getItem(storage));if(v&&Number.isFinite(v.minutes)&&v.minutes>=0&&v.minutes<1440)minutes=v.minutes
    if([0,1,30,120].includes(v?.rate))rate=v.rate}catch{}
  const direction=solarDirection.value,top=new Color(),horizon=new Color()
  const mat=new ShaderMaterial({side:BackSide,depthWrite:false,fog:false,uniforms:{top:{value:top},horizon:{value:horizon},sunDir:{value:direction},disc:{value:new Color()}},
    vertexShader:'varying vec3 skyRay; void main(){skyRay=position;vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}',
    fragmentShader:`varying vec3 skyRay; uniform vec3 top,horizon,sunDir,disc;
    void main(){vec3 n=normalize(skyRay);float h=smoothstep(-.04,.83,n.y);vec3 sky=mix(horizon,top,h);
    float s=max(0.,dot(n,sunDir));sky+=disc*(pow(s,140.)*.28+smoothstep(.9993,.9998,s));
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
    }`})
  const sky=new Mesh(new SphereGeometry(1,24,12),mat);sky.frustumCulled=false;sky.renderOrder=-1000;scene.add(sky)
  let night=false
  function apply(){
    const a=(minutes/1440-.25)*Math.PI*2,alt=Math.sin(a),day=Math.min(1,Math.max(0,(alt+.11)/.40))
    const dusk=(1-Math.min(1,Math.abs(alt)/.42))*day
    direction.set(Math.cos(a),alt,.4*Math.cos(a-.5)).normalize()
    top.set('#17223b').lerp(new Color('#74a9d1'),day).lerp(new Color('#888bb8'),dusk)
    horizon.set('#26324b').lerp(new Color('#e0e8e5'),day).lerp(new Color('#f4ab80'),dusk*.95)
    mat.uniforms.disc.value.set('#fff0c9').multiplyScalar(day)
    scene.background.copy(horizon);scene.fog.color.copy(horizon)
    sun.color.set('#fff0dc').lerp(new Color('#ffac70'),dusk)
    sun.intensity=day*(.9+1.5*Math.max(0,alt))
    hemi.intensity=.48+.94*day;hemi.color.set('#8caae8').lerp(new Color('#f2f5f4'),day)
    scene.environmentIntensity=.07+.45*day
    outdoorTint.value.set('#637ba6').lerp(new Color('#ffffff'),day).lerp(new Color('#efc5ad'),dusk*.55)
    sun.position.copy(sun.target.position).addScaledVector(direction,3900)
    renderer.shadowMap.needsUpdate=true;night=alt<.13
    document.dispatchEvent(new Event('campustime'));invalidate()
  }
  function save(){try{localStorage.setItem(storage,JSON.stringify({minutes,rate}))}catch{}}
  let last=performance.now()
  setInterval(()=>{
    const now=performance.now(),dt=(now-last)/60000;last=now
    if(rate&&!document.hidden){const prev=Math.floor(minutes);minutes=(minutes+dt*rate)%1440;if(prev!==Math.floor(minutes))apply()}
  },1000)
  window.addEventListener('pagehide',save)
  apply()
  return {direction,get night(){return night},get minutes(){return Math.floor(minutes)},get rate(){return rate},
    setTime(m){minutes=Math.min(1439,Math.max(0,Number(m)));apply();save()},
    setRate(r){rate=Number(r);last=performance.now();save();apply()},
    label(){const m=Math.floor(minutes);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}}
}
