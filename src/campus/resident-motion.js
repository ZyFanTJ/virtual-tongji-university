import {place} from '../viewer/contacts.js'

const stride=.18,cell=.82
const neighbours=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]

// Search only when a sweep has failed. Each edge is swept using the resident's
// own footprint, including bicycle wheels, and the same colliders as normal travel.
function detour(start,target,pass,preferRight){
  const d=Math.hypot(target.x-start.x,target.z-start.z)
  if(d<.25)return []
  const reach=Math.min(d,5.8),gx=(target.x-start.x)*reach/d,gz=(target.z-start.z)*reach/d
  const origin={i:0,j:0,x:start.x,y:start.y,z:start.z,g:0,h:reach,score:reach,parent:null}
  const open=[origin],seen=new Map([[0,0]])
  let best=origin
  for(let n=0;open.length&&n<95;n++){
    let index=0
    for(let i=1;i<open.length;i++)if(open[i].score<open[index].score)index=i
    const p=open.splice(index,1)[0]
    if(p.h<best.h)best=p
    if(p.h<cell*.72)break
    for(const [di,dj] of neighbours){
      const i=p.i+di,j=p.j+dj
      if(Math.abs(i)>9||Math.abs(j)>9)continue
      const key=i*32+j,g=p.g+cell*Math.hypot(di,dj)
      if(g>=(seen.get(key)??Infinity)-.001)continue
      const x=start.x+i*cell,z=start.z+j*cell
      const angle=Math.atan2(di,dj),y=pass(p,x,z,angle)
      if(y===null)continue
      seen.set(key,g)
      const h=Math.hypot(i*cell-gx,j*cell-gz)
      const side=(di*gz-dj*gx)*preferRight
      open.push({i,j,x,y,z,g,h,score:g+h*1.25+(side<0 ? .08 : 0),parent:p})
    }
  }
  if(best.h>=origin.h-.2)return []
  const path=[]
  for(let p=best;p.parent;p=p.parent)path.push({x:p.x,z:p.z})
  return path.reverse()
}

export function residentMover(walls,obstructed){
  function fits(actor,x,y,z,angle){
    return y>=-.4&&!obstructed(place(actor.proposal,x,y,z,angle),actor)
  }
  function sweep(actor,from,x,z,angle){
    const dx=x-from.x,dz=z-from.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/stride))
    let y=from.y
    for(let i=1;i<=steps;i++){
      const px=from.x+dx*i/steps,pz=from.z+dz*i/steps,next=walls.floorAt(px,pz,y+.32)
      if(Math.abs(next-y)>.34||!fits(actor,px,next,pz,angle))return null
      y=next
    }
    return y
  }
  return function advance(actor,dt,now,speed){
    const hull=actor.collider,goal={x:actor.x,z:actor.z}
    actor.walked=0
    actor.justAppeared=!hull.active
    if(actor.justAppeared){
      actor.detour=null;actor.retryAt=0;actor.blockedFor=0
      // Defer spawning if no nearby point is safe. Never relocate a visible actor.
      for(const radius of [0,.75,1.5,2.4]){
        for(let i=0;i<(radius?8:1);i++){
          const a=i*Math.PI/4+actor.appearance
          const x=goal.x+radius*Math.cos(a),z=goal.z+radius*Math.sin(a),y=walls.floorAt(x,z,.65)
          if(!fits(actor,x,y,z,actor.yaw))continue
          place(hull,x,y,z,actor.yaw);actor.x=x;actor.z=z;actor.bodyYaw=actor.yaw;actor.held=false
          return true
        }
      }
      return false
    }
    const startX=hull.x,startZ=hull.z
    let budget=dt*speed,blocked=false
    while(budget>.0001){
      const next=actor.detour?.[0]??goal,dx=next.x-hull.x,dz=next.z-hull.z,d=Math.hypot(dx,dz)
      if(d<.025){
        if(actor.detour?.length){actor.detour.shift();continue}
        break
      }
      const length=Math.min(stride,d,budget),angle=Math.atan2(dx,dz)
      const x=hull.x+dx*length/d,z=hull.z+dz*length/d
      const y=sweep(actor,hull,x,z,angle)
      if(y===null){blocked=true;actor.detour=null;break}
      place(hull,x,y,z,angle);actor.bodyYaw=angle;budget-=length
    }
    actor.walked=Math.hypot(hull.x-startX,hull.z-startZ)
    actor.blockedFor=blocked?(actor.blockedFor??0)+dt:0
    if(blocked&&actor.blockedFor>.28&&now>=actor.retryAt){
      actor.detour=detour(hull,goal,(p,x,z,a)=>sweep(actor,p,x,z,a),actor.appearance%2?1:-1)
      actor.retryAt=now+570+(actor.appearance%7)*57
    }
    actor.held=blocked&&actor.walked<.003
    actor.x=hull.x;actor.z=hull.z;actor.yaw=actor.bodyYaw
    return true
  }
}

