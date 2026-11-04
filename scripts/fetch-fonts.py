from pathlib import Path
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
import re
root=Path(__file__).resolve().parent.parent
url='https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500;1,600&family=Manrope:wght@400;500;600;700;800&family=Noto+Sans+Tamil:wght@400;500&display=swap'
with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30) as r:css=r.read().decode()
urls=list(dict.fromkeys(re.findall(r'url\(([^)]+)\)',css)))
directory=root/'assets/fonts';directory.mkdir(exist_ok=True)
def fetch(item):
 i,u=item;name='font-'+str(i)+'.'+u.split('.')[-1]
 with urlopen(u,timeout=35) as r:data=r.read()
 (directory/name).write_bytes(data)
 return u,'fonts/'+name,len(data)
with ThreadPoolExecutor(max_workers=4) as pool:
 for url,local,size in pool.map(fetch,enumerate(urls)):
  css=css.replace(url,local);print(local,size)
(root/'assets/fonts.css').write_text(css)
