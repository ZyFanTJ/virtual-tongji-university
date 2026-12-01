// Rebuild the two photo-referenced fronts. Coordinates are metres relative to
// each catalog origin, traced from the existing OSM-based roof footprints.
import {readFileSync, writeFileSync} from 'node:fs'
import {BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, ShapeUtils, Vector2} from 'three'
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {edit} from './edit-model.mjs'
import {batches} from './campus-mesh.mjs'

const root = new URL('../public/campus/', import.meta.url)
const catalogFile = new URL('campus.json', root)
const catalog = JSON.parse(readFileSync(catalogFile))
const finishes = {
  porcelain: ['#ffffff', 'front-hall-ceramic.jpg', '#babbb4'],
  charcoal: ['#606366', 'front-hall-ceramic.jpg', '#babbb4'],
  frieze: ['#ffffff', 'front-hall-frieze.jpg', '#c2c3be'],
  lettering: ['#ffffff', 'tongde-name-wall.jpg', '#abaca6'],
  glass: ['#ffffff', 'front-hall-glazing.jpg', '#506974'],
  roof: ['#cfceca', 'b12be7248aa12a.jpg', '#adaeaa'],
  reveal: ['#384046'], mullion: ['#929da0'], blade: ['#a8b1b0'],
  granite: ['#888982'], coping: ['#c4c7bf'], soil: ['#594f41'],
  trunk: ['#72624e'], foliage: ['#40563a'], leaf: ['#637449'],
}
const fullUV = [[0,1], [1,1], [1,0], [0,0]]
function surface(points, uv = fullUV, indices = [0,1,2,0,2,3]) {
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(points.flat()), 3))
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv.flat()), 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function hall(id) {
  const record = catalog.buildings.find(b => b.id === id)
  const asset = edit(record.model, true), {g} = asset
  g.nodes[0].name = record.name
  g.asset.generator = 'Jiading entrance plaza buildings'
  g.images = []; g.textures = []
  const model = batches(asset, g.meshes[0], true)
  const used = new Set()
  function add(key, geo) {
    used.add(key)
    model.add(key, geo)
  }
  function roof(ring, height) {
    const triangles = ShapeUtils.triangulateShape(ring.map(([x,z]) => new Vector2(x,z)), [])
    const indices = triangles.flatMap(([a,b,c]) => [a,c,b])
    add('roof', surface(ring.map(([x,z]) => [x,height,z]), ring.map(([x,z]) => [x/9,z/9]), indices))
  }
  // Positive u goes to the right when viewed from the plaza. Positive d is outdoors.
  function elevation(start, end) {
    const dx = end[0]-start[0], dz = end[1]-start[1], w = Math.hypot(dx,dz)
    const c = dx/w, s = dz/w, rotation = -Math.atan2(dz,dx)
    const point = (u,y,d) => [start[0]+c*u-s*d, y, start[1]+s*u+c*d]
    function quad(key, coords, uv) {
      add(key, surface(coords.map(v => point(...v)), uv))
    }
    function face(key, left, right, low, high, d = 0, uv) {
      if (!uv && (key === 'porcelain' || key === 'charcoal'))
        uv = [[left/4,-low/3.68],[right/4,-low/3.68],[right/4,-high/3.68],[left/4,-high/3.68]]
      quad(key, [[left,low,d],[right,low,d],[right,high,d],[left,high,d]], uv)
    }
    function box(key, left, right, low, high, back, front) {
      const width = right-left, height = high-low, depth = front-back
      const geo = new BoxGeometry(width,height,depth)
      if (key === 'porcelain' || key === 'charcoal') {
        const {uv,normal} = geo.attributes
        for (let i=0; i<uv.count; i++) {
          const side = Math.abs(normal.getX(i)) > .5
          const horizontal = Math.abs(normal.getY(i)) > .5
          uv.setXY(i, (uv.getX(i)*(side?depth:width)+(side?back:left))/4,
            -(uv.getY(i)*(horizontal?depth:height)+(horizontal?back:low))/3.68)
        }
      }
      add(key, geo.rotateY(rotation).translate(...point((left+right)/2,(low+high)/2,(back+front)/2)))
    }
    return {w, point, quad, face, box, add}
  }
  function section(ring, h, walls) {
    roof(ring,h)
    ring.forEach((p,i) => walls(elevation(p,ring[(i+1)%ring.length]),i,h))
  }
  function finish(description, note) {
    for (const key of used) {
      const [color, image, tint] = finishes[key]
      const metal = ['mullion','blade','glass'].includes(key)
      const pbr = {baseColorFactor:[...new Color(color).toArray(),1],
        metallicFactor:metal?.15:0, roughnessFactor:key==='glass'?.27:metal?.54:.86}
      if (image) {
        const uri = '../textures/'+image
        let index = g.images.findIndex(item => item.uri === uri)
        if (index < 0) {
          index = g.images.push({uri})-1
          g.textures.push({source:index})
        }
        pbr.baseColorTexture = {index}
      }
      g.materials.push({name:key, pbrMetallicRoughness:pbr,
        doubleSided:key==='leaf'||key==='foliage', ...(tint?{extras:{overviewTint:new Color(tint).toArray()}}:{})})
    }
    model.finish()
    asset.write()
    Object.assign(record, {facadeDescription:description, surface:description, note})
  }
  return {section, finish}
}

