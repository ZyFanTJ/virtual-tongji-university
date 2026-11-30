"""Rasterize the painted layers together; glTF UVs address this texture top-down."""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

job = json.load(sys.stdin)
width, height = job['size']
scale = 3
dims = np.array([width, height]) * scale
def srgb(linear):
    rgb = np.array(linear[:3])
    return tuple(np.rint(np.where(rgb <= .00313, 12.92*rgb, 1.055*rgb**(1/2.4)-.055)*255).astype(int).tolist())

layers = job['layers']
image = np.empty((dims[1], dims[0], 3), np.uint8)
image[:] = srgb(layers[0]['color'])
def draw(target, layer, color):
    pts = np.rint(np.array(layer['uv']).reshape(-1,2)*dims-.5).astype(np.int32)
    for tri in np.array(layer['indices']).reshape(-1,3):
        cv2.fillConvexPoly(target, pts[tri], color)
if job['field']:
    # Red lane markings belong outside the inner grass outline. Clip the pitch
    # and its mowing stripes to that outline even where surveyed layers overlap.
    draw(image, layers[2], srgb(layers[2]['color']))
    mask = np.zeros(image.shape[:2], np.uint8)
    draw(mask, layers[1], 255)
    grass = np.empty_like(image)
    grass[:] = srgb(layers[1]['color'])
    for layer in layers[3:]:
        draw(grass, layer, srgb(layer['color']))
    cv2.copyTo(grass,mask,image)
else:
    for layer in layers[1:]:
        draw(image, layer, srgb(layer['color']))
result=cv2.resize(image,(width,height),interpolation=cv2.INTER_AREA)
Image.fromarray(result).save(Path(job['output']),optimize=True)
