// Horizontal capsules approximate people and wheelbases; height intervals keep
// a pedestrian on a footbridge independent from the traffic below.
const sizes={student:[.30,0,1.72],clerk:[.30,0,1.72],bike:[.34,.54,1.81],cart:[.62,.54,1.68],car:[.89,1.21,1.56]}
export function body(kind){const [r,half,height]=sizes[kind];return {r,half,height,x:0,z:0,y:0,active:false}}
export function place(b,x,y,z,angle){
  b.x=x;b.y=y;b.z=z;b.dx=Math.sin(angle)*b.half;b.dz=Math.cos(angle)*b.half;b.active=true
  return b
}
function distanceSq(b,x,z){
  const dx=x-b.x,dz=z-b.z
  const t=b.half?Math.max(-1,Math.min(1,(dx*b.dx+dz*b.dz)/(b.half*b.half))):0
  return (dx-t*b.dx)**2+(dz-t*b.dz)**2
}
export function touchesCircle(b,x,z,low,high,r){
  if(!b.active||b.y>=high||b.y+b.height<=low||Math.abs(b.x-x)>b.half+b.r+r||Math.abs(b.z-z)>b.half+b.r+r)return false
  return distanceSq(b,x,z)<(r+b.r)**2
}
export function overlap(a,b){
  if(!a.active||!b.active||a.y>=b.y+b.height||b.y>=a.y+a.height)return false
  const dx=b.x-a.x,dz=b.z-a.z,reach=a.r+b.r+a.half+b.half
  if(dx*dx+dz*dz>reach*reach)return false
  const cross=a.dx*b.dz-a.dz*b.dx
  if(Math.abs(cross)>.00001&&Math.abs(dx*b.dz-dz*b.dx)<=Math.abs(cross)&&Math.abs(dx*a.dz-dz*a.dx)<=Math.abs(cross))return true
  return Math.min(distanceSq(a,b.x+b.dx,b.z+b.dz),distanceSq(a,b.x-b.dx,b.z-b.dz),
    distanceSq(b,a.x+a.dx,a.z+a.dz),distanceSq(b,a.x-a.dx,a.z-a.dz))<(a.r+b.r)**2
}
