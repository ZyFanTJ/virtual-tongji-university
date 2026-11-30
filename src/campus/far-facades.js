import {DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace} from 'three'
import {assetURL} from './assets.js'

// Each facade gets its own repeating layer, including its own mip chain.
// Brickwork never bleeds into a neighbouring roof or sign as it shrinks.
export async function facadeMaterial(material, atlas, renderer) {
  const image=new Image()
  image.src=assetURL(atlas.path)
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=atlas.size; canvas.height=atlas.size*atlas.count
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  for(let i=0;i<atlas.count;i++){
    const x=i%atlas.columns*atlas.size, y=Math.floor(i/atlas.columns)*atlas.size
    ctx.drawImage(image,x,y,atlas.size,atlas.size,0,i*atlas.size,atlas.size,atlas.size)
  }
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data
  const map=new DataArrayTexture(new Uint8Array(pixels.buffer),atlas.size,atlas.size,atlas.count)
  map.colorSpace=SRGBColorSpace; map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true; map.minFilter=LinearMipmapLinearFilter; map.magFilter=LinearFilter
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy()); map.needsUpdate=true
  const show={value:true}
  const previous=material.onBeforeCompile.bind(material)
  material.onBeforeCompile=(shader,renderer)=>{
    previous(shader,renderer)
    shader.uniforms.facades={value:map}; shader.uniforms.showFacades=show
    shader.vertexShader='attribute float facadeLayer; varying vec3 vFacadeUv;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vFacadeUv=vec3(uv,facadeLayer);')
    shader.fragmentShader='uniform highp sampler2DArray facades; uniform bool showFacades; varying vec3 vFacadeUv;\n'+
      shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n if(showFacades) diffuseColor.rgb*=texture(facades,vFacadeUv).rgb;')
  }
  material.needsUpdate=true
  return enabled=>{show.value=!enabled}
}
