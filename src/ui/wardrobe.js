import {Scene,PerspectiveCamera,WebGLRenderer,HemisphereLight,DirectionalLight,Color,SRGBColorSpace} from 'three'
import {createStudent} from '../viewer/student.js'
import {choices,lookOf,outfits} from '../campus/appearance.js'
import {profile,dress} from '../campus/player-profile.js'

export function wardrobe(dialog){
  const panel=dialog.querySelector('[data-page=wardrobe]'),canvas=panel.querySelector('canvas'),fields=panel.querySelector('.lookFields')
  let draft,renderer,scene,camera,avatar,raf=0,angle=-.24,drag=null,width=0,height=0,lastDraw=-100
  const labels={build:'体型',skin:'肤色',hair:'发型',suit:'服装',accessory:'配饰',aura:'光效'}
  function apply(value){
    draft=lookOf(value);avatar?.dress(draft);panel.querySelector('output').textContent=''
    for(const el of fields.querySelectorAll('select'))el.value=draft[el.name]
  }
  for(const [key,options] of Object.entries(choices)){
    const label=document.createElement('label'),select=document.createElement('select')
    label.textContent=labels[key];select.name=key
    options.forEach((name,i)=>select.add(new Option(name,i)))
    select.onchange=()=>apply({...draft,[key]:Number(select.value)})
    label.append(select);fields.append(label)
  }
  for(const [name,items] of outfits){
    const button=document.createElement('button');button.textContent=name
    button.onclick=()=>apply(items);panel.querySelector('.lookSets').append(button)
  }
  panel.querySelector('.wear').onclick=()=>{dress(draft);panel.querySelector('output').textContent='已穿戴'}
  canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.015;drag=e.clientX}}
  canvas.onlostpointercapture=()=>{drag=null}
  function frame(now){
    raf=0;if(!dialog.open||panel.hidden)return
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(w&&h&&now-lastDraw>=32){lastDraw=now
      if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
      avatar.body.rotation.y=Math.PI+angle;avatar.pose(0,false,0,0,null,now);renderer.render(scene,camera)}
    raf=requestAnimationFrame(frame)
  }
  return ()=>{
    if(!renderer){
      renderer=new WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
      renderer.outputColorSpace=SRGBColorSpace;renderer.setClearColor(new Color('#172b2a'),0)
      scene=new Scene();camera=new PerspectiveCamera(32,1,.1,20);camera.position.set(0,1.12,3.92);camera.lookAt(0,1.04,0)
      const light=new DirectionalLight(0xffedd6,2.4);light.position.set(2,3,4)
      scene.add(light,new HemisphereLight(0xebf5ff,0xad947d,1.7));avatar=createStudent();avatar.body.visible=true;scene.add(avatar.body)
    }
    apply(profile.look);if(!raf)raf=requestAnimationFrame(frame)
  }
}
