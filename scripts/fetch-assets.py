from pathlib import Path
from html.parser import HTMLParser
from urllib.request import Request, urlopen
from urllib.parse import urljoin
from concurrent.futures import ThreadPoolExecutor
import json, re

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets'
OUT.mkdir(exist_ok=True)
ORIGIN = 'https://cardsforknots.in'
jobs = {}
class Images(HTMLParser):
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        src = a.get('data-vsh-poster') or a.get('src')
        if tag not in ('img','video') or not src: return
        if 'occasions/tile/' in src: name = 'occasion-' + src.split('/')[-1]
        elif '/assets/shop/' in src: name = 'video-' + src.split('/')[-1].split('?')[0]
        elif '/promo/poster-' in src: name = 'world-' + src.split('/promo')[0].split('/')[-1] + '.webp'
        elif 'printed-' in src: name = src.split('/')[-1]
        else: return
        jobs[name] = urljoin(ORIGIN,src)

Images().feed((ROOT/'research/cardsforknots-2026-10-20/raw/_').read_text())
products = json.loads((ROOT/'research/cardsforknots/products.json').read_text())['items']
for id in [245,243,241,239,238,237,236,235,234,233,232,247]:
    p = next(p for p in products if p['id']==id)
    jobs['design-'+str(id)+'.webp'] = 'https:'+p['thumbnail_url']

def fetch(item):
    name,url=item
    if (OUT/name).exists():return name,'cached'
    try:
        with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=35) as r:data=r.read()
        (OUT/name).write_bytes(data)
        return name,len(data)
    except Exception as e:return name,str(e)
with ThreadPoolExecutor(max_workers=4) as pool:
    for item in pool.map(fetch,jobs.items()):print(*item)
(OUT/'sources.json').write_text(json.dumps({'reference':'https://cardsforknots.in/','assets':jobs},indent=2))
