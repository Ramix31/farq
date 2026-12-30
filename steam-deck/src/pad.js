// Steam's newer store pages only let the controller reach their own React buttons. When the focus jumps over one of
// Farq's boxes, this stops on the box's buttons first. The older pages already find them, and are left alone.
export function pad(){
 if(window.GPNavFocusChild)return;
 const OK=1,CANCEL=2,UP=9,DOWN=10,LEFT=11,RIGHT=12;
 let last=null,cur=null,from=0,ring=null;
 const boxes=()=>[...document.querySelectorAll('[id^="scc-"],[id^="farq-"]')].filter(e=>!e.matches('#scc-panel,#scc-options')&&!e.parentElement.closest('[id^="scc-"],[id^="farq-"]'));
 const stops=box=>[...box.querySelectorAll('button,input,select,a[href]')].filter(e=>e.getClientRects().length&&!e.disabled);
 const after=(a,b)=>!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);
 function show(e){
  cur=e;e.focus({preventScroll:true});e.scrollIntoView({block:'center'});
  if(!ring){ring=document.createElement('div');ring.style.cssText='position:fixed;z-index:9999;pointer-events:none;border:2px solid #fff;border-radius:4px';document.body.append(ring)}
  place();
 }
 // Steam still thinks its own button has the focus and may mark it again, so the look is taken away while we are here
 function place(){if(!cur)return;if(!cur.isConnected)return leave();const r=cur.getBoundingClientRect();last.classList.remove('gpfocus');Object.assign(ring.style,{left:r.x-5+'px',top:r.y-5+'px',width:r.width+6+'px',height:r.height+6+'px'});requestAnimationFrame(place)}
 function leave(){cur=null;ring?.remove();ring=null;if(last?.isConnected){last.classList.add('gpfocus');last.focus({preventScroll:true})}}
 document.addEventListener('vgp_onfocus',e=>{
  if(cur)return;
  const old=last;last=e.target;
  if(!old?.isConnected||old===last||from===-1){from=0;return}
  const down=after(old,last);
  const box=boxes().filter(b=>stops(b).length&&(down?after(old,b)&&after(b,last):after(last,b)&&after(b,old))).at(down?0:-1);
  if(!box)return;
  from=down?DOWN:UP;const s=stops(box);show(down?s[0]:s.at(-1));
 },true);
 const step=b=>{
  const box=boxes().find(x=>x.contains(cur)),s=box?stops(box):[],i=s.indexOf(cur);
  if(b===OK){if(cur.matches('input:not([type=checkbox])')){cur.focus();window.SteamClient?.Input?.ShowVirtualKeyboard?.()}else cur.click();return true}
  const next=b===UP||b===LEFT?s[i-1]:b===DOWN||b===RIGHT?s[i+1]:null;
  if(next){show(next);return true}
  if(b===LEFT||b===RIGHT)return true;
  // Steam's own focus already sits on the far side. Going back is one more step for Steam.
  const back=b!==CANCEL&&b!==from;leave();if(back)from=-1;
  return !back;
 };
 let held=false;
 document.addEventListener('vgp_onbuttondown',e=>{
  if(!cur)return;
  const b=e.detail?.button;
  if(![OK,CANCEL,UP,DOWN,LEFT,RIGHT].includes(b))return;
  held=step(b);
  if(held){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 for(const n of ['vgp_ondirection','vgp_onok','vgp_oncancel'])document.addEventListener(n,e=>{if(cur||held){e.preventDefault();e.stopImmediatePropagation()}},true);
 document.addEventListener('vgp_onbuttonup',()=>held=false,true);
}
