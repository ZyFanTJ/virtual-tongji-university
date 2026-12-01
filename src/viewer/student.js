import {AdditiveBlending,BoxGeometry,BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,Points,Quaternion,ShaderMaterial,TorusGeometry,Vector3,Color} from 'three'
import {defaultLook,lookKey} from '../campus/appearance.js'
import {fadeNearCamera} from './near-camera-fade.js'

const cube=new BoxGeometry(),ring=new TorusGeometry(1,.067,5,32),palette=new Map()
const clothes=[
  ['#496d68','#384753','#a6c9ac'],['#253b62','#243144','#ebe5c6'],['#e4e9df','#405467','#618998'],
  ['#e47738','#495249','#f3d56d'],['#ac8d62','#4b534e','#624f42'],['#412e43','#372d40','#eac96d'],
  ['#3e376b','#353153','#bca3ff'],['#183c4b','#273846','#5df1e5']]
const skins=['#dbb497','#bc8966','#8c604b','#f2c6ad'],hairColors=['#352f30','#53362d','#45352f','#c5ccd6','#493833']
const glow=['','#b1ff9b','#cf9cff','#ffda76','#70eaff']
const sparks=new BufferGeometry(),seeds=[]
for(let i=0;i<28;i++)seeds.push(i*2.39996,(i*.61803)%1,(i*.38196)%1)
sparks.setAttribute('position',new Float32BufferAttribute(seeds,3))
const down=new Vector3(0,-1,0),reach=new Vector3(),direction=new Vector3(),rotation=new Quaternion()
function part(parent,color,x,y,z,w,h,d,lit=false,geometry=cube){
  const key=color+lit
  if(!palette.has(key)){
    const material=lit?new MeshBasicMaterial({color,toneMapped:false}):new MeshLambertMaterial({color})
    palette.set(key,fadeNearCamera(material))
  }
  const mesh=new Mesh(geometry,palette.get(key));mesh.position.set(x,y,z);mesh.scale.set(w,h,d)
  mesh.castShadow=!lit;mesh.receiveShadow=true;parent.add(mesh);return mesh
}
function auraMaterial(){
  return new ShaderMaterial({transparent:true,depthWrite:false,blending:AdditiveBlending,toneMapped:false,
    uniforms:{t:{value:0},tint:{value:new Color()},style:{value:0}},
    vertexShader:`uniform float t,style; varying float fade;
    void main(){float h=fract(position.y+t*(.16+.04*position.z));float a=position.x+t*(style==3.?1.4:.55);
    float r=.47+.23*sin(position.x+h*4.); vec3 p=vec3(cos(a)*r,.16+h*1.97,sin(a)*r);
    if(style==3.)p.y=.36+.55*sin(a)+.85*position.y;
    if(style==4.)p.x+=.15*sin(h*9.+t);vec4 eye=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*eye;gl_PointSize=clamp((5.+4.*position.z)*5./max(1.,-eye.z),1.,13.);fade=sin(h*3.14159);}`,
    fragmentShader:`uniform vec3 tint;varying float fade;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;float core=exp(-5.*length(p));float star=exp(-12.*min(p.x,p.y)-3.*max(p.x,p.y));gl_FragColor=vec4(tint*1.7,(core+star)*fade);}`})
}
export function createStudent(initial=defaultLook){
  const body=new Group(),figure=new Group(),head=new Group(),torso=new Group(),arms=[],legs=[]
  body.add(figure);figure.add(torso,head);head.position.y=1.49
  const notebook=part(figure,'#e3d4ad',0,1.2,-.35,.35,.035,.24)
  const camera=part(figure,'#37454b',0,1.47,-.27,.24,.14,.14)
  notebook.visible=camera.visible=false
  for(const side of [-1,1]){
    const leg=new Group(),arm=new Group()
    leg.position.set(side*.115,.75,0);arm.position.set(side*.29,1.29,0)
    figure.add(leg,arm);legs.push(leg);arms.push(arm)
  }
  let current='',effect=null,halo=null,wings=[],look=initial
  function dress(next){
    const id=lookKey(next);if(id===current)return
    current=id;look=next
    for(const p of [head,torso,...arms,...legs])p.clear()
    effect?.material.dispose();effect?.removeFromParent();effect=halo=null;wings=[]
    const [shirt,pants,trim]=clothes[look.suit],skin=skins[look.skin],hair=hairColors[look.hair]
    const width=[1,.89,1.14][look.build];figure.scale.set(width,[1,1.04,1.01][look.build],1)
    part(torso,shirt,0,1.04,0,.46,.60,.27)
    part(head,skin,0,0,0,.32,.34,.31);part(head,hair,0,.17,.015,.35,.12,.33)
    part(head,hair,0,.08,.14,.33,.19,.07)
    for(const side of [-1,1]){
      part(head,'#382f2d',side*.074,.018,-.158,.03,.034,.015)
      if(look.hair===1||look.hair===4)part(head,hair,side*.155,.04,0,.075,look.hair===1?.40:.25,.28)
    }
    if(look.hair===2)part(head,hair,0,-.02,.22,.13,.34,.16)
    if(look.hair===3)part(head,hair,-.09,.13,-.13,.14,.13,.11).rotation.z=.23
    if(look.hair===4)for(let i=-1;i<=1;i++)part(head,hair,i*.105,.21,-.05,.12,.10,.18).rotation.z=i*.25
    for(let i=0;i<2;i++){
      part(legs[i],pants,0,-.34,0,.194,.68,.21);part(legs[i],'#e1dfcd',0,-.70,-.026,.20,.10,.27)
      part(arms[i],shirt,0,-.19,0,.136,.38,.17);part(arms[i],skin,0,-.43,0,.12,.15,.14)
    }
    part(torso,trim,0,1.30,-.14,.19,.065,.02)
    if(look.suit===1||look.suit===3||look.suit===7){
      for(const s of [-1,1])part(torso,trim,s*.145,1.03,-.14,.045,.47,.025,look.suit===7)
      part(torso,trim,0,.94,-.15,.46,.047,.02,look.suit===7)
    }else if([2,5,6].includes(look.suit)){
      part(torso,shirt,0,.67,.02,.51,look.suit===6?.49:.29,.34)
      for(const s of [-1,1])part(torso,trim,s*.075,1.18,-.15,.049,.25,.024,look.suit===6).rotation.z=s*.38
      for(let i=0;i<3;i++)part(torso,trim,0,1.06-i*.11,-.146,.032,.032,.022)
      if(look.suit===6)part(torso,'#75669b',0,.89,.20,.53,.75,.085).rotation.x=.19
    }else if(look.suit===4)for(const s of [-1,1])part(torso,trim,s*.135,1.09,-.15,.14,.12,.045)
    const acc=look.accessory
    if(acc===1){part(torso,'#ac8057',0,1.07,.18,.32,.43,.18);part(torso,'#856042',0,.99,.27,.23,.15,.05)}
    if(acc===2){for(const s of [-1,1])part(head,'#323d42',s*.084,.03,-.174,.075,.058,.02,false,ring);part(head,'#343d42',0,.035,-.175,.07,.018,.016)}
    if(acc===3){part(torso,'#695345',0,1.15,-.16,.045,.48,.03).rotation.z=-.65;part(torso,'#303838',.12,.97,-.19,.22,.15,.12);part(torso,'#72acb1',.12,.97,-.26,.088,.087,.04)}
    if(acc===4){part(head,'#3b5766',0,.21,0,.36,.14,.33);part(head,'#657b83',0,.155,-.16,.35,.04,.20)}
    if(acc===5){part(head,'#d2a153',0,.23,0,.36,.055,.33);for(let i=-1;i<=1;i++)part(head,'#ffdf80',i*.13,.29,-.12,.067,.12,.06,true)}
    if(acc===6)for(const s of [-1,1]){
      const wing=new Group();wing.position.set(s*.15,1.14,.14);torso.add(wing);wings.push(wing)
      for(let i=0;i<3;i++)part(wing,['#968be9','#a3c7ff','#d7b2fa'][i],s*(.19+i*.07),.05+i*.12,.08,.13,.34+i*.13,.055,true).rotation.z=-s*(.65+i*.14)
    }
    if(acc===7){part(head,'#34384c',0,.237,0,.36,.045,.12);for(const s of [-1,1])part(head,'#77b5c7',s*.184,.04,0,.072,.17,.14)}
    if(look.aura){
      const mat=auraMaterial();mat.uniforms.tint.value.set(glow[look.aura]);mat.uniforms.style.value=look.aura
      effect=new Points(sparks,mat);effect.frustumCulled=false;figure.add(effect)
      if(look.aura===3||look.aura===4){halo=part(torso,glow[look.aura],0,look.aura===3?1.87:.14,0,.45,.45,.45,true,ring);halo.rotation.x=Math.PI/2-.16}
    }
  }
  dress(initial);body.visible=false
  return {body,dress,pose(swing,meal,lift,air=0,gesture=null,now=0,riding=false){
    const t=now*.001
    if(effect)effect.material.uniforms.t.value=t
    wings.forEach((w,i)=>w.rotation.y=(i?1:-1)*(.13+.20*Math.sin(t*3)))
    if(halo)halo.rotation.z=t*.55
    figure.position.set(0,riding?.16:0,0);figure.rotation.set(0,0,0)
    head.rotation.set(0,0,0)
    for(let i=0;i<2;i++){
      arms[i].rotation.set(riding?.98:i? swing+air*.4:-swing-air*.24,0,0);arms[i].scale.y=1
      legs[i].rotation.set(riding?.79+(i?1:-1)*swing*.38:i?-swing-air*.24:swing+air*.40,0,0)
    }
    if(meal){arms[1].rotation.x=.32+1.82*lift;arms[1].rotation.z=-.19*lift}
    notebook.visible=['read','sketch'].includes(gesture?.kind)
    camera.visible=gesture?.kind==='photo'
    if(!gesture)return
    const age=Math.max(0,(now-gesture.start)*.001),gain=Math.min(1,age*6,Math.max(0,(gesture.end-now)*.006))
    if(gesture.kind==='wave'){arms[1].rotation.z=(2.56+.29*Math.sin(age*11))*gain;head.rotation.z=.08*Math.sin(age*6)*gain}
    if(notebook.visible||camera.visible||gesture.kind==='inspect'){
      arms[0].rotation.x=(camera.visible?1.98:1.05)*gain
      arms[1].rotation.x=(camera.visible?1.98:1.15+.13*Math.sin(age*5))*gain
      head.rotation.x=(camera.visible?-.06:.18)*gain
    }
    if(['give','take','put','pet','play','feed'].includes(gesture.kind)){
      figure.rotation.x=(gesture.kind==='pet'||gesture.kind==='feed'?-.32:-.12)*gain
      arms[1].rotation.x=(.95+.18*Math.sin(age*4))*gain
    }
    if(gesture.kind==='look'||gesture.kind==='wait')head.rotation.y=.35*Math.sin(age*1.6)*gain
    if(gesture.kind==='shake'){
      reach.set(-.29,(1.09+.052*Math.sin(age*13))/figure.scale.y-1.29,-gesture.distance*.5)
      rotation.setFromUnitVectors(down,direction.copy(reach).normalize())
      arms[1].quaternion.slerp(rotation,gain);arms[1].scale.y=1+(reach.length()/.45-1)*gain
    }
    if(gesture.kind==='dance'){
      const beat=age*6
      figure.position.x=.105*Math.sin(beat)*gain;figure.position.y=.075*Math.abs(Math.cos(beat))*gain
      figure.rotation.set(.06*Math.cos(beat)*gain,.27*Math.sin(beat)*gain,.14*Math.sin(beat)*gain)
      for(let i=0;i<2;i++){const s=i?1:-1;arms[i].rotation.set((.72+s*.63*Math.cos(beat))*gain,0,s*(1.12+.7*Math.sin(beat))*gain);legs[i].rotation.x=s*.57*Math.sin(beat)*gain}
    }
  },get radiant(){return !!(effect||wings.length)},dispose(){effect?.material.dispose();body.removeFromParent()}}
}
