/*MODULES*/
const {jsx}=SP_JSX;
const api=__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect(1,'Farq');
const FARQ=/*FARQ*/'',CODES=/*CODES*/[],PAID=/*PAID*/[],REGIONS=/*REGIONS*/[];
const STORE='https://store.steampowered.com',KEY='farq-deck',HOUR=3600;
const ar=/^ar/.test(window.LocalizationManager?.m_rgLocalesToUse?.[0]||''),t=(a,e)=>ar?a:e;

// A request that never ends must not hold the prices or the free games list for good
const net=url=>{let t;return Promise.race([(async()=>{const r=await api.fetchNoCors(url);if(!r.ok)throw Error(r.status);return r.json()})(),new Promise((_,no)=>{t=setTimeout(()=>no(Error('no answer')),15000)})]).finally(()=>clearTimeout(t))};
let settings={on:true,target:'',source:'auto',second:'off',regions:['ua'],watch:true,family:true,free:false};
try{Object.assign(settings,JSON.parse(localStorage.getItem(KEY)))}catch{}

// Same checks as the browser version's rates.js
let saved=null;
async function rates(){
 const now=Math.floor(Date.now()/1000);
 if(saved&&now-saved.fetched<HOUR)return saved;
 const get=async backup=>{
  const x=await net(backup?'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json':'https://open.er-api.com/v6/latest/USD');
  const rates={};
  if(backup?x.usd?.usd!==1:x.result!=='success'||x.base_code!=='USD'||x.rates?.USD!==1)throw Error('bad rates');
  const stamp=backup?Date.parse(x.date+'T00:00:00Z')/1000:x.time_last_update_unix;
  if(!(stamp<=now+HOUR&&stamp>now-72*HOUR))throw Error('old rates');
  for(const [code,value] of Object.entries(backup?x.usd:x.rates))if(/^[a-z]{3}$/i.test(code)&&value>0&&value<1e9)rates[code.toUpperCase()]=value;
  return {rates,fetched:now,stamp,provider:backup?'cdn':'primary'};
 };
 return saved=await get(false).catch(()=>get(true));
}

// Runs inside the store page before Steam's own code. Farq's button and panel stay hidden: the settings are in Decky.
function page(prefs,keys,pad,run){
 if(location.origin!=='https://store.steampowered.com'||window.top!==window.self||window.__farqDeck)return;
 window.__farqDeck=true;
 try{
  const old=JSON.parse(localStorage.getItem('scc-prefs-v1')||'{}')||{};
  localStorage.setItem('scc-prefs-v1',JSON.stringify({...old,...prefs}));localStorage.setItem('scc-setup-v1','done');
  for(const k in keys)localStorage.setItem(k,keys[k]);
 }catch{}
 document.addEventListener('farq-ask',()=>window.farqDeckAsk?.('rates'));
 document.addEventListener('farq-call',e=>window.farqDeckAsk?.(e.detail));
 const go=()=>{
  // farq.js waits up to 8 seconds for Millennium to say which plugins it runs. There is no Millennium here.
  document.documentElement.setAttribute('data-millennium-plugin','');
  const s=document.createElement('style');// Pictures cannot be shared from here, so those buttons go too
  s.textContent='#scc-options,#scc-panel,.scc-r-share,#farq-bought{display:none!important}#farq-family-spot:has(.farq-family-tag){margin:10px 34px 0}#farq-family-spot .farq-family-tag{margin:0}'+
   '.full_width_carousel_container>#scc-region,.full_width_carousel_container>#scc-history{margin:10px 34px}'+
   // The cart's side column is only 258px wide here
   'html #scc-cart .scc-r-row{flex-wrap:wrap;gap:2px 4px}html #scc-cart .scc-r-val{gap:4px 8px;flex-wrap:wrap;justify-content:flex-end}html #scc-cart .scc-r-val .scc-r-price{min-width:0}html #scc-cart .scc-g-diff{min-width:0}'+
   // The cart shows both prices. In the small suggestion cards under it they only fit one above the other.
   '.CapsuleBottomBar [data-scc]:not([data-scc-only]){flex-direction:column;align-items:flex-end;line-height:17px}.CapsuleBottomBar [data-scc]:not([data-scc-only])::after{margin:0!important;padding:0!important;background:none!important;box-shadow:none!important;font-size:13px!important;line-height:17px!important}.CapsuleBottomBar :has(>[data-scc]:not([data-scc-only]))>:not([data-scc]){display:none!important}';document.head.append(s);pad();run()};
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go,{once:true}):go();
}
const script=()=>`(${page})(${JSON.stringify({source:settings.source,target:settings.target,second:settings.second,region:settings.regions[0]||'off',regions:settings.regions.slice(1),watch:settings.watch?'on':'off',alerts:'off'})},${JSON.stringify({'farq-family-off':settings.family?'0':'1','farq-free':settings.free?'1':'0'})},${pad},()=>{${FARQ}\n});`;