function windowGrid(e, l, r, bottom, top, cols, rows, depth) {
  e.face('glass',l,r,bottom,top,depth)
  for (let i=0; i<=cols; i++) {
    const x = l+(r-l)*i/cols
    e.face('mullion',x-.036,x+.036,bottom,top,depth+.035)
  }
  for (let i=0; i<=rows; i++) {
    const y = bottom+(top-bottom)*i/rows
    e.face('mullion',l,r,y-.042,y+.042,depth+.043)
  }
}

function stairs(e, l, r) {
  // Six ordinary risers ascend towards the glass lobby. Each tread retains
  // an upward-facing top in the shared overview/collision mesh.
  for (let i=0; i<6; i++)
    e.box('granite',l,r,.04,.19+i*.155,.04,4.35-i*.36)
  e.box('coping',l,r,.945,.98,.04,2.57)
}

function planter(e, l, r) {
  e.box('granite',l,r,.05,1.43,1.25,3.66)
  e.box('coping',l-.06,r+.06,1.43,1.55,1.19,3.72)
  e.box('soil',l+.14,r-.14,1.55,1.58,1.40,3.51)
  const n = Math.max(2,Math.round((r-l)/1.12))
  for (let i=0; i<n; i++) {
    const x=l+(i+.5)*(r-l)/n, y=1.86+.07*Math.cos(i*2.6)
    const geo = mergeVertices(new IcosahedronGeometry(1,1))
    geo.scale(.94,.46+.06*Math.cos(i),.71)
    e.add(i%4===0?'leaf':'foliage', geo.rotateY(i*2.4).translate(...e.point(x,y,2.48+.14*Math.sin(i*1.8))))
  }
}

function cycad(e, x, depth, scale) {
  const base=e.point(x,1.57,depth), crown=base[1]+1.32*scale
  const trunk=new CylinderGeometry(.23*scale,.34*scale,crown-base[1],9)
  e.add('trunk',trunk.translate(base[0],(base[1]+crown)/2,base[2]))
  // The separate narrow leaflets give the fronds their feathered silhouette.
  for (let j=0; j<18; j++) {
    const angle=j*2.39996+x, inner=j%3===0, span=(inner?1.48:2.35)*scale
    const c=Math.cos(angle), s=Math.sin(angle)
    const mid = t => [base[0]+c*span*t,
      crown+scale*((inner?3.1:2.85)*t-(inner?1.8:3.18)*t*t),base[2]+s*span*t]
    const points=[], indices=[]
    for (let k=0; k<11; k++) {
      const t=(k+.6)/12, a=mid(t), b=mid(t+.09)
      const spread=scale*(.06+.45*Math.sin(Math.PI*t)**.7)
      const start=points.length
      for (const side of [-1,1]) {
        points.push(a,b,[b[0]-side*s*spread+c*.15*scale,b[1]-.12*scale,b[2]+side*c*spread+s*.15*scale])
      }
      indices.push(start,start+1,start+2,start+3,start+5,start+4)
    }
    e.add(j%4===0?'leaf':'foliage',surface(points,points.map(()=>[0,0]),indices))
  }
}

