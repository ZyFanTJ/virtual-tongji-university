"""Pack small copies of the original facade textures for the batched distant buildings."""
import hashlib, json, struct
from pathlib import Path
from PIL import Image

root=Path(__file__).resolve().parents[1]/'public/campus'
textures=root/'textures'
paths=set()
for record in json.loads((root/'campus.json').read_text(encoding='utf8'))['buildings']:
    path=root/record['model']
    with path.open('rb') as src:
        size=struct.unpack('<I',src.read(20)[12:16])[0]
        model=json.loads(src.read(size))
    for material in model.get('materials',[]):
        ref=material.get('pbrMetallicRoughness',{}).get('baseColorTexture')
        if ref is None: continue
        uri=model['images'][model['textures'][ref['index']]['source']].get('uri','')
        if uri.startswith('../textures/'): paths.add(uri)
images=['']+sorted(paths)
size,columns=128,8
atlas=Image.new('RGB',(columns*size,((len(images)+columns-1)//columns)*size),'white')
for i,uri in enumerate(images[1:],1):
    with Image.open(root/'buildings'/uri) as image:
        image=image.convert('RGB').resize((size,size),Image.Resampling.LANCZOS)
        atlas.paste(image,((i%columns)*size,(i//columns)*size))
atlas.save(textures/'overview-facades.jpg',quality=92,subsampling=0)
digest=hashlib.sha256((textures/'overview-facades.jpg').read_bytes()).hexdigest()[:12]
(textures/'overview-facades.json').write_text(json.dumps(dict(images=images,size=size,columns=columns,
    path='textures/overview-facades.jpg?v='+digest),indent=1)+'\n',encoding='utf8')
