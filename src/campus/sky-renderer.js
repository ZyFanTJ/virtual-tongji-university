import {
  AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, Matrix3, Mesh,
  Points, ShaderMaterial, SphereGeometry, Vector3,
} from 'three'
import {planets,stars} from './astronomy.js'

function starField(){
  const count=stars.length+planets.length
  const positions=new Float32BufferAttribute(new Float32Array(count*3),3)
  const magnitudes=new Float32BufferAttribute(new Float32Array(count),1)
  const colors=new Float32BufferAttribute(new Float32Array(count),1)
  stars.forEach(({equatorial,magnitude,bv},i)=>{
    positions.setXYZ(i,equatorial.x,equatorial.y,equatorial.z)
    magnitudes.setX(i,magnitude)
    colors.setX(i,bv)
  })
  planets.forEach((p,i)=>colors.setX(stars.length+i,p[2]))
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',positions);geometry.setAttribute('magnitude',magnitudes);geometry.setAttribute('bv',colors)
  const uniforms={eqToWorld:{value:new Matrix3()},limit:{value:0},transmission:{value:1},
    moonDir:{value:new Vector3()},moonRadius:{value:0},pixelRatio:{value:1}}
  const material=new ShaderMaterial({uniforms,transparent:true,blending:AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute float magnitude,bv;
      uniform mat3 eqToWorld;
      uniform float limit,transmission,moonRadius,pixelRatio;
      uniform vec3 moonDir;
      varying vec3 tint; varying float light;
      void main(){
        vec3 n=eqToWorld*position;
        float apparent=magnitude+.25/max(.12,n.y)-.25;
        light=smoothstep(0.,.8,limit-apparent)*smoothstep(0.,.075,n.y)*transmission;
        if(distance(n,moonDir)<moonRadius)light=0.;
        tint=mix(vec3(.70,.83,1.),vec3(1.,.96,.88),smoothstep(-.25,.65,bv));
        tint=mix(tint,vec3(1.,.68,.45),smoothstep(.65,1.85,bv));
        gl_PointSize=pixelRatio*clamp(4.6-.56*apparent,1.9,7.);
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*n,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 tint; varying float light;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;float r=dot(p,p);
        if(r>=1.||light<=0.)discard;
        gl_FragColor=vec4(tint,light*(exp(-4.2*r)-.015));
        #include <colorspace_fragment>
      }`,
  })
  const points=new Points(geometry,material)
  points.name='嘉定可见星空';points.frustumCulled=false;points.renderOrder=-1000
  points.onBeforeRender=renderer=>{uniforms.pixelRatio.value=renderer.getPixelRatio()}
  return {points,update(sky,conditions){
    points.visible=conditions.dark>0 && conditions.transmission>0
    uniforms.eqToWorld.value.copy(sky.rotation);uniforms.limit.value=conditions.limit
    uniforms.transmission.value=conditions.transmission
    uniforms.moonDir.value.copy(sky.moon.direction);uniforms.moonRadius.value=sky.moon.radius
    sky.planets.forEach(({equatorial,magnitude},i)=>{
      const j=stars.length+i
      positions.setXYZ(j,equatorial.x,equatorial.y,equatorial.z);magnitudes.setX(j,magnitude)
    })
    positions.clearUpdateRanges();positions.addUpdateRange(stars.length*3,planets.length*3);positions.needsUpdate=true
    magnitudes.clearUpdateRanges();magnitudes.addUpdateRange(stars.length,planets.length);magnitudes.needsUpdate=true
  }}
}

export function campusSky(scene,top,horizon,sunDir){
  const uniforms={top:{value:top},horizon:{value:horizon},sunDir:{value:sunDir},
    sunColor:{value:new Color()},moonDir:{value:new Vector3()},moonRadius:{value:.0045},transmission:{value:1}}
  const material=new ShaderMaterial({side:BackSide,depthWrite:false,fog:false,uniforms,
    vertexShader:`varying vec3 skyRay; void main(){skyRay=position;
      vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=clip.xyww;}`,
    fragmentShader:`
      varying vec3 skyRay;
      uniform vec3 top,horizon,sunDir,sunColor,moonDir;
      uniform float moonRadius,transmission;
      void main(){
        vec3 n=normalize(skyRay);
        vec3 sky=mix(horizon,top,smoothstep(-.04,.83,n.y));
        if(n.y>0.){
          float sd=distance(n,sunDir),aa=max(fwidth(sd),.0001);
          sky+=sunColor*(1.-smoothstep(.00465-aa,.00465+aa,sd)+.25*exp(-18.*sd));
          float md=distance(n,moonDir),edge=max(fwidth(md),.00005);
          float disc=1.-smoothstep(moonRadius-edge,moonRadius+edge,md);
          if(disc>0.){
            vec3 tangent=(n-moonDir*dot(n,moonDir))/moonRadius;
            vec3 normal=tangent-moonDir*sqrt(max(0.,1.-dot(tangent,tangent)));
            float lit=smoothstep(-.035,.07,dot(normal,sunDir));
            sky+=vec3(.84,.87,.93)*disc*lit*transmission;
          }
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  })
  const dome=new Mesh(new SphereGeometry(1,24,12),material)
  dome.frustumCulled=false;dome.renderOrder=-1001
  const field=starField()
  scene.add(dome,field.points)
  return (sky,conditions)=>{
    uniforms.sunColor.value.set('#fff0c9').multiplyScalar(conditions.transmission)
    uniforms.moonDir.value.copy(sky.moon.direction);uniforms.moonRadius.value=sky.moon.radius
    uniforms.transmission.value=conditions.transmission
    field.update(sky,conditions)
  }
}
