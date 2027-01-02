(()=>{if(window.MILLENNIUM_BACKEND_IPC)window.MILLENNIUM_BACKEND_IPC.postMessage(1,{pluginName:"steam-currency-converter"})})();
;(()=>{
 if(location.hostname!=='steamloopback.host')return;
 // Called when the user presses Restart Steam after an update. Never while a game is running.
 ((window.PLUGIN_LIST||={})['steam-currency-converter']||={}).RestartSteam=()=>{
  try{
   if(window.SteamUIStore.RunningApps.length!==0)return 'busy';
   if(typeof window.SteamClient.User.StartRestart!=='function')return 'failed';
   setTimeout(()=>{if(window.SteamUIStore.RunningApps.length===0)window.SteamClient.User.StartRestart(false)},500);
   return 'ok';
  }catch{return 'failed'}
 };
})();

;(function(){
 if(location.hostname!=='steamloopback.host'||window.__farqLibrary)return;
 window.__farqLibrary=true;
 // One backend call at a time from this client, shared by the readers. One that never answers lets the next go after 20 s
 const turn=run=>{const r=(window.__farqLine||Promise.resolve()).then(()=>Promise.race([run(),new Promise((_,no)=>setTimeout(no,20000))]));window.__farqLine=r.catch(()=>{});return r};
 let busy=false,owned=[],dlcAccount=null,dlcScan=null,dlcMap=new Map();
 const cut=(s,n)=>String(s||'').slice(0,n).replace(/[\ud800-\udbff]$/,'');
 // Cut by whole characters: half an emoji is broken text for the backend
 function nameOf(id){
  try{return Array.from(String(window.friendStore?.GetFriendState(id)?.display_name||'')).slice(0,80).join('')}catch{return ''}
 }
 function collectDlc(appid){
  return new Promise(resolve=>{
   if(typeof window.SteamClient?.Apps?.RegisterForAppDetails!=='function')return resolve([]);
   let settled=false;
   const done=(list)=>{if(settled)return;settled=true;clearTimeout(t);try{reg?.unregister?.()}catch{}resolve(list)};
   const t=setTimeout(()=>done(null),1200);
   let reg;
   try{
    reg=window.SteamClient.Apps.RegisterForAppDetails(appid,details=>{
     const list=(details?.vecDLC||[]).map(d=>({id:Number(d?.unAppID),name:cut(d?.strName,64)})).filter(d=>Number.isSafeInteger(d.id)&&d.id>0);
     done(list);
    });
    if(settled)reg?.unregister?.();
   }catch{done([])}
  });
 }
 async function sendSnapshot(accountId,games,names){
  const merged=games.slice();
  const gameOwner=new Map(games.map(g=>[g[0],g[1]]));
  for(const [dlcId,[parentId,name]] of dlcMap){
   const ownerIdx=gameOwner.get(parentId);
   if(ownerIdx&&!gameOwner.has(dlcId))merged.push([dlcId,ownerIdx,0,name]);
  }
  let members=[];
  try{members=(window.App.m_CurrentUser.rgFamilyGroupMembers||[]).map(m=>Number(m.accountid)).filter(Number.isSafeInteger)}catch{}
  // The browser extension builds its reader from this file (without this flag) and must not get these names
  let kin=[];
  if(window.__farqLibrary)try{kin=(window.App.m_CurrentUser.rgFamilyGroupMembers||[]).map(m=>[Number(m.accountid),nameOf(m.accountid)])}catch{}
  const payload=JSON.stringify({account:String(accountId),games:merged,owned,kin,names,members});
  await turn(()=>Millennium.callServerMethod('steam-currency-converter','FamilySnapshot',{payload}));
 }
 // A repeat scan works on its own list and swaps it in at the end, so badges never blink. A game that did not answer keeps what it had.
 async function scanDlcs(accountId,games,names,scan,again){
  const old=dlcMap,map=new Map();
  if(!again)dlcMap=map;
  let updated=0;
  for(let i=0;i<games.length;i+=12){
   if(scan!==dlcScan)return;
   const batch=games.slice(i,i+12);
   const results=await Promise.all(batch.map(g=>collectDlc(g[0])));
   if(scan!==dlcScan)return;
   for(let j=0;j<batch.length;j++){
    const parentId=batch[j][0];
    const found=results[j]||(again?[...old].filter(([,x])=>x[0]===parentId).map(([id,x])=>({id,name:x[1]})):[]);
    for(const d of found){
     if(!map.has(d.id)){map.set(d.id,[parentId,d.name]);updated++}
    }
   }
   if(!again&&updated&&(i%96===0||i+12>=games.length)){
    try{await sendSnapshot(accountId,games,names);updated=0}catch{}
   }
   await new Promise(r=>setTimeout(r,80));
  }
  if(scan===dlcScan)dlcMap=map;
 }
 async function refresh(){
  if(busy)return;
  busy=true;
  try{
   const store=window.appStore;
   const account=store?.m_cm?.m_steamid;
   if(!store?.m_bIsInitialized||!account?.GetAccountID())return;
   const acctId=account.GetAccountID();
   const owners=[],games=[],mine=[];
   for(const game of store.allApps){
    if(!game.BIsBorrowed?.()&&!game.site_license_site_name)mine.push([Number(game.appid),cut(game.display_name,120)]);
    if(game.app_type!==1||!game.BIsBorrowed?.()||game.site_license_site_name||game.owner_account_id===acctId)continue;
    const id=Number(game.appid);
    if(!Number.isSafeInteger(id)||id<1)continue;
    const owner=game.owner_account_id;
    let index=owners.indexOf(owner);
    if(index<0)index=owners.push(owner)-1;
    games.push([id,index+1,Number(game.number_of_copies)||0,cut(game.display_name,120)]);
   }
   const names=owners.map(nameOf);
   const key=acctId+':'+games.map(g=>g[0]).sort((a,b)=>a-b).join(',');
   if(acctId!==dlcAccount){
    dlcAccount=acctId;dlcScan=null;dlcMap=new Map();
   }
   // Invalidate pending callbacks before awaiting the first snapshot.
   if(key!==dlcScan?.key)dlcScan=null;
   owned=mine;
   await sendSnapshot(acctId,games,names);
   // Every 30 minutes too: a game's DLC can change while the games stay the same
   const again=!!dlcScan&&Date.now()-dlcScan.at>1800000;
   if(!dlcScan||again){
    dlcScan={key,at:Date.now()};
    scanDlcs(acctId,games,names,dlcScan,again).catch(()=>{});
   }
  }catch{}finally{busy=false}
 }
 setTimeout(refresh,1500);setTimeout(refresh,6500);setInterval(refresh,30000);
})();

