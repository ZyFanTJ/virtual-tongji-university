// Screen-door fading keeps instanced people in the opaque pass and leaves
// their collisions and shadow casts intact when the lens passes through them.
export function fadeNearCamera(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      if (gl_FragCoord.w > 1.25) {
        float coverage = smoothstep(0.18, 0.80, 1.0 / gl_FragCoord.w);
        float threshold = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (coverage <= threshold) discard;
      }
    `)
  }
  return material
}
