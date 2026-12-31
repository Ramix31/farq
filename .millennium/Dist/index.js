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
  await Millennium.callServerMethod('steam-currency-converter','FamilySnapshot',{payload});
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