// Who in the family has a copy of each game, and which DLC comes with it. Read from this Steam client only, kept in memory by the backend.
;(function(){
 if(location.hostname!=='steamloopback.host'||window.__farqLenders)return;
 window.__farqLenders=true;
 // One backend call at a time from this client, shared by the readers. One that never answers lets the next go after 20 s
 const turn=run=>{const r=(window.__farqLine||Promise.resolve()).then(()=>Promise.race([run(),new Promise((_,no)=>setTimeout(no,20000))]));window.__farqLine=r.catch(()=>{});return r};
 // The switch is on the store page. The backend passes it on, and it is remembered here for the next start
 try{window.__farqFreeOff=localStorage.getItem('farq-helpers-off')==='1'}catch{}
 const ask=async(method,data)=>{const r=await turn(()=>Millennium.callServerMethod('steam-currency-converter',method,{payload:JSON.stringify(data)}));return typeof r==='string'?JSON.parse(r):r};
 const cut=(s,n)=>Array.from(String(s||'')).slice(0,n).join('');
 const short=id=>{try{return Number(BigInt(id)-76561197960265728n)}catch{return 0}};
 let busy=false,key='',at=0,rows=null,tries=0;
 async function read(game,me,people){
  const id=Number(game.appid),mine=!game.BIsBorrowed?.(),has=new Map();
  let list;
  try{list=await Promise.race([window.SteamClient.FamilySharing.GetAvailableLenders(id),new Promise(r=>setTimeout(r,1500))])}catch{}
  for(const x of Array.isArray(list)?list:[]){
   const who=people.indexOf(short(x?.steamid));
   if(who>=0)has.set(who,(x.vecDLC||[]).map(d=>Number(d?.unAppID)).filter(d=>Number.isSafeInteger(d)&&d>0));
  }
  // No answer, or a game that cannot be lent: the library still knows one owner
  const sure=mine?0:people.indexOf(game.owner_account_id);
  if(sure>=0&&!has.has(sure))has.set(sure,[]);
  // The last 1: other members may have it too, and its DLC is not known
  return has.size?[id,[...has.keys()],[...has.values()],mine?-1:sure,Number(game.minutes_playtime_forever)||0,cut(game.display_name,80),...!mine&&!Array.isArray(list)?[1]:[]]:null;
 }
 async function tick(){
  if(busy)return;
  busy=true;
  try{
   const store=window.appStore,me=store?.m_bIsInitialized&&store.m_cm?.m_steamid?.GetAccountID();
   if(!me)return;
   const state=await ask('FamilyTools',{account:String(me)});
   if(typeof state?.off==='boolean'){window.__farqFreeOff=state.off;try{localStorage.setItem('farq-helpers-off',state.off?'1':'0')}catch{}}
   if(window.__farqFreeOff){rows=null;key='';return}
   const kin=(window.App?.m_CurrentUser?.rgFamilyGroupMembers||[]).map(m=>Number(m.accountid)).filter(id=>id>0&&id!==me).sort((a,b)=>a-b);
   if(!kin.length){rows=null;key='';return}
   const people=[me,...kin],games=store.allApps.filter(g=>g.app_type===1&&!g.site_license_site_name&&Number.isSafeInteger(Number(g.appid))&&g.appid>0);
   const now=people.join()+':'+games.map(g=>g.appid+(g.BIsBorrowed?.()?'-'+g.owner_account_id:'')).sort().join();
   if(now!==key||Date.now()-at>1800000){
    const out=[];
    for(let i=0;i<games.length;i+=24){
     out.push(...await Promise.all(games.slice(i,i+24).map(g=>read(g,me,people))));
     await new Promise(r=>setTimeout(r,50));
    }
    rows=out.filter(Boolean);key=now;at=Date.now();tries=0;
   }else{
    // Playtime grows, and a game that did not answer is asked again
    const byId=new Map(games.map(g=>[Number(g.appid),g])),late=tries++<5?rows.filter(r=>r[6]===1).slice(0,24):[];
    const fresh=new Map((await Promise.all(late.map(r=>read(byId.get(r[0]),me,people)))).filter(r=>r&&!r[6]).map(r=>[r[0],r]));
    let changed=fresh.size>0;
    rows=rows.map(r=>{
     const x=fresh.get(r[0])||r,min=Number(byId.get(r[0])?.minutes_playtime_forever)||0;
     if(x[4]===min)return x;
     changed=true;return x.with(4,min);
    });
    if(state?.have&&!changed)return;
   }
   let name='';try{name=cut(window.friendStore?.GetFriendState(me)?.display_name,80)}catch{}
   const data={account:String(me),name,people,games:rows};
   // shortcut: over 2 MB the DLC lists stay out. Send in parts if such a library turns up
   if(new Blob([JSON.stringify(data)]).size>2000000)data.games=rows.map(r=>[r[0],r[1],[],r[3],r[4],r[5],r[6]||(r[2].some(d=>d.length)?2:0)]);
   await ask('CopiesSnapshot',data);
  }catch{}finally{busy=false}
 }
 setTimeout(tick,4000);setInterval(tick,30000);
})();

