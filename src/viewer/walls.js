// Static world-space triangles. A short cylinder can step over a riser but walls,
// balcony edges and ceilings are tested at the player's current elevation.
const cellSize=5, radius=.28, bodyHeight=1.72, stepHeight=.29, baseHeight=.11
const key=(x,z)=>x*65536+z

// Clip a triangle to the body's vertical interval, then measure the horizontal
// distance to that polygon. Reuse scratch buffers for every movement substep.
function clipY(src,n,dst,height,above){
  let count=0
  for(let i=0,j=n-1;i<n;j=i++){
    const a=j*3,b=i*3,ya=src[a+1],yb=src[b+1]
    const insideA=above?ya>=height:ya<=height,insideB=above?yb>=height:yb<=height
    if(insideA!==insideB){
      const t=(height-ya)/(yb-ya)
      dst[count++]=src[a]+t*(src[b]-src[a]);dst[count++]=height;dst[count++]=src[a+2]+t*(src[b+2]-src[a+2])
    }
    if(insideB){dst[count++]=src[b];dst[count++]=yb;dst[count++]=src[b+2]}
  }
  return count/3
}
export function createWallIndex(){
  const cells=new Map(),lower=new Float64Array(18),upper=new Float64Array(18)
  const obstacles=[]
  let rooms
  let baseFloor=()=>baseHeight
  let waterCell, flatKey, flatResult=false
  function addGeometry(geometry,offset){
    flatKey=undefined
    const pos=geometry.attributes.position,index=geometry.index
    const count=index?.count??pos.count
    for(let i=0;i<count;i+=3){
      const v=new Float64Array(9)
      for(let j=0;j<3;j++){
        const k=index?index.getX(i+j):i+j
        v[j*3]=pos.getX(k)+offset.x;v[j*3+1]=pos.getY(k)+offset.y;v[j*3+2]=pos.getZ(k)+offset.z
      }
      const [x,y,z,bx,by,bz,cx,cy,cz]=v
      const ux=bx-x,uy=by-y,uz=bz-z,vx=cx-x,vy=cy-y,vz=cz-z
      const det=ux*vz-uz*vx, nx=uy*vz-uz*vy,nz=ux*vy-uy*vx
      if(Math.abs(det)+Math.abs(nx)+Math.abs(nz)<.001)continue
      const t={v,det,ux,uz,vx,vz,uy,vy,minY:Math.min(y,by,cy),maxY:Math.max(y,by,cy),
        minX:Math.min(x,bx,cx),maxX:Math.max(x,bx,cx),minZ:Math.min(z,bz,cz),maxZ:Math.max(z,bz,cz),
        walkable:-det>.70*Math.hypot(det,nx,nz)}
      for(let ix=Math.floor((t.minX-radius)/cellSize);ix<=Math.floor((t.maxX+radius)/cellSize);ix++){
        for(let iz=Math.floor((t.minZ-radius)/cellSize);iz<=Math.floor((t.maxZ+radius)/cellSize);iz++){
          const id=key(ix,iz);if(!cells.has(id))cells.set(id,[])
          cells.get(id).push(t)
        }
      }
    }
  }
  function at(x,z){return cells.get(key(Math.floor(x/cellSize),Math.floor(z/cellSize)))}
  function heightAt(t,x,z){
    if(Math.abs(t.det)<.00001)return -Infinity
    const dx=x-t.v[0],dz=z-t.v[2]
    const u=(dx*t.vz-dz*t.vx)/t.det,v=(t.ux*dz-t.uz*dx)/t.det
    return u>=-.00001&&v>=-.00001&&u+v<=1.00001?t.v[1]+u*t.uy+v*t.vy:-Infinity
  }
  function floorAt(x,z,ceiling){
    let floor=Math.max(baseFloor(x,z),rooms?.floorAt(x,z,ceiling)??-Infinity)
    const near=at(x,z)
    if(near)for(const t of near){
      if(!t.walkable||t.minY>ceiling||t.maxY<=floor)continue
      const h=heightAt(t,x,z)
      if(h>floor && h<=ceiling)floor=h
    }
    return floor
  }
  function cellBlocked(near,x,z,bottom,top,r){
    if(!near)return false
    for(const t of near){
      if(t.maxY<=bottom || t.minY>=top || x+r<t.minX || x-r>t.maxX || z+r<t.minZ || z-r>t.maxZ)continue
      let p=t.v,n=3
      if(t.minY<bottom){n=clipY(p,n,lower,bottom,true);p=lower}
      if(t.maxY>top){n=clipY(p,n,upper,top,false);p=upper}
      let positive=false,negative=false,area=0
      for(let i=0,j=n-1;i<n;j=i++){
        const a=j*3,b=i*3,dx=p[b]-p[a],dz=p[b+2]-p[a+2],px=x-p[a],pz=z-p[a+2]
        const side=dx*pz-dz*px
        positive ||= side>.000001; negative ||= side<-.000001
        area+=p[a]*p[b+2]-p[b]*p[a+2]
        const u=Math.min(1,Math.max(0,(px*dx+pz*dz)/(dx*dx+dz*dz||1)))
        if((px-u*dx)**2+(pz-u*dz)**2<r*r)return true
      }
      if(Math.abs(area)>.00001 && !(positive && negative))return true
    }
    return false
  }
  function blocked(x,z,bottom=baseHeight+stepHeight,top=baseHeight+bodyHeight,r=radius,ignore){
    if(obstacles.some(hit=>hit!==ignore&&hit(x,z,bottom,top,r)))return true
    return cameraBlocked(x,z,bottom,top,r)
  }
  function cameraBlocked(x,z,bottom,top,r){
    if(rooms?.blocked(x,z,bottom,top,r))return true
    if(r<=radius)return cellBlocked(at(x,z),x,z,bottom,top,r)
    for(let i=Math.floor((x-r)/cellSize);i<=Math.floor((x+r)/cellSize);i++)
      for(let j=Math.floor((z-r)/cellSize);j<=Math.floor((z+r)/cellSize);j++)
        if(cellBlocked(cells.get(key(i,j)),x,z,bottom,top,r))return true
    return false
  }
  function moveAxis(feet,x,z,r=radius){
    const floor=floorAt(x,z,feet.y+stepHeight)
    const nextY=Math.max(feet.y,floor)
    if(blocked(x,z,nextY+stepHeight,nextY+bodyHeight,r))return
    feet.x=x;feet.z=z
    if(Math.abs(feet.y-floor)<=stepHeight)feet.y=floor
  }
  // Certify a whole 2 m tile plus the full sedan footprint, once per tile.
  // Test each grid on its own boundaries, including room and shore seams.
  function openRoad(x,z,y){
    if(!waterCell||Math.abs(y-baseHeight)>1e-6)return false
    const ix=Math.floor(x/2),iz=Math.floor(z/2),id=key(ix,iz)
    if(id===flatKey)return flatResult
    flatKey=id;flatResult=false
    const loX=ix*2-2.2,hiX=ix*2+4.2,loZ=iz*2-2.2,hiZ=iz*2+4.2
    for(let i=Math.floor(loX/cellSize);i<=Math.floor(hiX/cellSize);i++)
      for(let j=Math.floor(loZ/cellSize);j<=Math.floor(hiZ/cellSize);j++)
        if(cells.get(key(i,j))?.some(t=>t.maxY>baseHeight && t.minX<=hiX && t.maxX>=loX && t.minZ<=hiZ && t.maxZ>=loZ))return false
    for(const cx of [loX,hiX])for(const cz of [loZ,hiZ]){
      if(waterCell(cx,cz)||rooms?.hasArea(cx,cz))return false
    }
    flatResult=true
    return true
  }
  function canLand(x,z){
    const floor=Math.max(baseHeight,floorAt(x,z,baseHeight+1.65))
    if(blocked(x,z,floor+stepHeight,floor+bodyHeight))return false
    const near=at(x,z)
    return !near?.some(t=>t.maxY>floor+bodyHeight && heightAt(t,x,z)>floor+bodyHeight)
  }
  return {addGeometry,cameraBlocked,openRoad,dynamicBlocked:(x,z,lo,hi,r,ignore)=>obstacles.some(hit=>hit!==ignore&&hit(x,z,lo,hi,r)),setRooms(layer){rooms=layer;flatKey=undefined},setBaseFloor(fn,wet){baseFloor=fn;waterCell=wet;flatKey=undefined},addObstacle:fn=>obstacles.push(fn),blocked,canLand,moveAxis,floorAt}
}
