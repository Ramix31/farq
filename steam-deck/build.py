# Builds the Decky plugin: the browser version's farq.js inside one small loader
import json,re,zipfile
from pathlib import Path
VERSION='1.0.0'
here=Path(__file__).resolve().parent
root=here/'../../scc101' if (here/'../../scc101').is_dir() else here/'..'
farq=(root/'extension/farq.js').read_text('utf-8')
def once(a,b):
 global farq
 assert farq.count(a)==1,(farq.count(a),a[:80]);farq=farq.replace(a,b)
# The Deck's game page has other markup than the desktop one
once("purchaseBox:'#game_area_purchase .game_area_purchase_game_wrapper,","purchaseBox:'#gamepadPurchaseOptions,#game_area_purchase .game_area_purchase_game_wrapper,")
once("gameImage:'img.game_header_image_full'","gameImage:'#carouselContainer img[src*=\"/header\"]'")
once("some(e=>+e.dataset.priceFinal>0);\n  const spot=document.querySelector('#game_area_purchase');","some(e=>+e.dataset.priceFinal>0)||!!document.querySelector('#gamepadPurchaseOptions .StoreSalePriceWidgetContainer');\n  const spot=document.querySelector(sel.purchaseBox);")
# The game's title is not shown on the Deck, so the family mark gets its own line above the prices
once("const title=document.querySelector('#appHubAppName');","const buy=document.querySelector('#gamepadPurchaseOptions');let title=document.querySelector(buy?'#farq-family-spot':'#appHubAppName');\n if(buy&&path&&!title){title=document.createElement('div');title.id='farq-family-spot';buy.parentNode.insertBefore(title,[regionBox,watchBox].find(b=>b?.parentNode===buy.parentNode)||buy)}")
once("#appHubAppName .farq-family-tag'","#appHubAppName .farq-family-tag,#farq-family-spot .farq-family-tag'")
# "Share your new games" is not on the Deck, so nothing is noted for it either
once("guard('bought',boughtSync,()=>detach(boughtBox));","")
# In the Deck's smallest cards two prices do not fit even on one line. There the second currency is left out.
once("oneLine=new WeakSet();","oneLine=new WeakSet(),noRoom=new WeakSet();\nconst tooWide=e=>{const b=e.getBoundingClientRect();for(let p=e.parentElement,i=0;p&&i<5;p=p.parentElement,i++)if(p.clientWidth&&(b.width>p.clientWidth+1||getComputedStyle(p).overflowY==='hidden'&&b.bottom>p.getBoundingClientRect().bottom+1))return true;return e.closest('.CapsuleBottomBar')?.clientWidth<200};")
once("e.setAttribute(attr,e.getAttribute(attr).replace('\\n',' · '))}","e.setAttribute(attr,e.getAttribute(attr).replace('\\n',' · '))}\n for(const e of list.filter(tooWide)){noRoom.add(e);e.removeAttribute('data-scc-two');e.setAttribute(attr,e.getAttribute(attr).split(' · ')[0])}")
once("const extra=rb||old||","const extra=rb||old||noRoom.has(e)||")
ids=re.search(r"const steamIds='([^']+)'",farq)[1].split();only=re.search(r"const displayOnly='([^']+)'",farq)[1].split()
paid=sorted(c for c in ids if c not in('ILS','HRK','BGN'))
modules='\n'.join(re.sub(r'^export ','',(here/'src'/n).read_text('utf-8'),flags=re.M) for n in('host.js','settings.js','pad.js'))
regions=re.search(r"const regionCodes=(\[[^\]]+\])",farq)[1]
s=(here/'src/index.js').read_text('utf-8')
for a,b in {"/*FARQ*/''":json.dumps(farq),'/*CODES*/[]':json.dumps(sorted(paid+only)),'/*PAID*/[]':json.dumps(paid),'/*REGIONS*/[]':regions,'/*MODULES*/':modules}.items():
 assert s.count(a)==1,a;s=s.replace(a,b)
files={
 'dist/index.js':s,
 'plugin.json':json.dumps({'name':'Farq','author':'Ramix31','flags':[],'api_version':1,'publish':{'tags':['store','currency'],'description':'See Steam store prices in your own currency.','image':''}},indent=1),
 'package.json':json.dumps({'name':'farq','version':VERSION,'type':'module','license':'MIT'},indent=1),
 'LICENSE':(root/'LICENSE').read_text('utf-8'),
 'FLAGS-LICENSE.txt':(root/'FLAGS-LICENSE.txt').read_text('utf-8'),
 'PRIVACY.md':(here/'PRIVACY.md').read_text('utf-8'),
}
(here/'dist').mkdir(exist_ok=True);(here/'dist/index.js').write_text(s,'utf-8',newline='\n')
with zipfile.ZipFile(here/'Farq-deck.zip','w',zipfile.ZIP_DEFLATED) as z:
 for n,t in files.items():z.writestr('Farq/'+n,t)
print(len(s),(here/'Farq-deck.zip').stat().st_size)