;(function(){try{
 if(location.hostname!=='steamloopback.host'||window.__farqFreeLoaded)return;
 window.__farqFreeLoaded=true;
 const times=window.__farqFreeTimes||{}, games=new Map();
 let doc,who='',page=0,button,boxes,observer,lastPath;
 const route=()=>window.MainWindowBrowserManager?.m_lastLocation?.pathname||'';
 function tr(ar,en,es,zh){
  const lang=String(doc?.documentElement.lang||window.LocalizationManager?.m_strLanguage||window.LocalizationManager?.GetLanguage?.()||'').toLowerCase();
  return /^(ar$|ar-|arabic)/.test(lang)?ar:/^(es$|es-|spanish|latam)/.test(lang)?es:/^(schinese|zh$|zh[-_](cn|hans|sg))/.test(lang)?zh:en;
 }
 const style='background:#1c242d;color:white;border:1px solid #5B8BB4;border-radius:6px;padding:9px 14px;font:14px sans-serif;';
 const fixed='position:fixed;right:22px;z-index:2147483646;';
 function removeButton(){button?.remove();button=null}
 function draw(){
  const g=games.get(page);
  if(!doc?.body||!g?.busy)return removeButton();
  if(!button?.isConnected){
   button=doc.createElement('button');button.id='farq-free-copy';
   button.style.cssText=style+fixed+'bottom:58px;cursor:pointer;';
   button.onclick=()=>{try{
    const old=games.get(page);sync();
    if(!old?.busy||games.get(page)!==old)return;
    old.until=old.until?0:Date.now()+(times.life||43200000);
    draw();
   }catch{}};
   doc.body.append(button);
  }
  const label=g.until?tr('بننبهك',"We'll tell you",'Te avisaremos','已开启提醒'):tr('نبهني إذا فضت',"Tell me when it's free",'Avísame cuando esté disponible','空闲时提醒我');
  if(button.textContent!==label)button.textContent=label;
  button.dir=tr('rtl','ltr','ltr','ltr');
  button.setAttribute('aria-pressed',String(!!g.until));
 }
 function notify(g){
  const name=g.name||String(g.id),owner=who;
  const title=name+tr(' فاضية الحين',' is free now',' ya está disponible',' 现在空闲了');
  const body=tr('نسخة عائلتك جاهزة للعب',"Your family's copy is ready to play",'La copia de tu familia ya está lista para jugar','家庭副本已可游玩');
  let shown=false;
  function fallback(){try{
   sync();if(shown||!owner||owner!==who||!doc?.body)return;
   shown=true;
   if(!boxes?.isConnected){
    boxes=doc.createElement('div');boxes.id='farq-free-notices';
    boxes.style.cssText=fixed+'bottom:108px;max-width:340px;max-height:65vh;overflow:auto;';
    doc.body.append(boxes);
   }
   const box=doc.createElement('div'),close=doc.createElement('button');
   box.style.cssText=style+'white-space:pre-line;overflow-wrap:anywhere;margin-top:5px;';
   box.dir=tr('rtl','ltr','ltr','ltr');box.textContent=title+'\n'+body;
   close.textContent='×';close.style.cssText='float:inline-end;background:none;color:white;border:0;cursor:pointer;font-size:18px';
   close.setAttribute('aria-label',tr('إغلاق','Close','Cerrar','关闭'));
   close.onclick=()=>box.remove();box.prepend(close);boxes.append(box);
  }catch{}}
  try{
   const check=result=>{if(result===false)fallback()};
   const result=SteamClient.ClientNotifications.DisplayClientNotification(3,JSON.stringify({title,body,icon:'',tag:'farq-free-'+g.id}),check);
   Promise.resolve(result).then(check,fallback);
  }catch{fallback()}
 }
 function detach(g){
  clearTimeout(g.timer);g.token=null;
  try{g.reg?.unregister()}catch{}g.reg=null;
 }
 function drop(g){games.delete(g.id);detach(g)}
 function listen(g){
  const token=g.token={};
  try{
   const reg=SteamClient.Apps.RegisterForAppDetails(g.id,d=>{try{
    if(g.token!==token)return;
    sync();if(g.token!==token)return;
    clearTimeout(g.timer);
    const lock=d?.strLockedBySteamID;
    const valid=typeof lock==='string'&&/^\d*$/.test(lock)&&d.bIsSubscribedTo!==false;
    // Nobody playing is not '0' but a full id with account number 0
    g.busy=valid&&(BigInt(lock||0)&0xffffffffn)!==0n&&lock!==String(window.App.m_CurrentUser.strSteamID);
    g.name=d?.strName||window.appStore?.GetAppOverviewByAppID?.(g.id)?.display_name||g.name;
    if(!valid||g.busy||!g.until)g.free=false;
    else if(g.free){
     g.until=0;g.free=false;
     if(page!==g.id)drop(g);
     notify(g);
    }else{
     // Request a fresh report once if Steam sends only the transition.
     g.free=true;g.timer=setTimeout(()=>{try{
      sync();if(g.token!==token||!g.until)return;
      detach(g);listen(g);
     }catch{}},times.confirm||10000);
    }
    draw();
   }catch{}});
   if(g.token===token)g.reg=reg;else reg?.unregister();
  }catch{drop(g)}
 }
 function sync(){try{
  const u=window.App?.m_CurrentUser,m=u?.rgFamilyGroupMembers;
  const key=window.__farqFreeOff!==true&&u?.strSteamID&&u.strSteamID!=='0'&&u.strFamilyGroupID!=='0'&&m?.length?
   JSON.stringify([String(u.strSteamID),String(u.family_groupid||u.strFamilyGroupID||''),m.map(x=>String(x.accountid??x.steamid??x)).sort()]):'';
  const next=window.g_PopupManager?.GetExistingPopup?.('SP Desktop_uid0')?.m_popup?.document;
  if(key!==who||next!==doc){
   removeButton();boxes?.remove();boxes=null;
   if(key!==who){who=key;for(const g of games.values())drop(g)}
   doc=next;observer?.disconnect();
   if(doc){observer=new MutationObserver(()=>{try{if(route()!==lastPath||button&&!button.isConnected)sync()}catch{}});observer.observe(doc,{childList:true,subtree:true})}
  }
  const path=lastPath=route();
  page=who&&doc?.body&&!window.App?.IsGamepadUIActive?.()&&window.App?.m_eUIMode!==4?
   Number(/^\/library\/app\/([1-9]\d*)\/?$/.exec(path)?.[1]||0):0;
  for(const g of games.values()){
   if(g.until<=Date.now()){g.until=0;g.free=false;clearTimeout(g.timer);if(g.id!==page)drop(g)}
  }
  if(page&&!games.has(page)){
   const g={id:page,until:0};games.set(page,g);listen(g);
  }
  draw();
 }catch{removeButton()}}
 sync();setInterval(sync,times.poll||20000);
}catch{}})();

