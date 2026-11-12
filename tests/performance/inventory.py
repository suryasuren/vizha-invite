"""Inventory shipped HTML, script modules, static controls and dynamically generated selectors."""
from pathlib import Path
from html.parser import HTMLParser
import json,re
ROOT=Path(__file__).resolve().parents[2]
class Inventory(HTMLParser):
 def __init__(self):super().__init__();self.controls=[];self.scripts=[];self.styles=[];self.components=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.scripts.append(a['src'])
  if tag=='link' and a.get('rel')=='stylesheet':self.styles.append(a.get('href'))
  if tag in ['button','a','input','select','textarea','summary'] or a.get('role') in ['button','tab','combobox','switch']:
   self.controls.append({'line':self.getpos()[0],'tag':tag,'attributes':a})
  if tag in ['header','footer','nav','dialog','form','section','main','details'] or a.get('role') in ['tablist','tabpanel','listbox','status','alert']:
   self.components.append({'line':self.getpos()[0],'tag':tag,'attributes':a})
files=[ROOT/'index.html',ROOT/'e-invitations.html']+[ROOT/x/'index.html' for x in ['login','account','studio','help','about','printing','privacy','shipping','refunds','terms']]
pages=[];scripts=set()
for file in files:
 p=Inventory();p.feed(file.read_text());relative=file.relative_to(ROOT).as_posix();route='/' if relative=='index.html' else '/'+relative.replace('index.html','')
 pages.append({'route':route,'file':relative,**p.__dict__});pages[-1]={k:v for k,v in pages[-1].items() if k in ['route','file','controls','components','scripts','styles']}
 for src in p.scripts:scripts.add(src.lstrip('/'))
modules=[]
for src in sorted(scripts):
 file=ROOT/src
 if not file.exists():continue
 content=file.read_text();modules.append({'file':src,'bytes':file.stat().st_size,'functions':sorted(set(re.findall(r'\bfunction\s+(\w+)\s*\(',content))),'dynamicControls':[{'line':i,'selectors':sorted(set(re.findall(r'(?:data-[a-z-]+|id|role)=[\"\'][^\"\']+[\"\']',line)))} for i,line in enumerate(content.splitlines(),1) if re.search(r'<(?:button|input|select|textarea|dialog|a\s)|role=[\"\'](?:tab|button)',line)]})
result={'pages':pages,'modules':modules,'excluded':{'research/':'Reference repositories and archived designs; not shipped','output/':'Design artifacts; not shipped','assets/_hero-options.html':'Unshipped design exploration','assets/hero-interactive.js':'Not referenced by shipped HTML or build','assets/hero-show.js':'Copied but not referenced by the current pages; source-reviewed, NOT TESTED'}}
(ROOT/'performance-results').mkdir(exist_ok=True)
(ROOT/'performance-results/source-inventory.json').write_text(json.dumps(result,indent=2))
print(len(pages),'routes;',len(modules),'referenced scripts;',sum(len(p['controls']) for p in pages),'static controls')
