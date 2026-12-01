import {roomLayout,storeyType} from './room-layout.js'

// Keep only the few shapes in the visitor's horizontal cell and storey in the narrow phase.
export function indoorCollisions(buildings){
  const areas=new Map(),key=(x,z)=>x*65536+z
  function gridInsert(map,x0,x1,z0,z1,item){
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const id=key(i,j);if(!map.has(id))map.set(id,[]);map.get(id).push(item)
    }
  }
  for(const b of buildings){
    const p=b.rooms;if(!p)continue
    const [cx,cz]=p.axis,x=b.position[0]+p.anchor[0],z=b.position[2]+p.anchor[1]
    const half=p.width/2+2,midX=x-cz*p.depth/2,midZ=z+cx*p.depth/2
    const rx=Math.abs(cx)*half+Math.abs(cz)*(p.depth/2+2),rz=Math.abs(cz)*half+Math.abs(cx)*(p.depth/2+2)
    const plans=new Map(),floors=[]
    for(let i=0;i<p.levels;i++){
      const type=storeyType(p,i)
      if(!plans.has(type)){
        const grid=new Map()
        for(const box of roomLayout(p,i).boxes){
          if(!box.solid)continue
          const a=box.u-box.w/2,b=box.u+box.w/2,c=box.v-box.d/2,d=box.v+box.d/2
          gridInsert(grid,Math.floor((a-1)/3),Math.floor((b+1)/3),Math.floor((c-1)/3),Math.floor((d+1)/3),{a,b,c,d,lo:box.y,hi:box.y+box.h})
        }
        plans.set(type,grid)
      }
      floors.push(plans.get(type))
    }
    gridInsert(areas,Math.floor((midX-rx)/32),Math.floor((midX+rx)/32),Math.floor((midZ-rz)/32),Math.floor((midZ+rz)/32),{p,x,z,cx,cz,floors})
  }
  function query(x,z,low,high,r,block){
    let height=-Infinity
    const near=areas.get(key(Math.floor(x/32),Math.floor(z/32)))
    if(!near)return block?false:height
    for(const a of near){
      const p=a.p,dx=x-a.x,dz=z-a.z,u=dx*a.cx+dz*a.cz,v=-dx*a.cz+dz*a.cx
      if(Math.abs(u)>p.width/2+r||v< -r||v>p.depth+r)continue
      const cell=key(Math.floor(u/3),Math.floor(v/3))
      const end=Math.min(p.levels-1,Math.floor((high-p.base+.2)/p.rise))
      const begin=block?Math.max(0,Math.floor((low-p.base)/p.rise)-1):0
      for(let i=end;i>=begin;i--){
        const floor=p.base+i*p.rise
        if(!block&&height>=floor+p.rise)break
        for(const s of a.floors[i].get(cell)??[]){
          if(block){
            if(floor+s.hi<=low+.0001||floor+s.lo>=high-.0001)continue
            const du=Math.max(s.a-u,0,u-s.b),dv=Math.max(s.c-v,0,v-s.d)
            if(du*du+dv*dv<r*r)return true
          }else if(u>=s.a&&u<=s.b&&v>=s.c&&v<=s.d){
            const y=floor+s.hi;if(y<=high+.00001&&y>height)height=y
          }
        }
      }
    }
    return block?false:height
  }
  return {hasArea:(x,z)=>areas.has(key(Math.floor(x/32),Math.floor(z/32))),floorAt:(x,z,ceiling)=>query(x,z,0,ceiling,0,false),blocked:(x,z,lo,hi,r)=>query(x,z,lo,hi,r,true)}
}
