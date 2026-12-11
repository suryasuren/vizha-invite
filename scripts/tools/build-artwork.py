"""Package reviewed original illustrations; retain alpha and source PNGs.
Run from vizha-premium: python3 scripts/tools/build-artwork.py
Only IDs explicitly listed in design-assets/source/artwork/reviewed.json are published.
"""
import hashlib,json
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'design-assets/source/artwork'
OUT=ROOT/'public/assets/artwork';(OUT/'thumbs').mkdir(exist_ok=True)
plan=json.loads((SOURCE/'prompts.json').read_text())['assets']
reviewed=set(json.loads((SOURCE/'reviewed.json').read_text())['approved'])
items=[];hashes=set()
for item in plan:
 if item['id'] not in reviewed:continue
 source=SOURCE/item.get('sourceFile',item['id']+'.png')
 image=Image.open(source)
 if image.mode!='RGBA' or image.getchannel('A').getextrema()[0]!=0 or image.getchannel('A').getextrema()[1]<250:raise ValueError('Missing real transparency: '+item['id'])
 digest=hashlib.sha256(source.read_bytes()).hexdigest()
 if digest in hashes:raise ValueError('Duplicate artwork: '+item['id'])
 hashes.add(digest)
 image.thumbnail((1400,1400),Image.Resampling.LANCZOS)
 target=OUT/(item['id']+'.webp')
 if not target.exists() or target.stat().st_mtime<source.stat().st_mtime:image.save(target,quality=91,method=6)
 width,height=image.size
 image.thumbnail((240,240),Image.Resampling.LANCZOS)
 thumb=OUT/'thumbs'/(item['id']+'.webp')
 if not thumb.exists() or thumb.stat().st_mtime<source.stat().st_mtime:image.save(thumb,quality=86,method=6)
 items.append({k:item[k] for k in ['id','name','collection','category']}|{
  'src':'/assets/artwork/'+item['id']+'.webp','thumbnail':'/assets/artwork/thumbs/'+item['id']+'.webp',
  'width':width,'height':height,'source':'Original AI-assisted Vizha illustration','method':'Built-in image_gen',
  'sha256':digest,'tags':list(dict.fromkeys(item.get('tags',[])+item['subject'].split(',')))})
(OUT/'catalogue.json').write_text(json.dumps({'version':1,'target':len(plan),'assets':items},indent=2)+'\n')
from collections import Counter
print('Published',len(items),'reviewed illustrations:',dict(Counter(x['collection'] for x in items)))