// One connection to Steam's own page debugger. It tells us when a store page opens, so nothing is polled.
let ws=null,stopped=false,retry,count=0;
const waiting=new Map(),pages=new Map();
function send(method,params={},sessionId){
 return new Promise((ok,no)=>{
  if(ws?.readyState!==1)return no(Error('closed'));
  const id=++count,t=setTimeout(()=>{waiting.delete(id);no(Error('no answer'))},15000);
  waiting.set(id,m=>{clearTimeout(t);m.error?no(Error(m.error.message)):ok(m.result)});
  ws.send(JSON.stringify({id,method,params,sessionId}));
 });
}
const active=()=>settings.on&&settings.target;
async function attach({targetId,type,url}){
 if(type!=='page'||!url.startsWith(STORE+'/')||pages.has(targetId))return;
 const p={};pages.set(targetId,p);
 try{
  p.session=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Page.enable',{},p.session);await send('Runtime.enable',{},p.session);await send('Runtime.addBinding',{name:'farqDeckAsk'},p.session);
  await inject(p,true);
 }catch{pages.delete(targetId)}
}
async function inject(p,now){
 // A script Steam no longer has is gone already. Only without an answer it may still be there, and is removed by the next save
 if(p.script)try{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:p.script},p.session)}catch(e){if(e.message==='no answer')throw e}
 p.script=null;
 p.script=active()?(await send('Page.addScriptToEvaluateOnNewDocument',{source:script(),runImmediately:now},p.session)).identifier:null;
}
// The library stays here in Steam's own page. The store page only hears about the games it asks for.
let host=null;
const getJson=net;
function library(){
 const wanted=!stopped&&active()&&(settings.family||settings.free);
 if(wanted)host??=createHost({getJson});else{host?.stop();host=null}
}
async function answer(ask,sessionId){
 let event='farq-rates',text='';
 if(ask==='rates')try{text=JSON.stringify(await rates())}catch{}
 else{
  let m;try{m=JSON.parse(ask)}catch{return}
  event='farq-reply';text=JSON.stringify({id:m.id,reply:await host?.answer(m.method,m.payload)??null});
 }
 send('Runtime.evaluate',{expression:`document.dispatchEvent(new CustomEvent('${event}',{detail:${JSON.stringify(text)}}))`},sessionId).catch(()=>{});
}
async function connect(){
 clearTimeout(retry);
 const again=()=>{if(!stopped){clearTimeout(retry);retry=setTimeout(connect,5000)}};
 try{
  const {webSocketDebuggerUrl}=await net('http://localhost:8080/json/version');
  if(stopped)return;
  const w=ws=new WebSocket(webSocketDebuggerUrl);
  w.onopen=()=>send('Target.setDiscoverTargets',{discover:true}).catch(()=>{});
  w.onclose=()=>{waiting.forEach(f=>f({error:{message:'closed'}}));waiting.clear();pages.clear();again()};
  w.onmessage=e=>{
   const m=JSON.parse(e.data),p=m.params;
   if(m.id){waiting.get(m.id)?.(m);waiting.delete(m.id)}
   else if(m.method==='Target.targetCreated'||m.method==='Target.targetInfoChanged')attach(p.targetInfo);
   else if(m.method==='Target.targetDestroyed')pages.delete(p.targetId);
   else if(m.method==='Target.detachedFromTarget')pages.delete(p.targetId);
   else if(m.method==='Runtime.bindingCalled'&&p.name==='farqDeckAsk')answer(p.payload,m.sessionId);
  };
 }catch{again()}
}
async function save(change){
 settings={...settings,...change};
 localStorage.setItem(KEY,JSON.stringify(settings));
 library();
 for(const p of pages.values())if(p.session)try{await inject(p,false);await send('Page.reload',{},p.session)}catch{}
}

const Settings=makeSettings({t,ar,codes:CODES,paid:PAID,regions:REGIONS,save,get:()=>settings});
const Icon=()=>jsx('svg',{viewBox:'9 8 48 48',width:'1em',height:'1em',fill:'currentColor',children:jsx('path',{d:'M14 11H44L52 19H23V53H14V11ZM27 29H48V37H34L27 29Z'})});

export default ()=>{
 connect();library();
 return {name:'Farq',titleView:jsx('div',{className:DFL.staticClasses.Title,children:'Farq'}),content:jsx(Settings,{}),icon:jsx(Icon,{}),
  onDismount(){stopped=true;library();clearTimeout(retry);ws?.close()}};
};
