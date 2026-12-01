import { Color } from 'three'

// Every cuboid shares one GPU batch. The second batch holds bicycle tyres.
export function figure(kind, index) {
  const pieces = []
  const shirt = kind==='guard' ? '#28394d' : ['#546f83','#bb805a','#65846c','#827095','#b39455'][index%5]
  const skin = ['#d9ae8c','#c99c7c','#dfb99d'][index%3]
  let vehicle=false
  function box(x,y,z,w,h,d,hex,tilt=0,motion=0,roll=0) {
    pieces.push({x,y,z,w,h,d,vehicle,color:new Color(hex),tilt,motion,roll})
  }
  function head(y,z) {
    box(0,y,z,.32,.33,.31,skin)
    box(0,y+.16,z-.015,.34,.10,.33,'#423c35')
    for (const sign of [-1,1]) box(sign*.077,y+.016,z+.16,.039,.038,.015,'#373334')
  }
  if (kind==='cart') {
    box(0,.36,0,1.13,.27,2.12,'#2f5049')
    box(0,.59,.73,1.12,.31,.61,'#e1e8d8')
    box(0,.59,-.83,1.12,.30,.32,'#d3dfcf')
    box(0,.64,-.25,.92,.16,.72,'#665a47')
    box(0,1.58,0,1.23,.11,2.14,'#a8bfab')
    for (const x of [-.54,.54]) for (const z of [-.85,.82]) {
      box(x,1.10,z,.045,.90,.045,'#43534e')
      box(x,.25,z*.85,.22,.40,.42,'#303638')
    }
    for (const x of [-.40,.40]) box(x,.61,1.045,.2,.12,.03,'#fff3be')
    box(0,.94,-.03,.40,.42,.26,shirt)
    head(1.28,.0)
  } else {
    const riding = kind==='bike', h = riding ? .13 : 0
    box(0,1.01+h,0,.43,.55,.25,shirt)
    if(kind!=='guard') box(0,1.05+h,-.18,.32,.40,.15,'#876b50')
    head(1.48+h,0)
    if(kind==='guard'){
      box(0,1.69,0,.37,.13,.34,'#263548')
      box(0,1.635,.17,.35,.035,.19,'#192331')
      box(0,1.63,.174,.065,.052,.012,'#c4b991')
      box(0,.83,0,.45,.067,.27,'#20252b')
      box(-.12,1.17,.134,.095,.055,.018,'#ded9b6')
      for(const side of [-1,1])box(side*.18,1.29,0,.12,.028,.18,'#b7aa82')
    }
    for (const s of [-1,1]) {
      box(s*.117,riding?.58:.4,riding?.05:0,.16,riding?.43:.65,.19,'#475261',riding?-.28:0,riding?0:s)
      box(s*.117,riding?.35:.095,riding?.14:.033,.18,.14,.25,'#ddd7c5',0,riding?0:s)
      box(s*.272,1.03+h,riding?.135:0,.12,.40,.15,shirt,riding?-.83:0,riding?0:-s)
      pieces.at(-1).arm=true
      box(s*.272,.84+h,riding?.27:0,.12,.14,.14,skin,0,riding?0:-s)
      pieces.at(-1).arm=true
    }
    box(0,1.21,.36,.37,.033,.25,'#e3d4ad',-.30)
    pieces.at(-1).showFor=['read','sketch','bind']
    box(0,1.06,.31,.26,.09,.2,'#cead87')
    pieces.at(-1).showFor=['eat']
    box(.05,1.45,.27,.24,.14,.12,'#37454b')
    pieces.at(-1).showFor=['photo']
    box(.05,1.45,.35,.086,.085,.08,'#1e2c36')
    pieces.at(-1).showFor=['photo']
    if (riding) {
      vehicle=true
      for (const z of [-.53,.53]) {
        pieces.push({vehicle:true,wheel:true,x:0,y:.34,z,w:.31,h:.31,d:.31,color:new Color('#343d40'),tilt:0,motion:0,roll:0})
        box(0,.34,z,.045,.52,.035,'#9eaaa6',0,0,1)
        box(0,.34,z,.045,.035,.52,'#9eaaa6',0,0,1)
      }
      box(0,.45,-.22,.07,.09,.71,'#638a85',-.32)
      box(0,.59,.14,.08,.08,.70,'#719e99',-.52)
      box(0,.68,.43,.055,.72,.055,'#556961',-.2)
      box(0,.96,.36,.56,.05,.06,'#384746')
      box(0,.82,-.09,.20,.07,.27,'#47423c')
    }
  }
  return pieces
}

// Draw props in the existing instanced figure batch, with poses in figure-local coordinates.
export function armAngle(kind,side,time){
  switch(kind){
    case 'stretch':return side<0?-2.75:-1.65+.06*Math.sin(time*2)
    case 'wave':return side>0?-2.2+.21*Math.sin(time*9):0
    case 'point':return side>0?-1.45:0
    case 'photo':return -1.95
    case 'read':return -1.03
    case 'sketch':case 'bind':case 'service':return side<0?-.98:-1.25+.13*Math.sin(time*5)
    case 'checkTime':return side<0?-1.6:0
    case 'eat':return side>0?-1.3+.45*Math.sin(time*2):-.72
    case 'give':case 'take':case 'put':return side>0?-1.2:0
    case 'inspect':return -1.04+.10*Math.sin(time*3)
    case 'wait':return side<0?-.36:0
    default:return 0
  }
}