function curtainBay(e, h, l, r, palms=false) {
  const jamb=(r-l)*.076, a=l+jamb, b=r-jamb, soffit=h*.747
  // The ceramic surround projects from the recessed glazing. The underside and
  // the jamb returns remain visible from oblique street-level views.
  e.box('porcelain',l,a,0,h,-.06,.80)
  e.box('porcelain',b,r,0,h,-.06,.80)
  e.box('porcelain',a,b,soffit,h,-.06,.80)
  e.face('reveal',a,b,0,.99)
  windowGrid(e,a,b,.98,soffit,Math.round((b-a)/1.64),Math.round((soffit-.98)/2),.02)
  const clearLobby=4.05
  for (let y=clearLobby; y<soffit-.24; y+=.73) {
    e.quad('blade',[[a,y,.72],[b,y,.72],[b,y+.23,.22],[a,y+.23,.22]])
    e.quad('mullion',[[a,y+.14,.22],[b,y+.14,.22],[b,y-.09,.72],[a,y-.09,.72]])
    e.face('blade',a,b,y-.09,y,.72)
  }
  const rails=Math.max(3,Math.round((b-a)/3.4))
  for (let i=0; i<=rails; i++) {
    const x=a+.07+(b-a-.14)*i/rails
    e.box('mullion',x-.035,x+.035,clearLobby-.22,soffit-.08,.22,.36)
  }
  const panels=Math.max(4,Math.round((b-a)/2.8)), low=soffit+.96, high=h-1.30
  e.face('frieze',a,b,low,high,.822,[[0,1],[panels/2,1],[panels/2,0],[0,0]])
  for (let i=0; i<=panels; i++) {
    const x=a+i*(b-a)/panels
    e.box('coping',x-.050,x+.050,low,high,.82,.91)
  }
  e.box('coping',l-.04,r+.04,h,h+.11,-.08,.86)
  const center=(a+b)/2
  // Set the doors and their transom just ahead of the fixed lobby panes.
  e.box('reveal',center-1.80,center+1.80,.97,3.70,.04,.16)
  windowGrid(e,center-1.70,center+1.70,.99,3.59,2,1,.18)
  for (const x of [center-.13,center+.13])
    e.box('blade',x-.025,x+.025,1.76,2.36,.21,.30)
  stairs(e,l+.42,r-.42)
  for (const [left,right] of [[l+.58,center-3.45],[center+3.45,r-.58]]) {
    if (right-left<2) continue
    planter(e,left,right)
    if (palms) cycad(e,(left+right)/2,2.48,1.15)
  }
}

function returnWall(e, h, {dark=false, base=0, floors=4, slits=false}={}) {
  const finish=dark?'charcoal':'porcelain'
  e.face(finish,0,e.w,base,h)
  e.box('coping',0,e.w,h,h+.10,-.16,.10)
  if (e.w<4.4) return
  const bays=Math.max(1,Math.floor(e.w/(slits?3.4:6.0)))
  const span=e.w/bays, rise=(h-base-1.7)/floors
  for (let i=0; i<bays; i++) {
    const mid=(i+.5)*span
    const half=slits?Math.min(.42,span*.15):span*.29
    for (let j=0; j<floors; j++) {
      const low=base+1.04+j*rise, high=low+rise*(slits?.72:.60)
      e.face('reveal',mid-half-.10,mid+half+.10,low-.10,high+.09,.024)
      e.face('glass',mid-half,mid+half,low,high,.043)
      if (!slits) e.face('mullion',mid-.033,mid+.033,low,high,.058)
    }
  }
}

function jirenEnd(e, h) {
  e.face('charcoal',0,e.w,0,h)
  e.box('coping',0,e.w,h,h+.10,-.16,.10)
  const bay=e.w/3
  for (let i=0; i<3; i++) {
    const l=i*bay+2.2, r=(i+1)*bay-2.2
    e.box('charcoal',l-.72,l,0,h-2.0,-.05,.66)
    e.box('charcoal',r,r+.72,0,h-2.0,-.05,.66)
    windowGrid(e,l,r,1.05,h*.73,6,5,.05)
    for (let y=4.05; y<h*.73; y+=.80)
      e.box('reveal',l,r,y,y+.075,.06,.33)
  }
}

