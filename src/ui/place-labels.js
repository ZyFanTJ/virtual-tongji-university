const landmarks={
  library:['图书馆',1],chunheyuan:['春禾苑（大食堂）',1,'春禾苑'],qiuguyuan:['秋谷苑（小食堂）',1,'秋谷苑'],
  'way-1456432428':['体育中心 · 游泳馆',1,'游泳馆'],'campus-clinic':['校医院',1],
  yangwangxingkong:['仰望星空',1],'south-gate':['南门',1],
  tongde:['同德楼',2],tongxin:['同心楼',2],jiren:['济人楼',2],jishi:['济事楼',2],
  'way-1560972528':['夏菽苑食堂',2,'夏菽苑'],'way-266233212':['满天星广场',2],
  'fitness-walk-kiosks':['健身区旁服务亭',3,'服务亭'],'you2-backstreet':['友园2号楼底商',3,'友2底商']
}
export function mapPlaces(catalog){
  const places=[]
  for(const b of catalog.buildings){
    let title=landmarks[b.id]
    if(!title&&b.rooms?.kind==='dorm')title=[b.name,4,b.name.replace('号楼','舍').replace('号公寓','舍')]
    if(!title&&/馆|中心|工程|^[诚博复华广安迩德]楼$/.test(b.name))title=[b.name.replace('同济大学','').replace('嘉定校区',''),3]
    if(title)places.push({name:title[0],short:title[2]??title[0],rank:title[1],x:b.position[0],z:b.position[2]})
    if(b.rooms?.kind==='market'||b.rooms?.kind==='pool'){
      const p=b.rooms,u=p.entry
      places.push({name:p.kind==='market'?'全家便利店':'游泳馆入口',short:p.kind==='market'?'全家':'泳馆入口',rank:2,
        x:b.position[0]+p.anchor[0]+p.axis[0]*u,z:b.position[2]+p.anchor[1]+p.axis[1]*u})
    }
  }
  places.push({name:'篮球场',short:'篮球场',rank:2,x:84.85,z:-329.12})
  places.push({name:'网球场（校医院旁）',short:'网球场',rank:3,x:138,z:-454},
    {name:'沙地健身区',short:'沙地健身区',rank:3,x:149,z:-295})
  return places.sort((a,b)=>a.rank-b.rank)
}
export function overlaps(rect,occupied){
  return occupied.some(r=>rect.x<r.x+r.w&&rect.x+rect.w>r.x&&rect.y<r.y+r.h&&rect.y+rect.h>r.y)
}
export function placeOnRadar(ctx,places,x,z,yaw,scale){
  const c=Math.cos(yaw),s=Math.sin(yaw),candidates=[]
  for(const p of places){
    const dx=(p.x-x)*scale,dz=(p.z-z)*scale,dist=Math.hypot(dx,dz)
    if(dist>81)continue
    candidates.push({p,dist,x:88+dx*c-dz*s,y:88+dx*s+dz*c})
  }
  candidates.sort((a,b)=>a.dist+a.p.rank*5-b.dist-b.p.rank*5)
  const occupied=[{x:80,y:78,w:16,h:18},{x:79+74*Math.sin(yaw),y:79-74*Math.cos(yaw),w:18,h:18}]
  const textSize=Math.min(18,Math.max(13,13*176/(ctx.canvas.clientWidth||176)))
  ctx.font='bold '+textSize+'px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  for(const m of candidates){
    const w=Math.ceil(ctx.measureText(m.p.short).width)+9
    for(const dy of [-11,13,0]){
      const y=Math.max(24,Math.min(152,m.y+dy)),edge=Math.sqrt(Math.max(0,79**2-(Math.abs(y-88)+9)**2))
      if(edge<w/2)continue
      const x=Math.max(88-edge+w/2,Math.min(88+edge-w/2,m.x)),r={x:x-w/2,y:y-textSize*.65,w,h:textSize*1.35}
      if(overlaps(r,occupied))continue
      ctx.fillStyle='rgba(19,38,34,.90)';ctx.fillRect(r.x,r.y,r.w,r.h)
      ctx.fillStyle='#fff6d8';ctx.fillText(m.p.short,x,y+.5);occupied.push(r);break
    }
    if(occupied.length>=6)break
  }
  ctx.textBaseline='alphabetic'
}
