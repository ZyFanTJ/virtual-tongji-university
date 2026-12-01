import {BufferAttribute,BufferGeometry,LineSegments,ShaderMaterial} from 'three'

// One small camera-relative batch. Drops move in the vertex shader.
export function bindRain(viewer){
  const count=320,positions=new Float32Array(count*6),tips=new Float32Array(count*2)
  for(let i=0;i<count;i++){
    const x=Math.random()*30-15,y=Math.random()*17,z=Math.random()*30-15
    positions.set([x,y,z,x,y,z],i*6);tips[i*2+1]=1
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(positions,3))
  geometry.setAttribute('tip',new BufferAttribute(tips,1))
  const material=new ShaderMaterial({transparent:true,depthWrite:false,uniforms:{seconds:{value:0}},
    vertexShader:`attribute float tip;uniform float seconds;
    void main(){vec3 p=position;p.y=mod(p.y-seconds*11.,17.)-4.+tip*.42;p.x+=tip*.08;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(.69,.80,.87,.48);}'})
  const rain=new LineSegments(geometry,material)
  rain.visible=false;rain.frustumCulled=false;viewer.scene.add(rain)
  viewer.onAnimationFrame(now=>{
    const p=viewer.camera.position
    rain.visible=viewer.clock.weather==='rain'&&p.y<90&&viewer.explorer.walls.floorAt(p.x,p.z,p.y+35)<p.y+.4
    if(rain.visible){rain.position.copy(p);material.uniforms.seconds.value=(now/1000)%1700}
    return rain.visible
  })
}