;(function(){
 if(location.hostname!=='steamloopback.host'||window.__farqCards)return;
 window.__farqCards=true;
 // An inventory that is not public can only be read by a Steam Community page. When a cart waits for the cards, a light one is opened out of sight. Farq's own script in it reads them, and the page is closed again.
 const opened={};let next=0,view=null;
 async function look(){
  const now=Date.now();
  const url=window.MainWindowBrowserManager?.m_URL||'';
  // Elsewhere in the store a game may just have been added
  if(!/^https:\/\/store\.steampowered\.com\//.test(url))return
  if(view||now<next||typeof window.SteamClient?.BrowserView?.Create!=='function')return;
  next=now+3500;
  let r=await Millennium.callServerMethod('steam-currency-converter','ProfileLook',{payload:'{}'});
  r=typeof r==='string'?JSON.parse(r.trim().startsWith('{')?r:atob(r)):r;
  // A page that left nothing gets one more try after a minute, then ten minutes of rest
  const was=opened[r?.cards];
  if(view||!r?.cards||!r.now||was&&now-was.at<(was.again?600000:60000))return;
  // Steam opens such a page only as a part of one of its own windows
  const popup=n=>window.g_PopupManager?.GetExistingPopup?.(n)?.m_popup?.SteamClient?.Browser?.GetBrowserID?.(),parent=popup('SP Desktop_uid0')||popup('SP BPM_uid0');
  if(!parent)return;
  opened[r.cards]={at:now,again:!!was&&now-was.at<600000};
  const v=view=SteamClient.BrowserView.Create({parentPopupBrowserID:parent,strInitialURL:'https://steamcommunity.com/discussions/',strName:'farq-cards',bOnlyAllowTrustedPopups:true,bPreventCloseFromJavascript:true,bSuppressLoadErrorPage:true});
  setTimeout(()=>{view=null;SteamClient.BrowserView.Destroy(v)},25000);
  v.SetVisible(false);
 }
 setInterval(()=>look().catch(()=>{}),2000);
})();
