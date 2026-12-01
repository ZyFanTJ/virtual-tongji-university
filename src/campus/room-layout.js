// Coordinates are metres along the entrance facade (u) and into the building (v).
// Box bases are relative to each finished floor. The same solids drive the GLB and collision.
export function storeyType(p,i){return i===0?'ground':i===p.levels-1?'top':'typical'}
export function roomLayout(p,level){
  const boxes=[],signs=[],w=p.width,d=p.depth,h=p.rise,half=w/2
  function box(u,v,y,width,depth,height,color,solid=true,lit=false){
    if(width>.005&&depth>.005&&height>.005)boxes.push({u,v,y,w:width,d:depth,h:height,color,solid,lit})
  }
  const wall='#d5d0bd',floor=p.kind==='dorm'?'#adad9e':p.kind==='pool'?'#b9ceca':'#c8c0ae'
  const wood='#ac825c',steel='#546966',white='#e8e6d6',teal='#416e6a'
  function bench(u,v,length){
    box(u,v,.37,length,.43,.10,wood)
    for(const s of [-1,1])box(u+s*(length/2-.18),v,0,.12,.36,.38,steel)
  }
  function partition(u,v,width,clear,height=h-.21){
    const side=(width-clear)/2
    for(const s of [-1,1])box(u+s*(clear+side)/2,v,0,side,.13,height,wall)
    box(u,v,2.16,clear,.14,height-2.16,wall)
  }
  function sign(label,u,v,y,width){signs.push({label,u,v,y,width})}
  function light(u,v,width=1.9){
    box(u,v,h-.25,width,.24,.08,'#fff0c8',false,true)
  }
  // A full opening in the upper slab gives the stair proper headroom.
  const steps=Math.ceil(h/.18),start=-half+1.25,run=Math.min(.39,(w-3.2)/steps)
  const end=start+steps*run,stairV=d-1.10,stairWidth=1.78,backStrip=2.16
  const stairwell=level>0&&p.levels>1
  if(p.kind!=='pool'){
    if(!stairwell)box(0,d/2,-.15,w,d,.15,floor)
    else{
      box(0,(d-backStrip)/2,-.15,w,d-backStrip,.15,floor)
      box((-half+start)/2,d-backStrip/2,-.15,start+half,backStrip,.15,floor)
      box((end+half)/2,d-backStrip/2,-.15,half-end,backStrip,.15,floor)
    }
    if(level===p.levels-1)box(0,d/2,h-.20,w,d,.13,white)
    for(const s of [-1,1])box(s*(half-.065),d/2,0,.13,d,h-.12,wall)
    box(0,d-.06,0,w,.12,h-.12,wall)
    const opening=level===0?p.entry:p.upperEntry!==undefined&&level===1?p.upperEntry:null
    // The original facade supplies exterior windows and the actual entrance.
    if(p.kind==='dorm'){
      const front=.9
      if(opening===null)box(0,front,0,w,.13,h-.16,wall)
      else{
        for(const [a,b] of [[-half,opening-1.13],[opening+1.13,half]])box((a+b)/2,front,0,b-a,.13,h-.16,wall)
        box(opening,front,2.54,2.26,.13,h-2.7,wall)
      }
    }
    if(level<p.levels-1){
      for(let i=0;i<steps;i++){
        const top=(i+1)*h/steps
        box(start+(i+.5)*run,stairV,top-.14,run+.002,stairWidth,.14,'#aea99a')
      }
      // Posts and a stepped handrail at the outer edge leave both landings clear.
      for(let i=0;i<steps;i++){
        const u=start+(i+.5)*run,y=(i+1)*h/steps
        box(u,stairV+.86,y+.89,run+.005,.055,.065,teal,false)
        if(i%3===0)box(u,stairV+.86,y,.05,.05,.90,steel)
      }
    }
  }
  if(p.kind==='dining'){
    const serviceV=d*.64
    const n=w>28?4:3
    for(let j=0;j<n;j++){
      const u=(j-(n-1)/2)*4.1
      box(u,serviceV,0,3.2,.95,1.03,level?'#8d7160':teal)
      box(u,serviceV,1.03,3.35,1.08,.09,white)
      box(u,serviceV+1.65,0,3.35,.44,2.7,'#a4b2a7')
      sign(['现炒','面点','套餐','汤粥'][j],u,serviceV+1.39,2.06,2.50)
      for(const s of [-1,0,1])box(u+s*.7,serviceV,1.13,.50,.37,.09,'#b8c3bd',false)
    }
    const columns=Math.max(2,Math.floor((w-5)/4))
    for(const v of [d*.23,d*.42])for(let j=0;j<columns;j++){
      const u=(j-(columns-1)/2)*4
      // A broad aisle leads from the entrance to the serving windows.
      const entrance=level===1&&p.upperEntry!==undefined?p.upperEntry:p.entry
      if(Math.abs(u-entrance)<(level===1&&p.upperEntry!==undefined?2.15:1.85))continue
      box(u,v,.72,1.85,.86,.10,wood)
      box(u,v,0,.77,.47,.72,steel)
      for(const s of [-1,1])bench(u,v+s*.9,1.62)
    }
    for(const s of [-1,1]){light(s*w*.27,d*.3);light(s*w*.27,d*.67)}
    sign(level===1?'二楼餐区':level?'用餐区':'取餐区',half-2.4,serviceV+.9,2.55,2.3)
  }else if(p.kind==='market'){
    for(const s of [-1,1]){
      const u=s*(half-.37)
      for(const y of [.33,1.02,1.68]){
        box(u,2.65,y,.53,3.7,.10,white)
        for(let j=0;j<8;j++)box(u,1.13+j*.42,y+.10,.35,.32,.32,['#b27c53','#709585','#dfb661','#7d97a4'][(j+Math.round(3*y))%4],false)
      }
    }
    box(.75,2.4,0,.74,1.80,1.10,'#c5baa0')
    for(let j=0;j<4;j++)box(.75,1.81+j*.38,1.1,.50,.29,.26,['#cf915c','#d7bb86'][j%2],false)
    box(-1.2,3.08,0,1.48,.62,.92,teal);box(-1.2,3.08,.92,1.55,.73,.09,white)
    box(-1.06,3.13,1.02,.32,.16,.27,steel)
    for(const u of [.35,1.26,2.17]){
      box(u,d-.34,0,.88,.54,2.11,'#405e5b')
      box(u,d-.62,.16,.76,.035,1.76,'#82b0b1')
      box(u+.28,d-.65,.74,.045,.055,.49,steel,false)
      box(u,d-.64,1.96,.78,.028,.08,'#dcf0df',false,true)
    }
    sign('收银',-1.4,d-.14,1.92,1.10);sign('冷藏饮品',1.22,d-.14,2.18,1.63)
    light(0,2.2)
  }else if(p.kind==='dorm'){
    // The corridor and the stair run parallel to each other along the back.
    const front=1.05,roomBack=Math.max(front+2.45,Math.min(6,d-3.8)),roomDepth=roomBack-front
    const n=Math.max(3,2*Math.floor(w/11)+1),bay=(w-.36)/n
    for(let j=0;j<n;j++){
      const u=(j-(n-1)/2)*bay
      const lobby=level===0&&Math.abs(u-p.entry)<=bay/2+.01
      if(j>0)box(u-bay/2,(front+roomBack)/2,0,.13,roomDepth,h-.20,wall)
      if(lobby){
        bench(u+bay*.22,front+roomDepth*.55,1.2)
        sign('值班室',u+bay*.19,roomBack-.10,2.08,1.2)
      }else{
        partition(u,roomBack,bay,1.30)
        const end=u-bay/2+.78,bedV=front+roomDepth*.52
        for(const y of [.36,1.51]){
          box(end,bedV,y,1.03,2.02,.11,wood)
          box(end,bedV,y+.11,.98,1.95,.095,'#92a99c')
          box(end,bedV-.64,y+.21,.70,.41,.08,white,false)
        }
        for(const s of [-1,1])box(end+s*.47,bedV+.93,0,.068,.075,1.9,steel)
        const desk=u+bay/2-.85
        box(desk,front+.67,.73,1.26,.64,.09,wood);box(desk,front+.67,0,.62,.46,.73,'#a89b86')
        box(desk,roomBack-.75,0,.68,.48,1.75,'#9eafa4')
      }
    }
    for(const s of [-1,1])light(s*w*.23,(roomBack+d-2.3)/2)
    sign('楼梯',start+1,d-.17,2.08,1.05)
  }else if(p.kind==='pool'){
    // The GLB already contains the water, lane ropes, walkways and upper-floor slab.
    box(p.entry,.55,-.29,2.35,1.12,.10,floor)
    box(p.entry,1.40,-.15,2.35,.58,.10,floor)
    box(0,2.74,-.16,w,2.08,.16,floor)
    box(0,56,-.18,w,18,.18,'#c5cbc0')
    box(0,64.3,0,w,.15,3.65,wall)
    for(const side of [-1,1]){
      const u=side*7.5
      partition(u,48.1,14.8,2.0,3.12)
      sign(side<0?'更衣室':'淋浴区',u,48,2.31,1.8)
      bench(u,54,3.2)
      for(let j=0;j<6;j++){
        const a=u+(j-2.5)*1.17
        if(side<0){
          box(a,59,0,1.10,.68,2.16,'#75a49d')
          box(a+.28,58.64,1.00,.05,.05,.22,steel,false)
        }else{
          box(a-.54,59,0,.08,1.60,1.82,'#b4cdc8')
          box(a,59.74,0,1.10,.12,2.35,'#c8dad3')
          box(a,59.62,1.12,.045,.05,1.02,steel,false)
          box(a,59.44,2.12,.045,.39,.045,steel,false)
          box(a,59.28,2.06,.16,.15,.06,steel,false)
          box(a,59.61,1.07,.20,.09,.09,steel,false)
        }
      }
    }
    box(0,56.3,0,.14,16,3.12,wall)
    bench(14.5,12,2.2);bench(14.5,28,2.2)
    sign('游泳馆',p.entry,3.65,2.68,1.95)
    for(const v of [8,26,44,58])for(const s of [-1,1])light(s*10,v,3.3)
  }
  return {boxes,signs}
}
