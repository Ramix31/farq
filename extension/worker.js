// Answers the store pages: which games the Steam Family shares, and which ones Epic or GOG give away right now.
// The library list comes from the Steam client itself, stays in memory (storage.session) and is never sent anywhere.
const now=()=>Math.floor(Date.now()/1000);
// Suffixes that still mean "you have the base game". Remasters and remakes are different games and stay.
const EDITIONS=['digital deluxe edition','deluxe edition','standard edition','gold edition','ultimate edition','complete edition','premium edition','game of the year edition','goty edition','goty','20 year celebration'];
const words=s=>s.replace(/[\u2122\u00ae\u00a9\u2019']/g,'').replace(/&/g,' and ').toLowerCase().replace(/[\x00-\x2f\x3a-\x60\x7b-\x7f]+/g,' ').trim();
const long=t=>t.length>2||/[^\x00-\x7f]/.test(t);
function add(map,title,value=true){
 if(typeof title!=='string')return;
 const t=words(title);
 if(long(t))map.set(t,value);
 const e=EDITIONS.find(e=>t.length>e.length+3&&t.endsWith(' '+e));
 if(e)map.set(t.slice(0,-e.length-1),value);
}

let snapshot,steam={};
async function library(){
 if(snapshot===undefined){
  const saved=(await chrome.storage.session.get('library')).library||null;
  // A newer list may have arrived meanwhile
  if(snapshot===undefined)snapshot=saved;
 }
 return snapshot;
}
async function FamilySnapshot(data){
 if(typeof data.account!=='string'||!/^\d{1,10}$/.test(data.account))throw Error();
 const shared={};
 for(const [id,owner,copies,game] of data.games){
  if(!Number.isSafeInteger(id)||id<1||typeof copies!=='number')continue;
  const name=data.names[owner-1];
  shared[id]={name:typeof name==='string'?name.slice(0,80):'',copies,game:typeof game==='string'?game.slice(0,120):''};
 }
 snapshot={account:data.account,shared,owned:Array.isArray(data.owned)?data.owned:[]};
 await chrome.storage.session.set({library:snapshot});
 return 'ok';
}
async function FamilyMatches(data){
 const lib=await library();
 if(!lib||data.account!==lib.account)return {ready:false};
 const matches={};
 for(const id of data.ids.slice(0,500))if(typeof id==='string'&&Object.hasOwn(lib.shared,id))matches[id]=lib.shared[id];
 return {ready:true,matches};
}
// Everything this account can already play on Steam, by id and by name: its own games and the family's
function onSteam(lib){
 if(steam.lib===lib)return steam.set;
 const set=new Map();
 for(const [id,name] of lib.owned){set.set('#'+id,true);add(set,name)}
 for(const id in lib.shared){set.set('#'+id,true);add(set,lib.shared[id].game)}
 steam={lib,set};
 return set;
}

async function get(url){
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(5000)});
 const text=r.ok?await r.text():'';
 if(!text||text.length>4194304)throw Error();
 return JSON.parse(text);
}
// "2026-12-28T16:00:59.000+02:00" or "...Z". Without a zone the moment is not certain.
function when(s){
 const t=/T.*(?:Z|[+-]\d\d:?\d\d)$/.test(s)?Date.parse(s.replace(/([+-]\d\d)(\d\d)$/,'$1:$2')):NaN;
 if(!Number.isFinite(t))throw Error();
 return Math.floor(t/1000);
}
const slug=s=>typeof s==='string'&&/^[\w-]+$/.test(s)?s:'';
async function epicFree(cc){
 const map=new Map();
 for(const x of (await get('https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country='+cc+'&allowCountries='+cc)).data.Catalog.searchStore.elements)try{
  if(x.categories.some(c=>c.path==='addons')||['ADD_ON','DLC'].includes(x.offerType)||x.price.totalPrice.discountPrice!==0)continue;
  for(const o of x.promotions.promotionalOffers.flatMap(g=>g.promotionalOffers)){
   const stop=when(o.endDate);
   if(o.discountSetting.discountPercentage!==0||when(o.startDate)>now()||stop<=now())continue;
   const page=slug(x.productSlug)||slug(x.offerMappings?.[0]?.pageSlug)||slug(x.catalogNs?.mappings?.[0]?.pageSlug);
   add(map,x.title,{stop,url:'https://store.epicgames.com/'+(page?'p/'+page:'free-games')});
  }
 }catch{}
 return map;
}
async function gogFree(cc){
 const home='https://sections.gog.com/v1/pages/2f',query='?countryCode='+cc+'&currencyCode=USD&locale=en-US',map=new Map();
 for(const s of (await get(home+query)).sections){
  if(s.sectionType!=='GIVEAWAY_SECTION'||!slug(s.sectionId))continue;
  const g=(await get(home+'/sections/'+s.sectionId+query)).properties,p=g?.product;
  if(!p||typeof g.endDate!=='string')continue;
  const stop=when(g.endDate),page=slug(p.slug),value={stop,url:'https://www.gog.com/'+(page?'en/game/'+page:'en')};
  if(stop<=now()||!/^\d+$/.test(p.id))continue;
  // GOG knows the Steam number of most games. The name is only used when it does not.
  let known=false;
  try{
   for(const r of (await get('https://gamesdb.gog.com/platforms/gog/external_releases/'+p.id)).game.releases)if(r.platform_id==='steam'&&/^\d+$/.test(r.external_id)){map.set('#'+r.external_id,value);known=true}
  }catch{}
  if(!known)add(map,p.title,value);
 }
 return map;
}
// Asked again after an hour, or ten minutes after a failure
const lists={},reading={};
async function given(name,read,cc){
 const key=name+cc;
 lists[key]??=(await chrome.storage.session.get(key))[key]||{next:0,list:null};
 if(now()>=lists[key].next)await (reading[key]??=(async()=>{
  try{lists[key]={next:now()+3600,list:[...await read(cc)]}}catch{lists[key]={next:now()+600,list:lists[key].list}}
  delete reading[key];await chrome.storage.session.set({[key]:lists[key]});
 })());
 const {list}=lists[key];
 return list&&new Map(list.filter(([,v])=>v.stop>now()));
}
async function free(name,read,data){
 const found=await given(name,read,/^[A-Z]{2}$/.test(data.country)?data.country:'US');
 let lib=await library();
 if(lib?.account!==data.account)lib=null;
 // Inside Steam nothing is certain until the library list is here, so nothing is marked
 if(data.steam&&!lib)return {ready:false,wait:true};
 if(!found)return {ready:false};
 const have=lib?onSteam(lib):new Map(),matches={};
 for(const [id,title] of data.games.slice(0,500)){
  if(typeof id!=='string'||!/^\d+$/.test(id)||typeof title!=='string')continue;
  const name=words(title),hit=found.get('#'+id)||found.get(name);
  if(hit&&!have.has('#'+id)&&!have.has(name))matches[id]=hit;
 }
 return {ready:true,matches};
}

const client={FamilySnapshot},store={FamilyMatches,EpicFree:d=>free('epic',epicFree,d),GogFree:d=>free('gog',gogFree,d)};
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 (async()=>{
  const from=new URL(sender.url).origin,list=from==='https://steamloopback.host'?client:from==='https://store.steampowered.com'?store:{};
  if(!Object.hasOwn(list,m.method)||typeof m.payload!=='string'||m.payload.length>2097152)throw Error();
  return list[m.method](JSON.parse(m.payload));
 })().then(reply,()=>reply({ready:false}));
 return true;
});
