// The page script cannot fetch other sites or talk to the extension itself, so this isolated script does it.
(()=>{
const store='farq-rates',hour=3600;
async function get(backup,now){
 const r=await fetch(backup?'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json':'https://open.er-api.com/v6/latest/USD',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error(r.status);
 const x=await r.json(),rates={};
 if(backup?x.usd?.usd!==1:x.result!=='success'||x.base_code!=='USD'||x.rates?.USD!==1)throw Error('bad rates');
 const stamp=backup?Date.parse(x.date+'T00:00:00Z')/1000:x.time_last_update_unix;
 if(!(stamp<=now+hour&&stamp>now-72*hour))throw Error('old rates');
 for(const [code,value] of Object.entries(backup?x.usd:x.rates))if(/^[a-z]{3}$/i.test(code)&&value>0&&value<1e9)rates[code.toUpperCase()]=value;
 return {rates,fetched:now,stamp,provider:backup?'cdn':'primary'};
}
async function rates(){
 const now=Math.floor(Date.now()/1000);
 try{const old=JSON.parse(localStorage.getItem(store));if(old.fetched<=now&&now-old.fetched<hour&&old.stamp>now-72*hour)return old}catch{}
 const fresh=await get(false,now).catch(()=>get(true,now));
 try{localStorage.setItem(store,JSON.stringify(fresh))}catch{}
 return fresh;
}
// Steam's own page rules block other sites, so this isolated script fetches and hands the text over
document.addEventListener('farq-ask',async()=>{let text='';try{text=JSON.stringify(await rates())}catch{}document.dispatchEvent(new CustomEvent('farq-rates',{detail:text}))});
document.addEventListener('farq-call',async e=>{
 let id,reply=null;
 try{
  const m=JSON.parse(e.detail);id=m.id;
  if(['FamilyMatches','EpicFree','GogFree'].includes(m.method)&&!(m.method==='FamilyMatches'&&localStorage.getItem('farq-family-off')==='1'))reply=await chrome.runtime.sendMessage({method:m.method,payload:m.payload});
 }catch{}
 document.dispatchEvent(new CustomEvent('farq-reply',{detail:JSON.stringify({id,reply})}));
});
})();