function jiren() {
  const hallModel=hall('jiren')
  const a=[-46.88,-25.81], b=[-32.21,-5.99], c=[-19.10,22.25], d=[-14.41,40.93]
  const rear1=[1.63,-41.06], rear2=[21.97,-8.05]
  hallModel.section([a,b,rear1,[-9.91,-56.77]],19.2,(e,i,h)=>{
    if (i===0) {
      curtainBay(e,h,0,e.w-.73)
      windowGrid(e,e.w-.73,e.w,0,h,1,6,0)
    } else if (i===1) e.face('charcoal',0,e.w,18.65,h)
    else if (i===3) jirenEnd(e,h)
    else returnWall(e,h)
  })
  hallModel.section([b,c,rear2,[14.15,-24.21],rear1],18.65,(e,i,h)=>{
    if (i===0) {
      windowGrid(e,0,.77,0,h,1,6,0)
      curtainBay(e,h,.77,e.w-.75)
      windowGrid(e,e.w-.75,e.w,0,h,1,6,0)
    } else if (i===1) e.face('charcoal',0,e.w,15.85,h)
    else if (i!==4) returnWall(e,h)
  })
  hallModel.section([c,d,[19.23,40.93],[44.85,41.84],[45.05,8.35],[27.06,8.81],rear2],15.85,(e,i,h)=>{
    if (i!==6) returnWall(e,h,{slits:i<=1,floors:4})
  })
  hallModel.finish('弧形道路旁的两组浅灰面砖框景、蓝灰玻璃幕墙、外遮阳百叶与深炭灰端墙',
    '临街面按用户提供的济人楼照片重建。平面以校园底图为基准，端部降低并衔接启后门一侧；百叶、台阶及背面开窗尺寸按照片和原模型估算。')
}

function tongde() {
  const hallModel=hall('tongde')
  const w=[-30.09,19.82], bladeEnd=[-21.85,17.31], link=[-21.85,15.26], notch=[-8.14,17.31]
  const a=[-8.60,20.04], b=[15.40,27.78], inner=[-5.4,.7], westInner=[-21.17,-1.12]
  hallModel.section([w,bladeEnd,link,westInner,[-22.08,-28.87],[-30.78,-28.64]],19.2,(e,i,h)=>{
    if (i===0) {
      e.face('lettering',0,e.w,0,h)
      e.box('coping',0,e.w,h,h+.14,-.16,.10)
    } else if (i===2) e.face('charcoal',0,e.w,13.8,h)
    else returnWall(e,h,{dark:true,floors:5})
  })
  hallModel.section([link,notch,inner,westInner],13.8,(e,i,h)=>{
    if (i===0) {
      windowGrid(e,0,e.w,0,5.1,8,2,0)
      e.box('porcelain',0,e.w,5.10,h,-.04,.64)
      for(let i=0;i<6;i++) {
        const x=(i+.5)*e.w/6
        e.face('reveal',x-.27,x+.27,7.05,h-1.5,.66)
        e.face('glass',x-.17,x+.17,7.17,h-1.61,.68)
      }
      stairs(e,.10,e.w-.10)
      planter(e,.35,4.75)
      cycad(e,2.50,2.50,.95)
    } else if (i===2) returnWall(e,h,{floors:3})
  })
  // Set back the highest part of the six-storey wing behind the lower plaza parapet.
  const eastBack=[33,-16.35], eastBreak=[22.44,10.13], westBreak=[-5.4,.7]
  hallModel.section([a,b,eastBreak,westBreak,notch],18.75,(e,i,h)=>{
    if (i===0) curtainBay(e,h,0,e.w,true)
    else if (i===1 || i===4) returnWall(e,h,{slits:true})
    else if (i===3) e.face('charcoal',0,e.w,13.8,h)
  })
  hallModel.section([westBreak,eastBreak,eastBack,[1,-25.67]],23.7,(e,i,h)=>{
    if (i===0) returnWall(e,h,{base:18.75,floors:1})
    else returnWall(e,h,{slits:i===1,floors:6})
  })
  hallModel.finish('竖排「同德楼」题字墙、低连廊窄窗、浅灰细横砖、折纹饰带与横向百叶幕墙',
    '南侧入口按用户提供的同德楼近景重建，保留承前门方向的题字墙、台阶和苏铁花池。平面与最高点沿用底图及遥感估高；退台高度、背面开窗和植物尺寸为估算。')
}

jiren()
tongde()
writeFileSync(catalogFile,JSON.stringify(catalog,null,1)+'\n')
