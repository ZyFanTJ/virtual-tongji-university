// Stations are metres along the axis through the pavilion, with lateral offsets
// fitted to the two existing carriageway edges. Positive station is campus-inward.
const length=Math.hypot(.556,.831)
export const fx=.556/length, fz=-.831/length
export function avenuePoint(t,s){
  return [116.19+fx*t-fz*s,-169.55+fz*t+fx*s]
}
export function avenueStation(x,z){
  x-=116.19;z+=169.55
  return [x*fx+z*fz,-x*fz+z*fx]
}
// [station, centre offset, paved half-width], including the stone roundabout.
export const approach=[[-562,-1,13],[-535,-1,15],[-499,1,15],[-488,2.8,17.4],[-478,3.2,20],[-468,3.5,17],[-460,3.4,8]]
export const garden=[[-464,3.4,8],[-450,4.4,24],[-437,5.0,34],[-426,5.4,37],[-412,5.6,36.6],[-400,5.6,31.6],[-388,5.3,21],[-379,4.3,14.5],[-368,1.0,11]]
export const boulevard=[[-372,1,14],[-360,.9,14],[-329,1.0,17],[-276,.5,20.6],[-254,.2,21.3],[-215,.2,21.3],[-95,0,21.0],[-81,1,21.1],[-68,2,25],[-53,2.2,24.3],[-40,1.9,17],[-29,2,8.6],[29,1.1,8.1],[92,-.3,8.2],[142,-1.4,8.5],[315,-.7,8.3],[335,-2.4,7.4],[360,-5.9,7.4],[385,-11.1,7.4],[410,-17.3,7.4],[450,-28.6,7.8],[490,-42.4,8.2],[530,-60.1,8.5],[560,-77.4,8.4],[580,-89.2,8.5],[601,-102.5,8.6],[613,-110.6,8.6]].map(([t,c,w])=>[t,c,Math.max(w,9.65)])
export function section(profile,t){
  for(let i=1;i<profile.length;i++){
    const [a,c,w]=profile[i-1],[b,d,v]=profile[i]
    if(t>=a&&t<=b){const k=(t-a)/(b-a);return [c+(d-c)*k,w+(v-w)*k]}
  }
}
export const shrubBeds=[[-355,-341],[-312,-294],[-286,-269],[-205,-178],[-165,-139],[-125,-106],[38,57],[69,86],[98,117],[156,180],[193,215],[232,255],[269,290],[303,316],[337,351],[394,408],[425,451],[461,479],[505,526],[543,565],[577,595]]
export function beneathPavilion(x,z){
  const [t,s]=avenueStation(x,z)
  return Math.abs(t)<30&&Math.abs(s)<24
}
export function avenueLamps(){
  const lamps=[]
  for(const [profile,start,end,step,verge] of [[approach,-557,-466,21,.7],[garden,-455,-374,19,3.5],[boulevard,-362,613,24,.8]]){
    for(let t=start;t<=end;t+=step){
      const [c,w]=section(profile,t)
      for(const side of [-1,1]){
        const [x,z]=avenuePoint(t,c+side*(w+verge))
        if(!beneathPavilion(x,z))lamps.push({x,z,dx:side*fz,dz:-side*fx})
      }
    }
  }
  return lamps
}
