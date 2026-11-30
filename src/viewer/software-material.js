import { outdoorTint, solarDirection, localLamp, lampStrength } from '../campus/world-time.js'
import { MeshBasicMaterial } from 'three'

// Keep facade maps, cutouts and vertex colours with per-vertex daylight.
const materials = new WeakMap()
export function softwareMaterial(source) {
  if (materials.has(source)) return materials.get(source)
  const material = new MeshBasicMaterial()
  for (const key of ['name', 'map', 'alphaMap', 'alphaTest', 'opacity', 'transparent', 'side',
    'vertexColors', 'depthWrite', 'depthTest', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits']) {
    material[key] = source[key]
  }
  material.color.copy(source.color)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{outdoorTint,solarDirection,localLamp,lampStrength})
    shader.vertexShader = 'uniform vec3 solarDirection,localLamp; uniform float lampStrength; varying float vLamp; varying float vSun;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 n = normal;
      #ifdef USE_INSTANCING
        n = mat3(instanceMatrix) * (n / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz),
          dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
      #endif
      vec4 wp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
      #endif
      vec3 delta=(modelMatrix*wp).xyz-localLamp;
      vLamp=lampStrength*max(0.,1.-dot(delta,delta)/55.);
      vSun = 0.67 + 0.59 * max(dot(normalize(mat3(modelMatrix) * n), solarDirection), 0.0);
    `)
    shader.fragmentShader = 'uniform vec3 outdoorTint; varying float vLamp; varying float vSun;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= outdoorTint*vSun+vec3(.95,.72,.42)*vLamp;')
  }
  materials.set(source, material)
  source.addEventListener('dispose', () => { material.dispose(); materials.delete(source) })
  return material
}
