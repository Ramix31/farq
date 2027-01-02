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

export function createHost({getJson,client=window,now=()=>Math.floor(Date.now()/1000)}){
 let stopped=false,snapshot=null,steam={},scan=null;
 const pending=new Set();
 function cancelScan(){
  scan=null;
  for(const cancel of pending)cancel();
 }
 function collectDlc(id){
  return new Promise(resolve=>{
   const apps=client.SteamClient?.Apps;
   if(!apps?.RegisterForAppDetails)return resolve([]);
   let reg;
   const unregister=()=>{try{reg?.unregister?.()}catch{}};
   function done(list){
    if(!pending.delete(cancel))return;
    clearTimeout(timer);unregister();resolve(list);
   }
   const cancel=()=>done([]),timer=setTimeout(cancel,1200);
   pending.add(cancel);
   try{
    reg=apps.RegisterForAppDetails(id,details=>{
     if(!pending.has(cancel))return;
     try{
      done((details?.vecDLC||[]).map(d=>[Number(d?.unAppID),String(d?.strName||'').slice(0,64)]));
     }catch{cancel()}
    });
    // Steam may call back before returning the registration.
    if(!pending.has(cancel))unregister();
   }catch{cancel()}
  });
 }
 function publish(){
  const {account,games,owned,dlcs}=scan,shared=Object.fromEntries(games);
  for(const [id,[parent,game]] of dlcs){
   if(!games.has(id))shared[id]={name:games.get(parent).name,copies:0,game};
  }
  snapshot={account,shared,owned};
  steam={};
 }
 async function scanDlcs(current,ids){
  for(let i=0;i<ids.length&&scan===current;i+=12){
   const batch=ids.slice(i,i+12);
   const results=await Promise.all(batch.map(collectDlc));
   if(scan!==current)return;
   for(let j=0;j<results.length;j++){
    const list=results[j];
    for(const [id,name] of list){
     if(Number.isSafeInteger(id)&&id>0&&!current.dlcs.has(id))current.dlcs.set(id,[batch[j],name]);
    }
   }
   if(i%96===0||i+12>=ids.length)publish();
   if(i+12<ids.length)await new Promise(resolve=>{
    const resume=()=>{clearTimeout(timer);pending.delete(resume);resolve()};
    const timer=setTimeout(resume,80);
    pending.add(resume);
   });
  }
 }
 const valid=a=>typeof a==='string'&&/^\d{1,10}$/.test(a);
 function refresh(){
  if(stopped)return;
  try{
   const store=client.appStore,acct=store?.m_cm?.m_steamid?.GetAccountID?.(),account=String(acct);
   if(!store?.m_bIsInitialized||!acct||!valid(account))throw Error();
   const games=new Map(),owned=[],names=new Map();
   for(const app of store.allApps){
    const id=Number(app.appid),owner=app.owner_account_id;
    if(!Number.isSafeInteger(id)||id<1||app.site_license_site_name)continue;
    const game=String(app.display_name||'').slice(0,120);
    if(!app.BIsBorrowed?.()){owned.push([id,game]);continue}
    if(app.app_type!==1||String(owner)===account)continue;
    if(!names.has(owner)){
     let name='';
     try{name=String(client.friendStore?.GetFriendState(owner)?.display_name||'').slice(0,80)}catch{}
     names.set(owner,name);
    }
    games.set(id,{name:names.get(owner),copies:Number(app.number_of_copies)||0,game});
   }
   const ids=[...games.keys()],key=account+':'+ids.slice().sort((a,b)=>a-b).join(',');
   if(scan?.key!==key){
    cancelScan();
    scan={key,account,games,owned,dlcs:new Map()};
    publish();
    scanDlcs(scan,ids).catch(()=>{});
   }else{
    Object.assign(scan,{games,owned});publish();
   }
  }catch{cancelScan();snapshot=null;steam={}}
 }
 async function get(url){
  if(stopped)throw Error();
  const result=await getJson(url);
  if(stopped)throw Error();
  return result;
 }
 function FamilyMatches(data){
  const lib=snapshot;
  if(!lib||data.account!==lib.account)return {ready:false};
  const matches={};
  for(const id of data.ids.slice(0,500))if(typeof id==='string'&&Object.hasOwn(lib.shared,id))matches[id]={...lib.shared[id]};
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
  if(now()>=(lists[key]?.next??0))await (reading[key]??=(async()=>{
   try{
    const list=await read(cc);
    if(!stopped)lists[key]={next:now()+3600,list};
   }catch{
    if(!stopped)lists[key]={next:now()+600,list:lists[key]?.list};
   }finally{delete reading[key]}
  })());
  const list=lists[key]?.list;
  return list&&new Map([...list].filter(([,v])=>v.stop>now()));
 }
 async function free(name,read,data){
  const found=await given(name,read,/^[A-Z]{2}$/.test(data.country)?data.country:'US');
  if(stopped)return {ready:false};
  let lib=snapshot;
  if(lib?.account!==data.account)lib=null;
  // Inside Steam nothing is certain until the library list is here, so nothing is marked
  if(!lib)return {ready:false,wait:true};
  if(!found)return {ready:false};
  const have=onSteam(lib),matches={};
  for(const [id,title] of data.games.slice(0,500)){
   if(typeof id!=='string'||!/^\d+$/.test(id)||typeof title!=='string')continue;
   const name=words(title),hit=found.get('#'+id)||found.get(name);
   if(hit&&!have.has('#'+id)&&!have.has(name))matches[id]={...hit};
  }
  return {ready:true,matches};
 }

 async function answer(method,payloadText){
  try{
   if(stopped||typeof payloadText!=='string'||payloadText.length>2097152)return {ready:false};
   const data=JSON.parse(payloadText);
   if(!valid(data?.account))return {ready:false};
   if(method==='FamilyMatches'&&Array.isArray(data.ids))return FamilyMatches(data);
   if((method==='EpicFree'||method==='GogFree')&&Array.isArray(data.games)){
    if(data.games.slice(0,500).some(g=>!Array.isArray(g)))return {ready:false};
    return await (method==='EpicFree'?free('epic',epicFree,data):free('gog',gogFree,data));
   }
  }catch{}
  return {ready:false};
 }
 refresh();
 const first=setTimeout(refresh,4000),second=setTimeout(refresh,9000),interval=setInterval(refresh,30000);
 function stop(){
  stopped=true;
  clearTimeout(first);clearTimeout(second);clearInterval(interval);
  cancelScan();snapshot=null;steam={};
 }
 return {answer,stop};
}
