(()=>{
"use strict";
if(location.origin!=="https://store.steampowered.com" || window.top!==window.self || window.__steamCurrencyConverter)return;
window.__steamCurrencyConverter=true;
let backendLine=Promise.resolve();
function inTurn(run){
 // The 20 s start when the call does, not while it waits in line
 let t,late;const limit=new Promise((_,no)=>{late=()=>no(Error('no answer'))});
 const r=backendLine.then(()=>{t=setTimeout(late,20000);return run()});
 // The caller gets a failure too, or its feature would wait for good
 const done=Promise.race([r,limit]).finally(()=>clearTimeout(t));
 backendLine=done.catch(()=>{});
 return done;
}
const askBackend=(method,args)=>inTurn(()=>Millennium.callServerMethod('steam-currency-converter',method,args));
const detach=e=>{if(e?.parentNode)e.parentNode.removeChild(e)};
const key="scc-enabled",attr="data-scc";
const allowed=()=>/^\/(?:$|(?:app|sub|bundle|cart|search|wishlist|category|genre|specials|sale|curator|publisher|developer|explore|charts|franchise|tags|dlc|news|recommended|games|free|popular|dlcforyou|greatondeck|hardware|personalcalendar|recommender|communityrecommendations|vr|demos|macos|linux|software|soundtracks|controller|remoteplay_hub|pccafe|adultonly|steamawards|curators|upcoming|bundlelist|itemstore|steamdeck|steammachine|steamframe|account(?=\/?$)|account\/(?:history|subscriptions)|steamaccount\/addfunds|digitalgiftcards)(?:\/|$))/i.test(location.pathname);
let fx=null,enabled=true,active=false,busy=false,failed=false,next=0,serial=0,timer,errors=0;
try{enabled=localStorage.getItem(key)!=="off"}catch{}
const style=document.createElement('style');
style.textContent='#scc-options{position:fixed;bottom:14px;right:14px;z-index:500;background:#11364a;color:#a4ffdd;border:1px solid #397d80;border-radius:6px;padding:6px 10px;cursor:pointer;font:600 12px Arial}';
// Extendium adds a pretend Steam header whose wallet always says 10,00 EUR. Its placeholder profile gives it away.
const walletBox='#header_wallet_balance:not(#global_header:has(a[href*="/id/76561198000000000/"]) *)';
// Everything that depends on Steam's markup. Start here when a page changes.
const sel={
 currency:'meta[itemprop="priceCurrency"],meta[property="product:price:currency"]',
 currencyLoose:'meta[property="og:price:currency"],[data-price-currency],[data-currency-code], [itemprop="priceCurrency"][content]',
 prices:'[data-price-final],.game_area_purchase_game .price,.store_price,.discount_final_price,.game_purchase_price,.game_area_dlc_price,.search_price,'+walletBox,
 skip:'script,style,textarea,input,select,option,form[method="post" i] input,del,s,strike,.discount_original_price,.original_price,.discount_pct,.discount_aria_label,[contenteditable],[hidden],[aria-hidden="true"].original_price',
 purchase:'.game_area_purchase_game',
 purchaseBox:'#game_area_purchase .game_area_purchase_game_wrapper,#game_area_purchase .game_area_purchase_game',
 gameImage:'img.game_header_image_full',
 cartItem:'a[href*="/app/"],a[href*="/sub/"],a[href*="/bundle/"],img',
 wishTitle:'section h2'
};
const button=document.createElement('button');
button.type='button';button.id='scc-options';
const marked=new Set(),pending=new Set();
// A request Steam never answers must not hold a feature for good
const fetch=(url,more)=>window.fetch(url,{signal:AbortSignal.timeout(20000),...more});
const faults={};let cartLost=0;
const valid=()=>fx && fx.fetched*1000<=Date.now()+60000 && Date.now()<fx.expires;

const steamIds='USD GBP EUR CHF RUB PLN BRL JPY NOK IDR MYR PHP SGD THB VND KRW TRY UAH MXN CAD AUD NZD CNY INR CLP PEN COP ZAR HKD TWD SAR AED SEK ARS ILS BYN KZT KWD QAR CRC UYU BGN HRK CZK DKK HUF RON'.split(' ');
// Steam does not charge in these, so they are display currencies only.
const displayOnly='OMR BHD JOD IQD EGP MAD DZD TND LYD LBP YER'.split(' ');
const codes=[...steamIds.filter(c=>!['ILS','HRK','BGN'].includes(c)),...displayOnly];
const replaced={HRK:'EUR',BGN:'EUR'};
const aliases=['US$|$','£','€','Fr.|SFr.','₽|руб.|руб','zł','R$','¥|円','kr','Rp|Rp.','RM','₱|P','S$','฿','₫|đ','₩','₺|TL','₴|грн.|грн','Mex$|MX$|$','CDN$|C$|CA$|$','A$|AU$|$','NZ$|$','¥|元|CN¥','₹|Rs.','CLP$|$','S/.|S/','COL$|COP$|$','R','HK$','NT$','SR|ر.س|ر.س.|﷼|⃁','د.إ|د.إ.','kr','ARS$|$','Br','₸|тг|тг.','KD|د.ك','QR|ر.ق','₡','$U|U$|$','Kč','kr','Ft','lei','RO|ر.ع','BD|د.ب','JD|د.أ','ID|د.ع','E£|ج.م','DH|د.م','DA|د.ج','DT|د.ت','LD|د.ل','LL|ل.ل','YR|ر.ي'];
// Plain text needs none of the slow steps
const normalize=t=>/^[\x00-\x7f]*$/.test(t)?t.replace(/\s+/g,' ').trim():t.normalize("NFKC").replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/٫/g,'.').replace(/٬/g,',').replace(/\s+/g,' ').trim();
const token=t=>normalize(t).replace(/ /g,'').toUpperCase();
const marks=new Map();
codes.forEach((c,i)=>displayOnly.includes(c)||[c,...aliases[i].split('|')].forEach(a=>{
 const k=token(a);if(!marks.has(k))marks.set(k,new Set());marks.get(k).add(c);
}));
const candidates=new Set();
let prefs={},dismissed=false,missing=false;
let source='auto',target='',detected='',ambiguous=false;
try{
 prefs=JSON.parse(localStorage.getItem('scc-prefs-v1')||'{}')||{};
 if(codes.includes(prefs.source)&&!displayOnly.includes(prefs.source))source=prefs.source;
 const wanted=replaced[prefs.target]||prefs.target;
 if(codes.includes(wanted))target=wanted;
}catch{}
let setup=true;
try{dismissed=localStorage.getItem('scc-setup-v1')==='later';setup=!target||localStorage.getItem('scc-setup-v1')!=='done'}catch{}
function metadata(){
 const code=document.querySelector(sel.currency)?.content?.toUpperCase();
 if(codes.includes(code))return code;
 const explicit=document.querySelector(sel.currencyLoose);
 const iso=(explicit?.dataset.priceCurrency||explicit?.dataset.currencyCode||explicit?.content||'').toUpperCase();
 if(codes.includes(iso))return iso;
 const config=document.getElementById('application_config');
 for(const attr of ['data-store_user_config','data-config']){
  try{
   const obj=JSON.parse(config?.getAttribute(attr)||'{}');
   const value=obj.wallet?.wallet_currency||obj.wallet_currency||obj.currency_code||obj.CURRENCY_CODE;
   if(codes.includes(value))return value;
   if(codes.includes(steamIds[Number(value)-1]))return steamIds[Number(value)-1];
  }catch{}
 }
 return '';
}
// Arabic thousands markers are explicit. Steam history is requested in English.
function kwdGrouped(raw,num,english){
 return /^\d{1,3}([.,])\d{3}(?:\1\d{3})+$/.test(num)||
  (/^\d{1,3},\d{3}$/.test(num)&&(raw.includes('٬')||english));
}
// "$.50" is 0.50
const zero=t=>t.replace(/(^|\p{Sc}) ?(?=[.,]\d{1,2}(?!\d))/u,'$10');
// Three digits after the sign a currency uses for its cents ("$1.005", "1,005€") can be read two ways, so they are not read
const commaCents='EUR RUB PLN BRL NOK TRY UAH ARS SEK BYN DKK CZK HUF RON'.split(' '),wholeMoney='IDR VND CLP COP CRC UYU KZT'.split(' ');
function unclear(num,code){return digits(code)===2&&!wholeMoney.includes(code)&&(commaCents.includes(code)?/^\d{1,3},\d{3}$/:/^\d{1,3}\.\d{3}$/).test(num)}
function parsePrice(raw){
 if(raw.length>85||!/[0-9٠-٩]/.test(raw))return null;
 const t=zero(normalize(raw)).replace(/([.,])[-\u2013]{1,2}(?=\D*$)/,'$100');
 const m=t.match(/^([^0-9]*)(\d(?:[\d., '’]*\d)?)([^0-9]*)$/);
 if(!m)return null;
 const left=token(m[1]),right=token(m[3]);
 if(right==='P'||right==='R'||(left==='P'||left==='R')&&!/^[PR]\s*[\d., ]+$/u.test(t))return null;
 const list=marks.get(left||right);
 if(!list||left&&right&&!marks.has(right))return null;
 const options=Array.from(list).filter(c=>!right||marks.get(right)?.has(c));
 if(!options.length)return null;
 let code=source==='auto'?detected:source;
 if(!code&&options.length===1&& !['R','P'].includes(left||right))code=options[0];
 if(!code){ambiguous=true;for(const c of options)candidates.add(c);return null}
 if(!options.includes(code))return null;
 let num=m[2],decimals=code==='KWD'?3:2;
 if(unclear(num,code))return null;
 let tail=num.match(/[.,](\d{1,3})$/);
 let fraction='';
 if(tail&&tail[1].length<=decimals&&!(code==='KWD'&&kwdGrouped(raw,num,/^en(?:glish)?$/i.test(rawLanguage)))){
   fraction=tail[1];num=num.slice(0,-tail[0].length);
   if(num.includes(tail[0][0]))return null;
 }
 if(!/^(?:\d+|\d{1,3}([., '’])\d{3}(?:\1\d{3})*)$/.test(num))return null;
 const n=Number(num.replace(/\D/g,'')+'.'+(fraction||'0'));
 return Number.isFinite(n)&&n<=1e12?{code,n}:null;
}
let storeCur='',storeBusy=false,storeNext=0;
async function lookupStore(){
 const cc=ownCountry();
 if(!cc||storeCur||storeBusy||Date.now()<storeNext)return;
 storeBusy=true;
 try{
  const c=await currencyOf(cc);
  if(codes.includes(c))storeCur=c;
 }catch{}
 storeBusy=false;storeNext=Date.now()+60000;
 if(storeCur&&enabled&&valid())rescan();
}
function infer(){
 const meta=metadata();
 if(meta)return meta;
 const selector=sel.prices;
 const found=new Set();
 for(const el of document.querySelectorAll(selector)){
  const price=parsePrice(el.textContent);
  if(price)found.add(price.code);
  if(found.size>1)return '';
 }
 return found.size?[...found][0]:storeCur;
}
function digits(c){return ['KWD','OMR','BHD','JOD','TND','LYD'].includes(c)?3:['JPY','KRW','VND','CLP','IQD','LBP','YER'].includes(c)?0:2}
const panel=document.createElement('div');
panel.id='scc-panel';panel.hidden=true;
const rawLanguage=(document.documentElement.lang||navigator.language||'en').toLowerCase().split(/[-_]/)[0];
const lang=({schinese:'zh',spanish:'es',latam:'es',arabic:'ar'})[rawLanguage]||(['ar','en','zh','es'].includes(rawLanguage)?rawLanguage:'en');
const ar=lang==='ar';
const translations={"Updates": ["Actualizaciones", "更新"], "Update mode": ["Modo de actualización", "更新方式"], "Check for updates": ["Buscar actualizaciones", "检查更新"], "Update now": ["Actualizar ahora", "立即更新"], "Secure verification unavailable. Use Setup.": ["Verificación segura no disponible. Usa el instalador.", "无法进行安全验证，请使用安装程序。"], "Previous version restored. Restart Steam.": ["Versión anterior restaurada. Reinicia Steam.", "已恢复上一版本，请重启 Steam。"], "Not checked": ["Sin comprobar", "尚未检查"], "Update blocked. Invalid signature or package.": ["Actualización bloqueada. Firma o paquete no válidos.", "更新已阻止：签名或文件无效。"], "Up to date": ["Actualizado", "已是最新版本"], "Update available": ["Actualización disponible", "有可用更新"], "Installed. Restart Steam to activate.": ["Instalada. Reinicia Steam para activarla.", "已安装，重启 Steam 后生效。"], "Update feed unavailable.": ["No se pudo acceder a las actualizaciones.", "无法获取更新信息。"], "Cannot verify the installation path. Update Millennium or use Setup.": ["No se pudo verificar la ruta de instalación. Actualiza Millennium o usa el instalador.", "无法验证安装路径，请更新 Millennium 或使用安装程序。"], "Restore could not be verified. Updates paused. Reinstall from GitHub before restarting Steam.": ["No se pudo verificar la restauración. Actualizaciones en pausa. Reinstala desde GitHub antes de reiniciar Steam.", "无法确认恢复结果，更新已暂停。重启 Steam 前请从 GitHub 重新安装。"], "Install failed. Check folder permissions.": ["Error al instalar. Revisa los permisos de la carpeta.", "安装失败，请检查文件夹权限。"], "Could not read or save update mode": ["No se pudo leer o guardar el modo de actualización", "无法读取或保存更新方式"], "Working…": ["Procesando…", "处理中…"], "Base game price": ["Precio del juego base", "本体价格"], "Timed out": ["Tiempo agotado", "已超时"], "Failed to load": ["Error al cargar", "加载失败"], "Waiting": ["En espera", "等待中"], "Loading…": ["Cargando…", "加载中…"], "Wallet short by ": ["Te faltan en la cartera ", "钱包还差 "], "Wallet covers this cart": ["Tu saldo cubre este carrito", "钱包余额足够支付此购物车"], "Your store": ["Tu tienda", "您的商店"], "Cart total by region": ["Total del carrito por región", "各地区购物车总价"], "Not sold there": ["No disponibles allí", "该地区未发售"], "The percentage only counts items sold there.": ["El porcentaje solo cuenta los productos vendidos allí.", "百分比仅计算该地区有售的商品。"], "Some items have no price and are not counted.": ["Algunos productos no tienen precio y no se cuentan.", "部分商品没有价格，未计入。"], "Compared at full price. Your cart total differs because of items you own or an account discount.": ["Comparado a precio completo. El total de tu carrito difiere por productos que ya tienes o un descuento de tu cuenta.", "按完整价格比较。由于已拥有的商品或账户折扣，您的购物车总价会有所不同。"], "Wishlist budget": ["Presupuesto de la lista de deseados", "愿望单预算"], "On sale now": ["En oferta ahora", "正在打折"], "You save": ["Ahorras", "节省"], "Nothing on sale right now": ["Nada en oferta ahora mismo", "目前没有折扣"], "Whole wishlist": ["Lista completa", "整个愿望单"], "Prices from your store. Conversions are estimates.": ["Precios de tu tienda. Las conversiones son aproximadas.", "价格来自您所在地区的商店，换算仅供参考。"], "No price yet or free": ["Sin precio o gratis", "暂无价格或免费"], "Share as image": ["Compartir como imagen", "分享为图片"], "Steam price comparison": ["Comparación de precios de Steam", "Steam 价格对比"], "Conversions are estimates": ["Conversiones aproximadas", "换算仅供参考"], "Copy image": ["Copiar imagen", "复制图片"], "Copied. Paste it anywhere with Ctrl+V.": ["Copiado. Pégalo con Ctrl+V.", "已复制，可用 Ctrl+V 粘贴。"], "Could not copy. Take a screenshot with Win+Shift+S.": ["No se pudo copiar. Haz una captura con Win+Shift+S.", "复制失败，请使用 Win+Shift+S 截图。"], "full bundle": ["lote completo", "完整捆绑包"], "Extra regions": ["Regiones adicionales", "更多对比地区"], "Add region (up to 5 total)": ["Añadir región (hasta 5)", "添加地区（最多5个）"], "Region comparison": ["Comparación de regiones", "多地区价格对比"], "Loading prices…": ["Cargando precios…", "正在加载价格…"], "Cheapest": ["Más barato", "最低价"], "Not sold": ["No disponible", "未发售"], "Unavailable": ["No disponible", "获取失败"], "Official Steam prices for these regions. Conversions are estimates.": ["Precios oficiales de Steam para estas regiones. Las conversiones son aproximadas.", "显示的是各地区Steam官方价格，换算仅供参考。"], "Wrong store currency, choose Auto": ["Moneda de la tienda incorrecta, elige Automático", "商店货币错误，请选择自动"], "Look": ["Apariencia", "外观"], "Match my theme": ["Según mi tema", "跟随主题"], "Manual": ["Manual", "手动"], "About the same": ["Casi igual", "价格相近"], "Badge next to price": ["Etiqueta junto al precio", "价格旁的标签"], "Cheaper": ["Más barato", "便宜"], "Compare with region": ["Comparar con región", "比较地区"], "Converted price": ["Precio convertido", "换算后的价格"], "Loading price…": ["Cargando precio…", "正在加载价格…"], "More expensive": ["Más caro", "贵"], "Not sold in this region": ["No se vende en esta región", "该地区不销售"], "Off": ["Desactivado", "关闭"], "Official Steam price for this region. Conversion is an estimate.": ["Precio oficial de Steam para esta región. La conversión es aproximada.", "Steam 在该地区的官方价格。换算仅供参考。"], "Price in compare region": ["Precio en la región comparada", "比较地区的价格"], "Price unavailable": ["Precio no disponible", "无法获取价格"], "Your price": ["Tu precio", "你的价格"], "not sold": ["no disponible", "不销售"], "Choose your display currency. You can change it later using the currency button.": ["Elige tu moneda. Puedes cambiarla más tarde con el botón de moneda.", "选择显示货币。以后可通过货币按钮更改。"], "Auto": ["Automático", "自动"], "Choose a currency": ["Elige una moneda", "选择货币"], "Search currency, country or code": ["Buscar moneda, país o código", "搜索货币、国家或代码"], "No matches": ["Sin resultados", "无结果"], "Store currency": ["Moneda de la tienda", "商店货币"], "Convert to": ["Convertir a", "转换为"], "Save and start": ["Guardar y empezar", "保存并开始"], "Retry": ["Reintentar", "重试"], "Close": ["Cerrar", "关闭"], "Currency": ["Moneda", "货币"], "Hide conversions": ["Ocultar conversiones", "隐藏换算"], "Show conversions": ["Mostrar conversiones", "显示换算"], "Disabled": ["Desactivado", "已关闭"], "Rates unavailable": ["Tipos de cambio no disponibles", "汇率不可用"], "Loading rates": ["Cargando tipos de cambio", "正在加载汇率"], "Shared symbol. Choose store currency.": ["Símbolo ambiguo. Elige la moneda de la tienda.", "符号不明确，请选择商店货币。"], "Same currency": ["Misma moneda", "货币相同"], "By price symbol": ["Por símbolo de moneda", "按货币符号"], "Appearance": ["Apariencia", "外观"], "Price color": ["Color del precio", "价格颜色"], "Font size": ["Tamaño de letra", "字体大小"], "Position": ["Posición", "位置"], "After price": ["Después del precio", "价格后"], "Before price": ["Antes del precio", "价格前"], "Below price": ["Debajo del precio", "价格下方"], "Decimals": ["Decimales", "小数位数"], "Round to integer": ["Redondear a entero", "四舍五入到整数"], "Two decimals": ["Dos decimales", "两位小数"], "Reset settings": ["Restablecer ajustes", "重置设置"], "Saved rates": ["Últimos tipos guardados", "已保存的汇率"], "Missing rate": ["Falta un tipo de cambio", "缺少汇率"], "Backup source": ["Fuente alternativa", "备用来源"]};
const tx=(a,b)=>ar?a:(translations[b]?.[lang==='es'?0:lang==='zh'?1:-1]||b);
const tl=(a,e,s,z)=>lang==='ar'?a:lang==='es'?s:lang==='zh'?z:e;
// The riyal sign is new. Where no font has it, it draws the same empty box as an unassigned code, and SAR stays.
let riyalSeen;
const riyal=()=>riyalSeen??=(()=>{try{
 const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});if(!g)return false;
 const draw=t=>{g.clearRect(0,0,40,40);g.font='24px "Motiva Sans","Segoe UI",Arial,sans-serif';g.fillText(t,4,30);return g.getImageData(0,0,40,40).data.join()};
 return draw('\u20c1')!==draw('\u20cf');
}catch{return false}})();
const flags={"BHD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA/klEQVR4nOyYPQ6CQBCFn2ZLDuA1bKi8gt6AG9h7Bmo9khRyA8MBtLKRHkc3IRbADAVvl4QXQkEovuzON/vjmqZBVx75+ZlfQM+qD8iHj6UA+QiWvDlkJqA21T6rixJTxll+qq/lu7hxRsipKDJfU4/Kf1w8KD7dQL6K+TQYLmpm6cAC1IbZjUZoz8EyaY/f9MmD6aMDfV0TGlaBz0R7oakOGUJk3fk12aXb131zOoIe3TLmUo9Fez06EFk3Fw+Kz6K9FpP2zB2IVXtaNxrRhziFZepDzFmbj/ZB9h7oAxLtkyJFiIOHftkA4lKPUdpHd9kQkfbMGp/JZUNA7T8AAAD//1eo+ukAAAAGSURBVAMAb7nmngA7o40AAAAASUVORK5CYII=", "JOD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA90lEQVR4nMzU2xGCMBCF4cU5tdgGNGBNhM6gMgweH2RUSLKbsP9DvIRhPnYABNkK0omPML6/rOKDBX74YeHzhwcWvv+6loV/G1excLzdnoWUg1qykkCsDSsDxGqzskGsHqsQxGqwulWMCmFbx1F0qSa0iyCmYNmBmJqVABoGmWfJSsFCEqXAJIWsQ1BErK+bfppKQFLCuh1tlg3mZ/E8fZ9y4NmEYsuyu8rc4lXFwcQ1Lbv3kJrCrB97BYVZgxQUZgdSU5jBPTTfZXpsq0mqCdlSWCGoBoVlg+pRWAaoNoUlgdpQGPxQGPxQGPxQGPxQGPxQGPxQ2BMAAP//aepATQAAAAZJREFUAwD5c2ObMraW4gAAAABJRU5ErkJggg==", "IQD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA/ElEQVR4nOyVSwrCMBCGE6kPcOVaXehC1JUigiufJxFc6wFcqFdwXfAkol5AewI9Sv1xoBS1nbZayGI+QkiYafMxSRvrWmook8gowxAhDhHiECEOEeIQIQ7tuq4yCdkyjp+EdsfD+XGj8cRefo2ifYZSEcJ66Me1bkjO5e6omFgqEWSzmc3Re0XyQ7UJ1/2PEFRG9Q4tFrQXiJJxAmJ89no9HNeg4qAPyjkt9pRJU2SiihN7hQGFWGJUCC/tlZv9SquYLbyFUDPvuKA82+nc91QXUyREWyRyheigaKXzVm5QbavUkD81h341g5C7jEOEOESIQ4Q4RIjDOKEnAAAA//+UtFPsAAAABklEQVQDAMxaTw57i+97AAAAAElFTkSuQmCC", "EGP": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA8ElEQVR4nOyWsQrCMBCGT+neuNrBzdXNTVofwffwIdon8hHUxaGD4BuYoeBY3TUeOQjdDnqBZriPUC5d+vFfLyS7L9aQEnNIDBXiUCEOFeJQIQ4V4pg550DM53Vzv2++3IGYOEIRidCyvrs8Tvtn22BNz8mEgsfmcDZFGV6CgAxk2La2XqjvrrZtMC1TVCBAlBB+frWth1uhDUT5h0iCWpYXFWqBgAhC1C9c5THCwI4XoiQwGCzeftHWyEISJYTZeIkq913DiQv1aEQHIyaBnQoDT5gJhQJ0GpGZVMivhNDrB4cKcagQhwpxqBBHckJ/AAAA//8N4w7mAAAABklEQVQDAABaXeKWWGBFAAAAAElFTkSuQmCC", "MAD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA2UlEQVR4nOyXMQ6CQBBFZwHrPYG1jSZ4Iz2BZ+EEnoXCfgtPoCdYSyPgjxMTQjPJzhQU87LZLISEl/+XAE2/O9CaqGhluJCEC0m4kIQLSbiQhJlQioEssBG6bmsywkYI8Vg5We4hk9ZC2ffQIpIUqzaP8wu6+4eKKEyozRNuiRkDh/3tfX4OfF5jQ8rKWIL+ZSEnpQ1oyILLfoP59BiOr5F0aIU4G6jwOsW6y6qEtE/ZbztP6A4DC25NQ9D8dXA8vJGtUFVmq8L4217ChSRcSMKFJFxIwoUkvgAAAP//nak8QQAAAAZJREFUAwCiAUMV5kso+gAAAABJRU5ErkJggg==", "DZD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAABg0lEQVR4nOyXMU7DQBBFv1E60yAB6enSkqQiHIFLRAoiJwhHgBMEgeAIFHAESJWQAop09BDa1OGbJcvYAlY7tiMX++RiLbt4+jM7a9fQbaIIltcTFMEGKkYQchGEXAQhF5UTivIMxtYc/VnERfsjuY07zfhgn4v66TG01KDCqBgPyWI0XTw+5XHSCNHm5iGyt+NtDBvL8d3P0UGnt7PLTQbW8Y5fIyRtqDJsZF+Iv1ToZNYoVag/w/82Fl3V/HaZ7eKV0O+vmWx0+AnJLmY88pHpZWPzfn4FLX4la81TvZzhZavNjrFmOvQJTXZSj6iyO+hZG8oxKoVcWZM6iWo0hT9+JWOZbEhscBkSw2Dr2JLt3V9ARWEJUYUS5kIO/ITkzpL73zph1UxYjxBrZDcXayeHpCTP4epdskxIfzlBTKZyhRhS9zDl9Hyb1aLK69EJVOi/hyiRaSPTQ7Thoj7oKY56qL+H8H2QJVFxfMuByV2mUzFE4VfaQRByEYRcBCEXlRP6BAAA//8i/QzZAAAABklEQVQDAB7YjTFazcl2AAAAAElFTkSuQmCC", "TND": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAABaklEQVR4nOyXPU7DQBCFxyhKlQoouAsFcAJuk5bQ5jacAFz4LFAgqlRp4JlRnp7WoPVOfmRF+7RaWSvL8/ntzKw9e7crm5IubGKqQDlVoJwqUE7nBTS/v718fbn5/uRYrJYYtodmFhJQFk9LzMk6Fv1i+9ZhWLmawNHR2yCBN89rUirT18NjgKkYyLeJKAxJt9y8MFMxEBLFaRBMCXT7AOpMettIlSU1E3bbdlyBYaBRJ+gQ1od5dkggFwzYrNZJbCAymf6EOwpQ8vSkwkGJDfporulfQJGyT/JUsxuz1qBJso/UYTq1Ro21H2ovII/tVebbh1k7k5XzlQH50/9rx75Z6AvzOzGsPSaQv7oWM83oTZJqt6iKHXJLvPfYrvUN09x2uGwQIxU/OobxaAxvQAuwQkUOV2XqPWs7Zjeyh1gnOlyppN+oAkcYFfwest++7Bd0xf3QT4CAmvornVEFyqkC5VSBcpoc0A8AAAD///ypuTsAAAAGSURBVAMA+Z3YrsBI2BgAAAAASUVORK5CYII=", "LYD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAA9UlEQVR4nOyV4QmDMBCFL9YNuoDSQZIUuoebaBYpuEgTN7G/ukbPBEprhcNcKflxHxLiIfh493KpH3CEkqigMEQQhQiiEEEUxQlS8SkIaRlFcYIO/AwZo5um6boO9/N8Bx5ch7y/ee9xE0KAX1ADg2HojTFKVd/1YXCQRb5D2Km+753b/jE6hx/gCjvJdwi9gcUM91nUuGqtTcRaCzvJd2gzNCFMSQrkwsoQREtQxHslOz0J1tWRImLteVXnhJo1h8ZxbNsGj71SqVnLQMJRtPLsf4IghmaaAup4vQIPue0pRBBFfbpeoCSkZRQiiEIEUYggiicAAAD//0xcv6IAAAAGSURBVAMADdxGlwjTkYMAAAAASUVORK5CYII=", "LBP": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAABjElEQVR4nOyXMVKDQBiF/9V01tKaPrlDwhGsYqkHcSTjETyBnVQegaS1hj62MGOnLT54zg4hMcvuFqHYN8wOEIb9eP/7lzD5im5kTLqQkSkAmRSATApAJo0OSNV1Ld5a528Yn+Z34q2JeAs0SZFy35/J16FNmcfZY/dMMlv5YHkBwZtNVRCr91O9ehcn+YaaKHBFj8toju0QcaAcHcJ86yLFiLnlwCGfqrmEmrkByp8xRUosaHk9QxGZcTcm9wwxQEdLo21zsMrRIdarSwBvdPN3g2Ur61DDGNSLT68rhUO22x53VSzs0+3SZVn83PTRfr30vs4WjRRLXSZJYnO9bMv84eNl911iI9znT3U/jUUpnmlGpXgGTK+7DIjTq2jg/S1CfbTVTyw5DNaiXZZksCxCjfvCHjb2fzSEkDZATbBwfZut4Ux2bY8Jti2Bfm4GXF/Q63P+CxCbNcn35arS2+4hKJEq8ZA7kG4i1kgvQud527N23cCycL2CugCFT2mDApBJAcikAGTS6IB+AQAA//9oPgMxAAAABklEQVQDAFqg/O9DFoiQAAAAAElFTkSuQmCC", "YER": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAAV0lEQVR4nOzSsQ2AQAwEQT+86AfTf1FUYCQa2PSCHV0BG9x+r4pyVBiDiEHEIGIQiQva592VZM1MJfFDxCBiEDGIGETiglb3U0nWvyB+iBhEDCIGEYPIBwAA///Eiyb3AAAABklEQVQDACUPBTx4yvudAAAAAElFTkSuQmCC", "OMR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAABcUlEQVR4nOyVT0sCQRTA34xTjn8OHQpPXupUEV4y8lrQR4iMDtFmaBL0CTr0HUKCiOiLeM+o6GB21ChQgog6pM7sNpspyyLMnp4e5sfuzuPtHn68eTuPfSzNgw9KwbZ9uanHKqBA/1cpexLcOoiXzkk06iaFBHT6QpSy9Ipa7UYdHHCE4PnD8J4F6PSFCFEXW053H+5ILAadDhBoX18BOnQQiduKKlKkUKTJJD86/imdwShg6ub5Qngz64iuXa+TREJUq3w/x1Kp0Oyc/fb6tZMFRFyhbrms9sx5b8nGC1vNcCv3mUlPbm3L2pPdagIurpB8rk2srZOZRPzkVFRu1N6FFhbblxcwCsjgHFIdzQvFb2tXxSpQT28bYZ9DXpuBSk8LGbdCygb+/jLfO28erUJkyOgYBlq1ggqhQWHMMEI6jJAOI6TDCOkYOyEW8Lv7aQdQCCqU3ZDNCCBgekiHEdJhhHQYIR1GSEfQ0YE0yQB+AQAA//84yd6LAAAABklEQVQDACCqcoesahERAAAAAElFTkSuQmCC", "DE": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAANElEQVR42u3OMQ0AAAjAMPyLwwFaQAMfJF0moBGSJD2vjg0EBAQEBLQFdd4aCAgICAho+QDhTP7MIVewyQAAAABJRU5ErkJggg==", "USD": "data:image/png;base64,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", "GBP": "data:image/png;base64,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", "EUR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAADkElEQVR4AexYW0hUURRdjRM9zEc+0Ex84ItQ1LSCSkPK34xC8SM/rEQwrYwyMK0vEysitRT8yIwKNCjLUD9K85V9KGgaYo6QZL4VnxNqOtPZA15UZhzvuVdFcODM7LP32mvvdc69HM4oEJin3cxDgU3+2RKw0Ru4tQMr7YCJYg40VsJIja3pDoQfbEKYb4vUHlfMl01AkFvnkkInPH7i5cV8FMbmIdijY0lsOXZJUOREFgHRx76iLCETFYmP4GozpGuhVuWBrMqTyPocijqVu85HMcKUMizl6JwSv2QR8KL+KExMNFAo5/Fr2FbXkhYKJL2NwK13ESCbnBRTbp+DUqkB5ZBP6pBFgI2ZGo7JDxH/KspoPwmvz8M1JQOUYxS8CgC3gBDPdmxja0s1hibNMKo2RVu/A01XHK29jhicMAflEJA4iItsnsEl4Kx/E0ric1B98z5cbIZ56upyKLc2KQMf4nNx2rdZ5xP7xSXgfbM/tFote5bn0TVsI7amgKfc7cp/0DCujy3+gl+MwSXAes8U3O+kIzr/kphaerEXCmLgdfceLHer9caNObkEDE+ZsWfYHB2D9sb4jcbb+hx078TYX1OjWH0ALgHOViP6uCT5eDlFCdjLtjktrBhV7OWNDa6R1PDiZOKqvPEAxE01FseM2aIEjLJt9rQfgJPVOD61eRnjXnWcuFysxuBiOwKqsepEBhQlgOGRXXkKlomZ2MFOU5rLMYjL8nomMitCRdOJFlDX6YHJ6V1oH9gnupihBOIizsYuF0MQg34RAgxybGiAW0BcSBV7jGYlN79DOYvLIV+4ebgERB5qwJPIQqjSkuFp189dnHI7GUd2ZBGIk4eIS0D5D2+UtXqjRnUAHQP8hxnlVjOO0lYfEOe6CZiY3o2w3CuIehYj1BRzEC3GEseZ3AQQp0AmwuDageX8YX7NKI7LQczxGlibTi0PC3OKEaYk/ikoRwhIMGQR0DNmAT/HHpwLaMSIeo/QTpCbCjQWHBQLD2yAz/5e/Bm1XHBL+pVFgEajQEB6Cgq+BQvN0KW+/FoWSq8+xuJL/fP6YASm39adJQJYgiGLgKZuZ3zvdsKbxsNCKzUqLwyMW6BvzAq1Kk/BX9R4BM2/naEatBN8UgxZBOhrQLFtHv5pqWy1U9nVU6MPIotvzQRotCaYmtkF9cxOdnNeszLsvw9Z1mHjSNZuadZJ05aAdVpog2X+AwAA//+HRo+2AAAABklEQVQDADR3Z2jxQG5HAAAAAElFTkSuQmCC", "CHF": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAABT0lEQVR4AeyUwa3CMBBEn2iCFuiBAz7SBXuhKi5DFxzNgR5ogSr4WuAWO8HCST7ISBukHe+sZybK4g73b64FX/5rAuYOsCXwewksl7DZpMuxyorrv0LbLcQIMUKMECPECDGCY/9eQOULDtHVT2BoY2W8CahsaDFdS6DYssoD5Qn4t3y3g1yt1/krOpab875z56eTSLmA1QokkEACCSSQQIL9Prno0XRMAgkkkEACCSRw7sfB9x/lAt7nnuRkEzCJzT1LWgI95kwCFSTwus/1CmZgBmZgBmZgBmZwOLwOJv4cMwMzMAMzMAMzMAPnToz1tcoF3G5wPObrcsnvc6xv1rnz00mkXECSZr5mEzCf98/NLYGnD/M9WwId708nCAFCgBAgBAgBQgDHOgOfNeon4N/y8xlS5dhn9+1M1xfQWTFuowkY199h9pbAsEfjnvgDAAD//+Db730AAAAGSURBVAMAQ9DH6e8nstgAAAAASUVORK5CYII=", "RUB": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAgElEQVR4AeySwQnAMAwDU4/VybpRJ+oiXaBdwSCEEbmAf7Ygd6ov/NUKf3xgWiAGMCASoEIiQPkcAzJCMSDfwHHeK3nyDYgVHD/HwLQCDGBAJLBThURUpnMMmMC2Y+t5r5U8VKjt2rSIARPYdiwG2qhMixgwgW3HYqCNyrQYb+AHAAD//5O4G+YAAAAGSURBVAMA2r9VyGP6aC0AAAAASUVORK5CYII=", "PLN": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAg0lEQVR4AeySwQnAMAzEQnboON1/is7STnCPIrhgkCEfg+1Y8n6Hx17DwwVOC9SABiABTwgCxOUawAhhAw1AgLhcAxghbKABCBCXzzfwXPea/OYbwEd4uMEPA4d/Gsa7QABTS2ughjoM0kAAU0troIY6DNJAAFNLa6CGOgzSQABTS38AAAD//4gThXMAAAAGSURBVAMAs3f4WSbJdioAAAAASUVORK5CYII=", "BRL": "data:image/png;base64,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", "JPY": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACsUlEQVR4AeyVX0hTcRTHvxtzrofFnLamBgU9bRLRpKCktScJEklKiB4UsgyK3qMCGRS99NhTFhFRiBlEQ8r5oon9pTBiOuqpHqwtZ+VCcy7Xzn0Rt/vvd+4doezCYfud8z3f8/vc392dNbfGLyvW+FUG+N8HWD6BdXsCmeQs0u8mpVj6PlsyTtMeoVw2i+mbDzHRchajVU0Y2xzC68ZjUjzzhKTc+9Zzkoa0ZhEZB8jlkOh7ghf+w5g6FUZqcAzZn+mi/VFuJjIqaV42tCHRPwTke4uEggnDAF/vRhDrvIiFT1+g95r/+BmxjguYvv1Ib4uizhBA8kEUk52XkMtkFQcoFXKLS5jq6sG3+4NKEl15NkB6Io5Y/s7rmqIioseOfuwqEtUSGyDeHcbywqKquZ7i8vwfxM9c0SOV1bAAkgNRzL2JyRpyknOvPoA8Ob1MgGHOLNWe5ADPUxwg/+qbeTquuhlOMTX0nPVaFQbIJFL4++s3Z4+qPdn8fwd5q4pkisIANEjGx5QUx1sYwJSdKphYHXaFinJaGMDurVZ2M1ixe2uEHYQBbK6NcGytFR6k1UCeVkellqyoLgCw0lt9sGllYdI3ricLoL77KGCBeVfeq/50O8uPBeAM+OFu3scaKNdEXs5dPrmSZo4FQK7bznfRhylhxIsNUBXajYZ7Vw0D7Oi/BvLiGrEBaKD3+CH4boVhqaygpVBY7Db471yGp71ZqK9QbAiAzOpOtCEQvYEN27fQUleQNjDci9qOVl16NZFhADJ3BRuxN/4Yvt4e1LQEYXM5Kb0qKEc10pCWelYJmAsrs6+ozWKzoe7kEeyMXMeBH+MIJkew522fFPsTI1KOaqQhbZEBM2EaQOH8ik1u0OuWwu5xF5ZNW5cMwLQdahiVATRuUMnL5RMo+S3WGPAPAAD//zhTMsQAAAAGSURBVAMA9ad7mOnyfVUAAAAASUVORK5CYII=", "NOK": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAABHElEQVR4AexWsQ4BURAcLxR+QkmoREF0fIVOQ6dRaHyBRiERlWh0voKWQlQSrV5LQXJsd6K4e7PFuWRfMsllb2budue9y7lbuRn44j5fBrJ2+0uAYv8LUpN7wvH1ZfgOKV/WQNIBWgKWgHICtoWUA1TLLQH1CJUGloBygGq5yw968EWuXot8sHB8fRk+1UA2RgPCYV7IV+M+v79gcTpfgeATRghSY/0YnWt3p2AxnGyADBCG1Fg/RmdfISS80p/Adj0Ci9m483OIpcb6MTrXapQQD7+8aqWA8AGWa6mxfozOPRYr+OJ1OCJqCcfXl+FTDTxjNCAc5oV8Nek/xFFb4d/vWwJJJ2QJWALKCdgWUg5QLbcE1CNUGqQ+gTcAAAD//9jn0R8AAAAGSURBVAMA+HlzHyeKITkAAAAASUVORK5CYII=", "IDR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAhklEQVR4AeySwQkAMQgEJR3c7/pv7n7XQlLBPsLCijABP4IaZ1xfPXtyrBr+WKBbIAYwYBLghEyAdjkGbIRmAwyYAO1yDNgIzQYYMAHa5fMNvPuvyTHfgH2EzQ0uDDT/VIxnAQEmlsZADLUYhAEBJpbGQAy1GIQBASaWxkAMtRiEAQEmlj4AAAD//+Zh8eYAAAAGSURBVAMA+um/iQ6z/3EAAAAASUVORK5CYII=", "MYR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAADgElEQVR4AexYaUhUURT+fI46Os2kmYVjGW220SK2mzoGSZsihhJEmYK2GIhi+FMRoUAqieiHBUUhZAsFloTikiRlmluoaeau486YuY/zeveaMs8lLLxjAw589767zDnne/d8914eJ0UwzxKFAM8S3BAkYAkw/nGM7UMZG8sUzAnYx8SAJf5IwNJCi2MHGxEdWIIgnyo4rdGwXrC/tj8jATOJDvGXCtCV+QgxoUUY1XJobpfB3bkNu7d2TjohBCcbszyU2tiAJaYRsDAfw7ukVFw9V4rgOA/sP++Lm8k7kJG/CvdfbUZhhR2cN3XRcA/vaaX1rt9t2phSaDUasMQ0AgnhH3FgRzuuPXBGSvp6UThSIaWWWw/h56AZwgLKcdKtAScONcJ26TBklqNQyEZE80lDrlKBJUQEbBTDuOBXiZFRDjeStxP/IgwNS3D0YBN8VfUI8y+Hn2c9bkflwcmxFxdPVeJHv7loPmk4ZWeDJUQEXHe2wdxMh7Q8R/RNCcbUVEdXhuchaEGNLWs1WLFsEOtW9SFYEHhLhxU8d7eCpCAJ3FAQEVDaDVC/6i4rWusXY2McPpStxNd6a7hsGdfAxPiG1b3o0kiRXajE8IjpRDetWQqY2BYR6OixpE6Vdv201i8kwgocd21EkHc1vjUu1R9CXYscAUdqcdqrRtRPGiwFTGyLCBRX2RKf8NrXDPkUQWqFFSCp9Thto7AjOaCyzhrdGgvUNCmQ/HYjXmStxZP0DfT/+oVcZUARN6jlQv6vhqV0DNevfNKPgz6bmPA0VVIy1uPO0214nrkOkbcOoKTaFhW1NrCSauk8/YKlgIlt0QoQxyHx7iCpdNm/AlFnS0nXJHjeBN+bFXAQUuzus214/d4Rqblr0NNrgab2JRgYkkzONdTDNAKtnTLsDfRFXslKJITnI//hS0SeKQM5rIhYdzp1I+ezksaXVeBA6+Kq5bSeqaj29ARLTCNAgiCp5BbiA49Qb7wRtlSFbBS+Hg1QuajxpWYZmUIxlzfel5MDlpiRAImOpEtukT3i7rkgNmkc5Cqh05mQ4f8GsxKYrwhdeB4swZzAfL2I2exw/va9YAmWAia2uWh1CuaGf5vHUsDEtvGnEDnNjBkc67sKa/tce2IijBlcc0QEjBmLIl7oDWBRxAu9ASyKeLZLlqH6Odafv1nb51h++jaEbaM/B34BAAD//zJ9ZIAAAAAGSURBVAMAq4mG45Y2WWoAAAAASUVORK5CYII=", "PHP": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAFcUlEQVR4AdRXaWxUVRT+7p0p03XoAmVppUAoawBxgSqkFQTaSokYEaKCMUaiCBIBJbjEEhIkQmSNEBL4oYAoogQStsSFRa3YSqJ0oQu0dKN7O53pPu9dz3vzOp1pZ5KWdsbpyz13Oee+e77vvvfOPY9fSisXk1ZeEIj7dlAKT4obhcyTydi/cRZCAvUYbBdXAOt1DBtWTET+90vwRso4cKZoB4eoBFSoTTcxYmgzjm2dgFtfJSL+0eGq2tcrGwFrNaSSdyEVpAC6MMyMDcW1wwtw5rO5GD86yKc5qAREay7YkBgw/ykQlht2wC/Oj0b2qeewc+0MBBp0dr0vdVQCLHge2PC14GMOgQXHO+EzDOHY+toU5J5egpcXjQFzsv7/A5WAAoOFLACYAe6u6MgAfLP9KaQdXYjZU8PdTfO63k6gt57nTIvAn0cX4XhqHCLD3BPu7Xr9nddnAopDRu/RqqQYNex+8OpkGPweahllqX5LHzwLoDndyaExyA+71s+kDz0Zy+KjnGzeGvSagDBdhFS+DWhK64FtfFQwzn4+D1cPzcekmJAedk8q3BNouU0h9XqXb7kZTGeE6Kiw6ejsQGs2VLFpkDAr0p6WhBuHaFrPNm4IWCFX7KDdTocwnbMh0IcB+ggwv5HqWNR/B7lqP5HsOjcUg17XlZasXx4LZazoPSXc5cLCCujCIVuuQ5ivQtllYaZ+SyZEWyFE4xUCrr1KktnlEsoTOLj5Mdw+kYTEOTbSLif2U+maAPOnQ+0AeNhyiKYMSHnPQtQcISI5kEs3Qi5+h9wysPBXwEa8T333ZfJYIy7vS8ClvfEY54G0pCcBuRFoyyNENoCQTNSXSRyKbAH0w+jUTgBEC9CaSUaKUlT3KMr9HWVIml6EHC0tGci0nTs7tELUnoBce5x2egvkks2AtdJ5ijYSpguQyz+GXEZSfxaiQftWNHtnI+pOQspPhEzzDTqTmpYMZNrejYDi1nEnHfuK7WGE0U2KUKOVCKsFqZXnkJGbilu5n/ZLuhHQg0WsBlckejf4I18A+kjNrXPDQpeCj94BHkUSugws9HnnCdpI+U50sZfBjEkQ1iBU7juCrCcWo/bEGUD0f4O45qer4UbAMJHGMkTdKUBPiRvzo7FD4cH0alVDWK4BLAAImA64y1N1QwG/KJhvysiOS0b59j0U3ZowUBd3uZBopff/PYj6H8ECZ0MXewVs2FsA/S/w6L3gMRSRhASFoKja43KJTmVr3j0ULH8Td19ag/b7pZ3qAWtdE2B62uEaIPhpsJB4wH8atc+AEQFmGEv9hWBkU1HwQLXpXkn1DSjdsh05c1Ng/sX5sOs+tz9j1wSgBx/5EVjQHLChS23rS/WA1ECpxAN1zMJWgkduICJEUNVoldWK6iNfI+vxxag+epLukTSDZxo3BMhZwAxncDwAQqIzQksloKeffv+p9HRIaLpSzL//hWza8dIPdxBXk6LyuLgn0M01MyZDN3obPZW53SxAe1EJ7q1ah4Klq9GWX9jD7klFrwlAiTKBT8LxkhstKEvdpUYX08WfHE1e6/eBgAMmit91p89RPF+EqoPHINo7HIze7faZQFPGP8hdvAL3394Ca02dd9G68GYnIMy/0snY5mKKTdVRVoGiNZuQR+Cb//7XpvSBWiUgLL9BVB+GXLyOTleHvzACKDe34MHOA8ianYj6Hy6QxreKSoD5T6IflbsE/gaFznl2hA3nryCbgFfs/pKy5la73pc6KgElpvNRn0A34TxgrUNL5h3kp6xC4esb0FFe6Ut4e2CxESA1C30BVlMEijftxZ2EZbD8kU5a3y82Ap3H/wCmud6izht/vm4//mXLwKW53iLwHwAAAP//UMqXBwAAAAZJREFUAwDFoz3dvkVwtAAAAABJRU5ErkJggg==", "SGD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACpUlEQVR4AexWz0vjQBT+mrRuzaHbUre1UksVL178B0T0piiKBy/+BR5EUMGDiIIgCN4UT14VjyLo0V8XRQ+eRUEWLEtb2tpdt2hiTbIzUzLd7lZhCWwSSMi8+fJefnzfvJk3Eb4CupObAIcfHwrwSBI+9fTA39cHb1ubLaXWFeDx+/F5YQGJbBaR3V34e3sBn68iwOut9Daxwp88vO3tiN/eIrSyAuXqCt+6uvB9eRlvd3fsVml0FGJLC8N2MDUChEgEsbMziIkEtFwOmcFBaMUi5+nr7ER4cxPRw0MITU3cbyWoERBaWoLY2sr4/FhfB15fGRabm1lfvrlBbnwcj3Nz0PJ55qOiGbDIVAV4PJDGxjiN54MDQBQRmJ5GlODG4WEWk09PIR8fV2JTU4ju70MaGWExKwwXIASDEKNRzqFM1gFUFWqhAG8yCeXigscYoDGSBV9HB+Tzc+aywnAB+stL9fvlMp8+lPhDPA7UqT7K9TUeyJTzGBWq+ob/hgTjS7osGxC0ZBpr4e3+HlAUiOFwNU4Q3SNAhZKYmskQjzWn8Ptn5ZMTfukj5dS4aBwYwJftbQRmZoCGBtBFHd7YQGh1FWIsZtxmSV8joLi4yEkEZmc5Vi4vQUdZe3oCrUwG1kslqOk0v88KUCOAzvfCxASgaZBI1QmSskpJ6aScZoeGUNrZoZesPc7PIz85ybCVpkYAJfJzawuZ/n6oqRSCZAcOra1Rd6WR+V4BxFJMG4FWnn8JoGTkoyOkyG6c7u4GyP4Q2dsD/YWADY+6AgyedEoVya6bJYv4mWxYht9O/YcC7ET0PS5CUtfh5Ob8DLyXGqf4/yED9pTkCrA6L24G3AyYHAF3CpkcQNOPuxkwPYQmX+BmwOQAmn7czYDpITT5Asdn4BcAAAD//66rPawAAAAGSURBVAMA8bp7mHJu2iEAAAAASUVORK5CYII=", "THB": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAApUlEQVR4AeyTsQmAUAxEQ2awsbe0USwUFxJ3sHEHcQEdwEHEynl0hhBCOLgP1/2f/Ny76Fk2H7JUwA8HyAZIAukExmMTZGnRt4Is7kD6DmR/wNsfP0LztAiy9LlfQRZ+hLxLlP2eBEjA6QAj5DTQ/dxAwN0rpAAHCLHVUFS3fRVkadvVgizugCGuIVdJIMRWQ1G9qkGQxQgZaIdcJYEQWw1F4Qn8AAAA//9lFH/jAAAABklEQVQDAO6mDQd2/ZdZAAAAAElFTkSuQmCC", "VND": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACeElEQVR4AeyWTWvUQBjH/8m2u8km1bp1X0B7rBcR8aAgiFC0FMG3gwp6V/TgyQ8g6E0/gkcrIp7Ek4cevHpRDyIIHtbgC1mlW3e7STYkcSYt3e5um+xOZpCULPuESZ7nmfn/5plkRv4yNxuk2WSk/JcB/O8CZhXY9RWQpz2hjEKXEBVfutVKL4B+1sLUuU6KARYsTBzwkJ9zhUEIW0KS4qN4yg6F6wviqiAMQDttQ5oM9UMnlVhv8b+KAzhjbaotHHaRK4v5GokBkIOhWRf1MjMD6IsdHFwyt7XZFyZkPdisAG2Ubv/dNpb2UXv0h8T7NGxsYwZovyli9aUG5ZgD9US/KUe7Q0Jy+/2hOJoXWBLMB/vgt9mksGVtyGu90mBcq8IzGbrxgN+P9+L7zTKzeCqDYWSa1jPnUx71CzXYH/K9hzEtryHDuFHBypM9MZHx7sQAdAhvJQfjegXNJZ3eRpr1roD6eQL8vhAZN6qTC0A4mCehQdZyXCWaz3RQ4DCHw4UfABEjaz6UI13S2vlPz0c7e8f3jAEQ37k2TzavXHRcGEP2ieio0b1cAQZnd/U5+UpdrcA1elR0f1CPO6MrjInkBzAZQJu3w+GCjoSfd2dg3i/B/khe2os1rC0roY9eeJ6NuAEUT9qQ1ADdrxOoX6qCbnRULLVgTcaPO2U0Hk4jcAF9kSw16uBg3ADo8mm9LuLb5Src+sYxdEBg8+kUjCtVgGxi+UPdAS/bLTeA9rKKX/dmEDjRXTqf1zc+mVSLTXJ/VvRo/bGRd523aqR/q9NvyeG7sfUZa5sbAKuApHkZQNIZTJqfVSDpDCbNzyqQdAaT5qe+Av8AAAD//2cyIPMAAAAGSURBVAMAPE4baJzErk0AAAAASUVORK5CYII=", "KRW": "data:image/png;base64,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", "TRY": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAADz0lEQVR4AexXaWgTQRT+spukNemRxGCJYlUElXrhVfzhiYgoCt5oq+KFIrSIR8Wi1gvF+6BIFcQTrIpgvX6oeIB/tOKJ9Si1J/YyTZueabKbmJk0a7dgs7tJkEIW5u178968ed+8nTc7TIUuwdOTG4Me/kQA/O8ERjIQyUCQKxD5hIJcwKCHhy4DDAPtxAnQr1qO2G3p0C1ZAM3wYUEHGMhB0ADYAYkwZh9H3/Kv6PPsAYw5pxF/YBdMV3KQkP8Slq/5iM3YDFVcbKBYFOmDAhA9eyYsH15Bv3YlGKOBBsBXVaPlWi4adu6FdUEKGo+eAWMyoveV81APHkRtQkkUA9CvSYX55mUgKsoXj9uNppPZqB4xEfWbtqA5+wIcT56j5eoN2DP3wbowFZpRI6AZNsRnHyKqCEDU1EkwnDgEqNVCGNbFK2HPOgSPwyH0dWXa7j6Au7EJqo5sddUrkRklg+L3ZUIVHS0Mbc65CMfjZ4LcHcNXVkHd1yKYaEYmCbwSRjYA7YSx0CaPE+byeFfUfvCYIEthXAXfAJalpvFZO8Em9qe8EiIbQK85s0TztN7Jg8feKOqTIrBmEzVT6XUweSsXEdiBiYhJ3wi2U4ZIf3dNNgB10lCRP+e7jyJZquBxtENliPdWKBOipk2C5csbWAryAY4H+cyk+pENgE3oI/LtaWsTyVIEzZjRMN+7iX6/fsC/B9hBA9CaewdkP0nx4beRDYCvqfWPpW/G5PsUqCCRuD58wu/5KbDOXw539V9/dG/5y7JEX7IBuD4XiFzTSUU90gRGw8Lx9AXcNhu4wiJ6dnA/S2A4nCXNQYeVDAC+EY4n4nLZa+4sMObePqUMytsaqLXHxcG6ZBU9vcnJbd9/hPZLJbIBON++h/P1W8G/SqfzrtpeQZbCaEnt53lqWp+2HVxRMeUJIWWZvKU2RqphZ7uGjD2iE1eXuhRxmVs7m/yT1yaPh6ukTNA73yurYn4HjJ+R8yaT2talARwnDIvbvQOGU4cBrVbo68roli0CX1sDT3NLV5ViWREAMltb3kNYU9YB7e1EpC1m41pvLX8D47mTiEnbgOiZ00F++gxHD8B8/xac+e/Al1ZQ21ARxQBIAI5Hj1E1ZjJaLl2Hu963Kckpql+dChp0Xi7ivHcBvq4OdSvWgysuJcNC2oICQCLhy8pRn56BysQk1M6YR8sh+Su1rdmE6nFTUJWUjKZjZyF3cxLfUlrQAIRJvPcBUp3IZabJey9ovX0X3PdCQR0uJnQAwhVhAL8RAAEWKOzqSAbCvsQBJohkIMAChV39BwAA//8PcOUDAAAABklEQVQDACDseujNqRaiAAAAAElFTkSuQmCC", "UAH": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAhUlEQVR4AeySwQkAMQgEJdVdB9fOlXXdJRXsIyysCBPwI6hxxlXvvyfHquGPBboFYgADJgFOyARol2PARmg2wIAJ0C7HgI3QbIABE6BdPt/A/p6aHPMN2EfY3ODCQPNPxXgWEGBiaQzEUItBGBBgYmkMxFCLQRgQYGJpDMRQi0EYEGBi6QMAAP//r7LdpAAAAAZJREFUAwAAjrg5LtDxXAAAAABJRU5ErkJggg==", "MXN": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAChUlEQVR4AeySX0hTURzHP87Nzbk171ySik3TrYUlzofMMPLFQrHIfDKoiHqIHnqLol56CCqSXssgkFiPmRFE9VI0pdT8i0H4Z7ZsUjpDW4h/5m7h03Cig3NbCPfAuZz7O78/3z9Hw/nDssiWBVeP5JRFtoZNvlQC/9tA1QHVAUEF1CckKKBwueqAsISCDVQH1hNwarSPgWf3GeluWy9N6E5xB2SWWZj/hb+jhaEPrbzwNHHr4mkeXmogvLQkBHatYsUJBINf+Np/j+99LQSHezFaTCQTod3bTvO1s2thEIopSyA8iyXNSEjOZtHmIEmXzuj4HCmperKsRvy97xjr6xACvLpYWQJaM+OBQebn5tBGLAR/+FjWQoHDwW85hbDBRNvL1tUYhP4VI/Cx5znhb0Now0ayt4Qx6P1MzOiQrGbGpsOcutxIrruKzIJdvO98IgQ6ulgxAklyiCRLBg/eDuKbnCU3p4J95aVMTS8yGZzktecuew5Ukbe7mKWF6WgMQmfFCJjNefT7upBcLh75JG4MhHhsLKG4voSy42WYKupx6XX4JzrZmukSAh1drBgBp3M/ukiIc0UWjtTUstNRhC0yg+enncC2SkbMEoHcLKR0CWdheTQGobMm/uqNM3c4D/H0VTPVNg2G1EWOzbzheshLjt3JnZpKur1N5OeXkZys27hZnBmKEkhLkzhz4jafRztJD3gx1F6l4OAFMkY8fBru+nt3E5t1e5zQ4ktTlMDKSI2eUncddUevUJhiw+bey8mGRtzF1Wi0ppUUJT/KE4hCZ7HbsVhtURHlj/+UgPJwYzuqBGI1SWxEdSCxesdOUx2I1SSxEdWBxOodO011IFaTxEb+AAAA//8moOtpAAAABklEQVQDAHqFHDibaxc+AAAAAElFTkSuQmCC", "CAD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAADFklEQVR4AeyXW0gUURjH/7Ouzsx6y7yVkNe8pUlRGCn5EBIRkYQvSeRLJRREWSKS9RA+GYRBRA9lkKEIalh5W1IyK3qKSqoX6SKtVl7b2Vu2OpMzD8Owju6ccdcIdmDG73zf/5zv+51vPLtr+JCTKGi9uYG+t4KfL87c805rPaLOgP/8CgD86wYGOhDowCp3gOgVokARpbMN9hPp9YiJAAQImnPwLifGas7B9qRX8xw9QiIAyksHBJdLrmGmqRG83YaJG9dkH+90yLavDCIAb0mFeTc+lRSDM3dj6t5tST73eQSTt67DUn0G1q5OyefLBxGAt1fIEB4B3uGA5cJp8JxVrnPyZgO4nkdgc/Jkn68MIgAtSemsbHWZ0Qg6M0s9tgovEYDyf2BhdkZO63g5hOmmO9KYycqR/no+2EU/ZQyGa/gNfl6tk8PiKyYPdBhEAMr17S8G8TE3Cd/OVsBysVIq6ldnG9jMLUqZbDO5efj9fhijFcck2LHa8xjZV4iJhnpZo8fQDRBevF/KZxswY2F6SrLHL1XBau6SbM+He8yCryePQjyZxJj1YQfc4xaEFe0Vh7pv3QAG1gR267Ylibk+dQD786fgbdwSPZ2WvsRH4tANYB8cwNzoF5JcqtrZ9hZVv1YnEYDyGA3elAgDw2jNo6qjQmiEFRSpxrQ6iQCUi4qtT23rBp2h72g0xsYhpfkBIg8eVi5LbOsGEDMZo2OR2twJU/5ucaj5ZhZPpLT2XjDZuZrnLCckAMDiNyEKnhfFski+24rIklLPkOrYtCMfqa2PERQdoxondRIBrLR4VGnZSmE5xmQs80ktK8gMnwHM//iO6PIT2Fhbh6TGFqT3v0JowR5kPnuN5PsdSLhSj5jjp0DRNFmFXtREAMpTyHPdiAOHEF99GVFl5QjdVYjgDQngOQ5BUeth2r4T60qPIK6yBvFVtZ5TVzUmAiDNJLjd4B120mlEev8DOJ1EBZGK/QzwB/74FaaE9CvA5t4hhKSkKfP53PYrgM+rVVkwAKCyKWvqCnRgTbdbJVmgAyqbsqauvwAAAP///YYnowAAAAZJREFUAwCSj1nfNlc3pAAAAABJRU5ErkJggg==", "AUD": "data:image/png;base64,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", "NZD": "data:image/png;base64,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", "CNY": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACgElEQVR4AexWvW/TUBD/Pcd2nKYNMkQViFZlYURCDEwIia8FscDAUKYODB1AfEywwNJ/AIYuwMqKVAkGJP4AJiQGZhQkkFBd3CaxHcc2956VqlZiu1b60la15fd87+58d7/fPX8o1tzZ6DAPBYf8GBsAO96HfnsT1UV7X6jIB2CEAB8p5UWWCmPJhvHIQuW8i0kfuQC0ax1oVzupdSnzPpzXJtxVE8E3I9VPliEXgH6rDT7SCghbGvzP0+h9mBEurBEAVeqaWMmfsgHQ1tGvd6DfoA6QnFVOtFER5shnaKy1UF36J9aypySAWghj2ULtyboY9ZW/tP8jMbg80HMfkO9QcSxC9Z6Nynwf6kUHUOjeIae9VSQBOAp6azNQL3VhPLag393czsZlruM27gPy3TYOhIjBe2Oi/XQWneVTQMgGFmnXJABKE/7SsHVnDs5Kk1bJk+u4jfskLcmV/zF+HpJaOashAHEahqClxuKOOfip0WoXrKrytw4VIs4UAIB+sw24DN0XTXRfUjdIFjpxW/ZUe2hlO+yhdTQAeuMoZgD7ygK8dya8t6aQlRN9QMtiN4JxfwPGAwv1V38widepkkbG1uJp7NzrXOY6VLIAMPhfa/DeH4P/ZQrwUsOnpS2sH53B5epRe510wjachzWpO6QOfujoPp+lD1uDVvJPXulYWdjJPuqrvzH1bD2O0xs7ZBxnl/P42RwG9YIL5UwPlXMH8GculwiiwL68AJc+YMH3A/gzlwdA/APRw+p/ms5zlWIn/qTEnVjQowRgYqQWSlR2oBBdEpzLDkggtVDIsgOF6JLgXHZAAqmFQpYdKESXBOeyAxJILRSy7EAhuiQ4/wcAAP//eckySQAAAAZJREFUAwDu7w34JLTOmwAAAABJRU5ErkJggg==", "INR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACMklEQVR4AeyVz0sbQRTHP4lNqD8obeoh7aGiOZUSpEYJhUJa2kKhnj14UVCKBG8iHjx4UgiK6EXIURD8A6RCC4r1UqopvdQeWqrVIunBmiZQXdl009klx2Ul2XFLZBYeO/vevDfv+/0+Zv2ldKxUy+anxh8F4H8LqBRQCrhkQI2QSwJdpysFXFPossAlUOBlBmrYLkSB/f0C4+Nv6et7ZZm5Nn0up8U2XSoAwygxN5dhdHSdnp67TE8/YmbmsQARJZl8zfx8BnOPbSdVOqUCMFne2soyO/uEYLCO7e2fmN+BQB3p9HM2N3+wt5evslX7NKkAFhY+iNF5QC6nsbb2ndXVb6ysfBX2hePjUyYmHgogH+07qdIrFcDOzi8aG6+wu5sjm/3DyYmOrv/l6OhUMP+bpqYg5p4qe7VNkwrA5/OJGfdZB+m6QaGgkc9rnJ2VLB8YYrSkHonUavH4LQ4PC7S2XhdADCKRENFo2Fq3td3g4KBAPH67DEbOSyqAZLKDVOo9oVA9AwPtJBJ36OwMixuog4aGAFNT7xgcbJfTeblKBQDKGQ6v5uZ6ursjDA+/oVg0iMXCdHWF0bQiIyPr9Pbew9zjUKLikL/ijHMShobui/v+GcvLnxkb2xD/hA2Wlj4J31P6+6PnZFcelg7AbKGl5ZoYlwSLiy8sm5xMYPrMmGzz30xdpZbtQhSQzbJTPQXAiR0vYkoBL1h2OkMp4MSOFzGlgBcsO52hFHBix4vYPwAAAP//zDo5UAAAAAZJREFUAwBdyH1Y75illAAAAABJRU5ErkJggg==", "CLP": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAABi0lEQVR4AexUPUsDQRB9HsEYEBIxoJiIIJZKqhQiKQKKjcTCysbC0kbExh8hKmn8AYIEC0sxINhZiRai+EEICiKC4DckEe7cOciF41gXIWQ2sMe9Y3ZnuHlv3t5ZGN91mgGH6bLQ5pcRwG2g0oHuSAidIWUZmw4ls6l0PyYF2BgqGisF5DIJzAoo3sOW/lNAh6A1M5HAXHZQRHreAQF9PV0obmbhnMzDFojHwuiNht017VGOanSRExDw/FrB9MoxVvPnqP3YHk+KaY9yVOMlmIOAgDqfjcI1Xt6r9aUb0563oUkgFTA2HMVAPILbh09clN7cODUS04R2g4bVCP1RLpPE9v4dUgsHSC8Wkd+7EX+jpL9Ig5VUQOHoHkvrp6jUbFTFt7C8dYadw7IGlP0UpAJKj1/+SrEqP32Lp163VIBeNOVsjAD5bFqTsS4/1tAMXI0OgQPmCLXmoMi7/MMB+Us4M0YA5/Spt3GApsAJ4wDn9Km3cYCmwAnjAOf0qbdxgKbACeMA5/Sp9y8AAAD///MaouQAAAAGSURBVAMALiIxyJ6kbN0AAAAASUVORK5CYII=", "PEN": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAhElEQVR4AeyS0QnAIBQDixN0h+4/UKdRHCEcQYQT/HuJvDvH/36T3AkPeXtnx3P5cYHTAjWgAUjALwQB4rgGMEJYoAEIEMc1gBHCAg1AgDiuAYwQFmgAAsTxwAB+q1LgAhWsQakGAliVUQ1UsAalGghgVUY1UMEalGoggFUZ1UAFa1C6AAAA//8bSTVSAAAABklEQVQDAKW0gWkYdqRjAAAAAElFTkSuQmCC", "COP": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAhklEQVR4AeyS0QmAMAwFq/M4pQM4oBP44Q51gnzIQcODK+QnkKS5yz6fMZNjH+HPBboFakADkIAnBAHicg1ghLCBBiBAXK4BjBA20AAEiMvzDWzHNZIj3wA+wuYGPww0/7QY7wIFmGVpDSxDXQzKN3C/50iOfAPFacWkNdCtSgMagATiT+gDAAD//0czvvUAAAAGSURBVAMAQ2scCJPtbRMAAAAASUVORK5CYII=", "ZAR": "data:image/png;base64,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", "HKD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAEXElEQVR4AexWDWwURRT+dvZ+9q5ce3e1taVQQyQIREiIMQo2EFBIra3xNyLa+outxWhTJaA2Vi01omhKjSQlBsGiErUaQZJGsKYiCqIWoUggQEDif8PZ+//ZvXXmqTSkEnq7d5Amt9l583b2zcz3zdv33rKBkun6aG4Mo/zKErjQDsx6IOsBkyeQ2U9IksDGFsEyfSoydWWMgK3iOnj2fArP7m4iMaoIOJ+oh2vtK2BFhYCqIb79i0zhR9o9YKucD0dD7RBgqwWWaVOGntOspZ2As6GOIEbXvYNE71ekW6++gvpMCMMEpIL84XicDsiTJ/4zbrGAeT2k64Eg9ZkQhghI7ly4Xm0B7LYzMLF/Sal7+2G/6XrI/NPR//IjtnU7HHX3wP1ZF/KP7ObBvQ25G16D9drZZ8w38mCIgHzJeFjnXgNvXw/ytmwkQDkty5H8YwCIRgFdh5TrQpwD982/Fbnr2+FsaoR8GfeOooAVFxJ4QcLZ+LAR3KfnGCKgx2K0gABpmTGNACn33YmcpUvotJk7D9rhowjUPg5XWyvkCaVkL0Si50uEX2wXKjVHYx1s5fNINyIMEdAOH4PuD9B+ic93IrJ6Leki94eaV0IPh6F+vw+spBh6KAzt+EkgniAb67wyyBMnkJfEQJK/cyyuFqqhZogAkklE12+iDa1zZkJyKEBCBRs3FpbLp2BwYS0nEYGwCz72NAZvrIZvVgXUfT/SHPttVQCv0pG2DvjKKuG//1FIOU4YuYwR4DuF29+A+sMBgDEoD9VA7T+IxM5vkNu5BuJEIx1vIfn7n8hpfQre/h1wrVuNSMcG+GuWILxqDQZvWEQ9Xwr6YIA8JfRUm2ECIlj9dyxG7IMtEEErYsEydRLUb/dyj9gh8Qxlq1yA4NJn+ckfgMhQrtdXwjZnFsTJE/lU0f6PvXECfDE9GEKwoQm+q8oRbHyGTjS4vAWh51ZB4qnWUVsD65UzkNj1HZjHjeTPv0J54C7YF93CZ6fnToHA2TdM/vIbxPeu3LsQ7t6P4e75EHmbN4IVFnAieTwuJgOKnX8qflrE+ciD1KdDpIWAdfZMjGlbAbl0HGGSJ10K7dARsKICaCdO4r9fCe3YCcperLQEbHwJ2ZoVaSFgv7mCcIh4CDW/BH3gFBUt7dBRaPsP8kCXgUgE8d6vTwcry/fQHLPCNAFWfDHsVQsIh618LpTq2yFd5AU0DcGmF2g8uukjwOHAmJebwbi9GNSO/yQ6080UAZnnfHc3rwcKrwMcipTvpSKl818K/931UHnw8mGqvNHO94VKTaRbnf8j0YNJYYqAxnO/r6wKwWXPI765G7GuTygrneJFK7Fj1xA0VUXoyRWIvvkujYk6QEoahCkCYn/xqxx7uwuB+mUQVVfEAaIx8WpYU/v2cyKtUPf0DXtndMA0gVQ2jm3dhmjne6lMOafteSWAWPycgFI1OL8EUkU3AvssgREcUkZNsh7I6PGOYPFR74G/AQAA///hZdmYAAAABklEQVQDAG3j0RhfxUZBAAAAAElFTkSuQmCC", "TWD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACaUlEQVR4AexVv0sjQRT+zP1IIZ4G4uY6ixwGtrrEkzU2x3VaayP+KkSbayWNigoKWlkdVsb/QUERCwWFaLa4NCaKYDDunSgHSjTVRfdmRlyWnBmixBeFXXiTN++9nfd97yOzLuCHSWWskVluYwTwqp8nEfD7P7wY0iUTCIW8FuixsS+Wb49bQUKnZAKdnZ/Q3d0Ij8eN3t6A+OX7jg4/Idz/W0kJVFe/RW3te/HW2lpGEBgcVLG4mMLQkIr+/gBWVzMiz4nxerEhXKQEcrk8IpEg9va6EArVo7X1I2ZnwxgYUDEzE0ZzswJNU5BMdmF4+DN4PSF20UpKgFeMjOxibu6nAHuvBo9zq6tzo6lJYfkEeB2PUVtRAi6WCYd9mJ7WEAzWQ1U9eOjhcU3zYWpKQ0uLD1VVD1U9X4zBLH74/VfH7X5TvKgg82II3N4COztnGB3dxcpKBonEnwKod1seX183RB2v5+/dZWhWqQIcQl9fAAsL37C1dcr+rBc8ZNn+/gU2Nn5hfv4renoarTilIyXAr8Wjoyy83igODy9xfJzF5KTOCCUxPh5HOp0VpihRGMY1amreUWIXvaQE+LW4vX2KmxsT7e0NiMfPGfiUuEaj0RR0/RxtbQ3I501sbv7G1dVfcSjlIiVgB7K0lMbEhI6Tk2tw3zByTAUdy8tpexm5XzKBWOzMAheJxCzfHreChE7JBOyYDg4u7duK+k8iUFHEBc1dJr6Dygp6l2X7+hUoyxgqeMgjFKggSklrh4BkOCQpRwGSMUuaOApIhkOSchQgGbOkiaOAZDgkKUcBkjFLmjgKSIZDkvoHAAD//zaI50UAAAAGSURBVAMA0rUh+MZTSUoAAAAASUVORK5CYII=", "SAR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAFSElEQVR4AexXa0xURxT+XF8soLyRR8WAiEpRCmiFRQtiRVAbAdEYFdQW22qNVitCJUiL0VCpQghpoYitGCxYBYUWqRC0aIGCILVCeReW90Mey5vl0ZmJ/Giz2VxAIMa9ydx7d+bM3O8735wzZ3mabmYjr3Lj4RW/ZASmW0CZAjIFJuiB12sLLVDWYP5SlFOA+nwV9j56U1FUAn+OHBZp6GKhujbMDEygqaQOIx39/9jyic3onJfxHJMCZgbG2Gfnim2WG+G2fjsC9/vAVN+Y4fDdeRSGBOyyNwzhbOkAZ6tN2LfBFYcc3XD/XCyijgfBxcoBroItcCdrrDZcCQU5eXi6fIwAd28EHvBhRPfaOrP1uN54XA2X6hqgoa0ZO9ZuxdGtBzBr5izw58oxjzuY2yAhJxVrjEzhaGGL7v5eCJtrkVP6J55WFSEl/xGWaOsjr/wZRjAMVaKWi8ARPcTO1sQSbxu9BS1lTThZbsIHG3dBSX4euF6cCVgQj1kuNWfAeDNmQm72HAyIB9Dd14uG9hYYL1xCQGigqqkWHgSE3QpreG8/DGcC6nbWr5AnZB3MbTFn1mw0Eft5fEXYrRQgOe8B8bwqKhoq8XvhY1Q21aCjp5MrfnAmkF2Sj5GRESzTXYyimjL0i8W4mnYTepo6qHveiMTsFFQ0VmN4ZBjHI/1xPf0OAuPD8Lyzjc1L+ysTRkTFbKKKMlGAelnU08UA07VX6r8JRb4CGonKo7HGhQVnAmX1lQSgEFnFeahva4KmshpO7ziC826ncOvzcJwjTxM9I+ZhGivPqorR2tUBi8UrYG28im0nLRUNogQf6vNUiJdFKBAWY6GaNmpbG4gqzdi2xh7CljrQJMAFPLXhTIB6RUNJDb88TkOfuJ9tl87ebtzKSIJ/TDCORXyBpNz7KKwuwzrjNQjyOINkvyjwZvAwm8QL3fdxGXex18aZxc7g0BB0VLVQ1lCFoaFB3CVzN5m9w+JCSWESYkBE9mVidioOb3ZHcu5viHmYgPYeEcrrhSwuNlusx24bJ6JQLswNTXAh7ltkFuWBknaxckRnTzeJlx5kFOWCbh3aZvJ40FPXAQ16EXFGJlFXsMwCQ8PD4HrxuBpuMLXGIk1dFNeU46D9LqxdvhpqisqIz0qGYPkqHHh3J3yuXcCXu0/gYUE29tntQFVzDUyPkXQafAL17U3M2wODA6hpqUddayP2kJRpb27DUmthdQku3b6M4toKdHSLuMICZwIGWnok/SnDnsisQoAPDInxY3oC/Pd8xrJIgbAE4Z8E4ErqDRwM9cLTyr+hrbqAbR+abZ6QFLpr3Xsk81jj2oM4WBiugHhQjJ1fHYLVKSd4uRwiYwJyrizHk4qCl08gJPF7pBf8gbXe2+F03gNnoi/iXn463IOOIzAujMUABUNzPf36N0lRDFw18XZwQiSaRa2ITInFkXBfOsxIno0NYe/0RjMXzWR0Pfqba+OsANcFpdnRbSNtnJKUNi5pbEoJSAIw0b4xEJjopyZnvozA5PiV+6rTpsB8eUXuKKVYjpuAq2Az4k9H4IdPL4HW9Bff90WMZyjro/3/bz95heHK0UAEe/jh7J6TuH4yFJ7OH7FGy3EpGKUOjZvATVIDHYvww3fJ0aQMzmE1ET0r6JkgqQXdicDlezG48ehnVvdUkspVfi4ftEQP+dBfKkhpg+MmQBcVNtex2obWN2Nt3lcDQA8y3+ivscV/P11uXG1CBMb1xReTuvq62X+HwupSlNb986J37I9pIzB2qJJnyAhI9svU9coUmDpfS/6STAHJfpm63n8BAAD//4UCpO4AAAAGSURBVAMA7wRp96iRJY0AAAAASUVORK5CYII=", "AED": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAlElEQVR4AeySQQ2AQAwEezWBDN4oQAtvBFABiMNRsXBkcimXLEl/7F46U0+zJHNtS9q5lo3b5J8WqBYoAzIACeiEIEAclwGMEBbIQOyH5f2UjQzAE8ZxGcAIYYEMQIA4LgMYISz4YAC+NCiuBQaB7a7FBiLCWnNrRePdq/70Ry1QLUYGZAAS0AlBgDguAxghLJjewAsAAP//YTbltwAAAAZJREFUAwCle6CncsaPSgAAAABJRU5ErkJggg==", "SEK": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAA6UlEQVR4AeySIQ7CQBBFJ6sb0BU4cBwBDgBBoTgB12jKFTgKBA4ADiQOfDWkmlLTUMEkTL/YTPI3GbV//u78N0GW28pa192gel/kZ603K7Of9f22PojzwwFiAyQBEgAT4AqBAcLtJABHCBqQABgg3O6fQDY9iLXS5KkmtxjezH7W99v6kE2OYq00eekDjOoBOnha/9Do/a+QGqWTCxKIDco/gfw8k//qqyvKnhr8/j42+1nfb+tDfpqLtYqyrw/wqAfo4Gn9Q6P3v0JqlE4uSCA2KBIgATABrhAYINxOAnCEoAEJgAHC7R8AAAD//+UaHrMAAAAGSURBVAMAtBhdgjrkgX4AAAAASUVORK5CYII=", "ARS": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAACOklEQVR4AeyTS08TYRSGn5l2epvS1oKlWEQCSFATL12YyEJX6sqNLPwj6o/Qv4JK/AN4icaVaYIxUaRUICm9SFuH6Q07Y2vSHZTQ+TrSZCY5meS7nHPe9zmf/Hh50xzmkBnyzxHwvwE6BBwCFh1wRsiigZavOwQsW2gxwfATeL40zaDi2cMLA8vd7Vk4AdM0qVX2qGyn+PV1hXxqGW3nC01dtzgsh18XLqBW2KC6u0azvEVzL81BeR29+J1y5g3V/A86Ag9vpb9VoQIaWgmtUqZV/oa+84nC+keKmc80sh8wKhvo6RUa+1p/nR5xS6iAg+IaZvE9+9ur1LdeMRF4R9y7SnXzNaX0WwzZQ72QOqKV/paFCtBLWZq1OpoeJazu0mjPfV2vEgkV0fI5DCOI4RoTOkbCBHRmWxm7ijsQw6uquBVXO2QUj4zskvEo0KrlaP3OIEkSoj5hAiRJwv0ni1vWUH05SiUVQ/K2m/VRrkQJxSdx+334R4Kiev+XR5iATjYlehmXfxIlmsR1/hHF2iIl8x5K4j7BqduYgfbeWLJzVFicQMDxNX3hcfyxa0iROdTELSKzi0RmbhKavosrPE84fgNv8BQTkCSJwPhFIlN3UGML+Efn8Y3O4InOoU4k8Z+dPd6FE54QSqBbu+PyyLlLxK4vcWbhAaHEFXzhaPs9iHu83VrykxcZBhlPX/4caP6BEOi6Y8ffEWCHy71qOAR6uWPHnkPADpd71XAI9HLHjj2HgB0u96rxFwAA//9DRK5ZAAAABklEQVQDAH6dtfjinbexAAAAAElFTkSuQmCC", "BYN": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAEs0lEQVR4AcxYbVBUVRh+OCy7LB8LLCDCwroIG2pUUzaM04cRGYOaZcaoGGrlxBTShAQZDOFIDGQQ0oTUMOOUQqDG2IciDhmZNY3DZGIZaSu67LKgsiywwC677O7tnNMMv/nnOTPnvfc998y9z7nvOe/HQ/rTs6Sx9q+lvsTlknvIIo2f7pKsLW1SX1Kq5Bo0S5e1KdIfMTphOwnUJ8G0txzh67JwK68AioR4mMv3IyzzGQy+XQxZVCREbmTq/C8IX58F1ZoMuIdHcCu/EOpNLyDs2QzMGm7AYx0TGT9IyKo0TF34FSRICaJUIrGpAfafLsBPLocsUi2+BVzmIUQ8vx6DhSXQVJTCOz0DVUY6TCVl0JS/J74Fgu5fTrfQWkTvzEVA7GIEpugR8eIGRL+6A7JF0eJbYPpiLywf1PDtYty9B6biUgxX18FfFQqme+1TELkRf5WKbptpyLUJ8NhsYF7J53RAHq/hOlEoRMYPwoDGlZbA+mUL9MeOQp29CbGFBbAd70By+xGhwTNwxGu3Y/zkd7D3/Izp3t8BPz+MHvkKk90/cjfqc7kgciMkJBgTnWc5xpHag3D+dRXTv138X/+onp8FrggqyEzvJZDQUETQ4OWdtMNIAxnDGpmbA7dpSHw3ys6Ab2oKMfl5CN+wjmGH7vNPIU/Q8ODmTy3EBwUVRPLMIXLbZihTV0CZch+HqVymR1TOZjq+hXqoGT4mqiBBDz0Ibf0BvlVuN34G7cc1GKqo4kEsvmqf+IFssvsc/7nmsn1Qv7QRsuhouIxGjH97Gq6Bm5izDPPnogoi12hgyN6GmUuXwaxBlIFYlLcL5rIK3NyVD1lUlKjYOS6iXLEMJEAOXWM9lDQvunOoGeFrMxGVu5XmQ9vhp5DziaIKIiqwheIizv5r8M25YSwogvPvfxCzOw8TXd2wth7D6BctkFzuhb7rnswjbosF+o42BK98GI6+K/A5nbjbfBgJ1ZVYergJHqv1ngBb6EdJWOYaPjehej9sNCfyjFqh0OkQsfE5KJKWIkATx58DYl6I48qfMBXtpd4mEosL3oTpnVLEV5bDc3cUQ7S494heE/vJAjDWdgLOq/1wXv+X/2bnNQOs7Sfo+HEIn0pQLognc3eamjFx6gxfgPGNt+A2W+BzOPHa41488nq4sJ0Ep60ES+ZYTeAfpoKOshJsFWOt7ZBr46kFgpgqbCc+ykIwXoghjC3ZA+UDqQh5bBVTEftuEXyzghc0rCZmtYAq4ymEpD0KSBJlKF7mzFygPhl+MhlfjKiCsDMwXFOLqFe2w7B1B2wdJzHS0Aj1lmzcyNkpKu55XLwm9g8JgdtkhkytpnXwAIgyCGxhTJc8nvnJIt4QRi1q3i+FZ8wG3aGD0NbVIK6sGF7KBzGdBCpExD2PiTho/jPR2UWZiFbMjdzG7HUDxr85RfOgozyY+WYc85NFvCGMTh//vhNLGmphqayhbjOYUiznoa2thqXqQ5DgIBFxz2MijFoMXf0ED1oskWP0uurp1ZDcbr6thLdAaPqTYLyQ/VwP5HGxnF5nSd3kDz2UZkwW3wKzhgFoD1Rh4sxZJDY3gtHtCbSYn6TM3JJP6uAV/Az8BwAA///oO7DEAAAABklEQVQDAMHjNhk+QLVBAAAAAElFTkSuQmCC", "KZT": "data:image/png;base64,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", "KWD": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAABXUlEQVR4AeyUMWvCQBzFH9fSpEsbaTq4tHQpXTt36lIKXfwA/Q5+HDcXZ3cnV0FXEfwKIk5OIsT7nwoXYmJiDPf/QwLvOHLk7v3eO6Lw+xxh9BVh/i1SCoMl8DcGBgtIfJQxvdoC7ZnWFFhtzCspwx7g6FZgG3EAAhHWRhKAIEhC2kgHIAgBbWQDEASJcRv5AAiCaRv5AQiCxKyN4gAEwaiNywAIgsSgjXIABHFoI3ofwoXKAxCEQ9UADsM3R9cNmBgcDnUDDsM3R1+lAc+7M5u5GAoApNvzfT99seKVqwBU7DFz+xqgqW7RVU9YNz+dqFQD//cNjMMP/HgPmTVXuXgRAKXeb7yh8/iCQN1U6e/s3oUBOKRuU+UGCHXSXFIvDNDSd3zi+K7bpu15ZgOUei94RU/f91D/bewPucxTAY6pt/yAi9eTPhIAElK3SWIAUlJPAEhLPQYgMXUbYAcAAP//KP+kwAAAAAZJREFUAwCGKhRJaiRv3gAAAABJRU5ErkJggg==", "QAR": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAA/UlEQVR4AeyXoQoCQRRFH/sLgsUkIoaNYjTZjCIKarVoEv0MRQwatIqwokZ/Qo0LiqBd9BvGsHnCHQaf4Q7shmHmzb57OCwTGHC8rw9zXkZm3x6aWa5iJpmy6hMIOFKFrBS7Damtx9KPj1KPplLqtSQd5sFKfpbDDfg51l8VuIHP7SmX1VYOnZHMw6rsmgM5LTbyiu/+vgqoBDcA1P7JUrgBOuCZC0yADmgToAPaBOiANgE6oE2ADmgToAPaBOiAHoHkZDqQ5ODtzfuAtygdC8EE6IBj0rZtMAH+B2xROs7DBOiAY9K2bTABOmCL0nEeJkAHHJO2bYMJ/JsDXwAAAP//O6Ft4wAAAAZJREFUAwAEbTTHxyUArgAAAABJRU5ErkJggg==", "CRC": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAoklEQVR4AeyTIQ6AMBRDm+/QaO6B3O6M3yT3QKORwAFmSMOWJiWpIel+ft9vANutrHcBSH9eYDQ+fQIpzVBWlLJCWfonNLqE7HwTYBNk/XHVCmXFkTOU5Q6wN8z6TYBNkPWbAJsg6zcBNkHW/4EAO+ofv/4CU0pQViylQFn6J/RPtfq9agL9sm5PilpPKCty3qEsd6B9mf3+mkC/rNuT5Ak8AAAA//+oBnRTAAAABklEQVQDAMt6kfcFyzMLAAAAAElFTkSuQmCC", "UYU": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAADr0lEQVR4AeyWX2gcVRTGf3Nndza7k02zu7bFFpvQLWm1prEmwTYaK/gntkVqRYkUfRJFUBAEH/TNBxWx4ouiL/bFB1vrgyA2JKCSVI2RxKQ22FCT6GqbNjTbuH+zOzuz48zChi6pkEA6k4UOc++duZx7zvfNd889I8wqvwRVfi2LQDqdJJPJrEmq/0sgHo8zNvR1CfT0xGmmz/+IUUhwuu8jisViaX4tdEsIpNMpNC2LaRaJnz9KIR/HzE1DfpKx/ndYf0sdQgjy+YylSrqCQyqrI+094WhbQkBRfPQcfxXZuERkczsTAy9S1CbRUueQMn34FA/zs6P0fPEaXq9SQcCNlwoChmGgKAr3H3yD0d6nUDxJUrO9SAujiPQ36NkpCulxzvQd4YGDr5NIJLC3mhvAyzErCPz0/XHGhz9j/vIQm3Y8R+HKlwhJopibQs//i09tYOHix0QaD/PX2WOc/fYFZmK/ln25MlYQuHffAQqZiyT/fJ/E5FvkpSayOQipeSL1ElfnYiTTBqnYh8gLg3Qe/pTmux9eBB4MeDAHux1tiwTs5B0/8zPCuw7d147Xtx4t+4cFTqJ/WOO7oQKykFACYfyhdgzfnfw+fILfRnqtZM5Ydu7cohxWkiQkWS6dMB6PgqTcZpEIsqdFYX+nwuMP+mjdqaDlkpjaPxiGjpAFkkUKzLIbx0dRjqiqtTTvfoTtLU9YSTtCLjFiKXCV2KUCsRmDqb91LswWLAW2W/kwCwsjFHJz7GzuwF5b9uP0uEjADjz2Sw/9J58EOUJw89PU1XrI6o1W4ZLQigErH0xqmKAu+ibh6CvUBBsY/KHPXlpqrteBLdvuoe2xr9jS9gFzFwbwb3qeYn4aXyCCJxDF0E2Ujc8yc+4T6jfu5Y7WZ9jTeagE3q2uQoFwOEwgEKD/1Lvc1XUS2d+IXNuCoXahBFtR6jvQjDC7uz5n4NTbVsXWkGXZLeyluBUE7Bld1znQfZT6Dc3k8gZi3SG8ahNKsInb9x3jyuUpTG8D+7vfw7a117jZlhBQVdWqxn4MqyrPp2BXx0uImij4tuH138qG6BEkSbJsAiW1rgUfdLMOXAvEfra3xn0PvYyQa9i6o5OtTR32NLvaHiUUCpWe10InlgNCVeuso1JdjqnjNssi4DiqFQQUTv+/r3a8FSiwgs/ioOlNAg5+7OuGEk7/v692vJtb6Lq6OjhZ/Qqs9rnstL/qV8DB7XpDQlW/Aqt9Ljvtr/oVuCEb00GnVa/AfwAAAP//kCzxJAAAAAZJREFUAwDd9Ku2v2CivQAAAABJRU5ErkJggg==", "CZK": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAABO0lEQVR4AdTROQrCQBgF4J+cQAsrT2KpF3EBPYjLDbyCoGKjtVjoGVwqsbFSUcEFEVGeEDCExCwzmf8feAQCCfO9ZxXr3ffueHlLPdZotqBctU3D6ZwkHguXPpxvVG72qdTo0f50xSsx+QLs20pcwwEARNoaLgAQiJQ1PAFASFjDFwAEwnmNQAAguK4RGAAEwm2N0AAgOK0RCQAEwmGNWAAgTK8RGwAEYmoNZQAgTKyhFAAEkuQaWgBAJLWGNgAQiO41tAOAeO0PtK3UaJXJKo92QP64ps5yQIXzBhbl0QZIPe/UXI+ptZlQ+vVQfnH7hyEA9if/n7pb/72BUkBSrWsBJNm6UoCJ1pUBTLUeG2C69VgADq1HAnBqPTSAW+uBAVxbDwTg3LovQELrngAprbsA0lp3ACS2/gv4AAAA///EJs8VAAAABklEQVQDAKEPzO5oFAUOAAAAAElFTkSuQmCC", "DKK": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAA00lEQVR4AeyTsQ3CQBAEXxd/QA4t2AkuCiqAEqACuwDohcAkuAWQG/jciPSfwNqVbJ20L11gy7fe27m3x6ae0Bq7+5Sfsb3BeogPC86PBlgboAiIAJmAVogMkG4XATpCUkAEyADpdhGgIyQFbHc+BrRiUxW/j00N6yE+bHs6BLTi/t8AFayH+NAdKHZo4Rf+CXyuXUArPYci79QPsB7iw96XNsyr8ruf2XyC1L9gPcSH/xXKE/T2LAJrExMBESAT0AqRAdLtIkBHSAqIABkg3e6ewBcAAP//qE59kAAAAAZJREFUAwBFA3NekC8r/gAAAABJRU5ErkJggg==", "HUF": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAhklEQVR4AeySwQmAQAwEzyvCJnz7sEkL820TVqEtBJYlLM5BfsnCzey89/VNnjnCHx/oFogBDIgEqJAIUD7HgIxQDMg3sF3PSJ58A2IF288x0K0AAxgQCfypQiIq0zkGTGDLsfM4l5E8VKjs2rSIARPYciwGyqhMixgwgS3HYqCMyrQYb+ADAAD//9vwXdgAAAAGSURBVAMADXrlCUe74TgAAAAASUVORK5CYII=", "RON": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAAiElEQVR4AeySwQnAMBDDQifoCh2h+3a2rHKdwQhTCgrc7+wQKce6nyEzew2ZfZ1D5lg/Pz7ga4Ea0AAk4BeCAHFcAxghLNAABIjjGsAIYYEGIEAc1wBGCAs0AAHieGAA31Up8AEVrEGpBgJYlVUNVLAGpRoIYFVWNVDBGpRqIIBVWdVABWtQ+gIAAP//zKX36AAAAAZJREFUAwBQ22up1bAXPQAAAABJRU5ErkJggg=="};
function flag(el,c){
 if(el.dataset.sccFlag===c)return;el.dataset.sccFlag=c;
 el.style.backgroundImage=flags[c]?'url('+flags[c]+')':'none';
 el.classList.toggle('scc-flag',!!flags[c]);
}
panel.dir=ar?'rtl':'ltr';
function item(tag,text,parent=panel){
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
}
item('strong','Farq');
const intro=item('p',tx('اختر العملة اللي تبي تشوف الأسعار فيها. تقدر تغيّرها لاحقًا من زر العملة.','Choose your display currency. You can change it later using the currency button.'));
function normalizeName(s){
 return s.toLowerCase().normalize('NFKD').replace(/\p{M}|ـ/gu,'').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/(^|\s)ال/g,'$1').trim();
}
const namers=['currency','region'].map(type=>['ar','en',lang].map(lang=>new Intl.DisplayNames(lang,{type})));
const currencies=codes.slice().sort().map(c=>{
 const names=namers[0].map(n=>n.of(c).replace('جنيه لبناني','ليرة لبنانية'));
 const countries=namers[1].map(n=>n.of(c.slice(0,2)));
 const symbol=aliases[codes.indexOf(c)].split('|')[0];
 const title=c+' · '+names[2]+' ('+symbol+')';
 const extra={UAH:'هريفنيا غريفنا هريفنا اوكراني',CNY:'يوان صيني رنمينبي',USD:'دولار امريكي',SAR:'ريال سعودي'}[c]||'';
 return {c,title,search:normalizeName([c,...names,...countries,extra,...aliases[codes.indexOf(c)].split('|')].join(' '))};
});
function selectRow(label,value,auto){
 const row=item('section','');
 const el=item('select','',row);
 el.id=auto?'scc-from':'scc-to';
 const caption=item('label',label,row);caption.htmlFor=el.id;row.prepend(caption);
 if(auto)el.add(new Option(tx('تلقائي','Auto'),'auto'));
 if(!auto&&!value){
  const placeholder=new Option(tx('اختر العملة','Choose a currency'),'');
  placeholder.disabled=true;el.add(placeholder);
 }
 const list=currencies.filter(o=>!auto||!displayOnly.includes(o.c));
 for(const {title,c} of list)el.add(new Option(title,c));
 const input=item('input','',row);input.type='search';input.dir='auto';
 input.placeholder=tx('ابحث بالعملة أو البلد أو الرمز','Search currency, country or code');
 input.setAttribute('aria-label',label+' — '+input.placeholder);
 const results=item('section','',row);results.className='scc-results';
 function reset(){input.value='';results.replaceChildren()}
 input.oninput=()=>{
  results.replaceChildren();
  const q=normalizeName(input.value);
  if(!q)return;
  const matches=list.filter(o=>o.search.includes(q));
  if(!matches.length)item('span',tx('لا توجد نتائج','No matches'),results);
  for(const {c,title} of matches){
   const pick=item('button',title,results);flag(pick,c);pick.type='button';
   pick.onclick=()=>{el.value=c;el.onchange();el.focus()};
  }
 };
 input.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}
  if(e.key==='Escape'&&input.value){e.stopPropagation();reset()}
 };
 el.value=value;flag(el,value);el.onchange=()=>{reset();flag(el,el.value);apply()};return el;
}
const from=selectRow(tx('عملة المتجر','Store currency'),source,true);
const choices=item('section','');choices.className='scc-choices';
function suggest(show){
 const codes=show?[...candidates]:[];
 const id=codes.join(' ');
 if(choices.dataset.current===id)return;
 choices.dataset.current=id;choices.replaceChildren();
 if(!codes.length)return;
 item('p',tx('رمز مشترك، اختر عملة المتجر','Shared symbol. Choose store currency.'),choices);
 for(const code of codes){
  const pick=item('button',code,choices);pick.type='button';flag(pick,code);
  pick.title=currencies.find(x=>x.c===code).title;
  pick.onclick=()=>{from.value=code;from.onchange()};
 }
}
const to=selectRow(tx('عرض الأسعار بـ','Convert to'),target,false);
const save=item('button',tx('حفظ وبدء التحويل','Save and start'));
save.type='button';save.id='scc-save';
save.onclick=()=>{
 if(!codes.includes(to.value))return;
 setup=false;enabled=true;apply();
 try{localStorage.setItem('scc-setup-v1','done')}catch{}
 showPanel(false);
};
const options=item('details','');
item('summary',tx('تخصيص العرض','Appearance'),options);
function setting(id,title,values,initial){
 const label=item('label',title,options);
 const el=item('select','',label);el.id='scc-'+id;
 for(const [value,text] of Object.entries(values))el.add(new Option(text,value));
 el.value=Object.hasOwn(values,prefs[id])?prefs[id]:initial;
 el.onchange=apply;return el;
}
const tint=item('input','',item('label',tx('لون السعر','Price color'),options));
tint.type='color';tint.id='scc-color';tint.value=/^#[0-9a-f]{6}$/i.test(prefs.tint)?prefs.tint:'#8bffd4';
tint.onchange=apply;
const size=setting('size',tx('حجم الخط','Font size'),{11:'11 px',12:'12 px',14:'14 px',16:'16 px',18:'18 px'},'12');
const pos=setting('pos',tx('الموقع','Position'),{replace:tl('بدل السعر','Replace price','Reemplazar precio','替换原价'),after:tx('بعد السعر','After price'),before:tx('قبل السعر','Before price'),below:tx('تحت السعر','Below price')},'replace');
const decimals=setting('digits',tx('الكسور','Decimals'),{auto:tx('تلقائي','Auto'),0:tx('تقريب لأقرب عدد صحيح','Round to integer'),2:tx('منزلتان','Two decimals')},'auto');
const second=setting('second',tl('عملة ثانية مع السعر','Second currency','Segunda moneda','第二货币'),{off:tx('إيقاف','Off'),...Object.fromEntries(currencies.map(o=>[o.c,o.title]))},'off');
const themeMode=setting('theme',tx('المظهر','Look'),{auto:tx('تلقائي حسب الثيم','Match my theme'),manual:tx('يدوي','Manual')},'auto');
const watchMode=setting('watch',tl('سجل السعر في صفحة اللعبة','Price history on game pages','Historial de precios en el juego','游戏页价格记录'),{on:tl('تشغيل','On','Activado','开启'),off:tx('إيقاف','Off')},'on');
const alertMode=setting('alerts',tl('تنبيه السعر في صفحة اللعبة','Price alert on game pages','Alerta de precio en el juego','游戏页降价提醒'),{on:tl('تشغيل','On','Activado','开启'),off:tx('إيقاف','Off')},'on');
const budgetMode=setting('budget',tl('تبويب ميزانيتك','Budget tab','Pestaña Gastos','预算标签'),{on:tl('إظهار','Show','Mostrar','显示'),off:tl('إخفاء','Hide','Ocultar','隐藏')},'on');
const resetButton=item('button',tx('استعادة الإعدادات الافتراضية','Reset settings'),options);
resetButton.type='button';resetButton.id='scc-reset';
resetButton.onclick=()=>{familyToggle.checked=true;accToggle.checked=false;resetStores();resetDemo();resetWants();resetDeals();resetHelpers();resetWorth();resetCards();resetTagColors();try{localStorage.removeItem(boughtKey);localStorage.removeItem('farq-family-off');localStorage.removeItem('farq-accounts')}catch{}
 unsaved.clear();
 try{for(const k of [key,'scc-prefs-v1','scc-setup-v1','scc-cache-v1','scc-update-mode',spendKey,'scc-basket-v1','scc-fold-v1'])localStorage.removeItem(k)}catch{}
 wipeSpend();hideBudget();dropWatch();dropBasket();
 stopPreview();previewPrices.clear();regionCache.clear();stock.clear();cacheEpoch++;
 try{for(const k of ['scc-region-prices','scc-stock'])sessionStorage.removeItem(k);sessionStorage.removeItem('scc-preview-prices');sessionStorage.removeItem('scc-preview-times')}catch{}
 saveMode('notify');if(betaToggle.checked)saveBeta(false);
 setup=true;enabled=true;source='auto';target='';from.value='auto';
 if(!to.querySelector('option[value=""]')){
  const o=new Option(tx('اختر العملة','Choose a currency'),'');o.disabled=true;to.add(o,0)
 }
 to.value='';region.value='ua';extraRegions=[];renderExtraRegions();badgeMode.value='convert';themeMode.value='auto';watchMode.value='on';alertMode.value='on';budgetMode.value='on';size.value='12';second.value='off';pos.value='replace';decimals.value='auto';tint.value='#8bffd4';
 for(const field of panel.querySelectorAll('input[type=search]')){field.value='';field.oninput()}
 options.open=false;serial++;busy=false;fx=null;failed=false;next=0;clear();observe();design();status();showPanel(true);
};
const badgeStyle=document.createElement('style');document.head.append(badgeStyle);
function design(){
 const color=tint.value;
 const light=[1,3,5].reduce((v,n,i)=>v+parseInt(color.slice(n,n+2),16)*[.299,.587,.114][i],0)>145;
 const side=pos.value==='before'?'before':'after';
 // Long prices wrap inside sale cards instead of stretching them.
 badgeStyle.textContent='.sale_capsule{min-width:0}.sale_capsule .discount_block,.sale_capsule .discount_prices{min-width:0}.sale_capsule .discount_prices:has([data-scc]){flex-wrap:wrap;justify-content:flex-end}.sale_capsule [data-scc]{white-space:normal;text-align:end}[data-scc]:not([data-scc-only])::'+side+'{content:attr(data-scc);direction:ltr;unicode-bidi:isolate;vertical-align:middle;white-space:nowrap;margin:1px 5px;padding:2px 6px;border-radius:4px;font:600 '+size.value+'px/1.4 Arial,sans-serif;display:'+(pos.value==='below'?'block':'inline-block')+';background:'+(light?'#112d35':'#edf6fa')+';color:'+color+'}.giftcard_text[data-scc]::'+side+'{position:absolute;top:13px;right:0;margin:0}'+
  '[data-scc][data-scc-only]{font-size:0!important}'+['before','after'].map(s=>'[data-scc][data-scc-only='+s+']::'+s+'{content:attr(data-scc);direction:ltr;unicode-bidi:isolate;white-space:nowrap;font-size:var(--scc-size)}').join('')+'[data-scc][data-scc-only=before][data-scc-cut]::before,[data-scc][data-scc-only=after][data-scc-cut]::after{text-decoration:line-through}[data-scc][data-scc-two]::before,[data-scc][data-scc-two]::after{white-space:pre;text-align:right;line-height:1.3}[data-scc-two][data-scc-only=before]::before,[data-scc-two][data-scc-only=after]::after{display:inline-block}';
}
design();

const description=item('div','');
const toggle=item('button','');toggle.type='button';
const retry=item('button',tx('إعادة المحاولة','Retry'));retry.type='button';
const credit=item('a','');
function creditFor(p){const cdn=p==='cdn';credit.textContent=cdn?'Rates by fawazahmed0/exchange-api':'Rates by ExchangeRate-API';credit.href=cdn?'https://github.com/fawazahmed0/exchange-api':'https://www.exchangerate-api.com/'}
creditFor('');credit.target='_blank';credit.rel='noopener noreferrer';
const updates=item('details','');
const titleUpdates=item('summary',tx('التحديثات','Updates')+' · 1.7.0',updates);
const policy=item('select','',updates);
policy.setAttribute('aria-label',tx('طريقة التحديث','Update mode'));
for(const [v,a,b] of [['notify','تنبيه فقط','Notify only'],['auto','تثبيت تلقائي','Automatic updates'],['manual','فحص يدوي فقط','Manual only']])policy.add(new Option(tx(a,b),v));
policy.disabled=true;
const betaLabel=item('label',tl('تحديثات بيتا','Beta updates','Actualizaciones beta','测试版更新'),updates);
const betaToggle=item('input','',betaLabel);betaToggle.type='checkbox';betaToggle.id='scc-beta';betaToggle.style.cssText='width:17px;height:17px;margin:0;accent-color:#8cb8da';
betaLabel.hidden=true;
const report=item('p','',updates);
const checkNow=item('button',tx('فحص التحديثات','Check for updates'),updates);
const updateNow=item('button',tx('تحديث الآن','Update now'),updates);
const restartNow=item('button',tl('إعادة تشغيل ستيم','Restart Steam','Reiniciar Steam','重启 Steam'),updates);
checkNow.type=updateNow.type=restartNow.type='button';updateNow.hidden=restartNow.hidden=true;
let updateBusy=false,updateMark='';
const messages={
 unsupported:tx('التحقق الآمن غير متاح. استخدم المثبّت.','Secure verification unavailable. Use Setup.'),
 restored:tx('تم استرجاع النسخة السابقة. أعد تشغيل ستيم.','Previous version restored. Restart Steam.'),
 idle:tx('لم يتم الفحص','Not checked'),
 rejected:tx('رُفض التحديث لأن التوقيع أو بيانات الملف غير صالحة.','Update blocked. Invalid signature or package.'),
 current:tx('نسختك محدّثة','Up to date'),
 available:tx('يتوفر تحديث','Update available'),
 installed:tx('تم التثبيت. أعد تشغيل ستيم لتفعيل التحديث.','Installed. Restart Steam to activate.'),
 offline:tx('تعذر الوصول إلى بيانات التحديث.','Update feed unavailable.'),
 blocked:tx('تعذر التحقق من مسار الملفات. لم يكتمل التحديث. حدّث Millennium أو استخدم المثبّت.','Cannot verify the installation path. Update Millennium or use Setup.'),
 recovery:tx('تعذر تأكيد استرجاع جميع الملفات. أُوقف التحديث. أعد تثبيت الإضافة من GitHub قبل إعادة تشغيل ستيم.','Restore could not be verified. Updates paused. Reinstall from GitHub before restarting Steam.'),
 failed:tx('تعذر التثبيت. تحقق من صلاحيات المجلد.','Install failed. Check folder permissions.')
};
async function backendCall(name){
 const r=await MILLENNIUM_API.callable((m,args)=>askBackend(m,args),name)();
 return typeof r==='string'?JSON.parse(r.trim().startsWith('{')?r:atob(r)):r;
}
let openUpdates=()=>{updates.open=true};
let storedMode='notify',modeSequence=0,modeLost=false;
const modeError=tx('تعذر قراءة أو حفظ طريقة التحديث','Could not read or save update mode');
async function saveMode(next){
 const seq=++modeSequence;
 policy.disabled=true;
 try{
  const result=await backendCall(({manual:'ManualUpdates',auto:'AutomaticUpdates',notify:'NotifyUpdates'})[next]||'GetUpdateMode');
  if(seq!==modeSequence)return;
  if(!['manual','auto','notify'].includes(result.mode))throw Error();
  if(result.mode==='notify'&&!next){
   let legacy;
   try{legacy=localStorage.getItem('scc-update-mode')}catch{}
   if(legacy==='manual')return saveMode('manual');
  }
  try{localStorage.removeItem('scc-update-mode')}catch{}
  storedMode=policy.value=result.mode;modeLost=false;if(report.textContent===modeError)report.textContent='';
  betaToggle.checked=result.beta===true;if(betaToggle.checked)betaLabel.hidden=false;
  if(next&&storedMode!=='manual')updater('CheckUpdates');
 }catch{
  if(seq===modeSequence){modeLost=true;policy.value=storedMode;report.textContent=modeError}
 }finally{if(seq===modeSequence)policy.disabled=false}
}
async function restartSteam(){
 restartNow.disabled=true;report.textContent=messages.installed;
 let wait=0;
 try{
  const {restart}=await backendCall('RestartSteam');
  if(restart==='busy')report.textContent=tl('فيه لعبة شغالة. اقفلها ثم أعد تشغيل ستيم.','A game is running. Close it, then restart Steam.','Hay un juego abierto. Ciérralo y reinicia Steam.','有游戏正在运行，请关闭后再重启 Steam。');
  else if(restart==='ok'){wait=20000;report.textContent=tl('جاري إعادة تشغيل ستيم…','Restarting Steam…','Reiniciando Steam…','正在重启 Steam…')}
 }catch{}
 finally{setTimeout(()=>{restartNow.disabled=false},wait)}
}
restartNow.onclick=e=>{if(e.isTrusted)restartSteam()};
let offlineTimer;
async function updater(method){
 if(updateBusy)return;
 updateBusy=checkNow.disabled=updateNow.disabled=true;
 report.textContent=tx('جارٍ التنفيذ…','Working…');
 try{
  let value=await backendCall(method);
  if(value.state==='available'&&storedMode==='auto')value=await backendCall('AutoInstall');
  if(!Object.hasOwn(messages,value.state))throw Error();
  clearTimeout(offlineTimer);
  if(value.state==='offline'&&storedMode!=='manual')offlineTimer=setTimeout(scheduledCheck,300000);
  report.textContent=messages[value.state]+(value.updateVersion?' · \u2066'+value.updateVersion+(value.beta?' Beta '+value.beta:'')+'\u2069':'');
  updateNow.hidden=!['available','failed'].includes(value.state);
  updateMark=['blocked','recovery','restored','unsupported'].includes(value.state)?' ⚠':value.state==='installed'?' ↻':!updateNow.hidden?' ↑':'';
  if(updateMark)updates.open=true;
  restartNow.hidden=value.state!=='installed';
  status();
 }catch{report.textContent=messages.offline}
 finally{updateBusy=checkNow.disabled=updateNow.disabled=false}
}
async function saveBeta(on){
 betaToggle.disabled=true;
 try{
  while(updateBusy)await new Promise(r=>setTimeout(r,100));
  const result=await backendCall(on?'BetaOn':'BetaOff');
  betaToggle.checked=result.beta===true;
  if(!on)betaLabel.hidden=true;
  await updater('CheckUpdates');
 }catch{betaToggle.checked=!on;report.textContent=tx('تعذر قراءة أو حفظ طريقة التحديث','Could not read or save update mode')}
 finally{betaToggle.disabled=false}
}
betaToggle.onchange=e=>{if(e.isTrusted)saveBeta(betaToggle.checked)};
document.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.repeat||panel.hidden||setup||!e.ctrlKey||!e.altKey||e.shiftKey||e.code!=='KeyB')return;
 e.preventDefault();
 betaLabel.hidden=!betaLabel.hidden&&!betaToggle.checked;
 if(!betaLabel.hidden)openUpdates();
});
policy.onchange=e=>{if(e.isTrusted)saveMode(policy.value);else policy.value=storedMode};
checkNow.onclick=()=>updater('CheckUpdates');
updateNow.onclick=e=>{if(e.isTrusted)updater('InstallUpdate')};
function scheduledCheck(){
 if(allowed()&&!document.hidden&&!policy.disabled)updater('PollUpdates');
}
if(allowed())saveMode();
setTimeout(scheduledCheck,3500);
setInterval(scheduledCheck,21600000);

const close=item('button',tx('إغلاق','Close'));close.type='button';
function showPanel(on){
 if(!on&&setup&&!panel.hidden){dismissed=true;try{localStorage.setItem('scc-setup-v1','later')}catch{}}
 panel.hidden=!on;if(on){refreshCurrencyPanel();renderBudget();if(modeLost&&!policy.disabled)saveMode()}else hideBudget();button.setAttribute('aria-expanded',String(on))}
close.onclick=()=>showPanel(false);
button.onclick=()=>showPanel(panel.hidden);
document.addEventListener('keydown',e=>{if(e.key==='Escape')showPanel(false)});
toggle.onclick=()=>{enabled=!enabled;apply()};
retry.onclick=()=>{next=0;failed=false;sync()};
function apply(){
 design();safeTheme();
 if(setup){status();return}
 source=from.value;target=to.value;
 try{localStorage.setItem(key,enabled?'on':'off');localStorage.setItem('scc-prefs-v1',JSON.stringify({source,target,tint:tint.value,size:size.value,pos:pos.value,digits:decimals.value,second:second.value,region:region.value,regions:extraRegions,badge:badgeMode.value,theme:themeMode.value,watch:watchMode.value,budget:budgetMode.value,alerts:alertMode.value}))}catch{}
 serial++;busy=false;failed=false;errors=0;next=0;clear();observe();
 if(!enabled)fx=null;
 if(enabled&&valid()){next=Math.min(fx.expires,fx.fetched*1000+(fx.partial?300000:3600000));rescan()}
 sync();status();
}
function status(){
 creditFor(fx?.provider);
 flag(from,from.value==='auto'?detected:from.value);flag(to,to.value);
 intro.hidden=save.hidden=!setup;toggle.hidden=setup;regionLabel.hidden=modeLabel.hidden=setup;extraWrap.hidden=setup||region.value==='off';
 save.disabled=!to.value;
 if(second.dataset.not!==to.value){second.dataset.not=to.value;for(const o of second.options)o.disabled=o.value===to.value}
 if(setup){
  suggest(false);
  if(button.textContent!==tx('العملة','Currency'))button.textContent=tx('العملة','Currency');button.title='Farq';
  retry.hidden=true;description.textContent='';refreshCurrencyPanel();return;
 }
 const code=source==='auto'?detected:source;
 const needs=source==='auto'&&!code&&ambiguous;
 const actual=source!=='auto'&&!marked.size?metadata()||storeCur:'';
 const wrong=!!actual&&actual!==source;
 suggest(needs&&enabled&&valid());
 const rateMissing=valid()&&(missing||!fx.rates[target]||(code&&code!==target&&!fx.rates[code]));
 const lost=enabled&&(cartLost>2||Object.values(faults).some(n=>n>2));
 const v=!enabled?'OFF':failed||rateMissing||wrong||lost?'⚠':!valid()?'…':needs?'?':'✓';
 const set=(e,t)=>{if(e.textContent!==t)e.textContent=t};
 set(button,target+' '+v+updateMark);
 set(toggle,enabled?tx('إيقاف العرض','Hide conversions'):tx('تفعيل العرض','Show conversions'));
 retry.hidden=!failed;
 set(from.options[0],tx('تلقائي','Auto')+(detected?' · '+detected:''));
 let t=!enabled?tx('متوقف','Disabled'):failed?tx('تعذّر تحديث الصرف','Rates unavailable'):!valid()?tx('جاري التحديث','Loading rates'):rateMissing?tx('سعر الصرف غير متوفر','Missing rate'):needs?tx('رمز مشترك، اختر عملة المتجر','Shared symbol. Choose store currency.'):code===target?tx('العملتان متطابقتان','Same currency'):code?'1 '+code+' ≈ '+Number((fx.rates[target]/fx.rates[code]).toPrecision(6))+' '+target:tx('حسب رمز السعر','By price symbol');
 if(valid()&&failed)t='⚠ '+tx('أسعار محفوظة','Saved rates');
 if(valid()&&fx.provider==='cdn')t+=' · '+tx('مصدر احتياطي','Backup source');
 if(valid())t+=' · '+new Date(fx.stamp).toISOString().slice(0,10);
 if(enabled&&valid()&&wrong)t='\u26a0 '+source+' \u2260 '+actual+' \u00b7 '+tx('عملة المتجر غلط، اختر تلقائي','Wrong store currency, choose Auto');
 if(lost)t='⚠ '+tl('فيه شي من فرق ما قدر يقرأ هذي الصفحة. يمكن Steam غيّرها. أعد تحميلها، وإذا ما ضبطت انتظر تحديث فرق.','Part of Farq could not read this page. Steam may have changed it. Reload it, and if that does not help, wait for a Farq update.','Una parte de Farq no pudo leer esta página. Puede que Steam la haya cambiado. Recárgala y, si sigue igual, espera una actualización de Farq.','Farq 的部分功能无法读取此页面，Steam 可能已更改页面。请重新加载；如仍无效，请等待 Farq 更新。');
 button.title=t;
 if(valid()&&code&&!wrong&&!lost&&!failed&&!missing&&enabled&&code!==target&&fx.rates[code]&&fx.rates[target])set(description,(fx.provider==='cdn'?tx('مصدر احتياطي','Backup source')+' · ':'')+new Date(fx.stamp).toISOString().slice(0,10));
 else set(description,t);
 refreshCurrencyPanel();
}
function rescan(){
 clear();candidates.clear();missing=false;detected='';ambiguous=false;detected=infer();observer.takeRecords();branch(document.body);status()
}

// Read every price first, then write. Mixing the two makes the browser lay out the whole page again for each price.
let writes=null;
const later=f=>{if(writes)writes.push(f);else f()};
function batch(run){
 if(writes)return run();
 writes=[];
 try{run()}finally{
  const list=writes,before=list.length?observer.takeRecords():[];writes=null;
  for(const f of list)try{f()}catch{}
  // Our own changes only touch attributes and are not news
  if(list.length)before.push(...observer.takeRecords().filter(r=>r.type!=='attributes'));
  if(before.length)mutations(before);
 }
}
function clear(){
 for(const e of marked)unmark(e);
 pending.clear();
}
// Off unless the user picks a second currency.
const alsoIn=n=>{const c=second.value;return c==='off'||c===target||!fx.rates[c]?'':money(n*fx.rates[c]/fx.rates[target],c)};
// Some price bars have a fixed height that cuts the second line off. Those get both prices on one line.
const stacked=new Set(),oneLine=new WeakSet();
function clipped(e){
 // Search rows have room below the price but not beside it.
 if(e.closest('.search_result_row'))return false;
 const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect(),low=Math.max(a.bottom,b.bottom);
 if(!b.height)return false;
 for(let p=e.parentElement,i=0;p&&p!==document.body&&i<12;p=p.parentElement,i++){
  const spill=p.clientHeight?p.scrollHeight-p.clientHeight:0;
  // A row with a fixed height lets the extra line spill over the next one.
  if(i<5&&spill>6)return true;
  if(!/hidden|clip/.test(getComputedStyle(p).overflowY))continue;
  const box=p.getBoundingClientRect();
  if((p===e.parentElement?a.bottom:low)>box.bottom+1||a.top<box.top-1||i<5&&spill>1)return true;
 }
 return false;
}
function unstack(){
 const list=[...stacked].filter(e=>marked.has(e)&&e.isConnected&&clipped(e));stacked.clear();
 for(const e of list){oneLine.add(e);e.setAttribute(attr,e.getAttribute(attr).replace('\n',' · '))}
}
function unmark(e){
 if(!marked.delete(e))return;
 later(()=>{
  for(const a of [attr,'data-scc-only','data-scc-cut','data-scc-two'])e.removeAttribute(a);
  e.style.removeProperty('--scc-size');
 });
}
// Replacing keeps Steam's text in the page and only hides it. Pages where money is paid always keep Steam's own price.
const replacing=()=>pos.value==='replace'&&badgeMode.value==='convert'&&!/^\/(?:cart|account|itemstore|steamaccount|digitalgiftcards)(?:\/|$)/i.test(location.pathname);
const drawn=(e,side)=>{const c=getComputedStyle(e,side);return c.content!=='none'&&c.position==='absolute'&&parseFloat(c.height)<=3&&parseFloat(c.width)>10};
const cut=e=>!!e.closest('.discount_original_price,.original_price,del,s,strike')||getComputedStyle(e).textDecorationLine.includes('line-through')||drawn(e,'::before')||drawn(e,'::after');
function replace(e){
 if(e.hasAttribute(attr)&&e.dataset.sccOnly)return true;
 const side=['after','before'].find(s=>['none','normal'].includes(getComputedStyle(e,'::'+s).content));
 if(!side||e.childElementCount)return false;
 const size=getComputedStyle(e).fontSize;
 let struck=false;
 for(let p=e;p&&p!==document.body;p=p.parentElement)if(getComputedStyle(p).textDecorationLine.includes('line-through')){struck=true;break}
 later(()=>{e.style.setProperty('--scc-size',size);e.dataset.sccOnly=side;if(struck)e.dataset.sccCut=''});
 return true;
}
const ours='#scc-options,#scc-panel,#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket,#scc-limit,#scc-alert,#scc-share,#scc-preview,#scc-gap,#farq-bought,#farq-acc-card,.farq-acc-tag,.farq-store-card,.farq-store-tag,.farq-demo,.farq-wants,#farq-deals,#farq-deals-open,#farq-cards';
function eligible(e){
 if(e.closest(ours))return false;
 if(e.closest(sel.skip))return false;
 const css=getComputedStyle(e);
 // The wishlist draws the strike line itself instead of using text-decoration.
 if(drawn(e,'::before')||drawn(e,'::after'))return false;
 for(let p=e;p&&p!==document.body;p=p.parentElement){
   const c=getComputedStyle(p);
   // A faded price is an old one, but a faded slide or card with a picture is only waiting its turn.
   if(c.textDecorationLine.includes('line-through')||Number(c.opacity)<.65&&!p.querySelector('img,video'))return false;

 }
 if(/^\/cart(?:\/|$)/i.test(location.pathname)){
   const rgb=css.color.match(/[\d.]+/g);
   if(rgb&&(Math.max(...rgb.slice(0,3).map(Number))<168||Number(rgb[3])<.7))return false;
   if(parseFloat(css.fontSize)<13 && [...e.parentElement.children].filter(x=>parsePrice(x.textContent)).length>=2)return false;
 }
 return true;
}
function inspect(e){
 if(!e||e===button)return;
 // A wrong number is worse than none.
 try{mark(e)}catch{unmark(e)}
}
function mark(e){
 let value=null;
 for(const n of e.childNodes)if(n.nodeType===3){
   const v=parsePrice(n.data);
   if(v!==null){if(value!==null){value=null;break}value=v}
 }
 if(!value&&e.childElementCount>0&&e.childElementCount<=3&&e.childNodes.length<=5&&
    [...e.children].every(n=>n.childElementCount===0&&/^(SPAN|B|I|EM|STRONG|SMALL|BDI|SUP)$/.test(n.tagName))&&
    ![...e.childNodes].some(n=>parsePrice(n.textContent))){
   const text=e.textContent;
   if(text.length<=85&&[...e.childNodes].some(n=>marks.has(token(n.textContent))))value=parsePrice(text);
 }
 // "Under 30 SR" on headings and buttons: the price is one or two words of a short text
 const phrase=!value&&e.matches('.underten h2,.btnv6_white_transparent>span')&&e.textContent.length<=40;
 if(phrase){
  const w=e.textContent.trim().split(/\s+/),i=w.findIndex(x=>/[0-9٠-٩]/.test(x));
  if(i>=0)value=parsePrice(w.slice(i,i+2).join(' '))||parsePrice(w.slice(Math.max(0,i-1),i+1).join(' '))||parsePrice(w[i]);
 }
 // Most texts with a digit are no price at all
 if(!value&&!marked.has(e)||e.closest(ours))return;
 if(value&&value.code!==target&&(!fx.rates[target]||!fx.rates[value.code])){missing=true;value=null}
 const same=value&&value.code===target;
 // The struck price from before a discount only changes together with the new one.
 const swap=value&&!phrase&&!same&&replacing();
 let struck=false;
 if(swap&&!e.closest(ours)){
   struck=cut(e);
   if(!struck)for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(getComputedStyle(p).textDecorationLine.includes('line-through')){struck=true;break}
 }
 const old=struck;
 if(value===null||same&&badgeMode.value!=='region'||!(old?replace(e):eligible(e))){
   unmark(e);
   return;
 }
 const amount=same?value.n:value.n*fx.rates[target]/fx.rates[value.code];
 const rb=regionBadge(e,value);
 if(same&&!rb){unmark(e);return}
 const hidden=swap&&(old||replace(e));
 if(swap&&!hidden&&!e.hasAttribute(attr)&&!['none','normal'].includes(getComputedStyle(e,'::after').content)){unmark(e);return}
 // The store's own price is only worth repeating when it has been replaced.
 const extra=rb||old||value.code===second.value&&!hidden&&!e.dataset.sccOnly?'':alsoIn(amount);
 const label=rb||(old?'':'≈ ')+money(amount,target)+(extra&&(oneLine.has(e)||e.closest('.game_purchase_action')?' · ':'\n')+extra);
 if(label.includes('\n')){if(!stacked.size)requestAnimationFrame(unstack);stacked.add(e)}
 later(()=>{e.toggleAttribute('data-scc-two',!!extra);if(e.getAttribute(attr)!==label)e.setAttribute(attr,label)});
 marked.add(e);
}
function branch(e){
 if(!e.isConnected||e===button)return;
 const unique=new Set([e]);
 const walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
 let node;
 while(node=walk.nextNode())if(/[0-9٠-٩]/.test(node.data)){
  const parent=node.parentElement;
  unique.add(parent);
  if(parent.parentElement&&parent.parentElement.childElementCount<=3)unique.add(parent.parentElement);
 }
 batch(()=>{for(const el of unique)inspect(el)});
}
function mutations(records){
 if(!allowed()){sync();return}
 if(!enabled||!valid())return;
 batch(()=>{for(const r of records){
   if(button.contains(r.target)||panel.contains(r.target))continue;
   const t=r.target.nodeType===1?r.target:r.target.parentElement;
   if(t&&t.closest(ours))continue;
   if(r.type==='attributes'){if(r.target!==document.body)pending.add(r.target);continue}
   const p=r.type==='characterData'?r.target.parentElement:r.target;
   if(p){inspect(p);if(p.parentElement&&p.parentElement.childElementCount<=3)inspect(p.parentElement)}
   for(const n of r.addedNodes)if(n.nodeType===1&&!n.closest(ours))pending.add(n);
   if(location.pathname.startsWith('/cart')&&p&&p!==document.body&&p.childElementCount<8)
     for(const e of p.children)inspect(e);
 }});
 for(const e of marked)if(!e.isConnected)marked.delete(e);
 if(!timer&&pending.size)timer=setTimeout(()=>{
   timer=0;
   if(enabled&&allowed()&&valid())batch(()=>{for(const e of pending){
    if(!e.isConnected)continue;
    let p=e.parentElement;while(p&&!pending.has(p))p=p.parentElement;
    if(!p)branch(e);
   }});
   pending.clear();status();
 },85);
}
const observer=new MutationObserver(mutations);
function observe(){
 observer.disconnect();
 if(active&&enabled&&!setup)observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden']});
}
async function request(){
 let r;
 try{
  const msg=await inTurn(()=>MILLENNIUM_BACKEND_IPC.postMessage(0,{pluginName:"steam-currency-converter",methodName:"GetRates",argumentList:[]}));
  r=msg.returnValue;
  if(typeof r==='string'&&!r.trim().startsWith('{'))r=atob(r);
  if(!r)throw Error();
 }catch{
  if(!allowed()||!enabled)throw Error();
  r=await MILLENNIUM_API.callable((method,args)=>askBackend(method,args),'GetRates')();
 }
 return typeof r==='string'?JSON.parse(r):r;
}
function validate(r){
 const now=Date.now(),stamp=r.stamp*1000,expires=stamp+259200000;
 if(!Number.isFinite(expires)||expires<=now||!Number.isFinite(r.fetched)||r.fetched*1000>now+60000||stamp>now+3600000||r.rates?.USD!==1)throw Error();
 const rates={};
 for(const c of codes)if(Number.isFinite(r.rates[c])&&r.rates[c]>0&&r.rates[c]<1e9)rates[c]=r.rates[c];
 if(Object.keys(rates).length<2)throw Error();
 return {rates,stamp,expires,fetched:r.fetched,partial:r.partial===true,provider:r.provider};
}
async function refresh(){
 if(busy||!enabled||!allowed())return;
 busy=true;const id=++serial;
 let timeout;
 try{
   const r=await Promise.race([request(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error()),13000)})]);
   if(id!==serial||!allowed()||!enabled)return;
   const incoming=validate(r);
   if(valid()&&Object.keys(fx.rates).some(c=>!incoming.rates[c])){
    next=Math.min(fx.expires,Date.now()+300000);return;
   }
   // The saved rates are already on the page. The same numbers need no second pass over it, unless the page's currency was unclear or changed.
   const same=valid()&&JSON.stringify(fx.rates)===JSON.stringify(incoming.rates);
   fx=incoming;failed=false;errors=0;next=Math.min(fx.expires,Math.max(Date.now()+30000,r.fetched*1000+(fx.partial?300000:3600000)));
   try{localStorage.setItem('scc-cache-v1',JSON.stringify({rates:fx.rates,stamp:r.stamp,fetched:fx.fetched,partial:fx.partial,provider:fx.provider}))}catch{}
   if(!same||missing||ambiguous||badgeMode.value==='region'||infer()!==detected)rescan();
 }catch{
   if(id!==serial)return;
   failed=true;
   if(!valid()){fx=null;try{fx=validate(JSON.parse(localStorage.getItem('scc-cache-v1')))}catch{}}
   if(valid())rescan();else clear();
   next=Date.now()+[3000,15000,120000][Math.min(errors++,2)];
 }finally{clearTimeout(timeout);if(id===serial){busy=false;status();if(valid())sync()}}
}
// Each feature runs on its own. After three unexpected errors it stays off until the page reloads.
function guard(name,run,undo){
 if(faults[name]>=3)return;
 const fail=()=>{faults[name]=(faults[name]||0)+1;undo();if(faults[name]===3)status()};
 try{Promise.resolve(run()).catch(fail)}catch{fail()}
}
const safeTheme=()=>guard('theme',theme,()=>{themeSheet.textContent='';tint.disabled=false});
// Local trial: preview selected regions and calculate the wallet gap.
const previewSelector='a[href*="/app/"],[data-ds-appid],.search_result_row';
let previewAnchor=null,previewTimer,previewKey='',previewCalls=[];
const preview=document.createElement('div'),gap=document.createElement('div');
preview.id='scc-preview';gap.id='scc-gap';
// Steam's game card is a popover, which sits above any z-index.
preview.popover='manual';
preview.style.cssText='position:fixed;inset:auto;margin:0;overflow:visible;z-index:2147483646;pointer-events:none;padding:10px 14px;background:#152535;color:#eee;border:1px solid #5281a4;border-radius:6px;box-shadow:0 5px 18px #0008;font:14px/1.7 Arial;max-width:85vw';
gap.style.cssText='padding:9px 12px;margin:6px 0;background:#142434;color:#ffd38c;font:600 14px/1.5 Arial;border-radius:4px';
let previewSerial=0,cacheEpoch=0;
const previewPrices=new Map();
try{
 const now=Date.now();
 const times=JSON.parse(sessionStorage.getItem('scc-preview-times')||'[]');
 previewCalls=times.filter(t=>Number.isFinite(t)&&t>now-60000&&t<=now).sort((a,b)=>a-b).slice(-25);
 const saved=JSON.parse(sessionStorage.getItem('scc-preview-prices')||'[]');
 for(const [key,v] of saved.slice(-150)){
  if(!/^\d+\|[a-z]{2}$/.test(key)||!Number.isFinite(v?.until)||v.until<=now||v.until>now+600000)continue;
  try{sane(v.price);previewPrices.set(key,v)}catch{}
 }
}catch{}
function previewState(){
 return active&&enabled&&!setup&&!document.hidden&&valid()&&fx.rates[target]&&location.pathname!=='/cart/'?
 [location.href,target,decimals.value,compareRegions().join(),fx.stamp].join('|'):'';
}
function previewApp(a){
 if(!a.hasAttribute('href'))return a.dataset.dsAppid||'';
 try{
  const url=new URL(a.getAttribute('href'),location.href);
  return url.origin===location.origin?url.pathname.match(/^\/app\/(\d+)(?:\/|$)/)?.[1]||'':'';
 }catch{return ''}
}
const previewObserver=new MutationObserver(()=>{
 const a=previewAnchor;
 if(!a||previewApp(a)===previewId)return;
 stopPreview();
 if(a.isConnected&&a.matches(':hover'))beginPreview(a);
});
let previewId='';
function stopPreview(){
 previewObserver.disconnect();cardSize.disconnect();previewId='';
 previewSerial++;clearTimeout(previewTimer);previewAnchor=null;previewKey='';preview.parentNode?.removeChild(preview);
}
const cardSize=new ResizeObserver(()=>{if(previewAnchor&&preview.isConnected)placePreview()});
function placePreview(){
 const card=previewAnchor.closest('[popover]')?.firstElementChild;
 if(card)cardSize.observe(card);
 const r=(card||previewAnchor).getBoundingClientRect(),w=preview.offsetWidth,h=preview.offsetHeight;
 let x=r.left+10,y=r.bottom+8;
 if(y+h>=innerHeight){
  y=r.top-h-8;
  if(card&&y<6){
   y=r.top;x=r.right+8;
   if(x+w>innerWidth-8&&r.left-w-8>=6)x=r.left-w-8;
  }
 }
 x=Math.max(6,Math.min(innerWidth-w-8,x));y=Math.max(6,Math.min(innerHeight-h-8,y));
 // Leave the family tip readable when both are open.
 const t=document.getElementById('farq-family-tip')?.getBoundingClientRect();
 if(t&&x<t.right&&t.left<x+w&&y<t.bottom&&t.top<y+h){
  if(t.top-h-8>=6)y=t.top-h-8;
  else if(t.right+8+w<=innerWidth-8)x=t.right+8;
  else if(t.left-w-8>=6)x=t.left-w-8;
  else y=Math.min(innerHeight-h-8,t.bottom+8);
 }
 preview.style.left=x+'px';preview.style.top=y+'px';
}
document.addEventListener('mouseover',event=>{
 beginPreview(event.target.closest?.(previewSelector));
});
function nearby(){
 const ids=new Set();
 for(const a of document.querySelectorAll(previewSelector)){
  const r=a.getBoundingClientRect();
  if(!r.width||r.bottom<0||r.top>innerHeight*2||r.right<0||r.left>innerWidth)continue;
  const id=previewApp(a);if(/^\d+$/.test(id))ids.add(id);
  if(ids.size>=40)break;
 }
 return [...ids];
}
function beginPreview(a){
 if(!a||a===previewAnchor||a.closest('#scc-panel,#scc-cart,#scc-region,#scc-alert'))return;
 stopPreview();
 const key=previewState(),countries=compareRegions();
 if(!key||!countries.length)return;
 const app=previewApp(a);
 if(!app||!/^\d+$/.test(app))return;
 previewAnchor=a;previewKey=key;previewId=app;
 previewObserver.observe(a,{attributes:true,attributeFilter:['href','data-ds-appid']});
 const token=++previewSerial,epoch=cacheEpoch;
 previewTimer=setTimeout(()=>{
  const current=()=>token===previewSerial&&a===previewAnchor&&a.isConnected&&app===previewApp(a)&&key===previewState()&&a.matches(':hover');
  if(!current())return;
  const rows=countries.map(cc=>({cc,state:'waiting',value:null}));
  function render(seconds){
   if(!current())return;
   preview.replaceChildren();
   item('strong',tx('سعر اللعبة الأساسية','Base game price'),preview);
   for(const r of [...rows].sort((a,b)=>(a.value??Infinity)-(b.value??Infinity))){
    const text=r.value!==null?iso(money(r.value,target)):r.state==='missing'?tx('غير متاح','Unavailable'):
     r.state==='timeout'?tx('انتهت المهلة','Timed out'):r.state==='error'?tx('تعذر التحميل','Failed to load'):
     r.state==='waiting'?tx('انتظار','Waiting'):tx('جاري التحميل…','Loading…');
    regionFlag(r.cc,item('div',regionName(r.cc)+' · '+text,preview));
   }
   if(seconds)item('small',tl('حد الطلبات · إعادة المحاولة خلال '+seconds+' ث','Request limit · retrying in '+seconds+'s','Límite de solicitudes · reintento en '+seconds+' s','请求受限 · '+seconds+' 秒后重试'),preview);
   if(!preview.isConnected){document.body.append(preview);preview.showPopover?.()}
   placePreview();
  }
  let seconds=0,near;
  function load(){
   if(!current())return;
   const now=Date.now();
   previewCalls=previewCalls.filter(t=>t>now-60000&&t<=now);
   seconds=0;
   for(const row of rows){
    if(row.state!=='waiting')continue;
    const k=app+'|'+row.cc;
    const saved=previewPrices.get(k);
    const cached=saved&&saved.until>now&&saved.until<=now+600000;
    if(!cached&&!priceEntry(k)){
     if(previewCalls.length>=25){seconds=Math.max(1,Math.ceil((previewCalls[0]+60000-now)/1000));continue}
     previewCalls.push(now);
    }
    row.state='loading';
    const request=cached?Promise.resolve(saved.price):regionPrice(app,row.cc,near??=nearby());
    request.then(p=>{
     if(p&&!cached&&epoch===cacheEpoch){
      previewPrices.set(k,{price:{currency:p.currency,final:p.final},until:priceEntry(k)?.until||now+600000});
      while(previewPrices.size>150)previewPrices.delete(previewPrices.keys().next().value);
      try{sessionStorage.setItem('scc-preview-prices',JSON.stringify([...previewPrices]))}catch{}
     }
     if(!current())return;
     row.state='missing';
     if(p&&fx.rates[p.currency])row.value=p.final/100*fx.rates[target]/fx.rates[p.currency];
     render(seconds);
    },e=>{row.state=e?.name==='TimeoutError'?'timeout':'error';render(seconds)});
   }
   try{sessionStorage.setItem('scc-preview-times',JSON.stringify(previewCalls))}catch{}
   render(seconds);
   if(seconds)previewTimer=setTimeout(load,Math.min(1000,Math.max(50,previewCalls[0]+60000-now)));
  }
  load();
 },250);
}
document.addEventListener('mouseout',e=>{if(previewAnchor&&!previewAnchor.contains(e.relatedTarget))stopPreview()});
window.addEventListener('scroll',stopPreview,true);
window.addEventListener('resize',stopPreview);
window.addEventListener('blur',stopPreview);
function walletGap(){
 if(!active||!enabled||setup||!/^\/cart\/?$/.test(location.pathname)||document.hidden)return false;
 const wallet=document.querySelector(walletBox);
 const balance=wallet&&parsePrice(clean(wallet.textContent));
 if(!balance){
  const data=cartData||readCart(window.SSR),price=data?.text&&parsePrice(data.text);
  if(data?.items.length&&price&&Math.round(price.n*100)===data.cents)rememberShortfall(price.n,price.code,true);
  else if(data?.items?.length===0)rememberShortfall(0,'');
  return false;
 }
 const data=cartData||readCart(window.SSR);
 if(!data?.items.length||!data.cents)return false;
 const total=parsePrice(data.text);
 if(!total||total.code!==balance.code||Math.round(total.n*100)!==data.cents)return false;
 const el=cartTotal?.isConnected&&clean(cartTotal.textContent)===data.text?cartTotal:findTotal(data.text);
 if(!el?.getClientRects().length)return false;
 const unit=10**digits(total.code);
 const short=(Math.round(total.n*unit)-Math.round(balance.n*unit))/unit;
 let label=short>0?tx('ينقص محفظتك ','Wallet short by ')+iso(withUnit(grouped(short,digits(total.code)),total.code)):tx('رصيد محفظتك يكفي للعربة','Wallet covers this cart');
 if(short>0&&target!==total.code&&valid()&&fx.rates[target]&&fx.rates[total.code])label+=' ≈ '+iso(money(short*fx.rates[target]/fx.rates[total.code],target));
 rememberShortfall(short,total.code);if(gap.textContent!==label)gap.textContent=label;
 let row=el.parentElement;
 while(row.parentElement&&row!==document.body&&row.offsetWidth<200)row=row.parentElement;
 if(row===document.body)row=el;
 const foot=cartFoot();gap.dataset.state=short>0?'short':'ok';
 if(foot){if(gap.parentNode!==foot)foot.prepend(gap)}else if(gap.previousElementSibling!==row)row.after(gap);
 return true;
}
// Steam can populate an empty cart in place, without a new page load.
let emptyCartSnapshot='',emptyCartNext=0;
function syncCartState(){
 if(!/^\/cart\/?$/.test(location.pathname)){
  cartData=cartTotal=null;cartNext=emptyCartNext=cartMiss=0;emptyCartSnapshot='';
  return;
 }
 if(!active||!enabled||setup||document.hidden||cartBusy||!cartData||cartData.items.length)return;
 const snapshot=window.SSR?.renderContext?.queryData;
 if(snapshot&&snapshot!==emptyCartSnapshot){
  emptyCartSnapshot=snapshot;
  try{
   const live=readCart(window.SSR);
   if(live?.items.length){
    cartData=live;cartTotal=null;cartKey='';cartMiss=cartNext=emptyCartNext=0;
   }
  }catch{}
 }
}
function syncTrial(){
 syncCartState();
 if(previewAnchor&&(!previewAnchor.isConnected||previewKey!==previewState()))stopPreview();
 try{if(walletGap())return}catch{}
 gap.parentNode?.removeChild(gap);
}


const dropRegion=()=>{detach(regionBox);regionBox=null;regionKey='';regionDone=false};
const dropCart=()=>{detach(cartBox);cartBox=null;cartKey=''};
const dropWish=()=>{detach(wishBox);wishBox=null;wishKey=''};
function sync(){
 const show=allowed();
 if(active!==show){
   active=show;serial++;busy=false;clear();fx=null;failed=false;next=0;
   if(show){document.body.append(button,panel);status();if(setup&&!dismissed)showPanel(true)}else{showPanel(false);detach(button);detach(panel)}
   observe();
   // Start with the saved rates. refresh() below still asks for new ones.
   if(show&&enabled&&!setup){try{fx=validate(JSON.parse(localStorage.getItem('scc-cache-v1')))}catch{}if(fx)rescan()}
 }
 if(show&&!(button.isConnected&&panel.isConnected))document.body.append(button,panel); // a page redraw can drop them
 safeTheme();syncTrial();badges(()=>{guard('family',familySync,clearFamily);guard('accounts',accSync,clearAcc);guard('stores',storeSync,clearStores);guard('demo',demoSync,clearDemo);guard('wants',wantsSync,clearWants);guard('deals',dealsSync,clearDeals);guard('helpers',helpersSync,clearHelpers);guard('bundle',bundleSync,clearBundle);guard('worth',worthSync,()=>{});guard('cards',cardsSync,clearCards);});
 guard('history',watchGame,dropWatch);
 guard('basket',basket,dropBasket);
 guard('limit',cartLimit,()=>detach(limitBox));
 guard('alerts',showAlerts,()=>detach(alertBox));guard('bought',boughtSync,()=>detach(boughtBox));
 renderBudget();
 if(!show||!enabled||setup){dropRegion();dropCart();dropWish();return}
 if(valid()&&source==='auto'){
   const code=metadata();
   if(code&&code!==detected||!code&&!detected&&ambiguous&&infer())rescan();
 }
 if(fx&&!valid()){clear();fx=null;failed=true;next=0}
 status();
 if(Date.now()>=next||next>Date.now()+3600000)refresh();
 if(valid()&&(source==='auto'?!detected&&ambiguous:!marked.size&&!metadata()))lookupStore();
 guard('region',compare,dropRegion);
 guard('cart',cartCompare,dropCart);
 guard('wishlist',wishlistBudget,dropWish);
 guard('targets',checkTargets,()=>{});
}

const regionCodes=['ua','tr','ar','kz','in','br','pl','id','ph','vn','za','mx','cl','co','pe','cn','jp','kr','tw','hk','th','my','sg','au','nz','ca','us','gb','de','no','ch','ae','sa','qa','kw','cr','uy','ru','by'];
const regionName=c=>{try{return namers[1][2].of(c.toUpperCase())}catch{return c.toUpperCase()}};
function regionFlag(cc,parent){
 const f=document.createElement('span');f.className='scc-r-flag';
 f.style.backgroundImage='url('+flags[Object.keys(flags).find(k=>k.slice(0,2)===cc.toUpperCase())]+')';
 parent.prepend(f);
}
const regionLabel=item('label',tx('قارن السعر مع منطقة','Compare with region'));
panel.insertBefore(regionLabel,options);
const region=item('select','',regionLabel);region.id='scc-region-select';
region.add(new Option(tx('إيقاف','Off'),'off'));
for(const c of regionCodes.slice().sort((a,b)=>regionName(a).localeCompare(regionName(b),lang)))region.add(new Option(regionName(c)+' ('+c.toUpperCase()+')',c));
region.value=prefs.region==='off'||regionCodes.includes(prefs.region)?prefs.region:'ua';
let extraRegions=Array.isArray(prefs.regions)?[...new Set(prefs.regions.filter(c=>regionCodes.includes(c)&&c!==region.value))].slice(0,4):[];
const extraWrap=item('section','');extraWrap.id='scc-extra-regions';
panel.insertBefore(extraWrap,options);
item('label',tx('مناطق إضافية للمقارنة (حتى 5)','Extra regions'),extraWrap);
const extraChips=item('div','',extraWrap);extraChips.className='scc-r-chips';
const extraSelect=item('select','',extraWrap);extraSelect.id='scc-extra-select';
function renderExtraRegions(){
 extraRegions=[...new Set(extraRegions.filter(c=>regionCodes.includes(c)&&c!==region.value))].slice(0,4);
 extraChips.replaceChildren();
 for(const c of extraRegions){
  const chip=item('button',regionName(c)+' ('+c.toUpperCase()+') ×',extraChips);
  chip.type='button';chip.className='scc-r-chip';regionFlag(c,chip);
  chip.onclick=()=>{extraRegions=extraRegions.filter(x=>x!==c);renderExtraRegions();apply()};
 }
 extraSelect.replaceChildren();
 const ph=new Option('+ '+tx('إضافة منطقة (حتى 5)','Add region (up to 5 total)'),'');
 ph.disabled=true;ph.selected=true;extraSelect.add(ph);
 const used=new Set([region.value,...extraRegions]);
 for(const c of regionCodes.slice().sort((a,b)=>regionName(a).localeCompare(regionName(b),lang))){
  if(!used.has(c))extraSelect.add(new Option(regionName(c)+' ('+c.toUpperCase()+')',c));
 }
 extraSelect.hidden=extraRegions.length>=4;
 extraWrap.hidden=setup||region.value==='off';
}
extraSelect.onchange=()=>{
 const c=extraSelect.value;
 if(regionCodes.includes(c)&&!extraRegions.includes(c)&&c!==region.value&&extraRegions.length<4){
  extraRegions.push(c);renderExtraRegions();apply();
 }
};
region.onchange=()=>{renderExtraRegions();apply()};
renderExtraRegions();
const modeLabel=item('label',tx('الرقم جنب السعر','Badge next to price'));
panel.insertBefore(modeLabel,options);
const badgeMode=item('select','',modeLabel);badgeMode.id='scc-badge-mode';
badgeMode.add(new Option(tx('السعر محوّل لعملتي','Converted price'),'convert'));
badgeMode.add(new Option(tx('سعر المنطقة المختارة','Price in compare region'),'region'));
badgeMode.value=prefs.badge==='region'?'region':'convert';
badgeMode.onchange=apply;
const regional=new Map(),regionQueue=new Set();let regionTimer=0;
function regionId(e){
 const bundle=e.closest('[data-ds-bundleid]')?.getAttribute('data-ds-bundleid')||e.closest(sel.purchase)?.querySelector('input[name="bundleid"]')?.value;
 if(/^\d+$/.test(bundle||''))return 'b'+bundle;
 const sub=e.closest(sel.purchase)?.querySelector('input[name="subid"]')?.value;
 if(/^\d+$/.test(sub||''))return 's'+sub;
 // An edition in search names both its package and its game. Its price is the package's.
 const row=e.closest('[data-ds-packageid],[data-ds-appid]'),pack=row?.getAttribute('data-ds-packageid'),app=row?.getAttribute('data-ds-appid');
 if(/^\d+$/.test(pack||''))return 's'+pack;
 if(/^\d+$/.test(app||''))return 'a'+app;
 // Steam's newer pages have only links. A card that also leads to a package or bundle does not say whose price it is.
 if(/^\/(app|sub|bundle|cart)\//.test(location.pathname+'/')||e.closest('header,#global_header'))return '';
 for(let p=e.closest('a[href]')||e.parentElement,i=0;p&&i<12;p=p.parentElement,i++){
  const found=new Set([p,...p.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')?.match(/^(?:https:\/\/store\.steampowered\.com)?\/(app|sub|bundle)\/(\d+)/)).filter(Boolean).map(m=>m[1][0]+m[2]));
  if(found.size)return found.size===1&&[...found][0][0]==='a'?[...found][0]:'';
 }
 return '';
}
function regionBadge(e,value){
 const cc=region.value;
 if(badgeMode.value!=='region'||cc==='off'||cc===ownCountry())return '';
 const id=regionId(e);if(!id)return '';
 const k=cc+'|'+id,r=regional.get(k);
 if(r===undefined||r&&r.retry){if(!r||Date.now()>r.retry){regionQueue.add(k);clearTimeout(regionTimer);regionTimer=setTimeout(regionFetch,300)}return ''}
 if(r===null)return cc.toUpperCase()+': '+tx('غير متوفرة','not sold');
 const c=value.code==='USD'&&source!=='USD'?target:value.code;
 const b=fx.rates[r.currency]&&fx.rates[c]?r.final/100*fx.rates[c]/fx.rates[r.currency]:null;
 if(b===null)return '';
 const shown=fx.rates[value.code]?value.n*fx.rates[c]/fx.rates[value.code]:0;
 // Steam lowers the shown price of a bundle by what the account owns, so compare full price with full price.
 const mine=!r.bundle?shown:r.own&&fx.rates[r.own.currency]?r.own.final/100*fx.rates[c]/fx.rates[r.own.currency]:0;
 const text=cc.toUpperCase()+' ≈ '+money(b,c)+(r.bundle&&mine>0&&Math.abs(shown-mine)/mine>.01?' ('+tx('الحزمة كاملة','full bundle')+')':'');
 if(!(mine>0))return text;
 const d=(b-mine)/mine*100;
 return text+(Math.abs(d)<5?' · =':' · '+(d<0?'-':'+')+Math.round(Math.abs(d))+'%');
}
async function bundlePrices(ids,cc,get){
 const list=await get('/actions/ajaxresolvebundles?bundleids='+ids.join(',')+'&cc='+cc.toUpperCase()+'&l=english');
 const apps=[...new Set(list.flatMap(b=>b.appids||[]))].slice(0,20);
 const j=apps.length?await get('/api/appdetails?appids='+apps.join(',')+'&cc='+cc+'&filters=price_overview'):{};
 return {list,currency:Object.values(j).map(d=>d?.data?.price_overview?.currency).find(Boolean)};
}
async function regionFetch(){
 const keys=[...regionQueue];regionQueue.clear();
 if(regional.size>3000)for(const k of [...regional.keys()].slice(0,1000))regional.delete(k);
 const groups=new Map();
 for(const k of keys){const [cc,id]=k.split('|');const g=groups.get(cc)||{apps:[],subs:[],bundles:[]};(id[0]==='a'?g.apps:id[0]==='b'?g.bundles:g.subs).push(id.slice(1));groups.set(cc,g);regional.set(k,{retry:Date.now()+60000})}
 const get=u=>fetch(u,{credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.json()});
 for(const [cc,g] of groups){
  for(let i=0;i<g.apps.length;i+=50){
   const ids=g.apps.slice(i,i+50);
   try{const j=await get('/api/appdetails?appids='+ids.join(',')+'&cc='+cc+'&filters=price_overview');for(const a of ids){const d=j[a];if(d&&!d.success)regional.set(cc+'|a'+a,null);else if(d){const p=d.data&&d.data.price_overview;try{regional.set(cc+'|a'+a,p?{currency:sane(p).currency,final:p.final}:null)}catch{}}}}catch{}
  }
  if(g.bundles.length){
   try{
    const {list,currency}=await bundlePrices(g.bundles,cc,get);
    const mine=ownCountry()?await bundlePrices(g.bundles,ownCountry(),get).catch(()=>null):null;
    for(const id of g.bundles){
     const b=list.find(x=>String(x.bundleid)===id);
     if(!b)regional.set(cc+'|b'+id,null);
     else if(currency&&b.final_price>0){
      const o=mine?.list.find(x=>String(x.bundleid)===id);
      regional.set(cc+'|b'+id,{currency,final:b.final_price,bundle:true,own:mine?.currency&&o?.final_price>0?{currency:mine.currency,final:o.final_price}:null});
     }
    }
   }catch{}
  }
  for(const sub of g.subs.slice(0,12)){
   try{const j=await get('/api/packagedetails?packageids='+sub+'&cc='+cc);const d=j[sub];if(d&&!d.success)regional.set(cc+'|s'+sub,null);else if(d){const p=d.data&&d.data.price;regional.set(cc+'|s'+sub,p?{currency:sane(p).currency,final:p.final}:null)}}catch{}
  }
 }
 if([...groups.values()].some(g=>g.subs.length>12))setTimeout(()=>{if(enabled&&valid())rescan()},61000);
 if(enabled&&valid())rescan();
}
// Prices stay for ten minutes across pages. Anything that looks wrong is dropped.
function savedList(k,keyOk,good,life=600000){
 const now=Date.now();
 try{return JSON.parse(sessionStorage.getItem(k)||'[]').filter(([key,v])=>keyOk.test(key)&&Number.isFinite(v?.until)&&v.until>now&&v.until<=now+life&&good(v))}catch{return []}
}
const keepList=(k,list)=>{try{sessionStorage.setItem(k,JSON.stringify(list))}catch{}};
const goodPrice=p=>p===null||/^[A-Z]{3}$/.test(p?.currency)&&Number.isFinite(p.final)&&p.final>=0&&typeof p.final_formatted==='string'&&clean(p.final_formatted)!==''&&(p.discount_percent===undefined||Number.isFinite(p.discount_percent));
const regionCache=new Map(savedList('scc-region-prices',/^\d+\|[a-z]{2}$/,v=>goodPrice(v.price)).map(([k,v])=>[k,{until:v.until,price:v.price,promise:Promise.resolve(v.price)}]));
const saveRegions=()=>keepList('scc-region-prices',[...regionCache].filter(([k,e])=>e.price!==undefined&&!k.endsWith('|own')).slice(-300).map(([k,{until,price:p}])=>[k,{until,price:p&&{currency:p.currency,final:p.final,final_formatted:p.final_formatted,discount_percent:p.discount_percent}}]));
let regionKey='',regionBox=null,regionDone=false;const regionRetry=new Map();
function ownCountry(){
 try{const c=JSON.parse(document.getElementById('application_config')?.getAttribute('data-config')||'{}').COUNTRY;if(c)return String(c).toLowerCase()}catch{}
 try{return String(JSON.parse(window.SSR.loaderData[0]).storeBrowseContext.country||'').toLowerCase()}catch{return ''}
}
function sane(p){if(!/^[A-Z]{3}$/.test(p?.currency)||!Number.isFinite(p.final)||p.final<0)throw Error();return p};
function priceEntry(k){
 const entry=regionCache.get(k);
 if(entry&&entry.until>Date.now())return entry;
 regionCache.delete(k);
}
async function regionPrice(app,cc,near=[]){
 const k=app+'|'+(cc||'own'),existing=priceEntry(k);
 if(existing)return existing.promise;
 const controller=new AbortController();
 let timer;
 const timeout=new Promise((_,reject)=>{
  timer=setTimeout(()=>{reject(new DOMException('Price request timed out','TimeoutError'));controller.abort()},4500);
 });
 const entry={until:Date.now()+600000},others=near.filter(id=>id!==app&&!priceEntry(id+'|'+cc));
 const read=(all,id,entry)=>{
  const d=all[id];if(!d)throw Error();
  const p=d.success&&d.data&&d.data.price_overview;
  if(p&&!clean(p.final_formatted))throw Error();
  if(!p)entry.until=Date.now()+60000;
  return p?sane(p):null;
 };
 const fetchAll=async()=>{
  const r=await fetch('/api/appdetails?appids='+[app,...others].join()+'&filters=price_overview'+(cc?'&cc='+cc:''),{credentials:cc?'omit':'same-origin',signal:controller.signal});
  if(!r.ok)throw Error();
  return r.json();
 };
 const all=Promise.race([fetchAll(),timeout]).finally(()=>clearTimeout(timer));
 for(const id of [...others,app]){
  const key=id+'|'+(cc||'own'),e=id===app?entry:{until:entry.until};
  e.promise=all.then(j=>e.price=read(j,id,e)).catch(x=>{if(regionCache.get(key)===e)regionCache.delete(key);throw x});
  if(id!==app)e.promise.catch(()=>{});
  regionCache.set(key,e);
 }
 all.then(saveRegions,()=>{});
 while(regionCache.size>1000)regionCache.delete(regionCache.keys().next().value);
 return entry.promise;
}
// Round once at display precision. A conversion can land just below a decimal half.
function roundFixed(n,d){
 const scale=10**d,x=Math.abs(n)*scale;
 if(x>=Number.MAX_SAFE_INTEGER/4)return n.toFixed(d);
 const whole=Math.floor(x),fraction=x-whole;
 const units=whole+(fraction>=0.5-Math.min(1e-7,x*Number.EPSILON*2)?1:0);
 const s=String(units).padStart(d+1,'0');
 return (n<0&&units?'-':'')+(d?s.slice(0,-d)+'.'+s.slice(-d):s);
}
function grouped(n,d){return roundFixed(n,d).replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function withUnit(text,c){return c==='SAR'&&riyal()?'\u20c1 '+text:text+' '+c}
// The sign goes left of the box in both directions, a code goes after it.
function boxUnit(label,input){if(target!=='SAR'||!riyal())label.append(' '+target);else if(ar)label.append(' \u20c1');else input.before('\u20c1 ')}
function money(n,c){return withUnit(grouped(n,decimals.value==='auto'?digits(c):Number(decimals.value)),c)}
async function compare(){
 const m=location.pathname.match(/^\/app\/(\d+)/);
 const primary=region.value;
 const ownCc=ownCountry();
 const activeRegions=primary==='off'?[]:[...new Set([primary,...extraRegions])].filter(c=>regionCodes.includes(c)&&c!==ownCc).slice(0,5);
 const on=m&&enabled&&!setup&&valid()&&activeRegions.length>0&&fx.rates[target];
 const key=on?[m[1],activeRegions.join(','),target,fx.stamp,decimals.value].join('|'):'';
 if(key===regionKey&&(!on||regionDone&&!regionBox||regionBox?.isConnected))return;
 if(on&&regionBox?.isConnected&&document.activeElement?.className==='sc-amount'&&regionBox.contains(document.activeElement))return;
 const retryKey=m?m[1]+'|'+activeRegions.join(','):'';
 if(on&&Date.now()<(regionRetry.get(retryKey)||0))return;
 regionKey=key;regionDone=false;detach(regionBox);regionBox=null;
 if(!on)return;
 const anchor=document.querySelector(sel.purchaseBox);
 if(!anchor){regionKey='';return}
 const multi=activeRegions.length>1;
 const box=document.createElement('div');box.id='scc-region';
 box.textContent=multi?tx('مقارنة المناطق','Region comparison')+': '+tx('جاري جلب الأسعار…','Loading prices…'):regionName(activeRegions[0])+': '+tx('جاري جلب السعر…','Loading price…');
 anchor.parentNode.insertBefore(box,anchor);regionBox=box;
 const conv=p=>p&&fx.rates[p.currency]?p.final/100*fx.rates[target]/fx.rates[p.currency]:null;
 const cover=()=>({title:clean(document.getElementById('appHubAppName')?.textContent)||'Steam',image:document.querySelector(sel.gameImage)?.src||''});
 const settled=await Promise.allSettled([regionPrice(m[1],ownCc),...activeRegions.map(cc=>regionPrice(m[1],cc))]);
 if(regionKey!==key)return;
 const ownRes=settled[0];
 const own=ownRes.status==='fulfilled'?ownRes.value:null;
 const rows=activeRegions.map((cc,idx)=>{
  const res=settled[idx+1];
  if(res.status!=='fulfilled')return {cc,status:'err',price:null,val:null};
  const p=res.value;
  if(!p)return {cc,status:'none',price:null,val:null};
  const val=conv(p);
  return {cc,status:val===null?'norate':'ok',price:p,val};
 });
 if(rows.every(r=>r.status==='err')){
  box.textContent=tx('مقارنة المناطق','Region comparison')+': '+tx('تعذّر جلب السعر','Price unavailable');
  regionKey='';regionRetry.set(retryKey,Date.now()+60000);return;
 }
 if(!own&&rows.every(r=>r.status==='none')){detach(box);regionBox=null;regionDone=true;return}
 const order={ok:0,norate:1,none:2,err:3};
 rows.sort((x,y)=>order[x.status]-order[y.status]||(x.val??Infinity)-(y.val??Infinity));
 const a=own&&conv(own);
 const bestVal=rows.find(r=>r.status==='ok')?.val??null;
 const ownBest=a!=null&&bestVal!==null&&a<=bestVal;
 box.textContent='';
box.dir=ar?'rtl':'ltr';box.dataset.ready='1';
 const top=item('div','',box),grid=item('div','',top);top.className='scc-w-top';grid.className='scc-w-grid';
 const tagOf=(val,parent)=>{if(a){const d=(val-a)/a*100;item('span',Math.abs(d)<5?'=':iso((d<0?'-':'+')+Math.round(Math.abs(d))+'%'),parent).className='scc-r-tag '+(Math.abs(d)<5?'same':d<0?'low':'high')}};
 gameCell(tx('سعرك','Your price'),ownRes.status==='rejected'?tx('تعذّر الجلب','Unavailable'):!own?tx('غير متوفرة','Not sold'):a===null?iso(own.final_formatted):iso(money(a,target)),grid,own&&iso(own.final_formatted));
 if(bestVal!==null){
  const best=rows.find(r=>r.val===bestVal),c=gameCell(tl('أرخص منطقة','Cheapest region','Región más barata','最低价地区'),ownBest?tl('منطقتك','Yours','La tuya','你的地区'):iso(money(bestVal,target)),grid,ownBest?'':regionName(best.cc));c.classList.add('scc-g-best');
  if(!ownBest){regionFlag(best.cc,c.lastChild);tagOf(bestVal,c)}
 }
 const fold=foldable(box,top,'region');
 const list=item('div','',fold);list.className='scc-r-list';
 const offs=[...new Set([own,...rows.map(r=>r.price)].filter(Boolean).map(p=>p.discount_percent||0))];
 for(const r of rows){
  const row=item('div','',list);row.className='scc-r-row';
  const name=item('span',regionName(r.cc),row);name.className='scc-r-name';regionFlag(r.cc,name);
  const right=item('span','',row);right.className='scc-r-val';
  if(r.status!=='ok'){item('span',r.status==='none'?tx('غير متوفرة','Not sold'):r.status==='err'?tx('تعذّر الجلب','Unavailable'):iso(r.price.final_formatted)+' · '+tx('سعر الصرف غير متوفر','Missing rate'),right).className='scc-r-muted';continue}
  const small=[r.price.currency===target?'':iso(r.price.final_formatted),offs.length>1&&r.price.discount_percent?iso('-'+r.price.discount_percent+'%'):''].filter(Boolean).join(' · ');
  if(small)item('span',small,right).className='scc-r-muted';
  item('span',iso(money(r.val,target)),right).className='scc-r-price';
  if(a){const d=item('span','',right);d.className='scc-g-diff';tagOf(r.val,d)}
 }
 const end=item('div','',fold);end.className='scc-g-end';
 item('span',tx('السعر الرسمي من ستيم لهذه المناطق، والتحويل تقريبي','Official Steam prices for these regions. Conversions are estimates.')+(offs.length===1&&offs[0]?' · '+tl('الخصم في الكل','Discount in all','Descuento en todas','全部折扣')+': '+iso('-'+offs[0]+'%'):''),end).className='scc-r-note';
 const label=p=>p.currency===target||!fx.rates[p.currency]?iso(p.final_formatted):iso(p.final_formatted)+' ≈ '+iso(money(conv(p),target));
 shareButton(end,{...cover(),own:a?{cc:ownCc,text:label(own),best:ownBest}:null,rows:rows.filter(r=>r.status==='ok').map(r=>({cc:r.cc,text:label(r.price),d:a?(r.val-a)/a*100:undefined,best:!ownBest&&r.val===bestVal}))});
 regionDone=true;joinGame(anchor);
 // Your own price did not load: build the box again in a minute
 if(ownRes.status==='rejected')setTimeout(()=>{if(regionKey===key)regionKey=''},60000);
}
function clean(t){return (t||'').replace(/\s+/g,' ').trim()}
const iso=t=>'\u2066'+t+'\u2069';
const diffTag=d=>Math.abs(d)<5?['=','same']:[(d<0?'-':'+')+Math.round(Math.abs(d))+'%',d<0?'low':'high'];
function compareRegions(){const own=ownCountry();return region.value==='off'?[]:[...new Set([region.value,...extraRegions])].filter(c=>regionCodes.includes(c)&&c!==own).slice(0,5)}
// Bulk prices. Keys: a<appid>, s<packageid>, b<bundleid>.
const goodStock=v=>(v.cents===null||Number.isSafeInteger(v.cents)&&v.cents>0&&Number.isFinite(v.full)&&Number.isFinite(v.off))&&typeof v.name==='string'&&typeof v.cover==='string'&&Array.isArray(v.apps)&&v.apps.every(Number.isSafeInteger)&&(v.pack===undefined||Number.isSafeInteger(v.pack));
const stock=new Map(savedList('scc-stock',/^[a-z]{2}\|[asb]\d+$/,goodStock));
const curList=new Map(savedList('scc-currency',/^[a-z]{2}$/,v=>codes.includes(v.code),21600000)),storeCurrency=new Map([...curList].map(([cc,v])=>[cc,Promise.resolve(v.code)]));
// The price on the game's own page. Steam's best_purchase_option can be a bundle that costs less
// and a hub page (Call of Duty) that only sells other games has none
const gameOption=x=>x.is_free||!x.best_purchase_option?null:x.purchase_options?x.purchase_options.find(o=>o.packageid):x.best_purchase_option;
async function storeItems(cc,keys,art=false){
 const need=[...new Set(keys)].filter(k=>{const r=stock.get(cc+'|'+k);return !r||Date.now()>r.until||art&&!r.art});
 const parts=[];for(let i=0;i<need.length;i+=50)parts.push(need.slice(i,i+50));
 const load=async part=>{
  const ids=part.map(k=>({[{a:'appid',s:'packageid',b:'bundleid'}[k[0]]]:Number(k.slice(1))}));
  const r=await fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='+encodeURIComponent(JSON.stringify({ids,context:{language:'english',country_code:cc.toUpperCase()},data_request:{include_all_purchase_options:true,...art&&{include_assets:true}}})),{credentials:'omit'});
  if(!r.ok)throw Error();
  const list=(await r.json()).response?.store_items;if(!Array.isArray(list))throw Error(); // no data is a failure, not "nothing for sale"
  const found=new Map(list.map(x=>['asb'[x.item_type]+x.id,x]));
  for(const k of part){
   const x=found.get(k),p=x?.success===1&&!x.unvailable_for_country_restriction?(k[0]==='a'?gameOption(x):x.best_purchase_option):null,cents=Number(p?.final_price_in_cents);
   stock.set(cc+'|'+k,{until:Date.now()+(x?600000:60000),art,apps:x?.included_appids||[],pack:p?.packageid,name:String(x?.name||'').slice(0,120),cover:x?.assets?.small_capsule&&x.assets.asset_url_format?'https://shared.fastly.steamstatic.com/store_item_assets/'+String(x.assets.asset_url_format).replace('${FILENAME}',()=>x.assets.small_capsule):'',cents:Number.isSafeInteger(cents)&&cents>0?cents:null,full:Number(p?.original_price_in_cents)||cents,off:Number(p?.discount_pct)||0});
  }
 };
 // Two at a time, and none after a failure, to stay well under Steam's limits.
 const next=async()=>{while(parts.length)await load(parts.shift()).catch(e=>{parts.length=0;throw e})};
 await Promise.all([next(),next()]);
 if(stock.size>1500)for(const [k,v] of stock)if(v.until<Date.now())stock.delete(k);
 if(need.length)keepList('scc-stock',[...stock].filter(([,v])=>v.until>Date.now()).slice(-1000));
 return k=>stock.get(cc+'|'+k);
}
function currencyOf(cc){
 if(!storeCurrency.has(cc))storeCurrency.set(cc,fetch('/api/appdetails?appids=220,620,1245620&filters=price_overview&cc='+cc,{credentials:'omit',signal:AbortSignal.timeout(15000)}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(j=>{const c=Object.values(j).map(d=>d?.data?.price_overview?.currency).find(Boolean);if(!c)throw Error();curList.set(cc,{code:c,until:Date.now()+21600000});keepList('scc-currency',[...curList]);return c}).catch(e=>{storeCurrency.delete(cc);throw e}));
 return storeCurrency.get(cc);
}
function both(cents,c){return iso(money(cents/100,c))+(c===target||!fx.rates[c]?'':' ≈ '+iso(money(cents/100*fx.rates[target]/fx.rates[c],target)))}

let cartData=null,cartTotal=null,cartBox=null,cartKey='',cartBusy=false,cartNext=0,cartMiss=0;
function readCart(data){
 const id=x=>x.packageid?'s'+x.packageid:x.bundleid?'b'+x.bundleid:'',q=JSON.parse(data.renderContext.queryData).queries.find(q=>q.queryKey[0]==='shopping_cart'&&q.queryKey[1]==='account')?.state?.data;
 if(!q)return null;
 return {items:(q.line_items||[]).map(id).filter(Boolean),own:(q.line_items||[]).filter(x=>!x.flags?.is_gift).map(id).filter(Boolean),text:clean(q.subtotal?.formatted_amount),cents:Number(q.subtotal?.amount_in_cents)||0};
}
async function fetchCart(){
 let html;
 try{const r=await fetch('/cart/',{cache:'no-store'});if(!r.ok)throw Error();html=await r.text()}catch{throw Object.assign(Error(),{away:true})}
 return readCart(JSON.parse(new DOMParser().parseFromString(html,'text/html').getElementById('valve-ssr-data').textContent));
}
function findTotal(text){
 if(!text)return null;
 const it=document.createNodeIterator(document.body,NodeFilter.SHOW_TEXT);let n,hit=null;
 while(n=it.nextNode()){
  const e=n.parentElement;
  if(clean(n.data)!==text||clean(e.textContent)!==text||!e.getClientRects().length||e.closest('#scc-cart,#scc-gap,#scc-limit,#scc-panel,#scc-alert,script'))continue;
  let row=e.parentElement;while(row!==document.body&&row.offsetWidth<200)row=row.parentElement;
  if(!row.querySelector(sel.cartItem))hit=e;
 }
 return hit;
}
// After three tries the panel says so, instead of the cart tools only being gone
function cartSeen(fine){const was=cartLost>2;cartLost=fine?0:cartLost+1;if(was!==cartLost>2)status()}
async function cartCompare(){
 const list=compareRegions();
 if(!/^\/cart\/?$/.test(location.pathname)||!enabled||setup||!valid()||!fx.rates[target]||(!list.length&&!document.querySelector(walletBox)&&!limitNow())){detach(cartBox);cartBox=null;cartKey='';cartSeen(true);return}
 if(cartBusy||window.SSR&&!window.SSR.hydrated)return;
 cartBusy=true;
 try{
  if(!list.length){detach(cartBox);cartBox=null;cartKey=''}
  if(!cartData){
   if(Date.now()<cartNext||document.hidden)return;
   cartNext=Date.now()+Math.min(10000*2**cartMiss++,600000);
   try{cartData=readCart(window.SSR)}catch{}
   if(!cartData)cartData=await fetchCart();
   if(!cartData){cartSeen(!steamId());return}
  }
  if(!cartData.items.length){
   cartSeen(true);detach(cartBox);cartBox=null;cartKey='';
   if(document.hidden||Date.now()<emptyCartNext)return;
   // Some pages leave SSR untouched. Only retry if a cart item has appeared.
   if(!document.querySelector('a[href*="/app/"],a[href*="/sub/"],a[href*="/bundle/"]'))return;
   emptyCartNext=Date.now()+Math.min(5000*2**cartMiss++,600000);
   const live=await fetchCart();
   if(!live?.items.length||!/^\/cart\/?$/.test(location.pathname))return;
   cartData=live;cartTotal=null;cartMiss=cartNext=emptyCartNext=0;
  }
  if(!cartTotal?.isConnected||!cartTotal.getClientRects().length)cartTotal=findTotal(cartData.text);
  // Steam updates the page without reloading, so a different total means the cart changed.
  if(cartData.items.length&&(!cartTotal||clean(cartTotal.textContent)!==cartData.text)){
   detach(cartBox);cartBox=null;cartKey='';
   if(Date.now()<cartNext||document.hidden)return;
   cartNext=Date.now()+Math.min(4000*2**cartMiss++,600000);cartData=await fetchCart()||cartData;cartSeen(false);return;
  }
  cartSeen(true);
  if(!list.length)return;
  cartMiss=0;
  const own=ownCountry();if(!own)return;
  const k=[cartData.items.join(),cartData.text,own,list.join(),target,fx.stamp,decimals.value].join('|');
  if(k===cartKey&&cartBox?.isConnected)return;
  if(k!==cartKey){
   if(Date.now()<cartNext&&cartKey==='failed')return;
   const box=await cartBuild(cartData,own,list).catch(()=>null);
   if(!box){cartKey='failed';cartNext=Date.now()+60000;return}
   detach(cartBox);cartBox=box;cartKey=k;
  }
  if(!cartTotal?.isConnected)return;
  cartSpot().after(cartBox);
 }catch(e){cartNext=Date.now()+Math.min(15000*2**cartMiss++,600000);if(!e?.away)cartSeen(!steamId())}finally{cartBusy=false}
}
// Below the whole box that holds the total. Farq's own pictures in it are not cart items
function cartSpot(){
 let spot=cartTotal.parentElement;while(spot!==document.body&&spot.offsetWidth<200)spot=spot.parentElement;
 const wide=spot.offsetWidth*1.35;
 for(let i=0;i<5;i++){const p=spot.parentElement;if(!p||p===document.body||p.offsetWidth>wide||[...p.querySelectorAll(sel.cartItem)].some(e=>!e.closest('#scc-cart,#farq-cards')))break;spot=p}
 return spot;
}
async function cartBuild(cart,own,list){
 const [mine,ownCur]=await Promise.all([storeItems(own,cart.items),currencyOf(own)]);
 // Steam sells some games under a different package id per region. The game itself identifies the same edition.
 const alias=new Map();
 const single=cart.items.filter(k=>k[0]==='s'&&mine(k).apps.length===1);
 if(single.length){const apps=await storeItems(own,single.map(k=>'a'+mine(k).apps[0]));for(const k of single){const a='a'+mine(k).apps[0];if('s'+apps(a).pack===k)alias.set(k,a)}}
 const known=cart.items.filter(k=>mine(k).cents);
 if(!known.length)return null;
 if(!fx.rates[ownCur])return null;
 const toTarget=(cents,c)=>cents/100*fx.rates[target]/fx.rates[c];
 const sum=keys=>keys.reduce((n,k)=>n+mine(k).cents,0);
 const rows=await Promise.all(list.map(async cc=>{
  try{
   const [get,cur]=await Promise.all([storeItems(cc,[...known,...alias.values()]),currencyOf(cc)]);
   if(!fx.rates[cur])throw Error();
   const cents=k=>get(k).cents||alias.has(k)&&get(alias.get(k)).cents||0;
   const sold=known.filter(cents),total=sold.reduce((n,k)=>n+cents(k),0);
   if(!sold.length)return {cc,rank:2};
   const val=toTarget(total,cur);
   return {cc,cur,total,rank:sold.length<known.length?1:0,missing:known.length-sold.length,val,text:both(total,cur),d:(val/toTarget(sum(sold),ownCur)-1)*100};
  }catch{return {cc,rank:3}}
 }));
 if(rows.every(r=>r.rank===3))return null;
 rows.sort((a,b)=>a.rank-b.rank||a.val-b.val);
 const ownVal=toTarget(sum(known),ownCur),best=rows[0].rank===0&&rows[0].val<ownVal?rows[0]:null;
 const complete=rows.some(r=>r.rank===0);
 const box=document.createElement('div');box.id='scc-cart';box.dir=ar?'rtl':'ltr';
 box.dataset.ready='1';
 const top=item('div','',box),grid=item('div','',top);top.className='scc-w-top';grid.className='scc-w-grid';
 const count=known.length,mineCell=gameCell(tl('سلتك ('+count+')',count===1?'Your cart, 1 item':'Your cart, '+count+' items','Tu carrito ('+count+')','你的购物车（'+count+'）'),iso(money(ownVal,target)),grid,iso(money(sum(known)/100,ownCur)));mineCell.classList.add('scc-r-own');
 if(complete){
  const c=gameCell(tl('أرخص منطقة','Cheapest region','Región más barata','最低价地区'),best?iso(money(best.val,target)):tl('منطقتك','Yours','La tuya','你的地区'),grid,best?regionName(best.cc):'');c.classList.add('scc-g-best');
  if(best){regionFlag(best.cc,c.lastChild);const [t,k]=diffTag(best.d);item('span',iso(t),c).className='scc-r-tag '+k}
 }
 const fold=foldable(box,top,'cart'),wrap=item('div','',fold);wrap.className='scc-r-list';
 for(const r of rows){
  const row=item('div','',wrap);row.className='scc-r-row';
  const left=item('div','',row),name=item('span',regionName(r.cc),left);name.className='scc-r-name';regionFlag(r.cc,name);
  const right=item('span','',row);right.className='scc-r-val';
  if(r.rank>1){item('span',r.rank===2?tx('غير متوفرة','Not sold'):tx('تعذّر الجلب','Unavailable'),right).className='scc-r-muted';continue}
  if(r.cur!==target)item('div',iso(money(r.total/100,r.cur)),left).className='scc-r-muted scc-c-sub';
  if(r.missing)item('div',tx('غير متوفر فيها','Not sold there')+': '+r.missing,left).className='scc-c-sub scc-c-miss';
  item('span',iso(money(r.val,target)),right).className='scc-r-price';
  const [t,c]=diffTag(r.d),d=item('span','',right);d.className='scc-g-diff';item('span',iso(t),d).className='scc-r-tag '+c;
 }
 const notes=[tx('السعر الرسمي من ستيم لهذه المناطق، والتحويل تقريبي','Official Steam prices for these regions. Conversions are estimates.')];
 if(rows.some(r=>r.missing))notes.push(tx('النسبة محسوبة على الألعاب المتوفرة هناك فقط.','The percentage only counts items sold there.'));
 if(known.length<cart.items.length)notes.push(tx('بعض العناصر ما لها سعر وما انحسبت.','Some items have no price and are not counted.'));
 else if(Math.abs(sum(known)-cart.cents)>cart.cents*.01)notes.push(tx('المقارنة بالسعر الكامل، وإجمالي عربتك مختلف بسبب ألعاب تملكها أو خصم خاص بحسابك.','Compared at full price. Your cart total differs because of items you own or an account discount.'));
 const end=item('div','',fold);end.className='scc-g-end';
 item('span',notes.join(' · '),end).className='scc-r-note';
 item('div','',box).className='scc-c-foot';
 shareButton(end,{title:tx('سعر العربة في المناطق','Cart total by region')+' · '+known.length,own:{cc:own,text:both(sum(known),ownCur),best:!best&&complete},rows:rows.filter(r=>r.rank===0).map(r=>({cc:r.cc,text:r.text,d:r.d,best:r===best}))});
 return box;
}

let wishBox=null,wishKey='',wishBusy=false,wishNext=0,wishIds=null;
async function wishlistBudget(){
 const page=location.pathname.match(/^\/wishlist\/profiles\/(\d+)\/?$/)?.[1];
 let mine='';try{mine=page?String(JSON.parse(window.SSR.loaderData[0]).steamid||''):''}catch{}
 if(!page||page!==mine||!enabled||setup||!valid()||!fx.rates[target]){detach(wishBox);wishBox=null;wishKey='';return}
 if(wishBusy||!window.SSR.hydrated)return;
 wishBusy=true;
 try{
  if(Date.now()>=wishNext&&(!wishIds||!document.hidden)){
   wishNext=Date.now()+60000;
   const r=await fetch('/dynamicstore/userdata/?t='+Date.now());if(!r.ok)throw Error();
   const list=(await r.json()).rgWishlist;if(!Array.isArray(list))throw Error();
   wishIds=list.map(n=>'a'+n);
  }
  if(!wishIds)return;
  const own=ownCountry();if(!own)return;
  if(!wishIds.length){detach(wishBox);wishBox=null;wishKey='';return}
  const k=[wishIds.join(),own,target,fx.stamp,decimals.value,Math.floor(Date.now()/900000)].join('|'); // prices are read again every 15 minutes
  if(k!==wishKey&&!(wishBox&&document.hidden)&&!wishBox?.contains(document.activeElement)){
   if(wishKey==='failed'&&Date.now()<wishNext-1000)return;
   wishKey='failed';
   const [get,cur]=await Promise.all([storeItems(own,wishIds,true),currencyOf(own)]);
   if(!fx.rates[cur])return;
   const priced=wishIds.map(get).filter(p=>p.cents),sale=priced.filter(p=>p.off>0);
   // Games sold only together share one price
   const sum=(a,f)=>[...new Map(a.map((p,i)=>[p.pack||i,p[f]])).values()].reduce((n,c)=>n+c,0);
   const box=document.createElement('div');box.id='scc-wish';box.dir=ar?'rtl':'ltr';
   const top=item('div','',box),grid=item('div','',top);top.className='scc-w-top';grid.className='scc-w-grid';
   const some=n=>tl(' ('+n+')',n===1?', 1 game':', '+n+' games',n===1?', 1 juego':', '+n+' juegos','，'+n+' 款');
   const cell=(label,cents,note)=>{const c=item('div','',grid);item('div',label,c).className='scc-r-muted';const v=item('div',typeof cents==='number'?iso(money(cents/100*rateOf(cur,target),target)):cents,c);v.className='scc-r-price';if(typeof cents==='number'&&cur!==target)v.title=iso(money(cents/100,cur));if(note)item('span',note,c).className='scc-r-tag low scc-w-tag'};
   if(sale.length){
    const save=sum(sale,'full')-sum(sale,'cents');
    cell(tx('المخفّضة الآن','On sale now')+some(sale.length),sum(sale,'cents'));
    if(save>0)cell(tx('توفّر','You save'),save,iso('-'+Math.round(save/sum(sale,'full')*100)+'%'));
   }else cell(tx('المخفّضة الآن','On sale now'),tx('ما فيه تخفيضات الحين','Nothing on sale right now'));
   cell(tx('القائمة كاملة','Whole wishlist')+some(priced.length),sum(priced,'cents'));
   const skip=wishIds.length-priced.length;
   box.dataset.note=tx('أسعار متجرك، والتحويل تقريبي.','Prices from your store. Conversions are estimates.')+(skip?' '+tx('بدون سعر (مجانية أو ما نزلت)','No price yet or free')+': '+skip:'');
   if(!sale.length)item('div',box.dataset.note,top).className='scc-r-note';
   detach(wishBox);wishBox=box;wishKey=k;
  }
  if(!wishBox||wishBox.isConnected)return;
  const title=[...document.querySelectorAll(sel.wishTitle)].find(h=>h.getClientRects().length);
  const root=title?.closest('section');if(!root)return;
  let bar=title;while(bar.parentElement!==root&&bar.parentElement.children.length<4)bar=bar.parentElement;
  bar.after(wishBox);basketCur=await currencyOf(own);guard('basket',basket,dropBasket);
 }catch{wishNext=Date.now()+60000}finally{wishBusy=false}
}

function shareButton(box,data){
 if(!data.rows.length)return;
 const b=item('button',tx('مشاركة كصورة','Share as image'),box);b.type='button';b.className='scc-r-share';
 b.onclick=async()=>{b.disabled=true;try{showShare(await shareCanvas(data))}finally{b.disabled=false}};
}
function trustedCover(src){
 try{
  const u=new URL(src);
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
   /^(?:[a-z0-9-]+\.)*(?:steamstatic\.com|steamusercontent\.com)$/.test(u.hostname)&&
   /^\/(?:store_item_assets\/)?steam\/apps\/\d+\//.test(u.pathname);
 }catch{return false}
}
function loadImage(src){return new Promise(done=>{if(!src||!(Object.values(flags).includes(src)||trustedCover(src)))return done(null);const i=new Image();i.referrerPolicy='no-referrer';if(!src.startsWith('data:'))i.crossOrigin='anonymous';const t=setTimeout(()=>done(null),6000);i.onload=()=>{clearTimeout(t);done(i)};i.onerror=()=>{clearTimeout(t);done(null)};i.src=src})}
async function shareCanvas({title,image,own,rows}){
 const all=[...(own?[{...own,mine:true}]:[]),...rows];
 const flagOf=cc=>flags[Object.keys(flags).find(k=>k.slice(0,2)===cc.toUpperCase())];
 const [cover,...icons]=await Promise.all([loadImage(image),...all.map(r=>loadImage(flagOf(r.cc)))]);
 const W=1200,P=56,top=cover?270:150,H=top+all.length*88+96;
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const g=c.getContext('2d');g.direction=ar?'rtl':'ltr';g.textBaseline='middle';
 const X=(x,w=0)=>ar?W-x-w:x;
 const text=(t,x,y,size,color,end,max)=>{
  g.fillStyle=color;g.textAlign=end?'end':'start';
  for(;;size--){g.font='600 '+size+'px "Motiva Sans","Segoe UI",Arial,sans-serif';if(!max||g.measureText(t).width<=max||size<=18)break}
  if(max)while(g.measureText(t).width>max&&t.length>4)t=t.slice(0,-2).trimEnd()+'…';
  g.fillText(t,X(x),y);return g.measureText(t).width;
 };
 const round=(x,y,w,h,r,color)=>{g.fillStyle=color;g.beginPath();g.roundRect(X(x,w),y,w,h,r);g.fill()};
 const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#22415a');bg.addColorStop(1,'#0e1926');g.fillStyle=bg;g.fillRect(0,0,W,H);
 g.fillStyle='#66c0f4';g.fillRect(0,0,W,8);
 let tx0=P;
 if(cover){const w=385,h=180;g.save();g.beginPath();g.roundRect(X(P,w),50,w,h,10);g.clip();g.drawImage(cover,X(P,w),50,w,h);g.restore();tx0=P+w+36}
 text(title,tx0,cover?112:62,46,'#ffffff',false,W-tx0-P);
 text(tx('مقارنة الأسعار في متجر ستيم','Steam price comparison'),tx0,cover?172:112,28,'#8fc7e8',false,W-tx0-P);
 all.forEach((r,i)=>{
  const y=top+i*88,m=y+38;
  round(P-16,y,W-2*P+32,76,10,r.best?'rgba(76,107,34,.55)':r.mine?'rgba(102,192,244,.18)':'rgba(255,255,255,.06)');
  if(icons[i])g.drawImage(icons[i],X(P+4,48),m-18,48,36);
  let end=W-P-4;
  if(r.mine||r.d===undefined)end-=0;
  else{const [t,k]=diffTag(r.d);g.font='600 26px "Motiva Sans","Segoe UI",Arial,sans-serif';const w=Math.max(92,g.measureText(t).width+28);round(end-w,m-21,w,42,6,{low:'#4c6b22',high:'#6b2222',same:'#3d4450'}[k]);g.fillStyle={low:'#beee11',high:'#ffb3b3',same:'#dfe3e6'}[k];g.textAlign='center';g.fillText(iso(t),X(end-w,w)+w/2,m+1);end-=w+18}
  const price=text(r.text,end,m,30,'#ffffff',true,560);
  const room=end-price-(P+70)-20;
  const label=regionName(r.cc)+(r.mine?' ('+tx('سعرك','Your price')+')':r.best?' · '+tx('الأرخص','Cheapest'):'')+(r.mine&&r.best?' · '+tx('الأرخص','Cheapest'):'');
  text(label,P+70,m,30,r.best?'#d6f58a':'#d8efff',false,room);
 });
 text('Farq',P,H-46,28,'#8fb6d6');
 text(new Date().toLocaleDateString('en-CA')+' · '+tx('التحويل تقريبي','Conversions are estimates'),W-P,H-46,22,'#8f98a0',true);
 return c;
}
function showShare(canvas){
 document.getElementById('scc-share')?.click(); // closes the one before it
 const back=document.createElement('div');back.id='scc-share';back.dir=ar?'rtl':'ltr';
 const card=item('div','',back);const img=item('img','',card);img.src=canvas.toDataURL('image/png');img.alt='';
 const bar=item('div','',card);
 const copy=item('button',tx('نسخ الصورة','Copy image'),bar),shut=item('button',tx('إغلاق','Close'),bar);copy.type=shut.type='button';
 const note=item('p','',card);note.setAttribute('role','status');
 const esc=e=>{if(e.key==='Escape')close()};
 const close=()=>{detach(back);document.removeEventListener('keydown',esc)};
 document.addEventListener('keydown',esc);
 shut.onclick=close;back.onclick=e=>{if(e.target===back)close()};
 copy.onclick=async()=>{
  try{
   const blob=await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error()),'image/png'));
   await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
   note.textContent=tx('تم النسخ. الصقها في أي محادثة بـ Ctrl+V.','Copied. Paste it anywhere with Ctrl+V.');
  }catch{note.textContent=tx('تعذّر النسخ. خذ لقطة للشاشة بـ Win+Shift+S.','Could not copy. Take a screenshot with Win+Shift+S.')}
 };
 document.body.append(back);copy.focus();
 return {card,bar,copy,canvas:()=>canvas,use:c=>{canvas=c;img.src=c.toDataURL('image/png');note.textContent=''}};
}
style.textContent+='#scc-cart{margin:12px 0;box-sizing:border-box;max-width:100%}#scc-wish{margin:12px 0}#scc-cart .scc-r-val{margin-inline-start:auto}.scc-r-full{flex-basis:100%}.scc-w-grid{display:flex;flex-wrap:wrap;gap:8px 36px;margin:6px 0}#scc-wish .scc-w-tag{margin-inline-start:0!important}.scc-r-share{margin-top:8px;padding:5px 12px;border:1px solid #66c0f4;border-radius:4px;background:transparent;color:inherit;font:600 12px Arial,sans-serif;cursor:pointer}.scc-r-share:hover{background:rgba(102,192,244,.2)}.scc-r-share:disabled{opacity:.5}#scc-share{position:fixed;inset:0;z-index:10001;display:flex;align-items:center;justify-content:center;background:#000b;font:14px/1.5 Arial,sans-serif;color:#eef7ff}#scc-share>div{max-width:min(860px,92vw);padding:14px;border-radius:8px;background:#14222f;text-align:center}#scc-share img{display:block;max-width:100%;max-height:74vh;margin:0 auto 12px;border-radius:4px}#scc-share button{margin:0 5px;padding:8px 18px;border:1px solid #45627b;border-radius:5px;background:#20374c;color:#fff;font:600 14px Arial;cursor:pointer}#scc-share p{min-height:21px;margin:8px 0 0}';
style.textContent+=':is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket){margin:0 0 12px;padding:10px 14px;border-radius:4px;background:linear-gradient(90deg,#1e3a52,#16293b);border-left:3px solid #66c0f4;color:#c7d5e0;font:14px/1.6 "Motiva Sans",Arial,sans-serif}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-price{color:#fff;font-weight:600}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-tag{margin-inline-start:10px;padding:1px 8px;border-radius:3px;font-size:12px;font-weight:600}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .low{background:#4c6b22;color:#beee11}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .high{background:#6b2222;color:#ffb3b3}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .same{background:#3d4450;color:#dfe3e6}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-own{font-size:13px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-note{font-size:11px;color:#8f98a0}#scc-panel #scc-region-select,#scc-panel #scc-extra-select{width:100%}#scc-extra-regions .scc-r-chips{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 6px;direction:inherit}#scc-extra-regions .scc-r-chip{width:auto;margin:0;padding:3px 8px;font-size:12px;border-radius:12px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-list{display:flex;flex-direction:column;gap:4px;margin:4px 0 6px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-top:1px solid rgba(255,255,255,.08)}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-flag,#scc-panel .scc-r-flag{display:inline-block;flex:none;width:22px;height:16px;border-radius:2px;background:center/cover no-repeat;vertical-align:-2px;margin-inline-end:7px;box-shadow:0 0 0 1px rgba(255,255,255,.15)}#scc-panel .scc-r-flag{width:16px;height:12px;vertical-align:-1px;margin-inline-end:5px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-name .scc-r-flag{margin-inline-end:3px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-name{display:flex;align-items:center;gap:6px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-val{display:flex;align-items:center;gap:6px;flex-wrap:wrap}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-best{margin-inline-start:4px;font-size:11px;padding:0 6px}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-muted{opacity:.7;font-size:12px}';
const themeSheet=document.createElement('style');themeSheet.id='scc-theme';
function themeCss(){
 if(themeMode.value!=='auto'||![...document.styleSheets].some(x=>x.href&&x.href.includes('millennium.host/v1/themes/')))return '';
 const rgb=c=>(c.match(/[\d.]+/g)||[]).map(Number);
 const opaque=c=>{const v=rgb(c);return v.length===3||v[3]>.6};
 const lum=c=>{const [r,g,b]=rgb(c).map(n=>{n/=255;return n<=.03928?n/12.92:((n+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const vars=document.getElementById('RootColors')?.textContent||'';
 const fromVar=name=>{const m=vars.match(new RegExp('--[\\w-]*(?:'+name+')\\s*:\\s*([^;}!]+)','i'));if(!m)return '';const v=m[1].trim(),p=document.createElement('i');p.style.color=/^\d+\s*,/.test(v)?'rgb('+v+')':v;if(!p.style.color)return '';document.body.append(p);const c=getComputedStyle(p).color;detach(p);return c.startsWith('rgb')&&opaque(c)?c:''};
 let surface=fromVar('color-2|surface|card-bg')||fromVar('background|bg-color|main-bg');
 if(!surface)for(const q of ['.game_area_purchase_game','.game_meta_data .block','.block_content_inner','.search_result_row','body','html']){
  const e=document.querySelector(q),c=e&&getComputedStyle(e).backgroundColor;
  if(c&&c.startsWith('rgb')&&opaque(c)){surface=c;break}
 }
 if(!surface)return '';
 let text=getComputedStyle(document.body).color;
 if(contrast(text,surface)<4)text=lum(surface)>.4?'rgb(20,20,20)':'rgb(235,235,235)';
 let accent='';
 const found=document.getElementById('RootColors')?.textContent.match(/--[\w-]*accent[\w-]*\s*:\s*([^;}!]+)/i);
 if(found){const v=found[1].trim();accent=/^\d+\s*,/.test(v)?'rgb('+v+')':v}
 const probe=document.createElement('i');probe.style.color=accent;document.body.append(probe);
 accent=accent&&probe.style.color?getComputedStyle(probe).color:'';detach(probe);
 if(!accent){const link=document.querySelector('.btnv6_blue_hoverfade,.blockbg a,.breadcrumbs a');accent=link?getComputedStyle(link).color:text}
 const mix=(a,b,k)=>{const x=rgb(a),y=rgb(b);return 'rgb('+[0,1,2].map(i=>Math.round(x[i]*(1-k)+y[i]*k)).join(',')+')'};
 let ink=accent;for(let k=.2;k<=1&&contrast(ink,surface)<4.5;k+=.2)ink=mix(accent,text,k);
 const soft='rgba(127,127,127,.16)',line='rgba(127,127,127,.35)';
 return `:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket){background:${surface}!important;color:${text}!important;border-left-color:${accent}!important}
:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-price{color:${text}!important}:is(#scc-region,#scc-cart,#scc-wish,#scc-history,#scc-basket) .scc-r-note{color:${text}!important;opacity:.65}
:is(#scc-wish,#scc-region,#scc-cart) .scc-w-open,.scc-w-top>.scc-copy,:is(#scc-region,#scc-cart) .scc-r-share,#scc-cart .scc-c-foot>div{color:${ink}!important}
#scc-panel{--sc-line:${line};--sc-blue:${ink};--sc-muted:${text};background:${surface}!important;color:${text}!important;border-color:${line}!important;border-top-color:${accent}!important}
#scc-panel b,#scc-panel p,#scc-panel label,#scc-panel div{color:${text}!important}#scc-panel strong,#scc-panel summary,#scc-panel a{color:${ink}!important}
#scc-panel select,#scc-panel input{background-color:${soft}!important;color:${text}!important;border-color:${line}!important}
#scc-panel option{background:${surface};color:${text}}#scc-panel #scc-save{background:${accent}!important;color:${contrast(accent,'rgb(255,255,255)')>3?'#fff':'#111'}!important}
#scc-options{background:${surface}!important;color:${ink}!important;border-color:${accent}!important}
[data-scc]:not([data-scc-only])::before,[data-scc]:not([data-scc-only])::after{background:${surface}!important;color:${ink}!important;box-shadow:inset 0 0 0 1px ${accent}}`;
}
function theme(){
 const css=themeCss();
 if(themeSheet.textContent!==css)themeSheet.textContent=css;
 if(!themeSheet.isConnected)document.head.append(themeSheet);
 tint.disabled=!!css;
}
// ---- Budget tools: spending, price history, price targets, best basket, sale dates ----
const DAY=86400000;
// What a full or blocked storage refused stays here, so this page still works
const unsaved=new Map();
const read=k=>{try{const v=JSON.parse(unsaved.get(k)??localStorage.getItem(k));return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}};
const write=(k,v)=>{const s=JSON.stringify(v);try{localStorage.setItem(k,s);unsaved.delete(k);return true}catch{unsaved.set(k,s);return false}};
const today=()=>{const d=new Date();return Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY)};
const dayText=d=>new Date(d*DAY).toLocaleDateString(lang==='ar'?'ar-u-nu-latn-ca-gregory':lang,{timeZone:'UTC',day:'numeric',month:'long'});
function ago(d){
 const n=today()-d;
 return n<=0?tl('اليوم','today','hoy','今天'):new Intl.RelativeTimeFormat(lang==='ar'?'ar-u-nu-latn':lang,{numeric:'auto'}).format(...n<14?[-n,'day']:n<60?[-Math.round(n/7),'week']:[-Math.round(n/30),'month']);
}
const days=n=>lang==='ar'?(n===1?'يوم واحد':n===2?'يومين':n<11?n+' أيام':n+' يوم'):lang==='zh'?n+' 天':n+(lang==='es'?(n===1?' día':' días'):n===1?' day':' days');
function amountOf(text){
 let s=zero(normalize(text)).replace(/[.,]$/,'');
 if(/\d [\d.,]/.test(s)&&!/^\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(s)||/^[1-9]/.test(s)&&unclear(s,target))return 0;
 s=s.replace(/ /g,'');
 // 1,,2 and 1,234,56 are typing mistakes, 0,500 and 1234,567 can be read two ways. India writes 1,23,456
 if(/^[\d.,]+$/.test(s)&&!/^(?:\d+(?:\.\d*|,\d{0,2})?|[1-9]\d{0,2}(?:,\d{2,3})*,\d{3}(?:\.\d*)?|\d{1,3}(?:\.\d{3})+(?:,\d{0,2})?)$/.test(s))return 0;
 // 250.000 is 250 thousand, unless the currency really has three decimals
 if(digits(target)!==3&&/^[1-9]\d{0,2}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
 const n=Number((/\.\d{3},\d{1,2}$/.test(s)?s.replace(/\./g,''):s).replace(/,(?=\d{1,2}$)/,'.').replace(/,/g,''));
 return Number.isFinite(n)&&n>0&&n<=1e9?n:0;
}
const rateOf=(a,b)=>a===b?1:fx?.rates[a]&&fx.rates[b]?fx.rates[b]/fx.rates[a]:0;
const shown=n=>iso(money(n,target));
const plain=n=>String(Number(roundFixed(n,digits(target))));
const usable=()=>active&&enabled&&!setup&&valid()&&!!fx.rates[target];
function steamId(){
 try{const id=JSON.parse(document.getElementById('application_config')?.getAttribute('data-userinfo')||'{}').steamid;if(id)return String(id)}catch{}
 try{return String(JSON.parse(window.SSR.loaderData[0]).steamid||'')}catch{return ''}
}
function field(parent,label,value,save){
 const e=item('input','',parent);e.type='text';e.inputMode='decimal';e.dir='ltr';e.autocomplete='off';e.maxLength=12;
 e.setAttribute('aria-label',label);e.className='sc-amount';e.value=value||'';
 let last='';e.onfocus=()=>{last=e.value};
 // A typing mistake must not delete the saved amount. Only an empty box or a zero does.
 e.onchange=()=>{const n=amountOf(e.value);if(!n&&/[^0\s.,]/.test(normalize(e.value))){e.value=last;return}save(n)};
 e.onkeydown=k=>{if(k.key==='Enter'){k.preventDefault();e.blur()}};
 return e;
}

// Steam's announced dates, https://partner.steamgames.com/doc/marketing/upcoming_events
const sales=[['winter','2026-12-17T18:00Z','2027-01-04T18:00Z'],['spring','2027-03-18T17:00Z','2027-03-25T17:00Z'],['summer','2027-06-24T17:00Z','2027-07-08T17:00Z']]
 .map(([id,a,b])=>({id,from:Date.parse(a),to:Date.parse(b)}));
const saleName=id=>({winter:tl('تخفيضات الشتاء','Winter Sale','Rebajas de invierno','冬季特卖'),spring:tl('تخفيضات الربيع','Spring Sale','Rebajas de primavera','春季特卖'),summer:tl('تخفيضات الصيف','Summer Sale','Rebajas de verano','夏季特卖')})[id];
const dayOf=t=>{const d=new Date(t);return Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY)};
const daysTo=t=>dayOf(t)-today();
const endsIn=t=>{const n=daysTo(t),d=days(n);return n<1?tl('تنتهي اليوم','ends today','termina hoy','今天结束'):tl('تنتهي بعد '+d,'ends in '+d,'termina en '+d,'还剩 '+d)};
const startsIn=t=>{const n=daysTo(t),d=days(n);return n<1?tl('تبدأ اليوم','starts today','empieza hoy','今天开始'):tl('تبدأ بعد '+d,'starts in '+d,'empieza en '+d,d+'后开始')};
const nextSale=()=>sales.find(s=>s.to>Date.now());
function saleHint(discounted){
 const s=nextSale();if(!s)return '';
 const name=saleName(s.id);
 if(s.from<=Date.now())return name+': '+endsIn(s.to);
 return discounted||daysTo(s.from)>30?'':name+': '+startsIn(s.from)+tl('. تنتظر؟ الخصم غير مضمون.','. Wait? A discount is not guaranteed.','. ¿Esperar? El descuento no está garantizado.','。要等等吗？不保证打折。');
}

// Prices the user has seen: {app:[[firstDay,lastDay,cents,currency],...]}
const historyKey='scc-history-v1',oldTargets='scc-targets-v1';
// Each account has its own targets
const targetKey=()=>{const id=steamId();return oldTargets+'-'+(id||'out')};
const goodRun=r=>Array.isArray(r)&&(r.length===4||r.length===5&&/^[a-z]{2}$/.test(r[4]))&&r.slice(0,3).every(Number.isSafeInteger)&&r[2]>0&&codes.includes(r[3]);
const runsOf=(all,app)=>Array.isArray(all[app])?all[app].filter(goodRun):[];
// Steam has one price list for each currency, only dollars differ between countries. What was saved before 1.7 has no country
const sameShop=(r,cur,cc)=>r[3]===cur&&(cur!=='USD'||r[4]===cc);
function remember(app,cents,cur,cc){
 const all=read(historyKey),runs=runsOf(all,app),now=today(),last=runs.findLast(r=>sameShop(r,cur,cc));
 if(last&&last[2]===cents){if(last[1]>=now&&last[4])return runs;last[1]=now;last[4]=cc}
 else runs.push([now,now,cents,cur,cc]);
 const mine=runs.filter(r=>sameShop(r,cur,cc)).slice(0,-12);all[app]=runs.filter(r=>!mine.includes(r));
 const ids=Object.keys(all);
 if(ids.length>400){
  const age=id=>Math.max(0,...runsOf(all,id).map(r=>r[1]));
  for(const id of ids.filter(id=>id!==app).sort((a,b)=>age(a)-age(b)).slice(0,ids.length-400))delete all[id];
 }
 write(historyKey,all);return all[app];
}
const goodTarget=t=>t&&Number.isFinite(t.n)&&t.n>0&&codes.includes(t.code);
// Before 1.7 all accounts shared one list. It moves once, to the first account that opens the store, without the prices read for who knows which
function moveTargets(key){
 try{
  if(!steamId()||localStorage.getItem(oldTargets)===null)return;
  // Moved already, or a full storage refused the move and took the list later
  if(localStorage.getItem(key)!==null)return localStorage.removeItem(oldTargets);
  if(unsaved.has(key))return;
 }catch{return}
 const all=read(oldTargets);
 for(const id of Object.keys(all))if(goodTarget(all[id])){const {n,code,name,seen,seenCur}=all[id];all[id]={n,code,name,...seen&&{seen,seenCur}}}
 if(write(key,all))try{localStorage.removeItem(oldTargets)}catch{}
}
function targets(){const key=targetKey();moveTargets(key);const all=read(key);for(const id of Object.keys(all))if(!/^\d+$/.test(id)||!goodTarget(all[id]))delete all[id];return all}
const reached=(t,cents,cur)=>{const k=rateOf(cur,t.code),d=Math.max(2,digits(t.code));return !!k&&cents>0&&Number(roundFixed(cents/100*k,d))<=Number(roundFixed(t.n,d))};
// Records the latest price. An alert comes back only after Steam's price has changed, not when the exchange rate moves.
// shortcut: one "seen" per game. Two regions that both reach a target can show it once more after a switch, keep one per region if reported
function settle(t,cents,cur,cc){
 t.cents=cents;t.cur=cur;t.cc=cc;t.at=Date.now();
 if(t.seen&&(!t.seenCc||t.seenCc===cc)&&(t.seenCur!==cur||cents!==t.seen)){t.seen=0;t.seenCur=''}
}
function setTarget(app,n,name,p,cur){
 const all=targets();
 if(!n)delete all[app];
 else if(!all[app]&&Object.keys(all).length>=50)return false;
 else{
  const t=all[app]={n,code:target,name:String(name||'').slice(0,120)};
  if(p){const cc=ownCountry();settle(t,p.cents,cur,cc);if(reached(t,p.cents,cur)){t.seen=p.cents;t.seenCur=cur;t.seenCc=cc}}
 }
 const saved=write(targetKey(),all);alertKey='';watchKey='';renderBudget();return saved||null;
}
let targetNext=0,targetBusy=false;
async function checkTargets(){
 if(!usable()||alertMode.value==='off'||document.hidden||targetBusy||Date.now()<targetNext)return;
 targetNext=Date.now()+60000;
 const own=ownCountry(),due=Object.entries(targets()).filter(([,t])=>t.cc!==own||!(t.at>Date.now()-1800000&&t.at<=Date.now())).map(([id])=>id);
 if(!own||!due.length)return;
 targetBusy=true;
 try{
  const [get,cur]=await Promise.all([storeItems(own,due.map(id=>'a'+id)),currencyOf(own)]);
  const all=targets();
  for(const id of due){
   const p=get('a'+id),t=all[id];if(!t)continue;
   if(p?.cents&&p.pack)settle(t,p.cents,cur,own);else{t.at=Date.now();t.cc=own;t.cents=0}
  }
  write(targetKey(),all);renderBudget();showAlerts();
 }catch{targetNext=Date.now()+300000}finally{targetBusy=false}
}
const elsewhere=(cc,own)=>!!(cc&&own&&cc!==own);
const alertBox=document.createElement('div');alertBox.id='scc-alert';alertBox.dir=ar?'rtl':'ltr';alertBox.setAttribute('role','status');
let alertKey='';
function showAlerts(){
 // A price read for an account in another country is not this one's
 const own=ownCountry(),hits=Object.entries(usable()&&alertMode.value!=='off'?targets():{}).filter(([,t])=>own&&t.cents&&t.cc===own&&!(t.seen&&!elsewhere(t.seenCc,own))&&reached(t,t.cents,t.cur));
 const key=hits.map(([id,t])=>id+':'+t.cents+':'+t.n).join()+'|'+decimals.value;
 if(!hits.length){alertKey='';if(alertBox.isConnected)detach(alertBox);return}
 if(key===alertKey&&alertBox.isConnected)return;
 alertKey=key;alertBox.replaceChildren();
 const head=item('div','',alertBox);head.className='sc-row';
 item('b',tl('وصلت للسعر اللي تبيه','Price target reached','Precio deseado alcanzado','已到目标价'),head);
 const x=item('button','×',head);x.type='button';x.setAttribute('aria-label',tx('إغلاق','Close'));
 x.onclick=()=>{const now=targets();for(const [id,t] of hits)if(now[id]){now[id].seen=t.cents;now[id].seenCur=t.cur;now[id].seenCc=t.cc}write(targetKey(),now);showAlerts()};
 for(const [id,t] of hits.slice(0,3)){
  const row=item('div','',alertBox);row.className='sc-row';
  const a=item('a',t.name||'App '+id,row);a.dir='auto';a.href='/app/'+id+'/';
  item('span',iso(money(t.cents/100*rateOf(t.cur,t.code),t.code))+' · '+tl('هدفك','target','objetivo','目标')+' '+iso(money(t.n,t.code)),row);
 }
 if(hits.length>3)item('small','+'+(hits.length-3),alertBox);
 document.body.append(alertBox);
}

function stepChart(runs){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 const v=runs.map(r=>r[2]),lo=Math.min(...v),hi=Math.max(...v),w=240/runs.length,y=c=>Math.round(6+(hi===lo?.5:(hi-c)/(hi-lo))*36);
 svg.setAttribute('viewBox','0 0 240 48');svg.setAttribute('class','sc-chart');svg.setAttribute('role','img');
 const label=document.createElementNS(ns,'title');label.textContent=runs.map(r=>dayText(r[0])+': '+iso(money(r[2]/100,r[3]))).join('\n');
 const line=document.createElementNS(ns,'path');line.setAttribute('d',v.map((c,i)=>(i?'V':'M0 ')+y(c)+'H'+Math.round((i+1)*w)).join(''));
 svg.append(label,line);return svg;
}
let watchBox=null,watchKey='',watchBusy=false,watchNext=0,watchApp='';
function dropWatch(){for(const e of watchParts)detach(e);detach(watchBox);watchParts=[];watchBox=null;watchKey=''}
// One box on the game page: the history part joins the region box once its prices are in.
let watchParts=[];
// Plain text for a chat: the name, the price, the sale and the link. SAR stays a code, a friend's font may lack the sign.
function copyButton(top,name,app,p,cur){
 const b=item('button','',top),label=tl('نسخ السعر','Copy price','Copiar precio','复制价格'),d=decimals.value==='auto'?digits(target):Number(decimals.value);
 const plain=c=>grouped(c/100*rateOf(cur,target),d)+' '+target,off=p.off>0&&p.full>p.cents;
 b.type='button';b.className='scc-copy';b.textContent=label;b.setAttribute('aria-live','polite');
 let timer;
 b.onclick=async()=>{
  const text=iso(clean(name))+': '+iso(plain(p.cents))+(off?tl(' (خصم '+p.off+'%، كان '+iso(plain(p.full))+')',' (-'+p.off+'%, was '+plain(p.full)+')',' (-'+p.off+'%, antes '+plain(p.full)+')','（-'+p.off+'%，原价 '+plain(p.full)+'）'):'')+'\nhttps://store.steampowered.com/app/'+app+'/';
  try{await navigator.clipboard.writeText(ar?text:text.replace(/[\u2066\u2069]/g,''));b.textContent=tl('تم النسخ','Copied','Copiado','已复制')}
  catch{b.textContent=tl('تعذّر النسخ','Could not copy','No se pudo copiar','复制失败')}
  clearTimeout(timer);timer=setTimeout(()=>{b.textContent=label},2000);
 };
 return b;
}
function joinGame(anchor){
 if(!watchBox||regionBox?.isConnected&&!regionDone&&regionKey)return;
 const joined=!!(regionBox?.isConnected&&regionBox.dataset.ready),[cell,extra,copy]=watchParts,put=(e,to,before=null)=>{if(e.parentNode!==to)to.insertBefore(e,before)};
 if(watchBox.contains(document.activeElement)&&watchBox.isConnected)return;
 if(!extra){if(joined)put(copy,regionBox.querySelector('.scc-w-top'),regionBox.querySelector('.scc-w-top .scc-w-open'));return}
 watchBox.classList.toggle('joined',joined);
 if(joined){
  const grid=regionBox.querySelector('.scc-w-grid');
  if(cell)put(cell,grid,grid.children[1]||null);
  put(copy,regionBox.querySelector('.scc-w-top'),regionBox.querySelector('.scc-w-top .scc-w-open'));
  put(extra,regionBox.querySelector('.scc-g-fold'));put(watchBox,regionBox);
 }else{
  if(cell)put(cell,watchBox.querySelector('.scc-w-grid'));
  put(copy,watchBox.querySelector('.scc-w-top'));
  put(extra,watchBox,watchBox.querySelector('.scc-g-foot'));
  if(!watchBox.isConnected||watchBox.parentNode===regionBox){if(regionBox?.isConnected)regionBox.after(watchBox);else if(anchor)anchor.parentNode.insertBefore(watchBox,anchor)}
 }
}
function foldable(box,top,id){
 const fold=item('div','',box),toggle=item('button','',top);fold.className='scc-g-fold';toggle.type='button';toggle.className='scc-w-open';
 let open=read('scc-fold-v1')[id]===true;
 const flip=()=>{fold.hidden=!open;toggle.textContent=(open?tl('إخفاء','Hide','Ocultar','收起')+' \u25b4':tl('قارن المناطق','Compare regions','Comparar regiones','比较地区')+' \u25be');toggle.setAttribute('aria-expanded',String(open))};
 toggle.onclick=()=>{open=!open;write('scc-fold-v1',{...read('scc-fold-v1'),[id]:open});flip()};flip();
 return fold;
}
const cartFoot=()=>cartBox?.isConnected?cartBox.querySelector('.scc-c-foot'):null;
function gameCell(label,value,parent,tip){
 const c=item('div','',parent);item('div',label,c).className='scc-r-muted';const v=item('span',value,c);v.className='scc-r-price';if(tip)v.title=tip;return c;
}
const pageApp=()=>location.pathname.match(/^\/app\/(\d+)/)?.[1];
async function watchGame(){
 const app=pageApp();
 // History off: only the copy button stays, inside the region box
 const off=watchMode.value==='off';
 if(!app||!usable()||off&&!regionBox){dropWatch();return}
 const key=[off,app,target,fx.stamp,decimals.value,today(),saleHint(false),alertMode.value].join('|');
 if(watchBox&&(key===watchKey||watchBox.contains(document.activeElement))){joinGame(document.querySelector(sel.purchaseBox));return}
 if(app!==watchApp){watchApp=app;watchNext=0}
 if(watchBusy||document.hidden||Date.now()<watchNext)return;
 const anchor=document.querySelector(sel.purchaseBox),own=ownCountry();
 if(!anchor||!own)return;
 watchBusy=true;
 try{
  const [get,cur]=await Promise.all([storeItems(own,['a'+app]),currencyOf(own)]);
  const p=get('a'+app);
  if(!usable()||pageApp()!==app||!anchor.isConnected||off!==(watchMode.value==='off'))return;
  if(!p?.cents||!p.pack||!rateOf(cur,target)){dropWatch();watchNext=Date.now()+60000;return}
  const name=clean(document.getElementById('appHubAppName')?.textContent)||p.name;
  if(off){dropWatch();watchBox=document.createElement('div');watchKey=key;watchParts=[null,null,copyButton(watchBox,name,app,p,cur)];joinGame(anchor);return}
  const runs=remember(app,p.cents,cur,own).filter(r=>sameShop(r,cur,own)),now=runs[runs.length-1],before=runs[runs.length-2];
  const conv=c=>shown(c/100*rateOf(cur,target));
  const all=targets(),t=all[app];
  if(t){settle(t,p.cents,cur,own);t.name=String(name).slice(0,120);write(targetKey(),all)}
  const box=document.createElement('div');box.id='scc-history';box.dir=ar?'rtl':'ltr';
  const top=item('div','',box),grid=item('div','',top);top.className='scc-w-top';grid.className='scc-w-grid';
  gameCell(tx('سعرك','Your price'),conv(p.cents),grid,iso(money(p.cents/100,cur)));
  let cell=null;const extra=document.createElement('div');extra.className='scc-g-extra';
  if(before){
   const d=(p.cents/before[2]-1)*100;
   cell=gameCell(tl('آخر سعر شفته','Last price you saw','Último precio que viste','上次看到的价格')+tl('، ',', ',', ','，')+ago(before[1]),conv(before[2]),grid);
   item('span',iso((d<0?'-':'+')+Math.max(1,Math.round(Math.abs(d)))+'%'),cell).className='scc-r-tag '+(d<0?'low':'high');
   extra.append(stepChart(runs));
   item('div',tl('أقل سعر شفته أنت','Lowest you have seen','El más bajo que has visto','你看到过的最低价')+': '+conv(Math.min(...runs.map(r=>r[2]))),extra);
  }else item('div',now[0]===today()?tl('حفظنا السعر، وإذا تغيّر نقارنه لك هنا.','Price saved. Changes will show here on your next visits.','Precio guardado. Los cambios aparecerán aquí.','价格已保存，变动会显示在这里。'):tl('نفس السعر اللي شفته أول مرة','Same price as when you first saw it','Mismo precio que la primera vez','与首次看到时相同')+' ('+ago(now[0])+')',extra);
  const row=item('div','',box);row.className='scc-g-foot';
  const title=tl('نبهني إذا وصلت','Alert me at','Avísame si llega a','降到此价提醒我'),left=item('div','',row),want=item('label',title+' ',left),state=item('span','',left);state.className='scc-g-state';
  const say=()=>{
   const x=targets()[app];
   state.textContent=!x?'':reached(x,p.cents,cur)?tl('وصلت للسعر اللي تبيه','Target reached','Precio alcanzado','已到目标价'):tl('باقي ','','Faltan ','还差 ')+shown(p.cents/100*rateOf(cur,target)-x.n*rateOf(x.code,target))+tl('',' to go','','');
  };
  const input=field(want,title,t?plain(t.n*rateOf(t.code,target)):'',n=>{
   const done=setTarget(app,n,name,p,cur);watchKey=key;
   if(done===null)state.textContent=tl('ما انحفظ، تخزين متجر Steam ممتلئ','Not saved, the Steam Store storage is full','No se guardó, el almacenamiento de la tienda está lleno','未保存，Steam 商店的存储空间已满');
   else if(done){input.value=n?plain(n):'';say()}else state.textContent=tl('وصلت للحد (50 لعبة)','Limit reached (50 games)','Límite alcanzado (50 juegos)','已达上限（50 款）');
  });
  boxUnit(want,input);say();
  const note=saleHint(p.off>0);if(note)item('span',note,row).className='scc-g-sale';
  if(alertMode.value==='off')row.remove();
  dropWatch();watchBox=box;watchKey=key;watchParts=[cell,extra,copyButton(top,name,app,p,cur)];joinGame(anchor);
 }catch{watchNext=Date.now()+60000}finally{watchBusy=false}
}

// Best basket from the discounted part of the wishlist.
function pickBasket(list,budget,mode){
 const fit=list.filter(p=>p.cents<=budget);
 if(mode==='count'){let left=budget;return fit.sort((a,b)=>a.cents-b.cents||b.full-a.full).filter(p=>p.cents<=left&&(left-=p.cents,true))}
 const order=(a,b)=>(b.full-b.cents)-(a.full-a.cents);
 if(fit.reduce((sum,p)=>sum+p.cents,0)<=budget)return fit.sort(order);
 // Exact integer weights. Factor out only a common divisor, never round up.
 const gcd=(a,b)=>b?gcd(b,a%b):a,step=fit.reduce((n,p)=>gcd(n,p.cents),0),cap=Math.floor(budget/step);
 if(cap>500000||cap*fit.length>20000000){
  // Bound large searches by the fractional knapsack optimum for each suffix.
  fit.sort((a,b)=>b.full/b.cents-a.full/a.cents);
  const costs=[0],gains=[0],chosen=[];
  for(const p of fit){costs.push(costs.at(-1)+p.cents);gains.push(gains.at(-1)+p.full-p.cents)}
  let best=0,out=[],i=0,left=budget,gain=0,visits=0,approximate=false;
  while(true){
   if(gain>best){best=gain;out=chosen.slice()}
   if(++visits>200000){approximate=true;break}
   let lo=i,hi=fit.length;
   while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(costs[mid]-costs[i]<=left)lo=mid;else hi=mid-1}
   const p=fit[lo],extra=p?(left-(costs[lo]-costs[i]))*(p.full-p.cents)/p.cents:0;
   if(i<fit.length&&gain+gains[lo]-gains[i]+extra>=best+0.999999){
    const item=fit[i++];
    if(item.cents<=left){chosen.push(i-1);left-=item.cents;gain+=item.full-item.cents}
    continue;
   }
   if(!chosen.length)break;
   i=chosen.pop()+1;
   const prev=fit[i-1];left+=prev.cents;gain-=prev.full-prev.cents;
  }
  const result=out.map(index=>fit[index]).sort(order);
  if(approximate)result.approximate=true;
  return result;
 }
 const best=new Float64Array(cap+1),took=[];
 for(const p of fit){
  const w=p.cents/step,gain=p.full-p.cents,mark=new Uint8Array(cap+1);
  for(let c=cap;c>=w;c--)if(best[c-w]+gain>best[c]){best[c]=best[c-w]+gain;mark[c]=1}
  took.push([p,w,mark]);
 }
 const out=[];let c=cap;
 for(let i=took.length-1;i>=0;i--){const [p,w,mark]=took[i];if(mark[c]){out.push(p);c-=w}}
 return out.sort((a,b)=>(b.full-b.cents)-(a.full-a.cents));
}
let basketBox=null,basketKey='',basketCur='';
function dropBasket(){detach(wishBox?.querySelector('.scc-w-open'));detach(basketBox);basketBox=null;basketKey=''}
function basket(){
 if(!wishBox?.isConnected||!wishIds?.length||!usable()){dropBasket();return}
 const own=ownCountry(),cur=basketCur;
 if(!cur){if(own)currencyOf(own).then(c=>{basketCur=c},()=>{});return}
 const key=wishKey+'|'+cur;
 if(basketBox?.isConnected&&(key===basketKey||basketBox.contains(document.activeElement)))return;
 if(!basketBox&&key===basketKey)return;
 dropBasket();basketKey=key;
 const list=wishIds.map(id=>({id:id.slice(1),...stock.get(own+'|'+id)})).filter(p=>p.cents&&p.off>0&&p.full>p.cents),k=rateOf(cur,target);
 if(!list.length||!k)return;
 const saved=read('scc-basket-v1'),box=document.createElement('div');box.id='scc-basket';box.dir=ar?'rtl':'ltr';
 const toggle=item('button','',wishBox.querySelector('.scc-w-top'));toggle.type='button';toggle.className='scc-w-open';
 let open=saved.open===true;
 const flip=()=>{box.hidden=!open;toggle.textContent=(open?tl('إخفاء','Hide','Ocultar','收起')+' \u25b4':tl('رتّب سلة','Plan a basket','Planear cesta','规划购物')+' \u25be');toggle.setAttribute('aria-expanded',String(open))};
 toggle.onclick=()=>{open=!open;flip();keep()};flip();
 const row=item('div','',box);row.className='sc-ask';
 let n=Number.isFinite(saved.n)&&saved.n>0&&codes.includes(saved.code)?Number(plain(saved.n*rateOf(saved.code,target))):0,mode=saved.mode==='count'?'count':'save';
 const ask=item('label',tl('معي','I have','Tengo','我有')+' ',row),input=field(ask,tl('ميزانيتك','Your budget','Tu presupuesto','你的预算'),n||'',v=>{n=v;input.value=v||'';keep()});
 boxUnit(ask,input);
 const seg=item('span','',row);seg.className='scc-w-seg';
 const modes=[['save',tl('أعلى توفير','Most savings','Mayor ahorro','省最多')],['count',tl('أكثر ألعاب','Most games','Más juegos','最多游戏')]].map(([id,text])=>{
  const b=item('button',text,seg);b.type='button';b.onclick=()=>{mode=id;keep()};return [id,b];
 });
 const out=item('div','',box);out.setAttribute('aria-live','polite');
 function keep(){write('scc-basket-v1',{n,code:target,mode,open});draw()}
 function draw(){
  for(const [id,b] of modes)b.setAttribute('aria-pressed',String(id===mode));
  out.replaceChildren();if(!n)return;
  const picked=pickBasket(list,Math.floor(n*100/k+1e-6),mode),sum=f=>picked.reduce((a,p)=>a+p[f],0);
  if(!picked.length){item('div',tl('ما فيه لعبة مخفّضة بهذا المبلغ. الأرخص','No discounted game fits. Cheapest','Ningún juego rebajado encaja. El más barato','没有符合预算的折扣游戏。最低价')+': '+shown(Math.min(...list.map(p=>p.cents))/100*k),out).className='scc-r-own';return}
  if(picked.approximate)item('small',tl('التوفير تقديري للقوائم الكبيرة','Large list – savings may not be optimal','Lista grande: ahorro aproximado','列表较大，可能不是最优组合'),out);
  const rows=item('div','',out);rows.className='scc-r-list';
  for(const p of picked.slice(0,12)){
   const r=item('div','',rows);r.className='scc-r-row';
   const a=item('a','',r);a.href='/app/'+p.id+'/';
   if(trustedCover(p.cover)){const i=item('img','',a);i.alt='';i.referrerPolicy='no-referrer';i.onerror=()=>detach(i);i.src=p.cover}
   item('span',p.name||'App '+p.id,a).dir='auto';
   const v=item('span','',r);v.className='scc-r-val';
   item('span',iso('-'+p.off+'%'),v).className='scc-r-tag low';item('s',shown(p.full/100*k),v).className='scc-r-muted';item('span',shown(p.cents/100*k),v).className='scc-r-price';
  }
  if(picked.length>12)item('div','+'+(picked.length-12),rows).className='scc-r-muted';
  const total=sum('cents'),full=sum('full'),end=item('div','',out);end.className='scc-r-head';
  const n1=picked.length,all=item('span',tl('الألعاب: '+n1+' بـ ',n1+(n1===1?' game for ':' games for '),n1+(n1===1?' juego por ':' juegos por '),n1+' 款，共 '),end),price=item('b',shown(total/100*k),all);price.title=iso(money(total/100,cur));
  item('span',' '+tl('وفّرت','You save','Ahorras','节省')+' '+shown((full-total)/100*k)+' ('+iso(Math.round((1-total/full)*100)+'%')+')',all).className='scc-w-save';
  item('b',shown(Math.max(0,n-total/100*k)),item('span',tl('باقي لك','Left over','Te sobran','剩余')+' ',end));
 }
 draw();item('div',wishBox.dataset.note,box).className='scc-r-note';wishBox.append(box);basketBox=box;
}

// Purchase history. Off until the user turns it on. It is read from Steam and kept for this session only.
const spendKey='scc-spend-v1',spendCache='scc-spend-cache';
const spendPref=()=>{const p=read(spendKey)[steamId()];return p&&typeof p==='object'?p:{}};
function setSpend(change){const id=steamId();if(!id)return;const all=read(spendKey);all[id]={...spendPref(),...change};write(spendKey,all)}
function historyPrice(raw,prefer){
 const m=zero(normalize(raw)).match(/^([^0-9]*)(\d(?:[\d., '’]*\d)?)(?:[.,][-\u2013]{1,2})?([^0-9]*)$/);
 if(!m)return null;
 const sets=[token(m[1]),token(m[3])].filter(Boolean).map(t=>marks.get(t));
 if(!sets.length||sets.some(s=>!s))return null;
 const fit=[...sets[0]].filter(c=>sets.every(s=>s.has(c))),code=fit.length===1?fit[0]:fit.includes(prefer)?prefer:'';
 if(!code)return null;
 let num=m[2],cents='0';if(unclear(num,code))return null;const tail=num.match(/[.,](\d{1,3})$/);
 if(tail&&tail[1].length<=(code==='KWD'?3:2)&&!(code==='KWD'&&kwdGrouped(raw,num,true))){cents=tail[1];num=num.slice(0,-tail[0].length)}
 // India writes 1,23,456
 if(!(code==='INR'?/^(?:\d+|\d{1,3}(?:[., '’]\d{2,3})*[., '’]\d{3})$/:/^(?:\d+|\d{1,3}(?:[., '’]\d{3})*)$/).test(num))return null;
 const n=Number(num.replace(/\D/g,'')+'.'+cents);
 return Number.isFinite(n)?{n,code}:null;
}
function readHistory(root,prefer){
 const out={rows:[],unread:0,oldest:Infinity};
 for(const tr of root.querySelectorAll('tr.wallet_table_row')){
  const at=Date.parse(clean(tr.querySelector('.wht_date')?.textContent).replace(',','')+' UTC');
  if(!Number.isFinite(at)){out.unread++;continue}
  const day=Math.round(at/DAY);out.oldest=Math.min(out.oldest,day);
  // The kind comes from the help link. Top-ups, Market trades and conversions are skipped.
  const link=tr.getAttribute('onclick')||'',game=/HelpWithTransaction\?/.test(link),inside=/HelpWithItemPurchase\?/.test(link);
  if(!game&&!inside)continue;
  const refund=!!tr.querySelector('.wth_item_refunded')&&!tr.querySelector('.wht_type')?.classList.contains('wht_refunded');
  const text=clean(tr.querySelector('.wht_total')?.textContent);
  if(!text||/^free$/i.test(text))continue;
  const p=historyPrice(text,prefer);
  if(!p){out.unread++;continue}
  out.rows.push([day,refund?'r':inside?'i':'g',p.n,p.code]);
 }
 return out;
}
let spend=null,spendBusy=false,spendNext=0,spendError='';
function savedSpend(){
 const id=steamId(),fresh=s=>s&&s.id===id&&s.at>Date.now()-600000&&s.at<=Date.now();
 if(!id)return null;
 if(fresh(spend))return spend;
 try{
  const s=JSON.parse(sessionStorage.getItem(spendCache));
  if(fresh(s)&&Array.isArray(s.rows)&&s.rows.every(r=>r.length===4&&Number.isFinite(r[0])&&'gir'.includes(r[1])&&Number.isFinite(r[2])&&codes.includes(r[3])))return spend=s;
 }catch{}
 return null;
}
function wipeSpend(){spend=null;spendNext=0;spendError='';try{sessionStorage.removeItem(spendCache)}catch{}}
async function loadSpend(){
 const id=steamId();
 if(!id||!spendPref().on||spendBusy||Date.now()<spendNext)return;
 spendBusy=true;spendNext=Date.now()+60000;spendError='';
 try{
  // l=english only affects this reply, so dates have one format. It does not change Steam's language.
  const r=await fetch('/account/history/?l=english',{credentials:'same-origin',cache:'no-store'});
  if(!r.ok)throw Error();
  const html=await r.text(),doc=new DOMParser().parseFromString(html,'text/html');
  if(!/g_historyCursor/.test(html)&&!doc.querySelector('.wallet_history_table'))throw Error();
  const prefer=source!=='auto'?source:detected||metadata()||storeCur||await currencyOf(ownCountry());
  const got=readHistory(doc,prefer),limit=today()-179;
  let cursor=null;try{cursor=JSON.parse(html.match(/g_historyCursor\s*=\s*(\{[^;]*\})\s*;/)?.[1]||'null')}catch{}
  if(/g_historyCursor\s*=\s*\{/.test(html)&&!cursor)throw Error();
  const session=html.match(/g_sessionID\s*=\s*"([0-9a-f]+)"/i)?.[1];
  for(let i=0;i<5&&cursor&&session&&got.oldest>=limit;i++){
   const body=new URLSearchParams({sessionid:session});for(const [k,v] of Object.entries(cursor))body.set('cursor['+k+']',v);
   const m=await fetch('/account/AjaxLoadMoreHistory/?l=english',{method:'POST',credentials:'same-origin',body});if(!m.ok)throw Error();
   const j=await m.json();if(!j||j.success===false||j.success===0)throw Error();
   // Steam's own page also takes an empty reply without a cursor as the end of the list.
   if(!String(j.html||'').trim()){if(j.cursor)throw Error();cursor=null;break}
   const more=readHistory(new DOMParser().parseFromString('<table>'+j.html+'</table>','text/html'),prefer);
   if(!Number.isFinite(more.oldest))throw Error();
   got.rows.push(...more.rows);got.unread+=more.unread;got.oldest=Math.min(got.oldest,more.oldest);cursor=j.cursor||null;
  }
  if(cursor&&got.oldest>=limit&&!Number.isFinite(got.oldest))throw Error();
  if(!spendPref().on||steamId()!==id)return;
  spend={id,at:Date.now(),rows:got.rows.filter(x=>x[0]>=limit),unread:got.unread,from:cursor&&got.oldest>=limit?got.oldest+1:0};
  try{sessionStorage.setItem(spendCache,JSON.stringify(spend))}catch{}
 }catch{spendError=tl('تعذّرت قراءة السجل. تأكد إنك مسجل دخول ثم اضغط تحديث.','Could not read your history. Check that you are signed in, then press Refresh.','No se pudo leer el historial. Comprueba que has iniciado sesión y pulsa Actualizar.','无法读取记录，请确认已登录后点刷新。')}
 finally{spendBusy=false;renderBudget()}
}
function spendSums(){
 const s=savedSpend();if(!s)return null;
 const now=today(),out=Array.from({length:6},()=>({g:0,i:0,r:0,net:0,full:true}));let skipped=s.unread;
 for(const [day,kind,n,code] of s.rows){
  const k=rateOf(code,target),p=out[Math.floor(Math.max(0,now-day)/30)];
  if(!p)continue;
  if(!k){skipped++;continue}
  p[kind]+=n*k;p.net+=kind==='r'?-n*k:n*k;
 }
 if(s.from)out.forEach((p,i)=>{p.full=now-(i*30+29)>=s.from});
 return {periods:out,skipped};
}
function limitNow(){const p=spendPref();return p.on&&Number.isFinite(p.limit)&&p.limit>0&&codes.includes(p.code)?p.limit*rateOf(p.code,target):0}

const limitBox=document.createElement('div');limitBox.id='scc-limit';limitBox.dir=ar?'rtl':'ltr';
let limitOver=false;
function limitText(){
 if(!usable()||!/^\/cart\/?$/.test(location.pathname)||!cartData?.items.length||!cartData.cents)return '';
 const limit=limitNow();if(!limit)return '';
 const total=parsePrice(cartData.text);
 if(!total||Math.round(total.n*100)!==cartData.cents||!rateOf(total.code,target))return '';
 const sums=spendSums();if(!sums){if(!document.hidden)loadSpend();return ''}
 const over=sums.periods[0].net+total.n*rateOf(total.code,target)-limit;
 const warning=(sums.skipped||!sums.periods[0].full?' ('+tl('بعض مشترياتك ما انحسبت','some purchases not counted','algunas compras sin contar','部分消费未计入')+')':'');
 limitOver=over>=.005;
 if(!limitOver)return tl('حدك الشهري: يبقى ','Monthly limit: ','Límite mensual: quedan ','每月上限：剩余 ')+shown(Math.max(0,-over))+tl(' بعد الشراء',' left after this',' tras la compra','（购买后）')+warning;
 return tl('هذي العربة تعدّي حدك الشهري بـ ','This cart passes your monthly limit by ','Este carrito supera tu límite mensual en ','此购物车超出每月上限 ')+shown(over)+warning;
}
function cartLimit(){
 const text=limitText(),el=text&&(cartTotal?.isConnected&&clean(cartTotal.textContent)===cartData.text?cartTotal:findTotal(cartData.text));
 if(!el||!el.getClientRects().length){detach(limitBox);return}
 if(limitBox.textContent!==text)limitBox.textContent=text;
 limitBox.dataset.state=limitOver?'short':'ok';
 const foot=cartFoot();if(foot){if(limitBox.parentNode!==foot)foot.append(limitBox);return}
 let row=gap;
 if(!gap.isConnected){row=el.parentElement;while(row.parentElement&&row!==document.body&&row.offsetWidth<200)row=row.parentElement;if(row===document.body)row=el}
 if(limitBox.previousElementSibling!==row)row.after(limitBox);
}

// The Budget tab.
let budgetTab=null,budgetSign='',revealed=false;
function hideBudget(){revealed=false;budgetSign='';budgetTab?.replaceChildren()}
const renderBudget=()=>guard('budget',drawBudget,hideBudget);
function drawBudget(){
 if(!budgetTab||panel.hidden||budgetTab.hidden||setup)return;
 if(budgetTab.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
 const pref=spendPref(),id=steamId(),ready=valid()&&!!fx.rates[target],list=targets();
 const folds=read('scc-fold-v1'),open=id=>folds[id]===true;
 let sums=ready&&pref.on?spendSums():null;
 if(open('spend')&&pref.on&&id&&ready&&!sums&&!spendError)loadSpend();
 const sale=nextSale(),sign=JSON.stringify([['spend','targets','sales'].map(open),pref,!!id,ready,target,fx?.stamp,decimals.value,revealed,spendError,sums,list,today(),sale&&[sale.id,daysTo(sale.from),daysTo(sale.to),sale.from<=Date.now()]]);
 if(sign===budgetSign)return;
 budgetSign=sign;budgetTab.replaceChildren();
 const folded=[],section=(title,id,note)=>{
  const s=item('section','',budgetTab),h=item('div','',s),b=item('button',title,h),on=open(id);h.className='sc-line';
  b.type='button';b.className='sc-fold';b.dataset.fold=id;b.setAttribute('aria-expanded',String(on));
  if(!on){if(note)item('small',note,b);folded.push(s)}
  b.onclick=()=>{write('scc-fold-v1',{...read('scc-fold-v1'),[id]:!on});renderBudget();budgetTab.querySelector('[data-fold='+id+']')?.focus()};
  return [s,h];
 };
 const link=(text,parent,run)=>{const b=item('button',text,parent);b.type='button';b.onclick=run;return b};
 const pair=(a,b,parent,cls)=>{const r=item('div','',parent);r.className='sc-row'+(cls?' '+cls:'');item('span',a,r);item('span',b,r);return r};
 const limitName=tl('الحد الشهري','Monthly limit','Límite mensual','每月上限');
 const [sp,sh]=section(tl('صرفك آخر 30 يوم','Spent in the last 30 days','Gastado en 30 días','最近 30 天支出'),'spend',pref.on?'':tx('إيقاف','Off'));
 if(!pref.on){
  item('p',tl('يقرأ سجل مشترياتك من ستيم ويحسبه على جهازك. ما يرسل شيء لأي أحد.','Reads your purchase history from Steam and adds it up on this PC. Nothing is sent anywhere else.','Lee tu historial de compras de Steam y lo suma en este PC. No se envía a nadie más.','从 Steam 读取购买记录并在本机计算，不会发送给其他任何人。'),sp);
  const b=link(tl('تفعيل','Turn on','Activar','开启'),sp,()=>{setSpend({on:true});wipeSpend();renderBudget()});
  if(!id){b.disabled=true;item('small',tl('سجل دخولك في ستيم أول.','Sign in to Steam first.','Inicia sesión en Steam.','请先登录 Steam。'),sp)}
 }else{
  if(sums)link(revealed?tl('إخفاء','Hide','Ocultar','隐藏'):tl('إظهار','Show','Mostrar','显示'),sh,()=>{revealed=!revealed;renderBudget()});
  if(!sums)item('p',spendError||tl('جاري القراءة…','Reading…','Leyendo…','读取中…'),sp);
  else{
   if(!sums.periods[0].full)item('small',tl('سجل آخر 30 يوم غير مكتمل','Last 30 days incomplete','Últimos 30 días incompletos','过去30天记录不完整'),sp);
   const now=sums.periods[0],prev=sums.periods[1],hide=n=>revealed?shown(n):'•••',limit=limitNow(),d=now.net-prev.net;
   item('div',hide(now.net),sp).className='sc-total';
   if(revealed&&prev.full&&Math.abs(d)>=.005)item('small',d<0?tl('أقل بـ ','Down ','Baja ','减少 ')+shown(-d)+tl(' من الـ30 يوم اللي قبلها',' from the 30 days before',' frente a los 30 días anteriores','（较前 30 天）'):tl('أكثر بـ ','Up ','Sube ','增加 ')+shown(d)+tl(' من الـ30 يوم اللي قبلها',' from the 30 days before',' frente a los 30 días anteriores','（较前 30 天）'),sp);
   pair(tl('ألعاب','Games','Juegos','游戏'),hide(now.g),sp);
   pair(tl('مشتريات داخل الألعاب','In-game purchases','Compras en juegos','游戏内购买'),hide(now.i),sp);
   if(now.r)pair(tl('مسترجع','Refunded','Reembolsado','已退款'),revealed?iso('-'+money(now.r,target)):'•••',sp);
   const row=item('div','',sp);row.className='sc-row';
   const l=item('label',limitName+' ',row);
   boxUnit(l,field(l,limitName,limit?plain(limit):'',n=>{setSpend({limit:n,code:target});setTimeout(()=>renderBudget(),0)}));
   if(limit){
    const left=limit-now.net;
    item('span',!revealed?'•••':left>=0?tl('باقي لك ','Left ','Quedan ','剩余 ')+shown(left):tl('تعدّيته بـ ','Over by ','Excedido en ','超出 ')+shown(-left),row);
    if(revealed){const bar=item('div','',sp);bar.className='sc-bar'+(left<0?' over':'');item('i','',bar).style.width=Math.max(0,Math.min(100,now.net/limit*100))+'%'}
   }
   const seen=sums.periods.filter(p=>p.full).reverse(),top=Math.max(0,...seen.map(p=>p.net));
   if(revealed&&seen.length>1&&top>0){
    const bars=item('div','',sp);bars.className='sc-bars';bars.dir='ltr';
    for(const p of seen){const c=item('div','',bars);item('i','',c).style.height=Math.round(Math.max(0,p.net)/top*52)+'px';item('small',String(Math.round(p.net)),c)}
    item('small',tl('كل عمود 30 يوم، والأخير هو الحالي.','Each bar is 30 days. The last one is current.','Cada barra son 30 días. La última es la actual.','每柱 30 天，最后一柱为当前。')+' ',sp);
   }
   item('small',tl('بدون شحن المحفظة وسوق ستيم. التحويل بسعر اليوم.','Without wallet top-ups and the Market. Converted at today\'s rate.','Sin recargas de cartera ni Mercado. Al cambio de hoy.','不含钱包充值和市场交易，按今日汇率换算。')+(sums.skipped?' '+tl('عمليات ما انحسبت','Not counted','Sin contar','未计入')+': '+sums.skipped:''),sp);
  }
  const foot=item('div','',sp);foot.className='sc-row';
  if(sums||spendError)link(tl('تحديث','Refresh','Actualizar','刷新'),foot,()=>{wipeSpend();budgetSign='';renderBudget()});
  link(tl('إيقاف وحذف','Turn off and clear','Desactivar y borrar','关闭并清除'),foot,()=>{setSpend({on:false,limit:0});wipeSpend();revealed=false;renderBudget()});
 }
 const ids=Object.keys(list),[ts]=section(tl('أسعار تنتظرها','Price targets','Precios deseados','目标价格'),'targets',ids.length?String(ids.length):'');
 if(!ids.length)item('p',tl('افتح صفحة لعبة واكتب السعر اللي تبيه.','Open a game page and type the price you want.','Abre la página de un juego y escribe el precio.','打开游戏页面并输入目标价格。'),ts);
 for(const app of ids){
  const t=list[app],row=item('div','',ts),name=t.name||'App '+app;row.className='sc-row';
  const a=item('a',name,row);a.dir='auto';a.href='/app/'+app+'/';
  const v=item('span','',row),hit=t.cents&&t.cc&&t.cc===ownCountry()&&reached(t,t.cents,t.cur);
  item('span',hit?tl('وصلت','Reached','Alcanzado','已到')+' '+iso(money(t.cents/100*rateOf(t.cur,t.code),t.code)):iso(money(t.n,t.code)),v).className=hit?'sc-good':'';
  link('×',v,()=>{setTarget(app,0);dropWatch()}).setAttribute('aria-label',tl('حذف','Remove','Quitar','移除')+' '+name);
 }
 const coming=sales.filter(s=>s.to>Date.now()),first=coming[0],[cs]=section(tl('تخفيضات ستيم الكبرى','Major Steam sales','Grandes rebajas de Steam','Steam 大型特卖'),'sales',first?(first.from<=Date.now()?endsIn(first.to):startsIn(first.from)):'');
 for(const s of coming){
  const on=s.from<=Date.now(),r=pair(saleName(s.id),on?endsIn(s.to):startsIn(s.from),cs,on?'sc-good':'');
  item('small',dayText(dayOf(s.from))+' - '+dayText(dayOf(s.to)),r.firstChild).className='sc-date';
 }
 if(!coming.length)item('p',tl('ما فيه مواعيد معلنة في هذي النسخة.','No announced dates in this version.','No hay fechas anunciadas en esta versión.','此版本没有已公布的日期。'),cs);
 const clear=link(tl('حذف سجل الأسعار والأسعار المستهدفة','Delete price history and targets','Borrar historial de precios y objetivos','删除价格记录和目标'),ts,()=>{
  if(clear.dataset.sure!=='1'){clear.dataset.sure='1';clear.textContent=tl('متأكد؟ اضغط مرة ثانية للحذف','Sure? Press again to delete','¿Seguro? Pulsa otra vez','确定吗？再按一次删除');return}
  unsaved.clear();
  try{localStorage.removeItem(historyKey);localStorage.removeItem(oldTargets);localStorage.removeItem(targetKey())}catch{}
  dropWatch();budgetSign='';renderBudget();
 });
 clear.className='sc-clear';
 for(const s of folded)for(const e of [...s.children].slice(1).concat([...s.firstChild.children].slice(1)))e.style.display='none';
}
style.textContent+=`
#scc-panel .sc-fold{display:flex;align-items:center;gap:8px;flex:1;text-align:start}#scc-panel .sc-fold small{margin-inline-start:auto}#scc-panel .sc-fold::after{content:'';width:6px;height:6px;margin:0 4px;flex:none;border:solid;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);opacity:.7}#scc-panel .sc-fold:not(:has(small:not([hidden])))::after{margin-inline-start:auto}#scc-panel details>section:first-of-type>.sc-line{border-top:0;margin-top:0;padding-top:0}#scc-panel details section label:last-child{border-bottom:0}#scc-panel>section>section:first-child>.sc-line{border-top:0;margin-top:0}#scc-panel .sc-fold[aria-expanded=true]::after{transform:rotate(-135deg)}
.sc-amount{width:84px;padding:4px 6px;border:1px solid #5b7186;border-radius:3px;background:rgba(127,127,127,.14);color:inherit;font:600 14px Arial,sans-serif;text-align:center}
.scc-g-extra .sc-chart{display:block;width:240px;max-width:100%;height:48px;margin:2px 0 4px;direction:ltr}.sc-chart path{fill:none;stroke:currentColor;stroke-width:2;opacity:.8}
#scc-basket{margin:12px 0}#scc-basket .sc-ask{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:8px 0}#scc-basket .scc-r-share{margin:0}#scc-basket .scc-r-share[aria-pressed=true]{background:rgba(102,192,244,.25)}#scc-basket a,#scc-alert a{color:inherit;text-decoration:underline}
#scc-limit{padding:9px 12px;margin:6px 0;background:#3a2a16;color:#ffce8c;font:600 14px/1.5 Arial;border-radius:4px}
#scc-alert{position:fixed;bottom:66px;left:14px;z-index:10000;box-sizing:border-box;width:min(340px,calc(100vw - 28px));padding:12px 15px;border:1px solid #485d70;border-radius:5px;background:#15181c;color:#e4e8ec;box-shadow:0 6px 24px #0005;font:14px/1.5 "Segoe UI",Tahoma,Arial,sans-serif}#scc-alert button{border:0;background:none;color:inherit;font:22px Arial;cursor:pointer;padding:0 4px}
:is(#scc-panel,#scc-alert) .sc-row{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:4px 0;font-size:13px}#scc-panel .sc-row a{min-width:0;overflow-wrap:anywhere}#scc-panel .sc-date{display:block}
#scc-panel .sc-row .sc-amount{display:inline-block;width:78px;padding:3px 5px;cursor:text}#scc-panel .sc-row>span:last-child{white-space:nowrap}#scc-panel .sc-row>span>button{margin-inline-start:8px}
#scc-panel .sc-total{font-size:32px;font-weight:600;line-height:1.3}#scc-panel .sc-good,#scc-panel .sc-good>span{color:#a3c46c!important}
#scc-panel .sc-bar{height:4px;margin:6px 0;background:var(--sc-line)}#scc-panel .sc-bar i{display:block;height:4px;background:var(--sc-blue)}#scc-panel .sc-bar.over i{background:#e0a458}
#scc-panel .sc-bars{display:flex;align-items:flex-end;gap:8px;margin:12px 0 2px}#scc-panel .sc-bars div{flex:1;text-align:center;min-width:0}#scc-panel .sc-bars i{display:block;background:var(--sc-line)}#scc-panel .sc-bars div:last-child i{background:var(--sc-blue)}
#scc-panel .sc-clear{display:block;margin-top:10px;font-size:12px}`;
style.textContent+='#scc-preview .scc-r-flag{display:inline-block;width:20px;height:14px;margin-inline-end:8px;vertical-align:-2px;border-radius:2px;background-size:cover;background-position:center}';
style.textContent+=`
#scc-wish{padding:0;border-left:0;overflow:hidden}#scc-wish .scc-w-top{display:flex;align-items:center;justify-content:space-between;gap:12px 24px;flex-wrap:wrap;padding:14px 20px}
#scc-wish .scc-w-grid{display:flex;flex-wrap:wrap;gap:10px 44px;margin:0}#scc-wish .scc-w-grid .scc-r-price{display:inline-block;font-size:20px;line-height:1.4}#scc-wish .scc-w-grid .scc-w-tag{margin-inline-start:7px!important;vertical-align:3px}
#scc-wish .scc-r-muted{font-size:13px}#scc-wish button{border:0;background:none;color:inherit;font:13px/1.5 "Motiva Sans",Arial,sans-serif;cursor:pointer}#scc-wish button:focus-visible{outline:2px solid #66c0f4;outline-offset:1px}
#scc-wish .scc-w-open{padding:6px 4px;font-size:15px;color:#66c0f4}
#scc-wish #scc-basket{margin:0;padding:12px 20px 14px;border:0;border-radius:0;background:rgba(0,0,0,.2)}#scc-wish #scc-basket[hidden]{display:none}#scc-basket .sc-ask{justify-content:space-between}
#scc-basket .scc-w-seg{display:inline-flex;padding:2px;border-radius:3px;background:rgba(0,0,0,.3)}#scc-basket .scc-w-seg button{padding:4px 12px;border-radius:2px;opacity:.8}#scc-basket .scc-w-seg button[aria-pressed=true]{background:#34536d;color:#fff;opacity:1}
#scc-basket .scc-r-list{gap:0}#scc-basket .scc-r-list .scc-r-row{border:0;padding:6px 0;flex-wrap:nowrap}#scc-basket .scc-r-row a{display:flex;align-items:center;gap:12px;min-width:0;overflow-wrap:anywhere;color:inherit;font-weight:600;text-decoration:none}#scc-basket .scc-r-row a:hover span{text-decoration:underline}
#scc-basket .scc-r-row img{flex:none;width:92px;height:35px;object-fit:cover;border-radius:2px}#scc-basket .scc-r-val{flex:none;gap:9px}#scc-basket .scc-r-val .scc-r-tag{margin:0}
#scc-basket .scc-r-list+.scc-r-head{margin:4px 0 0;padding-top:10px;border-top:1px solid rgba(255,255,255,.12)}#scc-basket .scc-w-save{margin-inline-start:12px;opacity:.75;font-size:13px}#scc-basket .scc-r-note{margin-top:8px}`;
style.textContent+=`
:is(#scc-region,#scc-cart)[data-ready],#scc-history{padding:0;border-left:0;overflow:hidden}:is(#scc-region,#scc-cart) .scc-w-top,#scc-history .scc-w-top{display:flex;align-items:center;justify-content:space-between;gap:10px 20px;padding:13px 18px}
:is(#scc-region,#scc-cart,#scc-history) .scc-w-grid{display:flex;flex-wrap:wrap;gap:8px 34px}:is(#scc-region,#scc-cart,#scc-history) .scc-w-grid .scc-r-price{font-size:19px;line-height:1.4}:is(#scc-region,#scc-cart,#scc-history) .scc-w-grid .scc-r-tag{margin-inline-start:7px;vertical-align:3px}
:is(#scc-region,#scc-cart,#scc-history) .scc-r-muted{font-size:13px}:is(#scc-region,#scc-cart) .scc-w-open,:is(#scc-region,#scc-cart) .scc-r-share{flex:none;margin:0;border:0;padding:4px;background:none;color:#66c0f4;font:15px/1.5 "Motiva Sans",Arial,sans-serif;cursor:pointer}:is(#scc-region,#scc-cart) .scc-r-share{font-size:13px}:is(#scc-region,#scc-cart) button:focus-visible{outline:2px solid #66c0f4;outline-offset:1px}
:is(#scc-region,#scc-cart) .scc-g-fold{padding:8px 18px 10px;background:rgba(0,0,0,.2)}:is(#scc-region,#scc-cart) .scc-g-fold[hidden]{display:none}:is(#scc-region,#scc-cart) .scc-r-list{gap:0;margin:0}:is(#scc-region,#scc-cart) .scc-r-row{border:0;padding:5px 0;flex-wrap:nowrap}:is(#scc-region,#scc-cart) .scc-r-name{font-weight:600}
:is(#scc-region,#scc-cart) .scc-r-val{flex-wrap:nowrap;gap:12px}:is(#scc-region,#scc-cart) .scc-r-val .scc-r-price{min-width:86px;text-align:end;white-space:nowrap}:is(#scc-region,#scc-cart) .scc-g-diff{min-width:54px;text-align:end}:is(#scc-region,#scc-cart) .scc-g-diff .scc-r-tag{margin:0}
:is(#scc-region,#scc-cart) .scc-g-end{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:4px}.scc-g-extra{padding:4px 0;font-size:13px}#scc-history>.scc-g-extra{padding:0 18px 10px}
#scc-history .scc-g-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 16px;padding:9px 18px;background:rgba(0,0,0,.2)}#scc-history .scc-g-state{margin-inline-start:10px}#scc-history :is(.scc-g-state,.scc-g-sale){font-size:13px;opacity:.8}
#scc-region #scc-history{margin:0;background:none!important;border-radius:0}#scc-history.joined .scc-w-top{display:none}.scc-w-top>.scc-copy{flex:none;margin:0;margin-inline-start:auto;border:0;padding:4px;background:none;color:#66c0f4;font:15px/1.5 "Motiva Sans",Arial,sans-serif;cursor:pointer}.scc-copy:focus-visible{outline:2px solid #66c0f4;outline-offset:1px}`;
style.textContent+=`
#scc-cart .scc-w-top{flex-wrap:wrap;gap:4px 16px}#scc-cart .scc-w-grid{gap:8px 26px;margin:0}#scc-cart .scc-w-grid .scc-r-own{font-size:inherit}#scc-cart .scc-w-open{padding-inline:0}
#scc-cart .scc-c-sub{font-size:12px;font-weight:400;padding-inline-start:32px;line-height:1.35}#scc-cart .scc-c-miss{color:#ffce8c}
#scc-cart .scc-c-foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 16px;padding:9px 18px;background:rgba(0,0,0,.2)}#scc-cart .scc-c-foot:empty{display:none}
#scc-cart .scc-c-foot>div{margin:0!important;padding:0!important;background:none!important;border-radius:0!important;font:600 13px/1.6 "Motiva Sans",Arial,sans-serif!important;color:#ffce8c}#scc-cart .scc-c-foot>[data-state=ok]{color:#a3c46c!important;font-weight:400!important}#scc-cart .scc-c-foot>#scc-limit[data-state=ok]{color:inherit!important;opacity:.8}
#scc-limit[data-state=ok]{background:#142434;color:#c7d5e0}`;

function mountCurrencyPanel(){
 const tr=(a,e,s,z)=>lang==='es'?s:lang==='zh'?z:tx(a,e);
 const head=item('div','');head.className='sc-head';
 const title=panel.querySelector('strong');
 title.dir='ltr';title.style.cssText='display:inline-flex;align-items:center;gap:6px';
 {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','10 8 46 48');svg.setAttribute('width','20');svg.setAttribute('height','21');svg.setAttribute('aria-hidden','true');
  for(const [d,c] of [['M14 11H44L52 19H23V53H14V11Z','currentColor'],['M27 29H48V37H34L27 29Z','#5b8bb4']]){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);p.setAttribute('fill',c);svg.append(p)}
  title.replaceChildren(svg,'Farq');
 }
 close.setAttribute('aria-label',close.textContent);close.textContent='×';head.append(title,close);
 const tabs=item('div','');tabs.className='sc-tabs';
 const convert=item('section',''),budget=item('section',''), pages=[convert,budget,options,updates];
 budgetTab=budget;
 panel.append(options,updates);
 const names=[tr('التحويل','Conversion','Conversión','换算'),tr('ميزانيتك','Budget','Gastos','预算'),tx('تخصيص العرض','Appearance'),tx('التحديثات','Updates')];
 const links=names.map((name,i)=>{
  const el=item('button',name,tabs);el.type='button';el.onclick=()=>open(i);return el;
 });
 function open(i){
  pages.forEach((page,n)=>{page.hidden=i!==n;links[n].setAttribute('aria-pressed',String(i===n))});
  if(i>1)pages[i].open=true;
  if(i===2)groups.forEach(draw=>draw());
  if(i===3&&modeLost&&!policy.disabled)saveMode();
  hideBudget();if(i===1)renderBudget();
  panel.scrollTop=0;
 }
 openUpdates=()=>open(3);
 options.querySelector('summary').hidden=true;
 titleUpdates.hidden=true;
 item('p',titleUpdates.textContent,updates);updates.prepend(updates.lastElementChild);
 options.prepend(modeLabel);
 const row=el=>el.closest('label'),tools='#farq-demo-toggle,#farq-deals-toggle,#farq-worth-toggle',switches=()=>[...options.querySelectorAll('label input[type=checkbox]')].filter(x=>!x.matches(tools));
 const groups=[
  ['price',tl('شكل السعر','Price display','Precio','价格显示'),()=>[modeLabel,row(tint),row(size),row(pos),row(decimals),row(second)],()=>badgeMode.selectedOptions[0]?.textContent],
  ['pages',tl('الصفحات واللوحة','Pages and panel','Páginas y panel','页面与面板'),()=>[row(themeMode),row(watchMode),row(alertMode),row(budgetMode),...[...options.querySelectorAll(tools)].map(row)]],
  ['badges',tl('علامات المكتبة','Library badges','Marcas de biblioteca','游戏库标记'),()=>[...switches().map(row),...options.querySelectorAll('#farq-tag-reset')],()=>switches().filter(x=>x.checked).length+'/'+switches().length],
 ].map(([id,title,rows,note])=>{
  const s=item('section',''),h=item('div','',s),b=item('button',title,h),small=note&&item('small','',b),body=item('div','',s);
  h.className='sc-line';b.type='button';b.className='sc-fold';b.dataset.fold=id;options.insertBefore(s,resetButton);
  const draw=()=>{
   const on=read('scc-fold-v1')[id]===true;
   for(const r of rows())if(r.parentNode!==body)body.append(r);
   body.hidden=!on;b.setAttribute('aria-expanded',String(on));
   if(small){small.hidden=on;small.textContent=note()}
  };
  b.onclick=()=>{write('scc-fold-v1',{...read('scc-fold-v1'),[id]:body.hidden});draw()};
  return draw;
 });
 const hero=item('section','',convert);hero.className='sc-hero';
 item('small',tr('سعر الصرف','Exchange rate','Tipo de cambio','汇率'),hero);
 const rate=item('div','',hero);rate.className='sc-rate';rate.dir='ltr';
 const basis=item('span','',rate),amount=item('b','',rate),unit=item('span','',rate);
 const pair=item('div','',convert);pair.className='sc-pair';
 const fields=[from,to].map((select,i)=>{
  const row=select.parentNode;pair.append(row);
  const label=row.querySelector('label'),input=row.querySelector('input');
  const line=item('div','',row);row.prepend(line);
  const pick=item('span','',line),code=item('span','',pick);
  pick.className='sc-pick';pick.dir='ltr';pick.append(select);line.prepend(label);
  label.textContent=i?tr('العرض','Display','Mostrar','显示'):tr('المتجر','Store','Tienda','商店');
  input.placeholder=tr('بحث بالاسم أو الرمز','Name or code','Nombre o código','名称或代码');
  select.addEventListener('change',()=>refreshField());
  function refreshField(){
   const c=select.value==='auto'?detected:select.value;
   const text=(c||select.selectedOptions[0]?.textContent||'—')+' ⌄';
   if(code.textContent!==text)code.textContent=text;
   flag(code,c);pick.title=select.selectedOptions[0]?.textContent||'';
  }
  return refreshField;
 });
 convert.prepend(intro);convert.append(choices,save);
 const regions=item('section','',convert),line=item('div','',regions);line.className='sc-line';
 item('span',tr('دول المقارنة','Compare regions','Regiones','比较地区'),line);
 const edit=item('button','',line);edit.type='button';
 const rows=item('section','',regions),editor=item('section','',regions);
 editor.append(regionLabel,extraWrap);
 function editing(on){
  editor.hidden=!on;rows.hidden=on;edit.setAttribute('aria-expanded',String(on));
  edit.textContent=on?tr('تم','Done','Listo','完成'):tr('تعديل','Edit','Editar','编辑');
 }
 edit.onclick=()=>editing(editor.hidden);editing(false);
 const foot=item('div','',convert);foot.className='sc-foot';foot.append(credit,toggle);
 convert.insertBefore(description,foot);convert.insertBefore(retry,foot);
 description.className='sc-info';
 let last='';
 open(0);
 button.setAttribute('aria-controls',panel.id);
 return function refreshPanel(){
  button.setAttribute('aria-label',title.textContent+' · '+button.textContent);
  button.classList.toggle('sc-alert',!!updateMark||failed||missing||button.textContent.includes('⚠'));
  if(links[3].textContent!==names[3]+updateMark)links[3].textContent=names[3]+updateMark;
  tabs.hidden=regions.hidden=setup;
  links[1].style.display=budgetMode.value==='off'?'none':'';
  if(setup&&convert.hidden||budgetMode.value==='off'&&!budget.hidden)open(0);
  if(panel.hidden)return;
  fields.forEach(fn=>fn());
  const c=source==='auto'?detected:source;
  const value=!setup&&enabled&&valid()&&!missing&&c&&c!==target&&fx.rates[c]&&fx.rates[target]&&!description.textContent.includes('≠')?100*fx.rates[target]/fx.rates[c]:0;
  hero.hidden=!value;
  if(value){
   basis.textContent='100 '+c+' ≈';
   const formatted=value.toLocaleString('en-US',{minimumFractionDigits:digits(target),maximumFractionDigits:value<1?6:Math.max(2,digits(target))});
   if(amount.textContent!==formatted)amount.textContent=formatted;
   amount.style.fontSize=amount.textContent.length>8?'23px':amount.textContent.length>6?'30px':'';
   if(unit.textContent!==target)unit.textContent=target;
  }
  const list=region.value==='off'?[]:[region.value,...extraRegions],signature='r'+list.join();
  if(last!==signature){
   last=signature;rows.replaceChildren();
   if(!list.length)item('small',tx('إيقاف','Off'),rows);
   for(const cc of list){
    const row=item('div','',rows);row.className='sc-country';
    item('span',regionName(cc),row);item('span',cc.toUpperCase(),row);
    const holder=item('span','',row);regionFlag(cc,holder);
   }
  }
 };
}
const refreshCurrencyPanel=mountCurrencyPanel();

// Family membership comes from Steam's borrowed game overviews, never from store eligibility.
const famTr=(a,e,s,z)=>lang==='es'?s:lang==='zh'?z:tx(a,e);
const familyLabel=item('label',famTr('علامة مكتبة العائلة','Family Library badges','Biblioteca familiar','家庭库标记'),options);
options.insertBefore(familyLabel,resetButton);
const familyToggle=item('input','',familyLabel);familyToggle.type='checkbox';familyToggle.id='farq-family-toggle';
familyToggle.checked=true;
try{familyToggle.checked=localStorage.getItem('farq-family-off')!=='1'}catch{}
familyToggle.onchange=()=>{
 try{localStorage.setItem('farq-family-off',familyToggle.checked?'0':'1')}catch{}
 clearFamily();familySync().catch(clearFamily);
};
const familyNodes=new Map(),familyCache=new Map();
let familyAccount='',familyBusy=false,familyNext=0,familyEpoch=0,familyCartKey='',familyCartIds=[],familyCartRetry=0;
const familyWarning=document.createElement('div');familyWarning.id='farq-family-cart';
const familyTip=document.createElement('div');familyTip.id='farq-family-tip';familyTip.popover='manual';
style.textContent+='#scc-panel #farq-family-toggle{width:17px;height:17px;accent-color:#8cb8da}.farq-family-host{position:relative!important}.farq-family-tag{display:inline-flex!important;align-items:center;gap:6px;vertical-align:middle;margin-inline:10px 2px;padding:0 9px;height:22px;background:linear-gradient(100deg,#39c4ff 0%,#2c82f8 43%,#153ac0 100%);color:#fff!important;border:0;border-radius:2px;box-shadow:0 2px 5px rgba(0,0,0,.55);font:700 11px/22px "Motiva Sans","Segoe UI",Arial,sans-serif!important;letter-spacing:0.03em;text-shadow:0 1px 1px rgba(0,0,0,.35);-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;white-space:nowrap;text-transform:none;cursor:help;box-sizing:border-box;z-index:6}.farq-family-tag:after{content:attr(data-caption);unicode-bidi:plaintext}.farq-family-tag svg{width:14px;height:14px;flex:none;shape-rendering:geometricPrecision}.farq-family-tag.farq-family-tile{position:absolute!important;inset:auto!important;left:-4px!important;top:16px!important;margin:0!important;min-width:0;max-width:calc(100% + 4px);gap:5px;padding:0 7px;height:20px;border:0;border-radius:0;background:linear-gradient(100deg,#39c4ff 0%,#2c82f8 43%,#153ac0 100%);color:#fff!important;box-shadow:0 2px 4px rgba(0,0,0,.65);font:700 10.5px/20px "Motiva Sans","Segoe UI",Arial,sans-serif!important;letter-spacing:0.02em;text-shadow:0 1px 1px rgba(0,0,0,.35);-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;direction:ltr;overflow:hidden;text-overflow:ellipsis}.farq-family-tile:after{display:inline!important}.farq-family-tag.farq-family-tile svg{width:13px;height:13px;flex:none;shape-rendering:geometricPrecision}.farq-family-tag.farq-family-tile.farq-compact{top:3px!important;left:0!important;height:15px;padding:0 5px;gap:3.5px;max-width:118px;font:700 8.5px/15px "Motiva Sans","Segoe UI",Arial,sans-serif!important;letter-spacing:0.01em}.farq-family-tag.farq-family-tile.farq-compact svg{width:10px;height:10px}.farq-family-tag.farq-family-tile.farq-inside{left:0!important;max-width:100%}.farq-family-tile.farq-lower{top:37px!important}#farq-family-tip,#farq-family-cart{font:600 13px/1.55 "Motiva Sans","Segoe UI",Arial,sans-serif;color:#eef7ff;background:linear-gradient(100deg,rgba(44,130,248,.22),rgba(21,58,192,.16));border:1px solid rgba(57,196,255,.38);border-radius:3px;padding:9px 13px;box-shadow:0 3px 10px rgba(0,0,0,.45);-webkit-font-smoothing:antialiased;white-space:pre-line;overflow-wrap:anywhere}#farq-family-tip{position:fixed;inset:auto;margin:0;overflow:visible;pointer-events:none;max-width:min(310px,85vw);z-index:2147483647;background:#102033}#farq-family-cart{margin:10px 0;border-inline-start:4px solid #39c4ff}#scc-cart .scc-c-foot>#farq-family-cart{padding:7px 12px!important}';
function familyUser(){
 try{
  const sid=steamId();
  if(/^7656\d{13}$/.test(sid))return String(BigInt(sid)-76561197960265728n);
  if(Number(window.g_AccountID)>0)return String(window.g_AccountID);
 }catch{}
 return '';
}
function removeFamily(host){
 const node=familyNodes.get(host);
 if(!node)return;
 if(node.matches(':hover')||!node.isConnected)detach(familyTip);
 detach(node);host.classList.remove('farq-family-host');familyNodes.delete(host);
}
function clearFamily(){
 familyEpoch++;familyCache.clear();familyAccount='';familyNext=0;
 familyCartKey='';familyCartIds=[];familyCartRetry=0;
 for(const host of familyNodes.keys())removeFamily(host);
 detach(familyWarning);detach(familyTip);
}
function familyText(info){
 const parts=[famTr('في مكتبة العائلة','In your Family Library','En tu biblioteca familiar','已在家庭库中')];
 if(info.name)parts.push(famTr('المالك','Owner','Propietario','拥有者')+' · '+iso(info.name));
 if(Number.isInteger(info.copies)&&info.copies>0)parts.push(famTr('عدد النسخ','Copies','Copias','副本数')+' · '+info.copies);
 return parts.join('\n');
}
function markFamily(host,id,info,tile){
 let node=familyNodes.get(host);
 if(!node||node.parentNode!==host){
  removeFamily(host);
  node=document.createElement('span');node.className='farq-family-tag'+(tile?' farq-family-tile':'');
  node.dataset.caption=famTr('في مكتبة عائلة STEAM','IN STEAM FAMILY LIBRARY','EN TU FAMILIA DE STEAM','在 STEAM 家庭库中');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('stroke','none');svg.setAttribute('fill','currentColor');
  path.setAttribute('d','M12 1a3.1 3.1 0 1 0 0 6.2A3.1 3.1 0 1 0 12 1M4.5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M19.5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M1 20v-6q0-4 4-4h2q-2 3-2 6v4ZM23 20v-6q0-4-4-4h-2q2 3 2 6v4ZM7 22v-7q0-6 5-6t5 6v7h-4v-6h-2v6Z');
  if(tile){
   if(getComputedStyle(host).overflowX!=='visible')node.classList.add('farq-inside');
   if(host.querySelector('.ds_flag:not(.ds_flag_empty)')&&host.offsetHeight>=60)node.classList.add('farq-lower');
  }
  svg.append(path);node.append(svg);
  if(tile&&getComputedStyle(host).position==='static')host.classList.add('farq-family-host');
  node.onmouseenter=()=>{
   familyTip.textContent=node.getAttribute('aria-label');familyTip.dir=ar?'rtl':'ltr';document.body.append(familyTip);familyTip.showPopover?.();
   const r=node.getBoundingClientRect();
   const w=familyTip.offsetWidth,h=familyTip.offsetHeight,x=Math.max(6,Math.min(r.left,innerWidth-w-8)),p=preview.isConnected&&preview.getBoundingClientRect();
   const free=y=>y>=4&&y+h<=innerHeight-4&&!(p&&x<p.right&&p.left<x+w&&y<p.bottom&&p.top<y+h);
   familyTip.style.left=x+'px';
   familyTip.style.top=([r.top-h-6,r.bottom+6,p&&p.top-h-6,p&&p.bottom+6].find(y=>y!==false&&free(y))??r.bottom+6)+'px';
  };
  node.onmouseleave=()=>detach(familyTip);
  host.append(node);familyNodes.set(host,node);
 }
 if(tile){
  node.style.transform='';
  const imgW=host.querySelector('img')?.clientWidth||host.clientWidth;
  const small=host.classList.contains('search_result_row')||(imgW>0&&imgW<185);
  node.classList.toggle('farq-compact',small);
  // Newer pages draw the DLC corner as an image. Sit below its icon.
  const corner=host.querySelector('img[src*="capsule_dlc"]')?.clientHeight||0;
  if(corner&&!small)node.style.setProperty('top',Math.round(corner*.6)+'px','important');else node.style.removeProperty('top');
  const cap=small?famTr('مكتبة العائلة','FAMILY LIBRARY','BIBLIOTECA FAMILIAR','家庭库'):famTr('في مكتبة عائلة STEAM','IN STEAM FAMILY LIBRARY','EN TU FAMILIA DE STEAM','在 STEAM 家庭库中');
  if(node.dataset.caption!==cap)node.dataset.caption=cap;
 }
 if(node.dataset.game!==id){detach(familyTip);node.dataset.game=id}
 const label=familyText(info);
 if(node.getAttribute('aria-label')!==label)node.setAttribute('aria-label',label);
}
// Share one DOM walk across badge passes until the next task or an async lookup.
let familyTargetSnapshot;
function familyTargets(){
 if(!familyTargetSnapshot){
  familyTargetSnapshot=scanFamilyTargets();
  setTimeout(()=>{familyTargetSnapshot=null},0);
 }
 return familyTargetSnapshot;
}
// Steam's newer pages arrive as finished HTML that React then takes over. A badge added before that makes React fail (error 418) and redraw the page.
// While the page is loading, window.SSR may simply not have arrived yet.
const taken=e=>document.readyState!=='loading'&&(!window.SSR||Object.keys(e).some(k=>k.startsWith('__react'))||performance.now()>15000);
function scanFamilyTargets(){
 const hosts=new Map(),path=location.pathname.match(/^\/app\/(\d+)/);
 const title=document.querySelector('#appHubAppName');
 if(path&&title)hosts.set(title,{id:path[1],tile:false});
 for(const a of document.querySelectorAll('a[href*="/app/"],[data-ds-appid]')){
  if(!a.getClientRects().length||a.closest('#scc-panel,#scc-cart,#scc-region,#scc-preview,#scc-wish,#farq-deals,header,footer'))continue;
  let rect=a.getBoundingClientRect();
  // A plain link around a big picture is only one line of text high (top of /charts/)
  if(rect.height<30&&a.querySelector('img')?.clientHeight>=60&&getComputedStyle(a).display==='inline'&&taken(a)){a.style.display='inline-block';rect=a.getBoundingClientRect()}
  if(rect.bottom< -300||rect.top>innerHeight+400||!taken(a))continue;
  const id=previewApp(a);
  if(!id||!/^\d+$/.test(id)||path?.[1]===id)continue;
  const text=a.querySelector('.search_name .title,.tab_item_name,.wishlist_row .title');
  const host=a;
  if(!text&&(!a.querySelector('img')||rect.width<76||rect.height<30))continue;
  if(!text&&a.parentElement?.closest('a[href*="/app/"],[data-ds-appid]')&&previewApp(a.parentElement.closest('a[href*="/app/"],[data-ds-appid]'))===id)continue;
  if(!hosts.has(host))hosts.set(host,{id,tile:host===a});
 }
 return hosts;
}
async function familyCart(epoch){
 const here=/^\/cart\/?$/.test(location.pathname);
 let data=here&&cartData;
 if(here&&!data)try{data=readCart(window.SSR)}catch{}
 const cc=here&&ownCountry();
 const key=cc&&data?.items?.length&&data.text?cc+'|'+data.items.join()+data.text:'';
 if(key!==familyCartKey){familyCartKey=key;familyCartRetry=0;familyCartIds=[];detach(familyWarning)}
 if(!key||Date.now()<familyCartRetry||!findTotal(data.text))return;
 familyCartRetry=Date.now()+60000;
 const lookup=await storeItems(cc,data.items);
 if(epoch!==familyEpoch||familyCartKey!==key)return;
 familyCartIds=[...new Set(data.items.flatMap(k=>lookup(k).apps.map(String)))];
}
// Prices first. The badges measure the page, so they wait until the browser has drawn it anyway.
let badgeTimer=0;
function badges(run){
 if(active&&enabled&&!setup)badgeTimer||=setTimeout(()=>{badgeTimer=0;run()},50);
 else{clearTimeout(badgeTimer);badgeTimer=0;run()}
}
async function familySync(){
 if(!active||!enabled||setup||!familyToggle.checked||document.hidden){
  if(familyAccount)clearFamily();return;
 }
 const account=familyUser();
 if(account!==familyAccount){clearFamily();familyAccount=account}
 if(!account||familyBusy||typeof window.Millennium?.callServerMethod!=='function')return;
 const epoch=familyEpoch;
 familyBusy=true;
 try{
  if(/^\/cart\/?$/.test(location.pathname))familyCart(epoch).catch(()=>{});
  else if(familyCartKey){familyCartKey='';familyCartIds=[];detach(familyWarning)}
  let hosts=familyTargets();
  const now=Date.now();
  for(const [host,node] of familyNodes)if(hosts.get(host)?.id!==node.dataset.game)removeFamily(host);
  const ids=[...new Set([...familyCartIds,...[...hosts.values()].map(x=>x.id)])];
  const needed=ids.filter(id=>!familyCache.has(id)||familyCache.get(id).until<now).slice(0,500);
  if(needed.length&&now>=familyNext){
   familyNext=now+1500;
   const payload=JSON.stringify({account,ids:needed});
   let raw,timer;
   try{
    raw=await Promise.race([askBackend('FamilyMatches',{payload}),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000)})]);
   }catch{}finally{clearTimeout(timer)}
   if(epoch!==familyEpoch||account!==familyUser())return;
   let reply;try{reply=typeof raw==='string'?JSON.parse(raw):raw}catch{}
   if(!reply?.ready){clearFamily();familyAccount=account;familyNext=Date.now()+3000;return}
   familyTargetSnapshot=null;hosts=familyTargets();
   for(const id of needed)familyCache.set(id,{info:reply.matches?.[id]||null,until:now+30000});
   if(familyCache.size>1500)for(const id of familyCache.keys()){if(familyCache.size<=1000)break;if(!ids.includes(id))familyCache.delete(id)}
  }
  const infoFor=id=>{const hit=familyCache.get(id);return hit?.until>Date.now()?hit.info:null};
  for(const [host,{id,tile}] of hosts){
   const info=infoFor(id);
   if(info&&host.isConnected)markFamily(host,id,info,tile);else removeFamily(host);
  }
  const names=familyCartIds.map(id=>infoFor(id)?.game).filter(Boolean);
  let cart=cartData;
  if(names.length&&!cart)try{cart=readCart(window.SSR)}catch{}
  const total=names.length&&cart?.text&&findTotal(cart.text);
  if(total&&/^\/cart\/?$/.test(location.pathname)){
   const line=famTr('متوفرة في مكتبة العائلة','Already in your Family Library','Ya en tu biblioteca familiar','已在家庭库中')+' · '+names.join(ar?'، ':', ');
   if(familyWarning.textContent!==line)familyWarning.textContent=line;
   const foot=cartFoot();
   if(foot){if(familyWarning.parentNode!==foot)foot.append(familyWarning);return}
   const row=total.parentElement;
   if(row&&row!==document.body&&familyWarning.parentElement!==row.parentElement)row.after(familyWarning);
  }else detach(familyWarning);
 }finally{familyBusy=false}
}


// Games another account on this PC already owns. The backend stays silent for the signed-in account and its family.
const accLabel=item('label',famTr('علامة حساباتك الثانية','Other account badges','Juegos en otras cuentas','其他账户标记'),options);
options.insertBefore(accLabel,resetButton);
const accToggle=item('input','',accLabel);accToggle.type='checkbox';accToggle.id='farq-acc-toggle';
// Off by default: on a shared PC it shows other people's games and names.
try{accToggle.checked=localStorage.getItem('farq-accounts')==='1'}catch{}
accToggle.onchange=()=>{
 try{localStorage.setItem('farq-accounts',accToggle.checked?'1':'0')}catch{}
 clearAcc(true);accSync().catch(clearAcc);
};
const accTags=new Map(),accKeys=new WeakMap(),accCache=new Map(),accPics=new Map();
let accUser='',accBusy=false,accNext=0,accEpoch=0;
const accCard=document.createElement('div');accCard.id='farq-acc-card';accCard.dir=ar?'rtl':'ltr';
style.textContent+=`#scc-panel #farq-acc-toggle{width:17px;height:17px;accent-color:#8cb8da}
#farq-acc-card,.farq-acc-tag{font-family:"Motiva Sans","Segoe UI",Arial,sans-serif;letter-spacing:0;text-transform:none;box-sizing:border-box}
#farq-acc-card{display:flex;align-items:center;flex-wrap:wrap;gap:12px 28px;margin:0 0 16px;padding:14px 16px;border-radius:8px;background:linear-gradient(270deg,#33485c,#212e3c);box-shadow:0 2px 10px #0004,inset 0 1px #ffffff14}
.farq-acc-owner{display:flex;align-items:center;gap:13px;min-width:0}
.farq-acc-text{display:flex;flex-direction:column;gap:3px;min-width:0;text-align:start}
.farq-acc-text span{color:#a9bccd;font-size:13px;line-height:18px}
.farq-acc-text bdi{color:#fff;font-size:18px;line-height:22px;font-weight:700;overflow-wrap:anywhere}
.farq-acc-pic{position:relative;flex:none;width:46px;height:46px}
.farq-acc-pic i{display:block;width:100%;height:100%;border-radius:50%;background:#4b6277 center/cover;box-shadow:0 0 0 2px #ffc65c}
.farq-acc-pic svg{position:absolute;right:-5px;bottom:-4px;width:19px;height:19px;border-radius:50%;box-shadow:0 0 0 2px #2c3e50}
.farq-acc-host{position:relative!important}
.farq-acc-tag{position:absolute;z-index:6;pointer-events:none;display:flex;align-items:center;gap:6px;height:20px;padding-block:0;padding-inline:5px 8px;background:linear-gradient(100deg,#ffd97a,#ffb52e 50%,#f0890f);color:#1d1503;font-size:11px;font-weight:700;line-height:20px;white-space:nowrap;box-shadow:0 2px 4px #000a}
.farq-acc-tag>span{overflow:hidden;text-overflow:ellipsis}
.farq-acc-tag .farq-acc-pic{width:14px;height:14px}
.farq-acc-tag .farq-acc-pic i{border-radius:2px;box-shadow:none}
.farq-acc-tag.farq-acc-small{height:16px;padding-inline:3px 6px;gap:4px;font-size:10px;line-height:16px}
.farq-acc-tag.farq-acc-small .farq-acc-pic{width:12px;height:12px}`;
const accCall=async(method,data)=>{
 const raw=await askBackend(method,{payload:JSON.stringify(data)});
 return typeof raw==='string'?JSON.parse(raw):raw;
};
function accPicture(id,check){
 const pic=document.createElement('div'),img=item('i','',pic);pic.className='farq-acc-pic';
 if(check)pic.insertAdjacentHTML('beforeend','<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="10" fill="#ffc65c"/><path d="m5.6 10.3 3 3 5.8-6.2" fill="none" stroke="#1b2530" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>');
 if(!accPics.has(id)){
  // A failed or empty avatar is forgotten after 30 s, so it is retried without a request storm
  const p=accCall('GetAvatar',{id}).then(r=>/^[A-Za-z0-9+/]+=*$/.test(r?.png||'')?`url(data:image/png;base64,${r.png})`:'').catch(()=>'');
  accPics.set(id,p);p.then(url=>{if(!url)setTimeout(()=>{if(accPics.get(id)===p)accPics.delete(id)},30000)});
 }
 accPics.get(id).then(url=>{if(url)img.style.backgroundImage=url});
 return pic;
}
function removeAcc(img){
 const tag=accTags.get(img);if(!tag)return;
 const host=tag.parentNode;detach(tag);accTags.delete(img);
 if(host&&!host.querySelector(':scope>.farq-acc-tag'))host.classList.remove('farq-acc-host');
}
function clearAcc(pics){
 if(pics)accPics.clear();
 accEpoch++;accCache.clear();accUser='';accNext=0;
 for(const img of accTags.keys())removeAcc(img);
 detach(accCard);
}
const accList=id=>{const hit=accCache.get(id);return hit?.until>Date.now()?hit.list:[]};
const accShown=(img,a)=>{for(let e=img;e&&e!==a.parentElement;e=e.parentElement){const c=getComputedStyle(e);if(c.opacity==='0'||c.visibility==='hidden')return false}return true};
// Cover image -> app id, for the games on or near the screen
function accCovers(){
 const out=new Map(),here=location.pathname.match(/^\/app\/(\d+)/)?.[1];
 for(const a of document.querySelectorAll('a[href*="/app/"],[data-ds-appid]')){
  const r=a.getBoundingClientRect();
  if(!r.width||r.bottom<-300||r.top>innerHeight+400||!taken(a)||a.closest('#scc-panel,#scc-cart,#scc-region,#scc-preview,#scc-wish,header,footer,#global_header'))continue;
  const id=previewApp(a);
  if(!/^\d+$/.test(id)||id===here)continue;
  const outer=a.parentElement?.closest('a[href*="/app/"],[data-ds-appid]');
  if(outer&&previewApp(outer)===id)continue;
  let best=null,area=0;
  for(const img of a.querySelectorAll('img')){
   const size=img.offsetWidth*img.offsetHeight;
   if(img.offsetWidth>=90&&img.offsetHeight>=34&&size>area&&accShown(img,a)){best=img;area=size}
  }
  if(best)out.set(best,id);
 }
 return out;
}
function markAcc(img,id,list){
 const link=img.closest('a[href*="/app/"],[data-ds-appid]');
 if(!link){removeAcc(img);return}
 const key=id+'|'+list.map(o=>o.id+o.name).join('|');
 let tag=accTags.get(img);
 if(!tag||accKeys.get(tag)!==key||tag.parentNode!==img.parentNode){
  removeAcc(img);
  tag=document.createElement('div');tag.className='farq-acc-tag';accKeys.set(tag,key);tag.dir=ar?'rtl':'ltr';
  tag.append(accPicture(list[0].id));item('span','',tag);
  if(getComputedStyle(img.parentNode).position==='static')img.parentNode.classList.add('farq-acc-host');
  img.parentNode.append(tag);accTags.set(img,tag);
 }
 const w=img.offsetWidth,small=w<185||link.classList.contains('search_result_row');
 tag.classList.toggle('farq-acc-small',small);
 // Tiny covers only have room for the name
 const lead=!small?famTr('في حسابك: ','IN YOUR ACCOUNT: ','EN TU CUENTA: ','在你的账户中：'):w>=150?famTr('في حساب: ','IN ACCOUNT: ','EN CUENTA: ','账户：'):'';
 const text=lead+iso(list[0].name)+(list.length>1?' '+iso('+'+(list.length-1)):'');
 if(tag.lastChild.textContent!==text)tag.lastChild.textContent=text;
 // Stay clear of Steam's own wishlist flag and DLC corner
 let top=small?3:16;
 if(img.offsetHeight>=60&&link.querySelector('.ds_flag:not(.ds_flag_empty)'))top=37;
 if(!small)top=Math.max(top,Math.round((link.querySelector('img[src*="capsule_dlc"]')?.clientHeight||0)*.6));
 const css={left:img.offsetLeft+'px',top:img.offsetTop+top+'px',maxWidth:w+'px'};
 for(const k in css)if(tag.style[k]!==css[k])tag.style[k]=css[k];
}
function showAccCard(app){
 // A free license only matters when the game costs money now
 const paid=[...document.querySelectorAll('#game_area_purchase [data-price-final]')].some(e=>+e.dataset.priceFinal>0);
 const list=(app?accList(app):[]).filter(o=>!o.free||paid);
 if(!list.length){detach(accCard);return}
 const key=JSON.stringify([app,list]);
 if(accKeys.get(accCard)!==key){
  accKeys.set(accCard,key);accCard.replaceChildren();
  for(const o of list){
   const owner=item('div','',accCard),pic=accPicture(o.id,true);owner.className='farq-acc-owner';owner.append(pic);
   const text=item('div','',owner);text.className='farq-acc-text';
   item('span',famTr('عندك في حساب','You own this on another account','Lo tienes en otra cuenta','你的另一个账户已拥有'),text);
   item('bdi',o.name,text);
  }
 }
 if(accCard.isConnected)return;
 const spot=document.querySelector('#game_area_purchase');
 if(spot)spot.before(accCard);else document.querySelector('.page_content_ctn,.page_content')?.prepend(accCard);
}
function sweepAcc(tiles){
 for(const [img,tag] of accTags)if(!img.isConnected||tiles.get(img)!==accKeys.get(tag).split('|')[0])removeAcc(img);
}
async function accSync(){
 if(!active||!enabled||setup||!accToggle.checked||document.hidden){
  if(accUser)clearAcc(true);return;
 }
 const account=familyUser();
 if(account!==accUser){clearAcc(true);accUser=account}
 if(!account||accBusy||typeof window.Millennium?.callServerMethod!=='function')return;
 const epoch=accEpoch;
 accBusy=true;
 try{
  const here=()=>location.pathname.match(/^\/app\/(\d+)/)?.[1],now=Date.now();
  let app=here(),tiles=accCovers();
  sweepAcc(tiles);
  const ids=[...new Set([app,...tiles.values()])].filter(Boolean);
  const needed=ids.filter(id=>!(accCache.get(id)?.until>now+5000)).slice(0,500);
  if(needed.length&&now>=accNext){
   accNext=now+1000;
   let reply,timer;
   try{reply=await Promise.race([accCall('GetOwners',{account,ids:needed}),new Promise(r=>{timer=setTimeout(r,4000)})])}catch{}finally{clearTimeout(timer)}
   if(epoch!==accEpoch||account!==familyUser())return;
   if(!reply?.ready){clearAcc();accUser=account;accNext=Date.now()+3000;return}
   for(const id of needed)accCache.set(id,{list:reply.found?.[id]||[],until:now+30000});
   if(accCache.size>1500)for(const id of accCache.keys()){if(accCache.size<=1000)break;if(!ids.includes(id))accCache.delete(id)}
  }
  // The page may have changed while the backend was answering
  app=here();if(needed.length)tiles=accCovers();
  sweepAcc(tiles);
  showAccCard(app);
  for(const [img,id] of tiles){
   const list=accList(id).filter(o=>!o.free);
   if(list.length&&img.isConnected)markAcc(img,id,list);else removeAcc(img);
  }
 }finally{accBusy=false}
}

// Games the user has on Epic or GOG, and games given away there now. The backend matches them on this PC, the libraries never reach the page.
const storeNames=new Map();
let storeOwned=null,storeUser='',shopBusy=false;
style.textContent+=`#scc-panel .farq-store-toggle{width:17px;height:17px;accent-color:#8cb8da}
.farq-store-card,.farq-store-tag{display:flex;align-items:center;box-sizing:border-box;color:#fff;font-family:"Motiva Sans","Segoe UI",Arial,sans-serif;letter-spacing:0;text-transform:none}
.farq-store-card{gap:12px;margin:0 0 16px;padding:11px 16px;border-inline-start:3px solid;border-radius:3px;font-size:14px;line-height:20px}
.farq-store-card svg{width:24px;height:24px;flex:none}
.farq-store-host{position:relative!important}
.farq-store-tag{position:absolute;z-index:6;left:0;top:16px;pointer-events:none;direction:ltr;gap:5px;height:20px;padding-block:0;padding-inline:5px 7px;border-inline-start:2px solid;font-size:10.5px;font-weight:700;line-height:20px;white-space:nowrap;max-width:100%;overflow:hidden;box-shadow:0 1px 3px #000a}
.farq-store-tag svg{width:12px;height:12px;flex:none}
.farq-store-tag.farq-store-small{top:3px;height:16px;gap:4px;padding-inline:4px 6px;font-size:10px;line-height:16px}
.farq-store-tag.farq-store-small svg{width:10px;height:10px}
.farq-store-tag.farq-store-lower{top:37px}
[dir=rtl] .farq-store-tag,[dir=rtl] .farq-family-tile{direction:rtl}
/* Arabic search rows have the cover on the right and the price on the left */
[dir=rtl] .search_result_row>.farq-store-tag{left:auto;right:0}
[dir=rtl] .search_result_row>.farq-family-tile{left:auto!important;right:0!important}
.farq-store-card span,.farq-store-tag span{color:#fff}
/* Arabic text keeps its order on Steam pages that stay left to right */
.farq-store-tag span{unicode-bidi:plaintext}
.farq-store-card .farq-free-end{margin-inline-start:auto;opacity:.8;font-size:13px}
.farq-store-card a,.farq-store-card a:hover{color:#fff;font-size:13px;text-decoration:underline;text-underline-offset:3px}`;
function storeToggle(key,label){
 const row=item('label',label,options);options.insertBefore(row,resetButton);
 const toggle=item('input','',row);toggle.type='checkbox';toggle.id='farq-'+key+'-toggle';toggle.className='farq-store-toggle';
 try{toggle.checked=localStorage.getItem('farq-'+key)==='1'}catch{}
 toggle.onchange=()=>{
  try{localStorage.setItem('farq-'+key,toggle.checked?'1':'0')}catch{}
  for(const s of stores)if(s.toggle===toggle)s.clear();
  storeSync().catch(clearStores);
 };
 return toggle;
}
// "Ends today at 7:00 PM", in the time of this PC
function freeEnd(stop){
 const end=new Date(stop*1000),locale={ar:'ar-u-nu-latn-ca-gregory',es:'es',zh:'zh-CN'}[lang]||'en-US';
 const time=end.toLocaleTimeString(locale,{hour:'numeric',minute:'2-digit'});
 const day=new Date();
 if(end.toDateString()===day.toDateString())return famTr('ينتهي اليوم ','Ends today at ','Termina hoy a las ','今天结束：')+time;
 day.setDate(day.getDate()+1);
 if(end.toDateString()===day.toDateString())return famTr('ينتهي بكرة ','Ends tomorrow at ','Termina mañana a las ','明天结束：')+time;
 return famTr('ينتهي ','Ends ','Termina el ','结束时间：')+end.toLocaleDateString(locale,{month:'short',day:'numeric'})+(ar?'، ':', ')+time;
}
function storeBadge({key,toggle,method,free,owned,long,short,path,color,edge,after}){
 const logo='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="'+path+'"/></svg>';
 const paint=(e,text)=>{e.innerHTML=logo;e.style.background=color;e.style.borderColor=edge;item('span',text,e);return e};
 const ending=free&&document.createElement('span'),link=free&&document.createElement('a');
 const card=paint(document.createElement('div'),owned);card.id='farq-'+key+'-card';card.className='farq-store-card';card.dir=ar?'rtl':'ltr';
 if(free){ending.className='farq-free-end';link.textContent=famTr('افتح صفحتها','Open page','Abrir página','打开页面');link.target='_blank';link.rel='noopener noreferrer';card.append(ending,link)}
 const tags=new Map(),cache=new Map();
 let next=0,epoch=0;
 const drop=host=>{
  const tag=tags.get(host);if(!tag)return;
  detach(tag);tags.delete(host);if(!host.querySelector('.farq-store-tag'))host.classList.remove('farq-store-host');
 };
 function clear(){
  epoch++;storeOwned=null;cache.clear();next=0;
  for(const host of tags.keys())drop(host);
  detach(card);
 }
 function mark(host){
  let tag=tags.get(host);
  if(!tag||tag.parentNode!==host){
   drop(host);
   tag=paint(document.createElement('div'),'');tag.className='farq-store-tag farq-'+key+'-tag';
   if(getComputedStyle(host).position==='static')host.classList.add('farq-store-host');
   host.append(tag);tags.set(host,tag);
  }
  const w=host.querySelector('img')?.clientWidth||host.clientWidth,small=host.classList.contains('search_result_row')||w<185;
  tag.classList.toggle('farq-store-small',small);
  const text=small?short:long;
  if(tag.lastChild.textContent!==text)tag.lastChild.textContent=text;
  tag.classList.toggle('farq-store-lower',!!host.querySelector('.ds_flag:not(.ds_flag_empty)')&&host.offsetHeight>=60);
  const corner=small?0:Math.round((host.querySelector('img[src*="capsule_dlc"]')?.clientHeight||0)*.6);
  const top=corner?corner+'px':'';if(tag.style.top!==top)tag.style.top=top;
  if(tag.style.maxWidth!==w+'px')tag.style.maxWidth=w+'px';
 }
 async function sync(account){
  if(!toggle.checked){if(tags.size||cache.size)clear();return}
  const began=epoch;
  const app=()=>location.pathname.match(/^\/app\/(\d+)/)?.[1];
  const hosts=()=>new Map([...familyTargets()].filter(([,x])=>x.tile).map(([h,x])=>[h,x.id]));
  const ids=[...new Set([app(),...hosts().values()])].filter(Boolean),cc=ownCountry();
  const needed=ids.filter(id=>!(cache.get(id)?.until>Date.now())).slice(0,500);
  if(needed.length&&cc&&Date.now()>=next)try{
   // A failed lookup waits 30 s
   next=Date.now()+30000;
   const unnamed=needed.filter(id=>!storeNames.has(id));
   if(unnamed.length){
    const lookup=await storeItems(cc,unnamed.map(id=>'a'+id));
    for(const id of unnamed){const name=lookup('a'+id)?.name;if(name)storeNames.set(id,name)}
   }
   let raw,timer;
   try{raw=await Promise.race([askBackend(method,{payload:JSON.stringify({account,country:free?cc.toUpperCase():undefined,games:needed.map(id=>[id,storeNames.get(id)||''])})}),new Promise(r=>{timer=setTimeout(r,4000)})])}finally{clearTimeout(timer)}
   if(began!==epoch||account!==familyUser())return;
   const reply=typeof raw==='string'?JSON.parse(raw):raw;
   if(!reply?.ready){clear();next=Date.now()+(reply?.wait?3000:30000);return}
   // Before the first badge, ask Steam's own list of purchases too. It knows games the library list leaves out.
   if(!storeOwned&&needed.some(id=>reply.matches?.[id])){
    const r=await fetch('/dynamicstore/userdata/?t='+Date.now());
    const list=r.ok&&(await r.json()).rgOwnedApps;
    if(began!==epoch||account!==familyUser())return;
    if(!Array.isArray(list))throw new Error("Invalid ownership response");
    storeOwned=new Set(list.map(String));
   }
   next=Date.now()+1500;
   for(const id of needed)cache.set(id,{has:!!reply.matches?.[id]&&!storeOwned.has(id),info:reply.matches?.[id],until:Date.now()+30000});
   if(cache.size>1500)for(const id of cache.keys()){if(cache.size<=1000)break;if(!ids.includes(id)){cache.delete(id);storeNames.delete(id)}}
  }catch{}finally{familyTargetSnapshot=null}
  if(began!==epoch||account!==familyUser())return;
  // The page may have changed during the lookups
  const has=id=>{const c=cache.get(id);return !!c?.has&&c.until>Date.now()&&(!free||c.info.stop*1000>Date.now())},now=hosts(),here=app();
  for(const host of tags.keys())if(!now.has(host))drop(host);
  for(const [host,id] of now){
   // One badge per cover: a game already in Steam, in the family or on another account keeps that badge
   if(has(id)&&host.isConnected&&!host.querySelector('.farq-family-tag,.farq-acc-tag')&&!(after&&host.querySelector(after))&&!host.matches('.ds_owned')&&!host.querySelector('.ds_owned_flag'))mark(host);else drop(host);
  }
  const paid=[...document.querySelectorAll('#game_area_purchase [data-price-final]')].some(e=>+e.dataset.priceFinal>0);
  const spot=document.querySelector('#game_area_purchase');
  if(here&&has(here)&&paid&&spot&&!document.querySelector('.game_area_already_owned,#appHubAppName .farq-family-tag'+(free?',#farq-epic-card,#farq-gog-card':''))){
   if(free){
    const {stop,url}=cache.get(here).info,text=freeEnd(stop);
    if(ending.textContent!==text)ending.textContent=text;
    if(link.href!==url&&/^https:\/\/(store\.epicgames|www\.gog)\.com\//.test(url))link.href=url;
   }
   if(card.parentNode!==spot.parentNode)spot.before(card);
  }else detach(card);
 }
 return {toggle,clear,sync,key};
}
const stores=[];
const epicStore={toggle:storeToggle('epic',famTr('علامة ألعابك في Epic','Epic Games badges','Juegos en Epic Games','Epic 游戏标记')),key:'epic',method:'EpicMatches',color:'#0B0E12',edge:'#5B8BB4',
 owned:famTr('عندك في Epic Games','You already own this on Epic Games','Ya lo tienes en Epic Games','你已在 Epic Games 拥有'),
 long:famTr('في مكتبتك على EPIC','IN YOUR EPIC LIBRARY','EN TU BIBLIOTECA DE EPIC','在你的 EPIC 游戏库中'),
 short:famTr('مكتبة EPIC','EPIC LIBRARY','BIBLIOTECA EPIC','EPIC 游戏库'),
 path:'M3.537 0C2.165 0 1.66.506 1.66 1.879V18.44a4.262 4.262 0 00.02.433c.031.3.037.59.316.92.027.033.311.245.311.245.153.075.258.13.43.2l8.335 3.491c.433.199.614.276.928.27h.002c.314.006.495-.071.928-.27l8.335-3.492c.172-.07.277-.124.43-.2 0 0 .284-.211.311-.243.28-.33.285-.621.316-.92a4.261 4.261 0 00.02-.434V1.879c0-1.373-.506-1.88-1.878-1.88zm13.366 3.11h.68c1.138 0 1.688.553 1.688 1.696v1.88h-1.374v-1.8c0-.369-.17-.54-.523-.54h-.235c-.367 0-.537.17-.537.539v5.81c0 .369.17.54.537.54h.262c.353 0 .523-.171.523-.54V8.619h1.373v2.143c0 1.144-.562 1.71-1.7 1.71h-.694c-1.138 0-1.7-.566-1.7-1.71V4.82c0-1.144.562-1.709 1.7-1.709zm-12.186.08h3.114v1.274H6.117v2.603h1.648v1.275H6.117v2.774h1.74v1.275h-3.14zm3.816 0h2.198c1.138 0 1.7.564 1.7 1.708v2.445c0 1.144-.562 1.71-1.7 1.71h-.799v3.338h-1.4zm4.53 0h1.4v9.201h-1.4zm-3.13 1.235v3.392h.575c.354 0 .523-.171.523-.54V4.965c0-.368-.17-.54-.523-.54zm-3.74 10.147a1.708 1.708 0 01.591.108 1.745 1.745 0 01.49.299l-.452.546a1.247 1.247 0 00-.308-.195.91.91 0 00-.363-.068.658.658 0 00-.28.06.703.703 0 00-.224.163.783.783 0 00-.151.243.799.799 0 00-.056.299v.008a.852.852 0 00.056.31.7.7 0 00.157.245.736.736 0 00.238.16.774.774 0 00.303.058.79.79 0 00.445-.116v-.339h-.548v-.565H7.37v1.255a2.019 2.019 0 01-.524.307 1.789 1.789 0 01-.683.123 1.642 1.642 0 01-.602-.107 1.46 1.46 0 01-.478-.3 1.371 1.371 0 01-.318-.455 1.438 1.438 0 01-.115-.58v-.008a1.426 1.426 0 01.113-.57 1.449 1.449 0 01.312-.46 1.418 1.418 0 01.474-.309 1.58 1.58 0 01.598-.111 1.708 1.708 0 01.045 0zm11.963.008a2.006 2.006 0 01.612.094 1.61 1.61 0 01.507.277l-.386.546a1.562 1.562 0 00-.39-.205 1.178 1.178 0 00-.388-.07.347.347 0 00-.208.052.154.154 0 00-.07.127v.008a.158.158 0 00.022.084.198.198 0 00.076.066.831.831 0 00.147.06c.062.02.14.04.236.061a3.389 3.389 0 01.43.122 1.292 1.292 0 01.328.17.678.678 0 01.207.24.739.739 0 01.071.337v.008a.865.865 0 01-.081.382.82.82 0 01-.229.285 1.032 1.032 0 01-.353.18 1.606 1.606 0 01-.46.061 2.16 2.16 0 01-.71-.116 1.718 1.718 0 01-.593-.346l.43-.514c.277.223.578.335.9.335a.457.457 0 00.236-.05.157.157 0 00.082-.142v-.008a.15.15 0 00-.02-.077.204.204 0 00-.073-.066.753.753 0 00-.143-.062 2.45 2.45 0 00-.233-.062 5.036 5.036 0 01-.413-.113 1.26 1.26 0 01-.331-.16.72.72 0 01-.222-.243.73.73 0 01-.082-.36v-.008a.863.863 0 01.074-.359.794.794 0 01.214-.283 1.007 1.007 0 01.34-.185 1.423 1.423 0 01.448-.066 2.006 2.006 0 01.025 0zm-9.358.025h.742l1.183 2.81h-.825l-.203-.499H8.623l-.198.498h-.81zm2.197.02h.814l.663 1.08.663-1.08h.814v2.79h-.766v-1.602l-.711 1.091h-.016l-.707-1.083v1.593h-.754zm3.469 0h2.235v.658h-1.473v.422h1.334v.61h-1.334v.442h1.493v.658h-2.255zm-5.3.897l-.315.793h.624zm-1.145 5.19h8.014l-4.09 1.348z'};
const gogStore={toggle:storeToggle('gog',famTr('علامة ألعابك في GOG','GOG badges','Juegos en GOG','GOG 游戏标记')),key:'gog',method:'GogMatches',color:'#86328A',edge:'#C78ACB',after:'.farq-epic-tag',
 owned:famTr('عندك في GOG','You already own this on GOG','Ya lo tienes en GOG','你已在 GOG 拥有'),
 long:famTr('في مكتبتك على GOG','IN YOUR GOG LIBRARY','EN TU BIBLIOTECA DE GOG','在你的 GOG 游戏库中'),
 short:famTr('مكتبة GOG','GOG LIBRARY','BIBLIOTECA GOG','GOG 游戏库'),
 path:'M7.15 15.24H4.36a.4.4 0 0 0-.4.4v2c0 .21.18.4.4.4h2.8v1.32h-3.5c-.56 0-1.02-.46-1.02-1.03v-3.39c0-.56.46-1.02 1.03-1.02h3.48v1.32zM8.16 11.54c0 .58-.47 1.05-1.05 1.05H2.63v-1.35h3.78a.4.4 0 0 0 .4-.4V6.39a.4.4 0 0 0-.4-.4H4.39a.4.4 0 0 0-.41.4v2.02c0 .23.18.4.4.4H6v1.35H3.68c-.58 0-1.05-.46-1.05-1.04V5.68c0-.57.47-1.04 1.05-1.04H7.1c.58 0 1.05.47 1.05 1.04v5.86zM21.36 19.36h-1.32v-4.12h-.93a.4.4 0 0 0-.4.4v3.72h-1.33v-4.12h-.93a.4.4 0 0 0-.4.4v3.72h-1.33v-4.42c0-.56.46-1.02 1.03-1.02h5.61v5.44zM21.37 11.54c0 .58-.47 1.05-1.05 1.05h-4.48v-1.35h3.78a.4.4 0 0 0 .4-.4V6.39a.4.4 0 0 0-.4-.4h-2.03a.4.4 0 0 0-.4.4v2.02c0 .23.18.4.4.4h1.62v1.35H16.9c-.58 0-1.05-.46-1.05-1.04V5.68c0-.57.47-1.04 1.05-1.04h3.43c.58 0 1.05.47 1.05 1.04v5.86zM13.72 4.64h-3.44c-.58 0-1.04.47-1.04 1.04v3.44c0 .58.46 1.04 1.04 1.04h3.44c.57 0 1.04-.46 1.04-1.04V5.68c0-.57-.47-1.04-1.04-1.04m-.3 1.75v2.02a.4.4 0 0 1-.4.4h-2.03a.4.4 0 0 1-.4-.4V6.4c0-.22.17-.4.4-.4H13c.23 0 .4.18.4.4zM12.63 13.92H9.24c-.57 0-1.03.46-1.03 1.02v3.39c0 .57.46 1.03 1.03 1.03h3.39c.57 0 1.03-.46 1.03-1.03v-3.39c0-.56-.46-1.02-1.03-1.02m-.3 1.72v2a.4.4 0 0 1-.4.4v-.01H9.94a.4.4 0 0 1-.4-.4v-1.99c0-.22.18-.4.4-.4h2c.22 0 .4.18.4.4zM23.49 1.1a1.74 1.74 0 0 0-1.24-.52H1.75A1.74 1.74 0 0 0 0 2.33v19.34a1.74 1.74 0 0 0 1.75 1.75h20.5A1.74 1.74 0 0 0 24 21.67V2.33c0-.48-.2-.92-.51-1.24m0 20.58a1.23 1.23 0 0 1-1.24 1.24H1.75A1.23 1.23 0 0 1 .5 21.67V2.33a1.23 1.23 0 0 1 1.24-1.24h20.5a1.24 1.24 0 0 1 1.24 1.24v19.34z'};
const freeToggle=storeToggle('free',famTr('المجاني الحين في Epic وGOG','Free now on Epic and GOG','Gratis ahora en Epic y GOG','Epic 和 GOG 限时免费'));
const freeStore=(store,name,method,after)=>storeBadge({...store,key:store.key+'-free',toggle:freeToggle,method,free:true,after,
 owned:famTr('مجانية الحين على ','Free right now on ','Gratis ahora mismo en ','限时免费：')+name,
 long:famTr('مجانية الحين على ','FREE NOW ON ','GRATIS AHORA EN ','限时免费：')+store.key.toUpperCase(),
 short:famTr('مجانية على ','FREE ON ','GRATIS EN ','免费：')+store.key.toUpperCase()});
stores.push(storeBadge(epicStore),storeBadge(gogStore),
 freeStore(epicStore,'Epic Games','EpicFree','.farq-epic-tag,.farq-gog-tag'),
 freeStore(gogStore,'GOG','GogFree','.farq-epic-tag,.farq-gog-tag,.farq-epic-free-tag'));
function clearStores(){for(const s of stores)s.clear()}
function resetStores(){for(const s of stores)s.toggle.checked=false;for(const k of ['epic','gog','free'])try{localStorage.removeItem('farq-'+k)}catch{}clearStores()}
async function storeSync(){
 const account=familyUser();
 if(!active||!enabled||setup||document.hidden||account!==storeUser){
  storeUser=active&&enabled&&!setup&&!document.hidden?account:'';clearStores();
  if(!storeUser)return;
 }
 if(!account||shopBusy||typeof window.Millennium?.callServerMethod!=='function')return;
 shopBusy=true;
 try{for(const s of stores)await s.sync(account)}finally{shopBusy=false}
}

// "Share your new games": remembers what was in the cart, waits until Steam lists it as owned, then draws one picture of it.
// Only app numbers are kept, on this PC. No price, account name or date is on the picture.
const boughtKey='farq-bought';
let boughtBusy=false,boughtNext=0,boughtMiss=0,boughtHere='',boughtLinks=null,boughtItems=null,boughtHid=0,boughtDraw=0;
// One record for each Steam ID: wait = in the cart and not owned yet, list = the last purchase
const boughtOf=id=>{const s=id&&read(boughtKey)[id];return s&&typeof s==='object'&&!Array.isArray(s)?s:{}};
const boughtNow=()=>boughtOf(steamId());
const boughtPut=(id,s)=>write(boughtKey,{...read(boughtKey),[id]:s});
const appList=(v,most=5000)=>Array.isArray(v)?v.filter(x=>Number.isSafeInteger(x)&&x>0).slice(0,most):[];
const newGames=()=>appList(boughtNow().list,300);
const inCart=()=>/^\/cart\/?$/.test(location.pathname);
async function ownedApps(){
 const r=await fetch('/dynamicstore/userdata/?t='+Date.now(),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();
 const list=(await r.json()).rgOwnedApps;if(!Array.isArray(list))throw Error();return new Set(list.map(Number));
}
// Moves what arrived from the waiting list to the purchase. Steam can hand over one order in parts.
function boughtGot(s,owned){
 const wait=appList(s.wait),got=wait.filter(a=>owned.has(a));if(!got.length)return s;
 return {...s,wait:wait.filter(a=>!owned.has(a)),when:Date.now(),order:s.at,list:[...new Set([...(s.order===s.at?appList(s.list):[]),...got])],seen:false};
}
async function boughtRead(id){
 // Steam changes the cart without a reload, so other links on the page mean it has to be read again
 const links=[...new Set([...document.querySelectorAll('a[href*="/app/"],a[href*="/sub/"],a[href*="/bundle/"]')].filter(a=>!a.closest('[id^="scc-"],[id^="farq-"]')).map(a=>a.pathname))].sort().join();
 if(links===boughtLinks)return;
 let data;if(boughtItems===null)try{data=readCart(window.SSR)}catch{}
 if(!data?.items.length){if(boughtItems===null&&!links)return;data=await fetchCart()}
 if(!data)throw Error();
 const key=data.own.join();
 // An empty cart on arrival can be one that was just paid. Emptied while open, it was not.
 if(key!==(boughtItems||'')){
  const [look,owned]=await Promise.all([storeItems(ownCountry(),data.own),ownedApps()]);if(steamId()!==id)return;
  const s=boughtGot(boughtOf(id),owned),wait=[...new Set(data.own.flatMap(k=>look(k)?.apps||[]))].filter(a=>!owned.has(a));
  if(wait.length||appList(boughtOf(id).wait).length)boughtPut(id,{...s,at:Date.now(),wait,checked:0});
  if(data.own.some(k=>!look(k)?.apps.length))throw Error();
 }
 if(key===boughtItems)boughtNext=performance.now()+Math.min(15000*2**boughtMiss++,600000);else boughtNext=boughtMiss=0;
 boughtItems=key;boughtLinks=links;
}
async function boughtCheck(id){
 const s=boughtOf(id),now=Date.now(),age=now-s.at;if(!appList(s.wait).length)return;
 // A cart left alone for a week is no longer a purchase in progress, and neither is what is still missing an hour after the rest came
 if(!(age<7*DAY)||s.order===s.at&&now-s.when>3600000){boughtPut(id,{...s,wait:[]});return}
 if(now>=s.checked&&now-s.checked<(age<3600000?60000:1800000))return;
 const owned=await ownedApps();if(steamId()!==id)return;
 // Another tab may have changed the record meanwhile
 boughtPut(id,{...boughtGot(boughtOf(id),owned),checked:Date.now()});boughtMiss=0;boughtOffer();
}
async function boughtSync(){
 boughtOffer();
 const id=active&&enabled&&!setup&&!document.hidden?steamId():'';if(!id||boughtBusy)return;
 const cart=inCart(),here=id+cart;if(here!==boughtHere){boughtHere=here;boughtLinks=boughtItems=null;boughtNext=boughtMiss=0}
 if(performance.now()<boughtNext)return;
 boughtBusy=true;
 try{await(cart?boughtRead(id):boughtCheck(id))}
 // Steam not answering is not a fault: wait longer each time
 catch{boughtNext=performance.now()+Math.min(15000*2**boughtMiss++,600000)}
 finally{boughtBusy=false}
}
const boughtBox=document.createElement('div');boughtBox.id='farq-bought';boughtBox.dir=ar?'rtl':'ltr';boughtBox.setAttribute('role','status');
{
 const go=item('button',tl('شارك ألعابك الجديدة','Share your new games','Comparte tus juegos nuevos','分享你的新游戏'),boughtBox),x=item('button','×',boughtBox);go.type=x.type='button';
 x.setAttribute('aria-label',tx('إغلاق','Close'));
 const seen=()=>{const s=boughtNow();boughtHid=s.when;boughtPut(steamId(),{...s,seen:true});boughtOffer()};
 x.onclick=seen;go.onclick=()=>shareFrom(go,seen);
}
const boughtAgain=item('button',tl('شارك آخر مشترياتك','Share your last purchase','Compartir tu última compra','分享上次购买的游戏'),options);boughtAgain.type='button';options.insertBefore(boughtAgain,resetButton);
boughtAgain.onclick=()=>shareFrom(boughtAgain);
async function shareFrom(b,done){
 const name=b.dataset.name||=b.textContent;b.disabled=true;
 try{await shareBought();b.textContent=name;done?.()}catch{b.textContent=tl('ستيم ما رد. جرّب مرة ثانية','Steam did not answer. Try again','Steam no respondió. Inténtalo de nuevo','Steam 没有响应，请重试')}finally{b.disabled=false}
}
function boughtOffer(){
 const any=newGames().length>0;boughtAgain.hidden=!any;
 const show=active&&enabled&&!setup&&any&&!boughtNow().seen&&boughtNow().when!==boughtHid&&!alertBox.isConnected&&!inCart();
 if(show&&!boughtBox.isConnected)document.body.append(boughtBox);else if(!show)detach(boughtBox);
}
async function boughtGames(ids){
 const out=new Map();
 for(let i=0;i<ids.length;i+=50){
  const r=await fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='+encodeURIComponent(JSON.stringify({ids:ids.slice(i,i+50).map(appid=>({appid})),context:{language:'english',country_code:ownCountry().toUpperCase()},data_request:{include_assets:true}})),{credentials:'omit'});
  if(!r.ok)throw Error();
  const list=(await r.json()).response?.store_items;if(!Array.isArray(list))throw Error();
  for(const x of list){
   const name=clean(x.name).slice(0,120),a=x.assets||{};if(x.success!==1||!name)continue;
   const url=f=>f&&a.asset_url_format?'https://shared.fastly.steamstatic.com/store_item_assets/'+String(a.asset_url_format).replace('${FILENAME}',()=>f):'';
   out.set(x.id,{id:x.id,name,type:x.type,parent:x.related_items?.parent_appid,cover:url(a.library_capsule_2x||a.library_capsule),header:url(a.header)});
  }
 }
 // Add-ons and soundtracks that came with their game are not games of their own
 return ids.map(id=>out.get(id)).filter(g=>g&&!(g.type&&out.has(g.parent)));
}
async function shareBought(){
 const games=await boughtGames(newGames());if(!games.length)return;
 const load=async g=>{if(!('pic' in g))g.pic=await loadImage(g.cover)||await loadImage(g.header)};
 const off=new Set(),view=showShare(document.createElement('canvas'));
 view.card.classList.add('farq-b-card');
 const tools=item('div','');tools.className='farq-b-tools';view.bar.before(tools);
 const list=item('details','',tools);item('summary',tl('الألعاب الظاهرة','Games shown','Juegos visibles','显示的游戏'),list);
 for(const g of games){const l=item('label','',list),c=item('input','',l);c.type='checkbox';c.checked=true;l.append(' '+g.name);c.onchange=()=>{c.checked?off.delete(g.id):off.add(g.id);if(off.size===games.length){off.delete(g.id);c.checked=true;return}draw()}}
 if(games.length===1)tools.hidden=true;
 const save=item('button',tl('حفظ الصورة','Save image','Guardar imagen','保存图片'),view.bar);save.type='button';view.copy.after(save);
 save.onclick=()=>view.canvas().toBlob(b=>{if(!b)return;const a=document.createElement('a');a.download='farq-new-games.png';a.href=URL.createObjectURL(b);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)},'image/png');
 async function draw(){
  const turn=++boughtDraw,all=games.filter(g=>!off.has(g.id));
  // More than this makes too big a picture
  const shown=all.slice(0,60);
  view.copy.disabled=save.disabled=true;
  await Promise.all(shown.map(load));
  if(turn!==boughtDraw||!view.card.isConnected)return;
  view.use(boughtCanvas(shown,all.length));view.copy.disabled=save.disabled=false;if(!view.card.contains(document.activeElement))view.copy.focus();
 }
 draw();
}
function boughtCanvas(games,total){
 const n=games.length,W=1600,M=80,c=document.createElement('canvas'),g=c.getContext('2d');
 const ink='#f1f4f8',soft='#dce4ec',muted='#93a1b1',blue='#5b8bb4',panel='#131820';
 const font=(s,w=600)=>w+' '+s+'px "Motiva Sans","Segoe UI",Arial,sans-serif',X=(x,w=0)=>ar?W-x-w:x;
 let H=900;
 const start=h=>{H=Math.max(H,Math.round(h));c.width=W;c.height=H;g.direction=ar?'rtl':'ltr';g.fillStyle='#0b0e12';g.fillRect(0,0,W,H)};
 const width=(t,s,w)=>{g.font=font(s,w);return g.measureText(t).width};
 // Whole words, or single characters where a language has no spaces. Null when it needs a third line.
 const wrap=(t,s,max,most,w)=>{
  const out=[''];
  for(const part of t.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|[^\s\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+|\s+/g)||[]){
   const next=out.at(-1)+part;
   if(width(next.trim(),s,w)<=max)out[out.length-1]=next;
   else if(!part.trim())continue;
   else{if(width(part,s,w)>max)return null;if(out.at(-1).trim())out.push(part);else out[out.length-1]=part}
   if(out.length>most)return null;
  }
  return out.map(x=>x.trim());
 };
 const fit=(t,max,size,least,most=2,w=600,tall=1e4)=>{
  for(let s=size;s>=least;s--){
   let l=wrap(t,s,max,most,w);if(!l||l.length*s*1.25>tall)continue;
   // Even lines instead of one word left over
   for(let m=max*.95,x;l.length>1&&(x=wrap(t,s,m,l.length,w));m*=.95)l=x;
   return {s,l,h:l.length*s*1.25};
  }
  let l;while(!(l=wrap(t.trim()+'…',least,max,most,w))&&t.length>1)t=t.slice(0,-1);
  l||=[t];return {s:least,l,h:l.length*least*1.25};
 };
 // y is the top of the text, or its middle with mid
 const way=t=>/[\u0590-\u08ff]/.test(t)?'rtl':'ltr';
 const text=(t,x,y,max,size,{least=14,most=2,color=ink,mid=false,end=false,weight=600,tall}={})=>{
  const f=fit(t,max,size,least,most,weight,tall);g.direction=way(t);g.font=font(f.s,weight);g.fillStyle=color;g.textBaseline='middle';g.textAlign=end===ar?'left':'right';
  if(mid)y-=f.h/2;f.l.forEach((l,i)=>g.fillText(l,X(x),y+(i+.5)*f.s*1.25));return f.h;
 };
 const pic=(i,x,y,w,h)=>{
  const left=X(x,w);g.save();g.beginPath();g.roundRect(left,y,w,h,6);g.clip();g.fillStyle=panel;g.fillRect(left,y,w,h);
  if(i){const a=i.naturalWidth/i.naturalHeight,b=w/h,whole=a>1.5&&a<2.6&&b<1,k=whole===a>b?w/i.naturalWidth:h/i.naturalHeight,iw=i.naturalWidth*k,ih=i.naturalHeight*k;g.imageSmoothingQuality='high';g.drawImage(i,left+(w-iw)/2,y+(h-ih)/2,iw,ih)}
  g.restore();
 };
 const mark=y=>{
  const h=28,k=h/42,w=38*k,left=X(M,w);
  for(const [p,col] of [[[[0,0],[30,0],[38,8],[9,8],[9,42],[0,42]],ink],[[[13,18],[34,18],[34,26],[20,26]],blue]]){g.fillStyle=col;g.beginPath();for(const [a,b] of p)g.lineTo(left+a*k,y-h/2+b*k);g.fill()}
  text('Farq',M+w+12,y,200,24,{mid:true});
 };
 const count=total>n?tl(n+' من '+total+' لعبة',n+' of '+total+' games',n+' de '+total+' juegos',n+' / '+total+' 款游戏'):lang==='ar'?(n===1?'لعبة وحدة':n===2?'لعبتين':n<11?n+' ألعاب':n+' لعبة'):lang==='zh'?n+' 款游戏':n+(lang==='es'?(n===1?' juego':' juegos'):n===1?' game':' games');
 const tiles=(cols,w,gap,cap,y,size)=>{for(let i=0;i<n;i+=cols){const row=games.slice(i,i+cols);let x=(W-row.length*w-(row.length-1)*gap)/2;for(const q of row){pic(q.pic,x,y,w,w*1.5);text(q.name,x,y+w*1.5+10,w,size,{color:soft,weight:400,tall:cap-6});x+=w+gap}y+=w*1.5+cap+24}};
 const cap=66,size=k=>{const r=Math.ceil(n/k);return Math.min((W-2*M-24*(k-1))/k,((640-24*(r-1))/r-cap)/1.5)},half=Math.ceil(n/2),cols=n>12?6:size(n)>size(half)?n:half,rows=Math.ceil(n/cols),w=n>12?204:size(cols),all=rows*(w*1.5+cap)+(rows-1)*24;
 start(all+260);text(tl('جديد مكتبتي','New in my library','Nuevo en mi biblioteca','库中新游戏'),M,84,W-2*M-260,46,{mid:true,most:1});text(count,W-M,89.5,250,26,{mid:true,end:true,most:1,color:muted,weight:400});mark(H-50);
 if(n===1){const f=fit(games[0].name,W-2*M-496,72,30,4),fw=Math.max(...f.l.map(l=>width(l,f.s))),x=(W-496-fw)/2;pic(games[0].pic,x,150,426,639);text(games[0].name,x+496,470,W-2*M-496,72,{mid:true,least:30,most:4})}
 else tiles(cols,w,24,cap,150+(H-260-all)/2,w>200?22:19);
 return c;
}
style.textContent+='#farq-bought{position:fixed;bottom:66px;left:14px;z-index:10000;display:flex;align-items:center;border:1px solid #485d70;border-radius:5px;background:#15181c;color:#e4e8ec;box-shadow:0 6px 24px #0005}#farq-bought button{border:0;background:none;color:inherit;font:600 14px/1.4 "Segoe UI",Tahoma,Arial,sans-serif;padding:11px 14px;cursor:pointer}#farq-bought button+button{font:22px Arial;padding:4px 12px}#farq-bought button:hover{color:#fff;background:#232a32}#scc-share .farq-b-card{box-sizing:border-box;width:min(860px,92vw);max-height:96vh;overflow:auto;background:#15181c}#scc-share .farq-b-card,#scc-share .farq-b-card button{font-family:"Segoe UI",Tahoma,Arial,sans-serif}#scc-share .farq-b-card img{max-height:56vh;min-height:120px}#scc-share .farq-b-tools{margin-bottom:12px;font-size:13px}#scc-share details{margin-top:6px}#scc-share summary{cursor:pointer}#scc-share details label{display:block;text-align:start;padding:3px 0}#scc-share button:disabled{opacity:.5}#scc-share [hidden]{display:none}';

// "Free demo" chip on search rows (Steam's wishlist already has its own), using Steam's public GetItems API.
const demoLabel=item('label',famTr('علامة النسخة التجريبية','Free demo tags','Etiquetas de demo gratis','免费试玩标记'),options);
options.insertBefore(demoLabel,resetButton);
const demoToggle=item('input','',demoLabel);demoToggle.type='checkbox';demoToggle.id='farq-demo-toggle';demoToggle.className='farq-store-toggle';
demoToggle.checked=true;
try{demoToggle.checked=localStorage.getItem('farq-demo-off')!=='1'}catch{}
demoToggle.onchange=()=>{
 try{localStorage.setItem('farq-demo-off',demoToggle.checked?'0':'1')}catch{}
 if(!demoToggle.checked)clearDemo();else demoSync().catch(clearDemo);
};
style.textContent+='.farq-demo{display:inline-block;flex:none;vertical-align:middle;margin-inline-start:10px;padding:0 9px;height:21px;border-radius:3px;background:#5B8BB4;color:#0B0E12;font:700 12.5px/21px "Motiva Sans","Segoe UI",Arial,sans-serif;white-space:nowrap}';
const demoText=famTr('نسخة تجريبية','Free demo','Demo gratis','免费试玩');
const demoCache=new Map(),demoNodes=new Map();
let demoBusy=false,demoNext=0,demoEpoch=0,demoLoaded=false;
function demoLoad(){
 if(demoLoaded)return;demoLoaded=true;
 try{
  const raw=JSON.parse(sessionStorage.getItem('farq-demos')||'[]'),now=Date.now();
  if(Array.isArray(raw))for(const [id,has,until] of raw)if(typeof id==='string'&&until>now)demoCache.set(id,{has:!!has,until});
 }catch{}
}
function demoSave(){
 const now=Date.now();
 for(const [id,v] of demoCache)if(v.until<=now)demoCache.delete(id);
 while(demoCache.size>1000)demoCache.delete(demoCache.keys().next().value);
 try{sessionStorage.setItem('farq-demos',JSON.stringify([...demoCache].map(([id,v])=>[id,v.has?1:0,v.until])))}catch{}
}
function demoDrop(row){
 const chip=demoNodes.get(row);
 if(chip){detach(chip);demoNodes.delete(row)}
}
function clearDemo(){
 demoEpoch++;
 for(const row of [...demoNodes.keys()])demoDrop(row);
}
function resetDemo(){
 demoToggle.checked=true;
 try{localStorage.removeItem('farq-demo-off');sessionStorage.removeItem('farq-demos')}catch{}
 demoCache.clear();demoNext=0;clearDemo();
}
function demoRows(){
 const out=new Map();
 for(const row of document.querySelectorAll('.search_result_row')){
  const r=row.getBoundingClientRect();
  if(!r.width||r.bottom<-300||r.top>innerHeight+400)continue;
  const id=previewApp(row),spot=row.querySelector('.search_platforms');
  if(/^\d+$/.test(id)&&spot)out.set(row,{id,spot});
 }
 return out;
}
function demoPaint(rows){
 const now=Date.now();
 for(const [row,chip] of [...demoNodes]){
  if(!row.isConnected||previewApp(row)!==chip.dataset.game)demoDrop(row);
 }
 for(const [row,{id,spot}] of rows){
  const hit=demoCache.get(id);
  if(hit&&hit.until>now&&hit.has&&row.isConnected&&spot.isConnected){
   const cur=demoNodes.get(row);
   if(cur&&cur.parentNode===spot&&cur.dataset.game===id)continue;
   demoDrop(row);
   for(const old of row.querySelectorAll('.farq-demo'))detach(old);
   const chip=document.createElement('span');
   chip.className='farq-demo';chip.textContent=demoText;chip.dataset.game=id;
   spot.append(chip);demoNodes.set(row,chip);
  }else if(demoNodes.has(row))demoDrop(row);
 }
}
async function demoSync(){
 if(!active||!enabled||setup||!demoToggle.checked||document.hidden){
  if(demoNodes.size)clearDemo();return;
 }
 demoLoad();
 let rows=demoRows();
 demoPaint(rows);
 const now=Date.now();
 const needed=[...new Set([...rows.values()].map(x=>x.id))].filter(id=>{const c=demoCache.get(id);return !c||c.until<=now});
 if(!needed.length||demoBusy||now<demoNext)return;
 const epoch=demoEpoch,cc=(ownCountry()||'us').toUpperCase();
 demoBusy=true;
 try{
  for(let i=0;i<needed.length;i+=50){
   if(epoch!==demoEpoch)return;
   const part=needed.slice(i,i+50);
   const q={ids:part.map(id=>({appid:Number(id)})),context:{language:'english',country_code:cc},data_request:{include_basic_info:true,include_related_items:true}};
   const r=await fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='+encodeURIComponent(JSON.stringify(q)),{credentials:'omit'});
   if(!r.ok)throw Error(String(r.status));
   const list=(await r.json()).response?.store_items;if(!Array.isArray(list))throw Error();
   if(epoch!==demoEpoch)return;
   const found=new Map(list.map(x=>[String(x.id),x]));
   const until=Date.now()+21600000;
   for(const id of part){
    const x=found.get(id);
    const has=!!(x&&x.success===1&&x.type!==1&&!x.is_free&&!x.basic_info?.is_free&&((Array.isArray(x.related_items?.demos)&&x.related_items.demos.length>0)||(Array.isArray(x.demo_appid)&&x.demo_appid.length>0)));
    demoCache.set(id,{has,until});
   }
   demoSave();
  }
 }catch{demoNext=Date.now()+60000}finally{demoBusy=false}
 if(epoch!==demoEpoch||!active||!enabled||setup||!demoToggle.checked||document.hidden)return;
 demoPaint(demoRows());
}

// Games the family has on public wishlists. Off by default: only the switch makes the backend ask Steam for them.
const wantsToggle=storeToggle('wants',famTr('ألعاب يبيها أحد من العائلة','Games your family wants','Juegos que quiere tu familia','家人想要的游戏'));
wantsToggle.onchange=()=>{
 try{localStorage.setItem('farq-wants',wantsToggle.checked?'1':'0')}catch{}
 clearWants();wantsSync().catch(clearWants);
};
style.textContent+=`.farq-wants{background:#0B0E12;border-color:#5B8BB4!important}
.farq-wants svg{fill:#8cb8da}
.farq-store-card.farq-wants svg{width:22px;height:22px}
.farq-wants-text{flex:1;min-width:0}
.farq-store-card .farq-wants-text small{display:block;color:#a9bac8;font-size:12.5px}
.farq-store-card .farq-wants-who{max-width:40%;color:#dbe9f4;font-size:13px;overflow-wrap:anywhere;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3}
.farq-store-tag.farq-wants span{overflow:hidden;text-overflow:ellipsis}
.farq-store-tag.farq-wants.farq-store-small{height:18px;gap:5px;padding-inline:5px 7px;font-size:10.5px;line-height:18px}
.farq-store-tag.farq-wants.farq-store-small svg{width:11px;height:11px}`;
const wantsHeart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.6 12.7a5.4 5.4 0 0 1 7.6-7.6l.8.8.8-.8a5.4 5.4 0 0 1 7.6 7.6z"/></svg>';
// Direction marks inside a name could turn the text around it
const wantsNames=names=>names.map(s=>iso(s.replace(/[\u202a-\u202e\u2066-\u2069]/g,''))).join(famTr('، ',', ',', ','、'));
const wantsCard=document.createElement('div');wantsCard.id='farq-wants-card';wantsCard.className='farq-store-card farq-wants';wantsCard.dir=ar?'rtl':'ltr';
const wantsTags=new Map(),wantsCache=new Map();
let wantsUser='',wantsBusy=false,wantsNext=0,wantsEpoch=0,wantsOwned=null,wantsKey='';
function wantsDrop(host){
 const tag=wantsTags.get(host);if(!tag)return;
 detach(tag);wantsTags.delete(host);if(!host.querySelector('.farq-store-tag'))host.classList.remove('farq-store-host');
}
function clearWants(){
 wantsEpoch++;wantsUser='';wantsNext=0;wantsOwned=null;wantsCache.clear();
 for(const host of wantsTags.keys())wantsDrop(host);
 detach(wantsCard);wantsCard.replaceChildren();wantsKey='';
}
function resetWants(){wantsToggle.checked=false;try{localStorage.removeItem('farq-wants')}catch{}clearWants()}
function wantsMark(host,n){
 let tag=wantsTags.get(host);
 if(!tag||tag.parentNode!==host){
  wantsDrop(host);
  tag=document.createElement('div');tag.className='farq-store-tag farq-wants';tag.innerHTML=wantsHeart;item('span','',tag);
  if(getComputedStyle(host).position==='static')host.classList.add('farq-store-host');
  host.append(tag);wantsTags.set(host,tag);
 }
 const w=host.querySelector('img')?.clientWidth||host.clientWidth,small=host.classList.contains('search_result_row')||w<185;
 // The narrowest covers only have room for the count beside the heart
 const text=w<165?n+famTr(' من عائلتك',' IN FAMILY',n===1?' FAMILIAR':' FAMILIARES',' 位家人'):n===1?famTr('1 من عائلتك يبيها','1 IN FAMILY WANTS IT','1 FAMILIAR LO QUIERE','1 位家人想要'):n+famTr(' من عائلتك يبونها',' IN FAMILY WANT IT',' FAMILIARES LO QUIEREN',' 位家人想要');
 if(tag.lastChild.textContent!==text)tag.lastChild.textContent=text;
 tag.classList.toggle('farq-store-small',small);
 // Stay clear of Steam's own wishlist flag and DLC corner
 tag.classList.toggle('farq-store-lower',!!host.querySelector('.ds_flag:not(.ds_flag_empty)')&&host.offsetHeight>=60);
 const corner=small?0:Math.round((host.querySelector('img[src*="capsule_dlc"]')?.clientHeight||0)*.6);
 const css={top:corner?corner+'px':'',maxWidth:w+'px'};
 for(const k in css)if(tag.style[k]!==css[k])tag.style[k]=css[k];
}
function wantsShow(info){
 const spot=document.querySelector('#game_area_purchase');
 if(!info||!spot||document.querySelector('.game_area_already_owned,.game_purchase_area_owned_by_family,#appHubAppName .farq-family-tag')){detach(wantsCard);return}
 // Only games with Steam's own Family Sharing line can be shared
 const shared=[...document.querySelectorAll('#category_block a[href*="category2="],.game_area_features_list_ctn a[href*="category2="]')].some(a=>/[?&]category2=62(?!\d)/.test(a.href));
 const key=JSON.stringify([info,shared]);
 if(key!==wantsKey){
  wantsKey=key;wantsCard.innerHTML=wantsHeart;
  const {n,names}=info,text=item('div',n===1?famTr('1 من عائلتك يبي هذي اللعبة','1 person in your family wants this too','1 persona de tu familia también quiere este juego','你的家庭中有 1 人也想要这款游戏'):
   famTr(n+' من عائلتك يبون هذي اللعبة',n+' people in your family want this too',n+' personas de tu familia también quieren este juego','你的家庭中有 '+n+' 人也想要这款游戏'),wantsCard);
  text.className='farq-wants-text';
  if(shared)item('small',famTr('نسخة وحدة تتشارك مع العائلة، ويلعبها واحد في نفس الوقت','One copy is shared with the family, one person plays it at a time','Una copia se comparte con la familia y juega una persona a la vez','一份游戏可与家人共享，同一时间仅限一人游玩'),text);
  if(names.length)item('span',wantsNames(names),wantsCard).className='farq-wants-who';
 }
 if(wantsCard.parentNode!==spot.parentNode)spot.before(wantsCard);
}
async function wantsSync(){
 const account=active&&enabled&&!setup&&wantsToggle.checked&&!document.hidden?familyUser():'';
 if(account!==wantsUser){clearWants();wantsUser=account}
 if(!account||wantsBusy||typeof window.Millennium?.callServerMethod!=='function')return;
 const epoch=wantsEpoch,gone=()=>epoch!==wantsEpoch||account!==familyUser();
 const here=()=>location.pathname.match(/^\/app\/(\d+)/)?.[1];
 const hosts=()=>[...familyTargets()].filter(([,x])=>x.tile);
 wantsBusy=true;
 try{
  const ids=[...new Set([here(),...hosts().map(([,x])=>x.id)])].filter(Boolean);
  const needed=ids.filter(id=>!(wantsCache.get(id)?.until>Date.now())).slice(0,500);
  if(needed.length&&Date.now()>=wantsNext)try{
   // A failed call waits 30 s
   wantsNext=Date.now()+30000;
   let raw,timer;
   // One wishlist may take the backend 5 s
   try{raw=await Promise.race([askBackend('FamilyWants',{payload:JSON.stringify({account,ids:needed})}),new Promise(r=>{timer=setTimeout(r,8000)})])}finally{clearTimeout(timer)}
   if(gone())return;
   const reply=typeof raw==='string'?JSON.parse(raw):raw;
   if(reply?.ready===true){
    // Steam's own list of purchases knows games the library list leaves out
    if(!wantsOwned&&needed.some(id=>reply.matches?.[id])){
     const r=await fetch('/dynamicstore/userdata/?t='+Date.now());
     const list=r.ok&&(await r.json()).rgOwnedApps;
     if(gone())return;
     if(!Array.isArray(list))throw new Error('Invalid ownership response');
     wantsOwned=new Set(list.map(String));
    }
    wantsNext=Date.now()+1500;
    for(const id of needed){
     const m=reply.matches?.[id],names=Array.isArray(m?.names)?m.names.filter(s=>typeof s==='string'):[];
     wantsCache.set(id,{info:Number.isInteger(m?.n)&&m.n>0&&!wantsOwned.has(id)?{n:m.n,names}:null,until:Date.now()+30000});
    }
    if(wantsCache.size>1500)for(const id of wantsCache.keys()){if(wantsCache.size<=1000)break;if(!ids.includes(id))wantsCache.delete(id)}
   }else if(reply?.wait)wantsNext=Date.now()+900;
   else if(reply){clearWants();wantsUser=account;wantsNext=Date.now()+3000;return}
  }catch{}finally{familyTargetSnapshot=null}
  if(gone())return;
  // The page may have changed during the call
  const info=id=>{const c=wantsCache.get(id);return c?.until>Date.now()?c.info:null},now=new Map(hosts());
  for(const host of wantsTags.keys())if(!now.has(host))wantsDrop(host);
  for(const [host,{id}] of now){
   // One badge per cover, and every other badge goes first
   const hit=info(id);
   if(hit&&host.isConnected&&!host.matches('.ds_owned')&&!host.querySelector('.farq-family-tag,.farq-acc-tag,.farq-store-tag:not(.farq-wants),.ds_owned_flag'))wantsMark(host,hit.n);else wantsDrop(host);
  }
  wantsShow(info(here()));
 }finally{wantsBusy=false}
}

// Family helpers: one switch, and one way to ask who has which copy. The data stays on this PC.
const helpersLabel=item('label',famTr('مساعد العائلة','Family helpers','Ayudas para la familia','家庭助手'),options);
helpersLabel.title=famTr('تنبيه إذا فضت النسخة، ومين يشتري الإضافة أو الحزمة، ووش يروح لو طلع أحد','Free copy notice, who should buy a DLC or bundle, and what goes when someone leaves','Aviso de copia libre, quién debe comprar un DLC o lote y qué se pierde si alguien se va','空闲提醒、DLC 与捆绑包购买建议，以及成员离开的影响');
options.insertBefore(helpersLabel,resetButton);
const helpersToggle=item('input','',helpersLabel);helpersToggle.type='checkbox';helpersToggle.id='farq-helpers-toggle';helpersToggle.className='farq-store-toggle';
helpersToggle.checked=true;
try{helpersToggle.checked=localStorage.getItem('farq-helpers-off')!=='1'}catch{}
const copiesCache=new Map();
function helpersTell(){
 copiesCache.clear();
 if(typeof window.Millennium?.callServerMethod!=='function')return;
 askBackend('FamilyTools',{payload:JSON.stringify({off:!helpersToggle.checked})}).catch(()=>{});
}
helpersToggle.onchange=()=>{
 try{localStorage.setItem('farq-helpers-off',helpersToggle.checked?'0':'1')}catch{}
 helpersTell();clearTools();
};
if(!helpersToggle.checked)helpersTell();
// Another store tab changed the switch
window.addEventListener('storage',e=>{if(e.key==='farq-helpers-off'){helpersToggle.checked=e.newValue!=='1';copiesCache.clear();clearTools()}});
function helpersOn(){return !!(active&&enabled&&!setup&&helpersToggle.checked&&familyUser()&&typeof window.Millennium?.callServerMethod==='function')}
function familyAsk(more,wait){
 const data={account:familyUser(),...more},key=JSON.stringify(data),old=copiesCache.get(key);
 if(old?.until>Date.now())return old.answer;
 const entry={until:Date.now()+30000},stop=Date.now()+wait;
 entry.answer=(async()=>{
  for(;;){
   // Switched off while waiting: asking again would turn the reading back on
   if(!helpersOn()||familyUser()!==data.account)throw Error();
   const raw=await Promise.race([askBackend('FamilyCopies',{payload:JSON.stringify(data)}),new Promise((_,no)=>setTimeout(no,25000))]);
   const reply=typeof raw==='string'?JSON.parse(raw):raw;
   if(!helpersOn()||familyUser()!==data.account)throw Error();
   if(reply?.ready&&Array.isArray(reply.people))return reply;
   // The library is still being read
   if(Date.now()>stop)throw Error();
   await new Promise(r=>setTimeout(r,1500));
  }
 })();
 // A failed answer is asked again after 5 s, so a page that keeps asking makes no storm
 entry.answer.catch(()=>{entry.until=Math.min(entry.until,Date.now()+5000)});
 if(copiesCache.size>50)copiesCache.clear();
 copiesCache.set(key,entry);
 return entry.answer;
}
async function familyCopies(ids){const r=await familyAsk({ids:ids.slice(0,500)},6000);return {...r,games:r.games||{}}}
function clearTools(){
 leavePeople=[];for(const k of [...dealsCache.keys()])if(k.includes('|leave|'))dealsCache.delete(k);
 for(const f of [clearHelpers,clearBundle])try{f()}catch{}}
function resetHelpers(){helpersToggle.checked=true;try{localStorage.removeItem('farq-helpers-off')}catch{}helpersTell();clearTools()}

// Family helper for a DLC that only works with one copy. It only reads, nothing is sent or changed.
style.textContent+=`.farq-help{background:#0B0E12;border-color:#5B8BB4!important}
.farq-help svg{fill:#8cb8da}
.farq-help-text{flex:1;min-width:0;overflow-wrap:anywhere}
.farq-store-card .farq-help-text small{display:block;color:#a9bac8;font-size:12.5px}
.farq-help-text>div+div{margin-top:8px}`;
const helpIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m-1.2 5h2.4v2.4h-2.4zm0 4h2.4v6h-2.4z"/></svg>';
const helpCard=id=>{const e=document.createElement('div');e.id=id;e.className='farq-store-card farq-help';e.dir=ar?'rtl':'ltr';return e};
const helpDlc=helpCard('farq-help-dlc');
let helpUser='',helpBusy=false,helpNext=0,helpEpoch=0;
function helpDrop(card){detach(card);card.replaceChildren();card.farqKey=''}
function clearHelpers(){
 helpEpoch++;helpUser='';helpNext=0;helpDrop(helpDlc);
}
// Rows of [title, small text]
function helpFill(card,rows){
 const key=JSON.stringify(rows);if(card.farqKey===key)return;
 card.farqKey=key;card.innerHTML=helpIcon;
 const box=item('div','',card);box.className='farq-help-text';
 for(const [title,small] of rows){const row=item('div',title.replace(/^a family/,'A family'),box);if(small)item('small',small,row)}
}
const helpWho=(people,ids)=>{
 const names=ids.map(id=>people.find(p=>String(p?.id)===id)?.name).filter(s=>typeof s==='string'&&s.replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,''));
 return names.length===ids.length?wantsNames(names):famTr('أحد من عائلتك','a family member','un familiar','家人');
};
const helpList=a=>Array.isArray(a)?a.map(String):[];
async function helpCopies(ids){
 const r=await familyCopies(ids);
 if(!r?.ready||!r.me||!Array.isArray(r.people)||!r.games||typeof r.games!=='object')throw Error('No family data');
 return {me:String(r.me),people:r.people,games:r.games};
}
function helpDlcPage(){
 const dlc=location.pathname.match(/^\/app\/(\d+)/)?.[1],spot=dlc&&document.querySelector('#game_area_purchase');
 // A soundtrack plays without the game
 const base=spot&&document.querySelector('.game_area_dlc_bubble:not(.game_area_soundtrack_bubble) a[href*="/app/"]')?.href.match(/\/app\/(\d+)/)?.[1];
 return base&&base!==dlc&&!document.querySelector('.game_area_already_owned,#appHubAppName .farq-family-tag')?{dlc,base,spot}:null;
}
async function helpDlcSync(gone){
 const page=helpDlcPage();if(!page){helpDrop(helpDlc);return}
 const {dlc,base}=page,{me,people,games}=await helpCopies([base,dlc]);
 if(gone())return;
 const now=helpDlcPage(),game=games[base],owners=helpList(game?.owners),own=helpList(games[dlc]?.owners);
 const having=owners.filter(o=>helpList(game.dlc?.[o]).includes(dlc));
 let row;
 if(now?.dlc!==dlc||now.base!==base||own.includes(me)||helpList(game?.dlc?.[me]).includes(dlc))row=null;
 else if(having.length){
  const who=helpWho(people,having),one=having.length===1;
  row=[one?famTr('نسخة '+who+' فيها هذي الإضافة',who+"'s copy already has this DLC",'La copia de '+who+' ya tiene este DLC',who+' 的副本已有此 DLC'):
   famTr('هذي الإضافة موجودة في نسخ '+who,'Copies from '+who+' already have this DLC','Las copias de '+who+' ya tienen este DLC',who+' 的副本已有此 DLC'),
   famTr('في مكتبتك افتح إعدادات اللعبة واختر هذي النسخة. ما يحتاج تشتريها مرة ثانية.','In your library, open the game\'s settings and pick that copy. No need to buy it again.','En tu biblioteca, abre los ajustes del juego y elige esa copia. No hace falta comprarlo otra vez.','在库中打开游戏设置并选择该副本，无需再次购买。')];
 }else if(owners.length&&!owners.includes(me)&&!own.length){
  const prices=[...now.spot.querySelectorAll('[data-price-final]')];
  const use=String(game.use||''),known=owners.includes(use),ids=known?[use]:owners,who=helpWho(people,ids);
  // Free DLC is not bought, and one without a price is not sold
  if(prices.some(e=>+e.dataset.priceFinal>0))row=ids.length===1?
   [famTr('اشترها من حساب '+who,'Buy it from '+who+"'s account",'Cómpralo desde la cuenta de '+who,'请用 '+who+' 的账户购买'),
    (known?famTr('أنت تلعب نسخة '+who+'.','You play '+who+"'s copy.",'Juegas con la copia de '+who+'.','你玩的是 '+who+' 的副本。'):
     famTr('نسخة العائلة من حساب '+who+'.','The family copy is '+who+"'s.",'La copia de la familia es de '+who+'.','家庭副本属于 '+who+'。'))+
    famTr(' الإضافة اللي تنشرى من حساب ثاني ما تشتغل معها.',' DLC bought on another account does not work with it.',' Un DLC comprado en otra cuenta no funciona con ella.','在其他账户购买的 DLC 无法用于该副本。')]:
   [famTr('اشترها من الحساب اللي تلعب نسخته','Buy it on the account that owns the copy you play','Cómpralo en la cuenta dueña de la copia que juegas','请用你所玩副本的所属账户购买'),
    famTr('النسخ عند: ','Copies: ','Copias: ','副本拥有者：')+who+famTr('. الإضافة اللي تنشرى من حساب ثاني ما تشتغل مع النسخة.','. DLC bought on another account does not work with that copy.','. Un DLC comprado en otra cuenta no funciona con esa copia.','。在其他账户购买的 DLC 无法用于该副本。')];
 }
 if(!row){helpDrop(helpDlc);return}
 helpFill(helpDlc,[row]);
 if(helpDlc.parentNode!==now.spot.parentNode)now.spot.before(helpDlc);
}
async function helpersSync(){
 const account=helpersOn()?familyUser():'';
 if(account!==helpUser){clearHelpers();helpUser=account}
 if(!account)return;
 const path=location.pathname,epoch=helpEpoch;
 if(!helpDlcPage())helpDrop(helpDlc);
 if(helpBusy||document.hidden||Date.now()<helpNext)return;
 const gone=()=>epoch!==helpEpoch||!helpersOn()||account!==familyUser()||path!==location.pathname;
 helpBusy=true;
 try{await helpDlcSync(gone)}
 catch{
  // Unknown is not a reason to keep a claim on the page. A failed call waits 30 s.
  if(!gone()){helpNext=Date.now()+30000;helpDrop(helpDlc)}
 }finally{helpBusy=false}
}

// Cheapest family account for a bundle on /bundle/<id>/ pages.
const bundleCard=document.createElement('div');bundleCard.id='farq-bundle-card';bundleCard.className='farq-store-card farq-help';bundleCard.dir=ar?'rtl':'ltr';
let bundleBusy=false,bundleEpoch=0,bundleKey='',bundleUntil=0;
function clearBundle(){bundleEpoch++;bundleKey='';bundleUntil=0;detach(bundleCard);bundleCard.replaceChildren()}
function bundleParse(raw){
 if(!raw)return null;
 let d;try{d=JSON.parse(raw)}catch{return null}
 if(!d||d.m_bMustPurchaseAsSet!==0||!Array.isArray(d.m_rgItems)||!d.m_rgItems.length)return null;
 const items=[],apps=new Set();
 for(const x of d.m_rgItems){
  const p=x?.m_nFinalPriceWithBundleDiscount,ids=x?.m_rgIncludedAppIDs;
  if(!Number.isSafeInteger(p)||p<0||!Array.isArray(ids)||!ids.length)return null;
  const list=[];
  for(const id of ids){if(!Number.isSafeInteger(id)||id<=0)return null;const s=String(id);list.push(s);apps.add(s)}
  items.push({p,apps:list});
 }
 return {items,apps:[...apps]};
}
async function bundleSync(){
 if(!helpersOn()||!/^\/bundle\/(\d+)/.test(location.pathname)){clearBundle();return}
 const host=document.querySelector('[data-ds-bundle-data]');
 const raw=host?.getAttribute('data-ds-bundle-data')||'';
 const parsed=bundleParse(raw),account=familyUser(),cc=ownCountry();
 // The backend answers for 500 games at most
 if(!parsed||parsed.apps.length>500){detach(bundleCard);return}
 const key=[account,cc,location.pathname,raw,target,fx?.stamp||'',typeof decimals!=='undefined'?decimals.value:'auto',ar?'1':'0'].join('|');
 if(key===bundleKey&&Date.now()<bundleUntil){
  const spot=document.querySelector('#game_area_purchase_top')||host.closest('.game_area_purchase')||host;
  if(bundleCard.childNodes.length&&bundleCard.parentNode!==spot.parentNode)spot.before(bundleCard);
  return;
 }
 if(bundleBusy)return;
 if(!bundleKey.startsWith(account+'|'))detach(bundleCard);
 const epoch=bundleEpoch;bundleBusy=true;
 try{
  // Steam's own list knows the user's DLC and games that cannot be shared
  const [res,cur,mineOwned]=await Promise.all([familyCopies(parsed.apps),cc?currencyOf(cc).catch(()=>''):'',dealsKeep('owned|'+account,()=>dealsOwned('steam'))]);
  if(epoch!==bundleEpoch||!helpersOn()||familyUser()!==account)return;
  if(!res?.ready||!res.me||!Array.isArray(res.people)||!res.games||!cur)throw Error();
  const rate=fx?.rates?.[cur]&&fx?.rates?.[target]?fx.rates[target]/fx.rates[cur]:0;
  const fmt=cents=>iso(rate?money(cents/100*rate,target):money(cents/100,cur));
  // A DLC is listed under its game
  const has=(uid,a)=>res.games[a]?.owners?.includes(uid)||uid===res.me&&mineOwned.has(a)||parsed.apps.some(g=>res.games[g]?.dlc?.[uid]?.includes?.(a));
  const costOf=uid=>{
   let cost=0,owned=0;
   for(const it of parsed.items){
    if(it.apps.every(a=>has(uid,a)))owned++;
    else cost+=it.p;
   }
   return {cost,owned};
  };
  const mine=costOf(res.me);
  const others=[];
  for(const p of res.people){
   if(!p||p.id===res.me||typeof p.name!=='string')continue;
   const c=costOf(p.id);
   if(c.cost>0&&mine.cost>0&&c.cost*100<=mine.cost*95)others.push({name:p.name,cost:c.cost,owned:c.owned});
  }
  bundleKey=key;bundleUntil=Date.now()+30000;
  if(!others.length){detach(bundleCard);bundleCard.replaceChildren();return}
  const bestCost=Math.min(...others.map(o=>o.cost));
  const winners=others.filter(o=>o.cost===bestCost).slice(0,3);
  const approx=parsed.apps.some(a=>!res.games[a]);
  const price=(approx?famTr('تقريبًا ','about ','unos ','约 '):'')+fmt(bestCost);
  const myPrice=fmt(mine.cost);
  const who=wantsNames(winners.map(w=>w.name));
  const total=parsed.items.length;
  bundleCard.dir=ar?'rtl':'ltr';
  bundleCard.innerHTML=helpIcon;
  const box=item('div','',bundleCard);box.className='farq-help-text';
  if(winners.length===1){
   item('div',famTr('الأرخص على حساب '+who+': '+price,'Cheapest on '+who+"'s account: "+price,'Más barato en la cuenta de '+who+': '+price,'在 '+who+' 的账户上最便宜：'+price),box);
   item('small',famTr(who+' يملك '+winners[0].owned+' من '+total+'، وعلى حسابك بتدفع '+myPrice+'. الألعاب اللي تتشارك تبقى مع '+who+'.',who+' owns '+winners[0].owned+' of '+total+', you would pay '+myPrice+' on yours. Games that can be shared stay with '+who+'.',who+' tiene '+winners[0].owned+' de '+total+', tú pagarías '+myPrice+' en la tuya. Los juegos compartibles se quedan con '+who+'.',who+' 已拥有 '+total+' 项中的 '+winners[0].owned+' 项，你在自己账户上需支付 '+myPrice+'。可共享的游戏归 '+who+' 所有。'),box);
  }else{
   item('div',famTr('الأرخص على حساب '+who+': '+price,'Cheapest on '+who+': '+price,'Más barato en '+who+': '+price,'在 '+who+' 的账户上最便宜：'+price),box);
   item('small',famTr('على حسابك بتدفع '+myPrice+'. الألعاب اللي تتشارك تبقى مع المشتري.','You would pay '+myPrice+' on yours. Games that can be shared stay with the buyer.','Tú pagarías '+myPrice+' en la tuya. Los juegos compartibles se quedan con quien compra.','你在自己账户上需支付 '+myPrice+'。可共享的游戏归购买者所有。'),box);
  }
  const spot=document.querySelector('#game_area_purchase_top')||host.closest('.game_area_purchase')||host;
  if(bundleCard.parentNode!==spot.parentNode)spot.before(bundleCard);
 }catch{
  // A failed answer waits 30 s
  detach(bundleCard);bundleCard.replaceChildren();if(epoch===bundleEpoch){bundleKey=key;bundleUntil=Date.now()+30000}
 }finally{bundleBusy=false}
}

// "Deals you don't own": Farq's own window with its own list. Nothing on Steam's page is changed, and nothing is asked before the button is used.
const dealsLabel=item('label',famTr('زر عروض ما تملكها','Deals you don\'t own button','Botón de ofertas que no tienes','未拥有游戏的特惠按钮'),options);
options.insertBefore(dealsLabel,resetButton);
const dealsToggle=item('input','',dealsLabel);dealsToggle.type='checkbox';dealsToggle.id='farq-deals-toggle';dealsToggle.className='farq-store-toggle';
dealsToggle.checked=true;
try{dealsToggle.checked=localStorage.getItem('farq-deals-off')!=='1'}catch{}
dealsToggle.onchange=()=>{
 try{localStorage.setItem('farq-deals-off',dealsToggle.checked?'0':'1')}catch{}
 dealsSync();
};
style.textContent+=`#farq-deals-open{position:fixed;bottom:66px;left:14px;z-index:10000;padding:9px 16px;border:1px solid #5B8BB4;border-radius:30px;background:#1c242d;color:#dbe9f4;font:600 14px/20px "Motiva Sans","Segoe UI",Arial,sans-serif;cursor:pointer}
#farq-deals-open:is(:hover,:focus-visible){background:#5B8BB4;color:#0B0E12}
body:has(>#scc-alert,>#farq-bought)>#farq-deals-open{left:368px}
#farq-deals{box-sizing:border-box;width:min(1320px,94vw);height:min(1000px,90vh);max-width:none;max-height:none;margin:auto;padding:0;border:1px solid #2b3947;border-radius:6px;background:#12171d;color:#dbe4ec;font:14px/1.5 "Motiva Sans","Segoe UI",Arial,sans-serif;box-shadow:0 20px 70px #000c;overflow:hidden}
#farq-deals[open]{display:flex;flex-direction:column}
#farq-deals::backdrop{background:#000a}
#farq-deals header{position:relative;padding:20px 26px 14px;border-bottom:1px solid #2b3947}
#farq-deals nav{display:flex;flex-wrap:wrap;gap:4px 22px;margin:0 0 6px;padding-inline-end:44px}
#farq-deals nav button{padding:0 2px 5px;border-bottom:3px solid transparent;border-radius:0;font-size:21px;font-weight:700;color:#8fa1b1}
#farq-deals nav button[aria-selected=true]{color:#fff;border-color:#5B8BB4}
#farq-deals p{margin:2px 0 12px;color:#9fb1c1}
#farq-deals button{font:inherit;color:#dbe4ec;background:none;border:0;border-radius:3px;padding:4px 12px;cursor:pointer}
#farq-deals button:is(:hover,:focus-visible){outline:2px solid #8cb8da}
#farq-deals .farq-deals-x{position:absolute;top:16px;inset-inline-end:18px;padding:4px 11px;font-size:20px;line-height:1.3}
#farq-deals .farq-deals-bar{display:flex;flex-wrap:wrap;gap:8px 26px}
#farq-deals .farq-deals-bar>div{display:flex;flex-wrap:wrap;align-items:center;gap:4px;color:#9fb1c1}
#farq-deals button[aria-pressed=true]{background:#5B8BB4;color:#0B0E12;font-weight:700}
#farq-deals .farq-deals-body{flex:1;overflow-y:auto;padding:18px 26px 24px;overscroll-behavior:contain}
#farq-deals .farq-deals-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
#farq-deals a{display:block;min-width:0;border-radius:4px;overflow:hidden;background:#1a2129;color:inherit;text-decoration:none}
#farq-deals a:is(:hover,:focus-visible){outline:2px solid #8cb8da}
#farq-deals img{display:block;width:100%;aspect-ratio:460/215;object-fit:cover;background:#0B0E12}
#farq-deals b{display:block;padding:8px 11px 0;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#farq-deals a div{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:2px 8px;padding:5px 11px 10px}
#farq-deals small{font-size:13px;color:#7fb8e6}
#farq-deals a span{display:flex;align-items:center;gap:7px;margin-inline-start:auto}
#farq-deals i{padding:1px 6px;border-radius:2px;background:#4c6b22;color:#beee11;font-style:normal;font-weight:700}
#farq-deals s{font-size:12px;color:#8a98a5}
#farq-deals .farq-deals-who{display:flex;align-items:center;gap:6px;flex:1 0 100%;min-width:0;color:#8cb8da}
#farq-deals .farq-deals-who strong{flex:none;color:#fff}
#farq-deals .farq-deals-who bdi{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#farq-deals .farq-deals-who svg{flex:none;width:14px;height:14px;fill:#8cb8da}
#farq-deals .farq-deals-best{display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr);margin-bottom:18px}
#farq-deals .farq-deals-best>div{flex-direction:column;flex-wrap:nowrap;justify-content:center;align-items:flex-start;gap:6px;min-width:0;padding:12px 28px}
#farq-deals .farq-deals-best b{max-width:100%;padding:0;font-size:25px}
#farq-deals .farq-deals-best em{color:#8cb8da;font-style:normal;font-weight:700}
#farq-deals .farq-deals-best .farq-deals-who{flex:none;max-width:100%}
#farq-deals .farq-deals-best span{margin:6px 0 0;font-size:19px}
#farq-deals .farq-deals-best s{font-size:15px}
@media(max-width:700px){#farq-deals .farq-deals-best{grid-template-columns:1fr}}
#farq-deals .farq-deals-note{padding:40px 10px;text-align:center;font-size:16px;color:#dbe9f4}
#farq-deals .farq-deals-more{display:block;margin:20px auto 0;padding:8px 30px;border:1px solid #5B8BB4}
#farq-deals .farq-deals-more[hidden]{display:none}`;
const dealsOpen=document.createElement('button');dealsOpen.id='farq-deals-open';dealsOpen.type='button';dealsOpen.dir=ar?'rtl':'ltr';
dealsOpen.textContent=famTr('عروض ما تملكها','Deals you don\'t own','Ofertas que no tienes','未拥有的特惠游戏');
const dealsBox=document.createElement('dialog');dealsBox.id='farq-deals';dealsBox.dir=ar?'rtl':'ltr';
const dealsHead=item('header','',dealsBox),dealsTabs=item('nav','',dealsHead),dealsInfo=item('p','',dealsHead);
dealsBox.setAttribute('aria-label',dealsOpen.textContent);dealsTabs.setAttribute('role','tablist');
for(const [tab,text] of [['mine',dealsOpen.textContent],['family',famTr('عائلتك يبونها','Your family wants','Tu familia quiere','家人想要')],['leave',famTr('لو طلع أحد','If someone leaves','Si alguien se va','有人离开时')]]){
 const b=item('button',text,dealsTabs);b.type='button';b.dataset.tab=tab;b.setAttribute('role','tab');
 b.onclick=()=>{if(dealsPick.tab===tab)return;dealsPick.tab=tab;dealsCount=60;dealsInfo.textContent='';dealsShow()};
}
const dealsClose=item('button','×',dealsHead);dealsClose.type='button';dealsClose.className='farq-deals-x';dealsClose.setAttribute('aria-label',famTr('إغلاق','Close','Cerrar','关闭'));
dealsClose.onclick=()=>dealsBox.close();
const dealsBar=item('div','',dealsHead);dealsBar.className='farq-deals-bar';
const dealsBody=item('div','',dealsBox);dealsBody.className='farq-deals-body';dealsBody.setAttribute('aria-live','polite');
const dealsFirst={tab:'mine',min:75,top:0,sort:'rate',who:1,show:'sale',order:'want',gone:'',lost:'played'},dealsPick={...dealsFirst},dealsCache=new Map();
let dealsCount=0,dealsRun=0;
async function dealsList(cc,min){
 const page=async start=>{
  const q={query:{start,count:200,sort:10,filters:{released_only:true,type_filters:{include_games:true},price_filters:{min_discount_percent:min}}},context:{language:'english',country_code:cc.toUpperCase()},data_request:{include_assets:true,include_reviews:true,include_all_purchase_options:true}};
  const r=await fetch('https://api.steampowered.com/IStoreQueryService/Query/v1/?input_json='+encodeURIComponent(JSON.stringify(q)),{credentials:'omit',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error();
  const x=(await r.json()).response;if(!x?.metadata&&!x?.store_items)throw Error();
  return x.store_items||[];
 };
 // The 600 most popular ones. The first page must arrive, the others may fail
 const [first,...rest]=await Promise.allSettled([page(0),page(200),page(400)]);
 if(first.status==='rejected')throw Error();
 const out=new Map();
 for(const x of [first,...rest].flatMap(r=>r.value||[])){
  const o=gameOption(x),a=x.assets,rate=x.reviews?.summary_filtered,now=Number(o?.final_price_in_cents),was=Number(o?.original_price_in_cents);
  // No adult games: this list does not know what the user filters out. Well reviewed ones only.
  if(x.success!==1||!Number.isSafeInteger(x.appid)||!(o?.discount_pct>=min)||o.hide_discount_pct_for_compliance||o.price_cannot_be_displayed_as_discount||!(now>0&&was>now)||!a?.asset_url_format||!a.header||x.content_descriptorids?.some(d=>d===1||d===3||d===4)||!(rate?.percent_positive>=75&&rate.review_count>=200))continue;
  out.set(String(x.appid),{id:String(x.appid),name:String(x.name),pct:o.discount_pct,now,was,nowText:o.formatted_final_price||'',wasText:o.formatted_original_price||'',liked:rate.percent_positive,
   score:dealsScore(rate),img:dealsImage(a)});
 }
 return Object.assign([...out.values()],{short:rest.some(r=>r.status==='rejected')});
}
async function dealsOwned(source,account,list){
 const owned=new Set(),until=Date.now()+20000;
 if(source==='steam'){
  const r=await fetch('/dynamicstore/userdata/',{signal:AbortSignal.timeout(15000)}),apps=r.ok&&(await r.json()).rgOwnedApps;
  if(!Array.isArray(apps))throw Error();
  return new Set(apps.map(String));
 }
 // The backend reads at most 500 games per call
 for(let i=0;i<list.length;i+=500){
  const part=list.slice(i,i+500),ids=part.map(x=>x.id),byName=source==='EpicMatches'||source==='GogMatches';
  for(;;){
   const raw=await askBackend(source,{payload:JSON.stringify(byName?{account,all:true,games:part.map(x=>[x.id,x.name])}:{account,ids})});
   const reply=typeof raw==='string'?JSON.parse(raw):raw;
   if(reply?.ready){for(const id of ids)if(reply.found?reply.found[id]?.some(o=>!o.free):reply.matches?.[id])owned.add(id);break}
   // The library is still being read
   if(Date.now()>until)throw Error();
   await new Promise(r=>setTimeout(r,900));
  }
 }
 return owned;
}
function dealsSources(account){
 if(!account)return [];
 const s=['steam'];
 if(typeof window.Millennium?.callServerMethod!=='function')return s;
 if(familyToggle.checked)s.push('FamilyMatches');
 if(accToggle.checked)s.push('GetOwners');
 for(const x of [epicStore,gogStore])if(x.toggle.checked)s.push(x.method);
 return s;
}
const dealsImage=a=>'https://shared.fastly.steamstatic.com/store_item_assets/'+a.asset_url_format.replace('${FILENAME}',()=>a.header);
// Few reviews pull a rating towards the middle
function dealsScore(rate){const good=rate?.percent_positive/100;return good>=0&&rate.review_count>0?good-(good-.5)*2**-Math.log10(rate.review_count+1):.5}
function dealsKeep(key,load){
 const old=dealsCache.get(key);
 if(old?.until>Date.now())return old.data;
 const entry={until:Date.now()+300000};
 entry.data=load(entry);
 entry.data.catch(()=>{if(dealsCache.get(key)===entry)dealsCache.delete(key)});
 dealsCache.set(key,entry);
 return entry.data;
}
function dealsLoad(){
 const cc=ownCountry(),account=familyUser(),sources=dealsSources(account);
 return dealsKeep([cc,dealsPick.min,account,sources.join()].join('|'),async entry=>{
  if(!cc)throw Error();
  const [list,currency]=await Promise.all([dealsList(cc,dealsPick.min),currencyOf(cc).catch(()=>'')]);
  const answers=await Promise.allSettled(sources.map(s=>Promise.race([dealsOwned(s,account,list),new Promise((_,no)=>setTimeout(no,25000))])));
  const owned=new Set(answers.flatMap(a=>[...a.value||[]])),missed=answers.some(a=>a.status==='rejected');
  // An incomplete answer is asked again soon
  if(missed||list.short||!currency)entry.until=Date.now()+30000;
  return {list:list.filter(x=>!owned.has(x.id)),currency,account,missed,short:list.short};
 });
}
async function familyWants(account){
 const until=Date.now()+60000;
 for(;;){
  const raw=await Promise.race([askBackend('FamilyWants',{payload:JSON.stringify({account,all:true})}),new Promise((_,no)=>setTimeout(no,25000))]);
  const reply=typeof raw==='string'?JSON.parse(raw):raw;
  // A backend from before this window answers without "people"
  if(reply?.ready){if(!Number.isInteger(reply.people))throw Error();return reply}
  // One wishlist per call, or the library is still being read
  if(Date.now()>until)throw Error();
  await new Promise(r=>setTimeout(r,reply?.wait?50:900));
 }
}
function dealsPrice(o){
 const now=Number(o?.final_price_in_cents),was=Number(o?.original_price_in_cents)||now;
 // Some countries do not let the percentage be shown: still a sale
 return now>0?{now,was,pack:o.packageid,sale:was>now||o.active_discounts?.length>0,pct:was>now&&!o.hide_discount_pct_for_compliance&&!o.price_cannot_be_displayed_as_discount?Number(o.discount_pct)||0:0,nowText:o.formatted_final_price||'',wasText:o.formatted_original_price||''}:null;
}
// 150 games per request, two at a time. False when a request failed
async function dealsPrices(ids,cc,each){
 const parts=[];
 for(let i=0;i<ids.length;i+=150)parts.push(ids.slice(i,i+150));
 const next=async()=>{while(parts.length){
  const q={ids:parts.shift().map(id=>({appid:Number(id)})),context:{language:'english',country_code:cc.toUpperCase()},data_request:{include_assets:true,include_categories:true,include_reviews:true,include_all_purchase_options:true}};
  const r=await fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='+encodeURIComponent(JSON.stringify(q)),{credentials:'omit',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error();
  const list=(await r.json()).response?.store_items;if(!Array.isArray(list))throw Error();
  for(const x of list)each(x);
 }};
 return (await Promise.allSettled([next(),next()])).every(r=>r.status==='fulfilled');
}
function familyLoad(){
 const cc=ownCountry(),account=familyUser();
 return dealsKeep([cc,account,'family'].join('|'),async entry=>{
  if(!cc)throw Error();
  const [reply,owned,currency]=await Promise.all([familyWants(account),dealsOwned('steam'),currencyOf(cc).catch(()=>'')]);
  const ids=Object.keys(reply.matches||{}).filter(id=>/^\d+$/.test(id)&&!owned.has(id)),list=[];
  let missed=reply.failed>0;
  const whole=await dealsPrices(ids,cc,x=>{
   const o=gameOption(x),a=x.assets,m=reply.matches[x.appid],p=dealsPrice(o);
   // Games with a price that Steam lets a family share (category 62). No adult ones, as in the other list
   if(x.success!==1||x.type!==0||!m||x.unvailable_for_country_restriction||!p||!a?.asset_url_format||!a.header||!x.categories?.feature_categoryids?.includes(62)||x.content_descriptorids?.some(d=>d===1||d===3||d===4))return;
   list.push({id:String(x.appid),name:String(x.name),...p,n:m.n,score:dealsScore(x.reviews?.summary_filtered),names:Array.isArray(m.names)?m.names.filter(s=>typeof s==='string'):[],
    img:dealsImage(a)});
  });
  // Some games are better than none
  if(!whole){if(!list.length)throw Error();missed=true}
  if(missed||!currency)entry.until=Date.now()+30000;
  return {list,currency,missed,people:reply.people,open:reply.open};
 });
}
const dealsRate=c=>c&&fx.rates[c]&&fx.rates[target]?fx.rates[target]/fx.rates[c]:0;
function dealsBarDraw(rate){
 const focus=dealsBar.contains(document.activeElement)?document.activeElement.dataset.key:'';
 dealsBar.replaceChildren();
 for(const b of dealsTabs.children)b.setAttribute('aria-selected',String(b.dataset.tab===dealsPick.tab));
 const group=(title,name,choices)=>{
  const g=item('div','',dealsBar);item('span',title,g);
  for(const [value,text] of choices){
   const b=item('button',text,g);b.type='button';b.dataset.key=name+value;b.setAttribute('aria-pressed',String(dealsPick[name]===value));
   b.onclick=()=>{dealsPick[name]=value;dealsCount=60;dealsShow()};
   if(b.dataset.key===focus)b.focus();
  }
 };
 const byPrice=famTr('السعر','Price','Precio','价格'),byPct=famTr('الخصم','Discount','Descuento','折扣'),order=famTr('الترتيب','Sort','Orden','排序');
 if(dealsPick.tab==='leave')return leaveBar(group);
 if(dealsPick.tab==='family'){
  if(!wantsToggle.checked||!familyUser())return;
  group(famTr('يبيها','Wanted by','Lo quieren','想要人数'),'who',[[1,famTr('أي أحد','Anyone','Cualquiera','不限')],[2,famTr('2 أو أكثر','2 or more','2 o más','2 人及以上')]]);
  group(famTr('عرض','Show','Mostrar','显示'),'show',[['sale',famTr('المخفّض','On sale','En oferta','特惠中')],['all',famTr('الكل','All','Todos','全部')]]);
  group(order,'order',[['want',famTr('الأكثر طلبًا','Most wanted','Más deseados','最想要')],['price',byPrice],['pct',byPct]]);
  return;
 }
 group(byPct,'min',[50,75,90].map(n=>[n,iso(n+'%+')]));
 // About 10 and 5 US dollars, as a round number in the user's currency. The choice itself is kept in dollars
 if(rate)group(byPrice,'top',[[0,famTr('الكل','Any','Todos','不限')],...[10,5].map(n=>{const p=dealsTop(n);return [n,famTr('تحت ','Under ','Menos de ','低于 ')+iso(withUnit(grouped(p,p<1?2:0),target))]})]);
 group(order,'sort',[['rate',famTr('التقييم','Rating','Valoración','评价')],['price',byPrice],['pct',byPct]]);
}
function dealsTop(usd){const n=usd*fx.rates[target]/fx.rates.USD,d=10**Math.floor(Math.log10(n));return Math.round(n/d)*d}
function dealsNote(text,label,click){
 dealsBody.replaceChildren();item('div',text,dealsBody).className='farq-deals-note';
 if(label){const b=item('button',label,dealsBody);b.type='button';b.className='farq-deals-more';b.onclick=click}
}
// One game. "best" is the wide one on top of the family list
function dealsCard(x,rate,other,parent,best){
 const price=(cents,text)=>iso(rate?money(cents/100*rate,target):text);
 const a=item('a','',parent);a.href='https://store.steampowered.com/app/'+x.id+'/';
 const img=item('img','',a);img.loading='lazy';img.alt='';img.src=x.img;
 const text=best?item('div','',a):a;if(!x.img)detach(img);
 if(best){a.className='farq-deals-best';item('em',famTr('أفضل شراء للعائلة الحين','Best buy for your family right now','La mejor compra para tu familia ahora','现在最值得为家人购买'),text)}
 const name=item('b',x.name,text);name.dir='auto';name.title=x.name;
 const row=best?text:item('div','',a),by=item('small','',row);
 if(x.played!=null)by.textContent=leaveTime(x.played);
 else if(x.n){
  by.className='farq-deals-who';by.innerHTML=wantsHeart;
  item('strong',x.n===1?famTr('1 يبيها','1 wants it','1 lo quiere','1 人想要'):famTr(x.n+' يبونها',x.n+' want it',x.n+' lo quieren',x.n+' 人想要'),by);
  if(x.names.length)by.title=item('bdi',wantsNames(x.names),by).textContent;
 }else by.textContent=famTr(x.liked+'% أعجبتهم',x.liked+'% liked','Al '+x.liked+'% le gusta','好评 '+x.liked+'%');
 const p=item('span','',row);
 if(x.pct){item('i',iso('-'+x.pct+'%'),p);item('s',price(x.was,x.wasText),p)}
 item('strong',x.now?price(x.now,x.nowText):x.free?famTr('مجانية','Free','Gratis','免费'):famTr('ما تنباع الحين','Not sold now','No está a la venta','目前未发售'),p);
 if(other&&x.nowText)p.title=x.nowText;
}
function dealsGrid(list,rate,other){
 const grid=document.createElement('div');grid.className='farq-deals-grid';
 const more=document.createElement('button');more.type='button';more.className='farq-deals-more';more.textContent=famTr('عرض المزيد','Show more','Mostrar más','显示更多');
 const add=(from,to)=>{
  for(const x of list.slice(from,to))dealsCard(x,rate,other,grid);
  more.hidden=to>=list.length;
 };
 add(0,dealsCount);
 more.onclick=()=>{const at=dealsCount;dealsCount+=60;add(at,dealsCount);grid.children[at]?.focus()};
 dealsBody.replaceChildren(grid,more);dealsBody.scrollTop=0;
}
async function dealsShow(){
 const run=++dealsRun,family=dealsPick.tab==='family';
 dealsBarDraw(fx.rates.USD&&fx.rates[target]);
 if(dealsPick.tab==='leave')return leaveShow(run);
 if(family){
  dealsInfo.textContent=famTr('اشترها مرة، وتتشارك مع العائلة. النسخة يلعبها واحد في نفس الوقت.','Buy once, share with the family. One person plays a copy at a time.','Compra una vez y comparte con la familia. Cada copia la juega una persona a la vez.','购买一次，与家人共享。每份游戏同一时间仅限一人游玩。');
  if(!familyUser()||typeof window.Millennium?.callServerMethod!=='function'){dealsNote(famTr('سجّل دخولك في Steam عشان نشوف عائلتك.','Sign in to Steam to see your family.','Inicia sesión en Steam para ver a tu familia.','登录 Steam 后可查看你的家庭。'));return}
  if(!wantsToggle.checked){
   dealsNote(famTr('نسأل Steam عن قوائم الرغبات العامة لأفراد عائلتك. ما يُرسل إلا رقم حسابهم في Steam، ولـ Steam نفسه بس.','Farq asks Steam for the public wishlists of your family members. Only their Steam IDs are sent, and only to Steam itself.','Farq pide a Steam las listas de deseados públicas de tu familia. Solo se envían sus ID de Steam, y solo a Steam.','Farq 会向 Steam 查询家庭成员的公开愿望单。仅向 Steam 发送他们的 Steam ID。'),
    famTr('شغّلها','Turn on','Activar','开启'),()=>{wantsToggle.click();dealsShow()});
   return;
  }
 }
 const wait=setTimeout(()=>{if(run===dealsRun)dealsNote(family?famTr('جاري قراءة قوائم عائلتك...','Reading your family\'s wishlists...','Leyendo las listas de tu familia...','正在读取家人的愿望单…'):famTr('جاري البحث عن العروض وقراءة مكتبتك...','Finding deals and reading your library...','Buscando ofertas y leyendo tu biblioteca...','正在查找特惠并读取你的游戏库…'))},150);
 let data;
 try{data=await (family?familyLoad():dealsLoad())}catch{}
 clearTimeout(wait);
 if(run!==dealsRun||!dealsBox.open)return;
 if(!data){
  dealsNote(family?famTr('ما قدرنا نقرأ قوائم عائلتك.','Could not read your family\'s wishlists.','No se pudieron leer las listas de tu familia.','无法读取家人的愿望单。'):famTr('ما قدرنا نجيب العروض من Steam.','Could not get the deals from Steam.','No se pudieron obtener las ofertas de Steam.','无法从 Steam 获取特惠。'),
   famTr('حاول مرة ثانية','Try again','Reintentar','重试'),dealsShow);
  return;
 }
 const rate=dealsRate(data.currency),none=()=>dealsNote(famTr('ما فيه عروض تطابق اختيارك الحين.','No deals match right now.','Ahora no hay ofertas que coincidan.','目前没有符合条件的特惠。'));
 let list,best;
 if(family){
  if(!data.people){dealsNote(famTr('ما لقينا عائلة Steam في حسابك.','No Steam Family was found on your account.','No se encontró una familia de Steam en tu cuenta.','你的账户中没有找到 Steam 家庭。'));return}
  if(data.missed)dealsInfo.textContent=famTr('ما قدرنا نقرأ كل القوائم، فممكن تنقص ألعاب.','Some wishlists or prices could not be read, so games may be missing.','No se pudieron leer todas las listas o precios; pueden faltar juegos.','部分愿望单或价格无法读取，可能缺少一些游戏。');
  if(!data.open&&!data.missed){dealsNote(famTr('قوائم رغبات عائلتك خاصة أو فاضية. عشان تطلع هنا، كل واحد يخلي "تفاصيل الألعاب" عامة من إعدادات الخصوصية في ملفه على Steam.','Your family\'s wishlists are private or empty. To show them here, each member sets Game details to Public in the privacy settings of their Steam profile.','Las listas de tu familia son privadas o están vacías. Para verlas aquí, cada miembro debe poner Detalles de juegos en Público en la privacidad de su perfil de Steam.','家人的愿望单为非公开或为空。如需在此显示，每位成员需在 Steam 个人资料的隐私设置中将游戏详情设为公开。'));return}
  const wanted=(a,b)=>b.n-a.n||b.score-a.score||a.now-b.now;
  list=data.list.filter(x=>x.n>=dealsPick.who&&(dealsPick.show==='all'||x.sale)).sort({want:wanted,price:(a,b)=>a.now-b.now||b.n-a.n,pct:(a,b)=>b.pct-a.pct||wanted(a,b)}[dealsPick.order]);
  best=list.filter(x=>x.sale).sort(wanted)[0];list=list.filter(x=>x!==best);
  if(!list.length&&!best){none();return}
 }else{
  dealsInfo.textContent=!data.account?famTr('سجّل دخولك في Steam عشان نخفي ألعابك.','Sign in to Steam to leave out the games you own.','Inicia sesión en Steam para ocultar tus juegos.','登录 Steam 后可隐藏已拥有的游戏。'):
   data.missed?famTr('ما قدرنا نقرأ كل مكتباتك، فممكن تطلع لعبة تملكها.','Some of your libraries could not be read, so a game you own may show up.','No se pudieron leer todas tus bibliotecas; puede aparecer un juego que ya tienes.','部分游戏库无法读取，可能会显示你已拥有的游戏。'):
   data.short?famTr('ما وصلت كل العروض من Steam، فممكن تنقص ألعاب.','Steam did not send all the deals, so games may be missing.','Steam no envió todas las ofertas; pueden faltar juegos.','Steam 未返回全部特惠，可能缺少一些游戏。'):
   famTr('أشهر الألعاب المخفّضة وتقييمها زين، بدون اللي تملكها.','Popular, well reviewed games on sale, without the ones you own.','Juegos populares y bien valorados en oferta, sin los que ya tienes.','热门好评特惠游戏，不含你已拥有的。');
  // Without the store's currency the price limits cannot work, so they are not offered
  if(!rate)dealsBarDraw(0);
  list=data.list.filter(x=>!dealsPick.top||!rate||x.now/100*rate<=dealsTop(dealsPick.top)).sort({rate:(a,b)=>b.score-a.score,price:(a,b)=>a.now-b.now||b.score-a.score,pct:(a,b)=>b.pct-a.pct||b.score-a.score}[dealsPick.sort]);
  if(!list.length){none();return}
 }
 dealsGrid(list,rate,rate&&data.currency!==target);
 if(best){dealsCard(best,rate,rate&&data.currency!==target,dealsBody,true);dealsBody.prepend(dealsBody.lastChild)}
}
// The mouse on the button means a click is near: have the list ready
dealsOpen.onpointerenter=()=>{if(dealsPick.tab==='mine')dealsLoad().catch(()=>{})};
dealsOpen.onclick=()=>{
 if(!dealsBox.isConnected)document.body.append(dealsBox);
 if(!dealsBox.open)dealsBox.showModal();
 document.addEventListener('wheel',dealsWheel,{passive:false});
 dealsInfo.textContent='';dealsCount=60;dealsShow();
};
dealsBox.onclick=e=>{if(e.target===dealsBox)dealsBox.close()};
// The wheel moves the list only, never Steam's page behind the window. On the document, because the dark area around a dialog cannot stop the wheel itself
const dealsWheel=e=>{if(!dealsBody.contains(e.target)||dealsBody.scrollHeight<=dealsBody.clientHeight)e.preventDefault()};
dealsBox.onclose=()=>{document.removeEventListener('wheel',dealsWheel);dealsRun++;dealsBody.replaceChildren()};
function clearDeals(){if(dealsBox.open)dealsBox.close();detach(dealsBox);detach(dealsOpen)}
function dealsSync(){
 if(!active||!enabled||setup||!dealsToggle.checked||!/^\/(specials|sale)(\/|$)/.test(location.pathname)){clearDeals();return}
 if(!dealsOpen.isConnected)document.body.append(dealsOpen);
}
function resetDeals(){
 dealsToggle.checked=true;try{localStorage.removeItem('farq-deals-off')}catch{}
 Object.assign(dealsPick,dealsFirst);dealsCache.clear();clearDeals();
}

// "If someone leaves": the games that go with a member, and what buying back the ones you play costs today.
style.textContent+=`#farq-deals .farq-leave{margin:0 0 18px;padding:16px 20px;border-inline-start:3px solid #5B8BB4;background:#1a222b}
#farq-deals .farq-leave h3{margin:0;color:#fff;font-size:22px;line-height:1.35;font-weight:700;letter-spacing:0;text-transform:none}
#farq-deals .farq-leave div{margin-top:4px;color:#b9c9d6;font-size:15px}
#farq-deals .farq-leave strong{color:#fff}`;
let leavePeople=[];
const leaveN=n=>iso(grouped(n,0));
const leaveMe=p=>p===leavePeople[0];
const leaveGames=n=>lang==='ar'?n===1?'لعبة وحدة':n===2?'لعبتين':n%100>=3&&n%100<=10?leaveN(n)+' ألعاب':leaveN(n)+' لعبة':famTr('',leaveN(n)+(n===1?' game':' games'),leaveN(n)+(n===1?' juego':' juegos'),leaveN(n)+' 款游戏');
function leaveTime(min){
 if(!min)return famTr('ما لعبتها','Not played','Sin jugar','未玩过');
 const h=min/60,n=iso(h<10?(Math.round(h*10)/10||.1):grouped(Math.round(h),0));
 return famTr('لعبتها '+n+' ساعة','You played '+n+' h','Jugaste '+n+' h','已玩 '+n+' 小时');
}
function leaveBar(group){
 if(!helpersOn()||leavePeople.length<2)return;
 group(famTr('مين يطلع؟','Who leaves?','¿Quién se va?','谁离开？'),'gone',[...leavePeople.slice(1),leavePeople[0]].map(p=>[p.id,leaveMe(p)?famTr('أنا','Me','Yo','我'):p.name?wantsNames([p.name]):'?']));
 group(famTr('عرض','Show','Mostrar','显示'),'lost',[['played',famTr('اللي لعبتها','Played by you','Los que jugaste','我玩过的')],['all',famTr('الكل','All','Todos','全部')]]);
}
function leaveLoad(who){
 const cc=ownCountry();
 return dealsKeep([cc,familyUser(),'leave',who].join('|'),async entry=>{
  if(!cc)throw Error();
  const [reply,currency]=await Promise.all([familyAsk({leave:who},40000),currencyOf(cc).catch(()=>'')]);
  // The first look has nobody picked: only the counts matter
  if(!who||!reply.lost?.length){entry.until=Date.now()+30000;return {...reply,currency,list:[]}}
  const list=reply.lost.map(([id,name,played])=>({id:String(id),name,played})),byId=new Map(list.map(x=>[x.id,x]));
  const whole=await dealsPrices(list.map(x=>x.id),cc,x=>{
   const g=byId.get(String(x.appid||x.id));if(!g)return;
   g.known=true;
   if(x.assets?.asset_url_format&&x.assets.header)g.img=dealsImage(x.assets);
   if(x.success===1&&!x.unvailable_for_country_restriction){if(x.is_free)g.free=true;else Object.assign(g,dealsPrice(gameOption(x)))}
  });
  // Short: the family can change
  entry.until=Date.now()+(whole&&currency?60000:30000);
  return {...reply,currency,missed:!whole,list};
 });
}
async function leaveShow(run){
 dealsInfo.textContent=famTr('الألعاب اللي تلعبها من نسخة غيرك، وتروح إذا طلع صاحبها من العائلة.','Games you can only play through a family member\'s copy. They go when that member leaves.','Juegos que solo puedes jugar con la copia de un familiar. Se van cuando esa persona sale de la familia.','只能通过家人的副本游玩的游戏，该成员离开后将无法再玩。');
 if(!familyUser()||typeof window.Millennium?.callServerMethod!=='function'){dealsNote(famTr('سجّل دخولك في Steam عشان نشوف عائلتك.','Sign in to Steam to see your family.','Inicia sesión en Steam para ver a tu familia.','登录 Steam 后可查看你的家庭。'));return}
 if(!helpersToggle.checked){dealsNote(famTr('مساعد العائلة طافي.','Family helpers are off.','Las ayudas para la familia están desactivadas.','家庭助手已关闭。'),famTr('شغّله','Turn on','Activar','开启'),()=>{helpersToggle.click();dealsShow()});return}
 const wait=setTimeout(()=>{if(run===dealsRun)dealsNote(famTr('جاري قراءة مكتبة العائلة...','Reading your family library...','Leyendo tu biblioteca familiar...','正在读取家庭库…'))},150);
 let data;
 try{
  data=await leaveLoad(dealsPick.gone);
  if(run!==dealsRun)return;
  const people=data.people;
  if(people.length>1&&!people.some(p=>p.id===dealsPick.gone)){
   // Start with the member who takes the most of what the user plays
   dealsPick.gone=people.slice(1).sort((a,b)=>b.played-a.played||b.gone-a.gone)[0].id;
   data=await leaveLoad(dealsPick.gone);
   // That member left in between
   if(data.people.length>1&&!data.people.some(p=>p.id===dealsPick.gone))data=null;
  }
 }catch{data=null}
 clearTimeout(wait);
 if(run!==dealsRun||!dealsBox.open)return;
 if(!data){dealsNote(famTr('ما قدرنا نقرأ مكتبة العائلة.','Could not read your family library.','No se pudo leer tu biblioteca familiar.','无法读取家庭库。'),famTr('حاول مرة ثانية','Try again','Reintentar','重试'),dealsShow);return}
 leavePeople=data.people;
 if(leavePeople.length<2){dealsNote(famTr('ما لقينا عائلة Steam في حسابك.','No Steam Family was found on your account.','No se encontró una familia de Steam en tu cuenta.','你的账户中没有找到 Steam 家庭。'));return}
 dealsBarDraw();
 const p=leavePeople.find(x=>x.id===dealsPick.gone),me=leaveMe(p),name=p.name?wantsNames([p.name]):famTr('هذا العضو','this member','esta persona','该成员');
 const box=document.createElement('div');box.className='farq-leave';
 const lose=p.gone?leaveGames(p.gone):'';
 item('h3',!p.gone?me?famTr('لو طلعت من العائلة، ما يروح عليك شيء','If you leave, you lose nothing','Si te vas, no pierdes nada','如果你离开，不会失去任何游戏'):famTr('لو طلع '+name+'، ما يروح عليك شيء','If '+name+' leaves, you lose nothing','Si '+name+' se va, no pierdes nada','如果 '+name+' 离开，你不会失去任何游戏'):
  me?famTr('لو طلعت من العائلة، تروح عليك '+lose,'If you leave, you lose '+lose,'Si te vas, pierdes '+lose,'如果你离开，将失去 '+lose):famTr('لو طلع '+name+'، تروح عليك '+lose,'If '+name+' leaves, you lose '+lose,'Si '+name+' se va, pierdes '+lose,'如果 '+name+' 离开，你将失去 '+lose),box);
 const rate=dealsRate(data.currency),played=data.list.filter(x=>x.played),sold=played.filter(x=>x.now),gone=played.filter(x=>x.known&&!x.now&&!x.free).length;
 if(p.gone){
  let text=p.played?famTr('لعبت منها '+leaveN(p.played),'You played '+leaveN(p.played)+' of them','Jugaste '+leaveN(p.played)+' de ellos','其中你玩过 '+leaveN(p.played)+' 款'):famTr('ما لعبت ولا وحدة منها','You played none of them','No jugaste ninguno','这些你都没玩过');
  // Games sold only together share one price
  const packs=new Map(sold.map(x=>[x.pack,x.now]));
  if(sold.length&&rate)text+=famTr('. شراء اللي لعبتها بسعر اليوم: ','. Buying those back today: ','. Comprarlos hoy: ','。今天买回这些需要：')+iso(money([...packs.values()].reduce((a,b)=>a+b,0)/100*rate,target));
  if(gone)text+=famTr('. منها '+leaveN(gone)+' ما تنباع الحين','. '+leaveN(gone)+(gone===1?' of them is':' of them are')+' not sold now','. '+leaveN(gone)+(gone===1?' ya no se vende':' ya no se venden'),'。其中 '+leaveN(gone)+' 款目前未发售');
  if(data.missed||p.played>played.length||played.some(x=>!x.known))text+=famTr('. ما قدرنا نجيب كل الأسعار',' . Some prices could not be read','. No se pudieron leer todos los precios','。部分价格无法读取').replace(' .','.');
  item('div',text,box);
 }
 const list=dealsPick.lost==='played'?played:data.list;
 if(!list.length){dealsBody.replaceChildren(box);return}
 dealsGrid(list,rate,rate&&data.currency!==target);
 dealsBody.prepend(box);
}

// "Account value" runs on profile pages, another site with its own storage. The store page leaves the picked currency with the backend for it.
const worthLabel=item('label',famTr('قيمة الحساب في البروفايل','Account value on profiles','Valor de la cuenta en perfiles','个人资料上的账户价值'),options);
options.insertBefore(worthLabel,resetButton);
const worthToggle=item('input','',worthLabel);worthToggle.type='checkbox';worthToggle.id='farq-worth-toggle';worthToggle.className='farq-store-toggle';
worthToggle.checked=true;
try{worthToggle.checked=localStorage.getItem('farq-worth-off')!=='1'}catch{}
worthToggle.onchange=()=>{try{localStorage.setItem('farq-worth-off',worthToggle.checked?'0':'1')}catch{}worthSync().catch(()=>{})};
let worthSent='',worthBusy=false,worthNext=0;
async function worthSync(){
 if(worthBusy||setup||Date.now()<worthNext||typeof window.Millennium?.callServerMethod!=='function')return;
 const cc=ownCountry(),user=steamId(),off=!enabled||!worthToggle.checked,key=[user,off,enabled,target,decimals.value,cc,tint.value,size.value].join('|');
 if(key===worthSent||!cc&&enabled)return;
 worthBusy=true;
 try{
  const cur=!enabled?'':await currencyOf(cc);
  await askBackend('ProfileLook',{payload:JSON.stringify({look:{user,off,target,cur,cc,digits:decimals.value,conv:enabled,tint:tint.value,size:size.value}})});
  worthSent=key;
 }catch{worthNext=Date.now()+30000}finally{worthBusy=false}
}
function resetWorth(){worthToggle.checked=true;try{localStorage.removeItem('farq-worth-off')}catch{}}

// In the cart: what the trading cards you own would bring. The backend reads the inventory, the store page may not.
const cardsLabel=item('label',famTr('قيمة بطاقاتك في العربة','Your trading cards in the cart','Tus cromos en el carrito','购物车中的卡牌价值'),options);
options.insertBefore(cardsLabel,resetButton);
const cardsToggle=item('input','',cardsLabel);cardsToggle.type='checkbox';cardsToggle.id='farq-cards-toggle';cardsToggle.className='farq-store-toggle';cardsToggle.checked=true;
try{cardsToggle.checked=localStorage.getItem('farq-cards-off')!=='1'}catch{}
cardsToggle.onchange=()=>{try{localStorage.setItem('farq-cards-off',cardsToggle.checked?'0':'1')}catch{}clearCards();cardsSync().catch(clearCards)};
style.textContent+=`#farq-cards{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;margin:12px 0;padding:14px 18px;border-inline-start:3px solid #5B8BB4;border-radius:4px;background:#0B0E12;color:#c3d0db;font:14px/1.45 "Motiva Sans","Segoe UI",Arial,sans-serif;text-align:start;overflow:hidden}
#farq-cards b{display:block;color:#fff;font-size:18px;font-weight:700;line-height:1.3}#farq-cards .farq-cards-sum{display:block;margin:2px 0;color:#fff;font-size:28px;line-height:1.25;font-weight:700}
#farq-cards>div:first-child{flex:1 1 200px;min-width:0}#farq-cards small{display:block;color:#a3b3c0;font-size:12.5px}
#farq-cards a{display:inline-block;margin-top:8px;color:#8cc8f0;font-weight:600;text-decoration:none}#farq-cards a:hover{color:#fff}#farq-cards a:focus-visible{outline:2px solid #66c0f4;outline-offset:2px}
#farq-cards a.farq-sell{margin:12px 0 5px;margin-inline-end:16px;background:#5b8bb4;color:#060b10;padding:7px 14px;border-radius:3px;font-weight:700}#farq-cards a.farq-sell:hover{background:#8cc8f0}
#farq-cards .farq-fan{display:flex;flex:none;direction:ltr;padding:6px 8px}#farq-cards img{width:66px;height:77px;object-fit:contain;transform:translateY(var(--y)) rotate(var(--r));filter:drop-shadow(0 3px 5px #000a);transition:transform .15s ease-out}#farq-cards img+img{margin-inline-start:-18px}#farq-cards img:hover{z-index:1;transform:translateY(-6px) scale(1.12)}
@media(prefers-reduced-motion:reduce){#farq-cards img{transition:none}}`;
const cardsBox=document.createElement('div');cardsBox.id='farq-cards';cardsBox.dir=ar?'rtl':'ltr';
let cardsData=null,cardsUser='',cardsNext=0,cardsBusy=false,cardsKey='',cardsTries=0;
function clearCards(){cardsData=null;cardsUser='';cardsNext=0;cardsKey='';cardsTries=0;detach(cardsBox)}
function resetCards(){cardsToggle.checked=true;try{localStorage.removeItem('farq-cards-off')}catch{}clearCards()}
// What reaches the seller from the cheapest offer, in the wallet's own currency. The same sum as Steam's sell window: 5% for Steam and
// 10% for the game, each at least one step. In some currencies a step is a whole unit, so 4₴ brings 2₴
const cardsWhole='RUB JPY IDR VND KRW UAH INR CLP COP TWD KZT CRC UYU'.split(' ');
function afterFee(usd,code){
 const step=cardsWhole.includes(code)?100:1,p=Math.max(3*step,Math.floor(usd*fx.rates[code]*100/step+1e-6)*step);
 const fee=(b,r)=>Math.max(step,Math.round(Math.trunc(b*r+1e-9)/step)*step);
 let b=p-2*step;while(b>step&&b+fee(b,.05)+fee(b,.1)>p)b-=step;
 return b/100;
}
// Steam accepts 100 distinct market names. Quantities are per name, not per game.
function cardBatches(d){
 if(d.closed||d.old||d.short)return [];
 const base='https://steamcommunity.com/market/multisell?appid=753&contextid=6',urls=[];
 let url=base,count=0;
 for(const g of [...d.games].sort((a,b)=>a.app-b.app)){
  let total=0;
  for(const name of Object.keys(g.names||{}).sort()){
   const qty=g.names[name];
   if(!/^\d+-.+$/u.test(name)||!name.startsWith(g.app+'-')||!Number.isSafeInteger(qty)||qty<1)return [];
   const pair='&items%5B%5D='+encodeURIComponent(name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16))+'&qty%5B%5D='+qty;
   if(base.length+pair.length>7000)return [];
   if(count===100||url.length+pair.length>7000){urls.push(url);url=base;count=0}
   url+=pair;count++;total+=qty;
  }
  if(total!==g.n)return [];
 }
 if(count)urls.push(url);
 return urls;
}
function cardsDraw(){
 const d=cardsData,code=parsePrice(cartData.text)?.code;if(!fx.rates[code])throw Error('No wallet currency');
 const exact=d.marketCode===code&&d.marketNet>0,priced=(d.games||[]).filter(g=>exact||g.cost>0),n=priced.reduce((s,g)=>s+g.n,0),sum=(exact?d.marketNet/100:priced.reduce((s,g)=>s+g.n*afterFee(g.cost,code),0))/fx.rates[code]*fx.rates[target];
 const older=exact&&(d.old||d.marketAge>=120);
 const short=d.short||priced.length<d.games?.length,batches=short?[]:(d.batches??=cardBatches(d)),key=[cardsUser,n,sum,exact,older,d.closed,short,target,decimals.value,...batches].join('|');if(key===cardsKey)return;
 cardsKey=key;cardsBox.replaceChildren();
 const text=item('div','',cardsBox);item('b',famTr('ناقصك فلوس؟','Short on cash?','¿Te falta dinero?','钱不够？'),text);
 if(d.closed)item('div',famTr('شيّك على بطاقاتك، يمكن تجيب لك شي.','Check your trading cards, they may bring you something.','Mira tus cromos, quizá te den algo.','看看你的集换式卡牌，也许能换点钱。'),text);
 else{
  item('div',famTr('شيّك على بطاقاتك، تراها تجيب لك','Check your trading cards, they could bring you','Mira tus cromos, te pueden dar','看看你的集换式卡牌，能换'),text);
  const big=item('span',iso(money(sum,target)),text);big.className='farq-cards-sum';
  const num=iso(grouped(n,0));
  item('small',famTr(n===1?'بطاقة وحدة':n===2?'بطاقتين':num+(n%100>=3&&n%100<=10?' بطاقات':' بطاقة'),num+(n===1?' card':' cards'),num+(n===1?' cromo':' cromos'),num+' 张卡牌')+(older?famTr('، آخر صافي معروف بعد الرسوم. راجع السعر قبل البيع',' · Last known net. Check prices before selling',' · Último neto conocido. Revisa los precios',' · 上次净额，出售前请核对价格'):exact?famTr('، صافي آخر أسعار السوق',' · Recent market prices after fees',' · Mercado neto',' · 最近市场净价'):famTr('، تقدير من متوسط أسعار اللعبة بعد الرسوم',' · Estimated from game averages after fees',' · Media por juego tras comisiones',' · 按游戏均价估算税后所得'))+(short?famTr('. بعض بطاقاتك ما انحسبت','. Some of your cards are not counted','. Algunos de tus cromos no están incluidos','。部分卡牌未计入'):''),text);
 }
 batches.forEach((url,i)=>{
  const part=iso((i+1)+'/'+batches.length);
  const label=batches.length===1?famTr('بيعها كلها','Sell All Cards','Vender todos los cromos','出售全部卡牌'):famTr('بيع الدفعة ','Sell batch ','Vender lote ','出售批次 ')+part;
  const sell=item('a',label,text);sell.className='farq-sell';sell.href=url+'#farq-cards';
  sell.onclick=e=>{if(steamId()!==cardsUser||!cardsData?.batches?.includes(url))e.preventDefault()};
 });
 const link=item('a',famTr('افتح بطاقاتي','Open my cards','Abrir mis cromos','打开我的卡牌'),text);link.href='https://steamcommunity.com/my/inventory/#753';
 if(batches.length)item('small',famTr('راجع الأسعار وأكّد البيع في Steam.','Review prices and confirm on Steam.','Revisa los precios y confirma en Steam.','请在 Steam 上核对价格并确认。'),text);
 const top=priced.filter(g=>/^[\w-]{20,}$/.test(g.icon)).sort((a,b)=>exact?(b.marketNet||0)-(a.marketNet||0):b.cost-a.cost).slice(0,5);if(!top.length)return;
 const fan=item('div','',cardsBox);fan.className='farq-fan';
 top.forEach((g,i)=>{const img=new Image(),mid=i-(top.length-1)/2;img.alt='';img.style.setProperty('--r',mid*5+'deg');img.style.setProperty('--y',mid*mid*2.5+'px');img.onerror=()=>img.remove();img.src='https://community.fastly.steamstatic.com/economy/image/'+g.icon+'/144fx168f';fan.append(img)});
}
// A game goes into the cart: start reading now, so the number is there when the cart opens
new PerformanceObserver(l=>{
 const id=steamId();
 if(cardsToggle.checked&&enabled&&active&&!setup&&/^7656\d{13}$/.test(id)&&l.getEntries().some(e=>/\/AddItemsToCart|\/cart\/addtocart/.test(e.name)))
  askBackend('CardsHeld',{payload:JSON.stringify({id})}).catch(()=>{});
}).observe({type:'resource'});
function sameCardStock(a,b){
 if(!a?.games||a.games.length!==b.games.length||!!a.short!==!!b.short||b.old&&!a.old)return false;
 const games=new Map(a.games.map(g=>[String(g.app),g]));
 return b.games.every(g=>{
  const prev=games.get(String(g.app)),names=g.names||{};
  return prev?.n===g.n&&Object.keys(prev.names||{}).length===Object.keys(names).length&&Object.keys(names).every(k=>prev.names?.[k]===names[k]);
 });
}
async function cardsSync(){
 const id=cardsToggle.checked&&enabled&&active&&!setup&&!document.hidden&&/^\/cart\/?$/.test(location.pathname)?steamId():'';
 // A wallet that covers the cart needs no cards
 if(!/^7656\d{13}$/.test(id)||!valid()||!fx.rates[target]||!cartData?.items.length||!cartTotal?.isConnected||gap.isConnected&&gap.dataset.state==='ok'){detach(cardsBox);return}
 if(cardsUser!==id){clearCards();cardsUser=id}
 if(!cardsBusy&&Date.now()>=cardsNext){
  cardsBusy=true;cardsNext=Date.now()+60000;
  try{
   // One page of the inventory per call, so other calls get their turn
   for(let i=0;i<36;i++){
    let r=await askBackend('CardsHeld',{payload:JSON.stringify({id,code:parsePrice(cartData.text)?.code})});
    r=typeof r==='string'?JSON.parse(r.trim().startsWith('{')?r:atob(r)):r;
    if(cardsUser!==id)return;
    if(!cartData?.items.length||!cartTotal?.isConnected){cardsNext=0;return}
    if(r?.wait)continue;
    const whole=Array.isArray(r?.games)&&(!r.games.length||r.marketNet>0||r.games.some(g=>g.cost>0));
    // Keep a previous price only for identical cards and quantities.
    if(whole||Array.isArray(r?.games)&&!sameCardStock(cardsData,r))cardsData=r;
    if(whole&&!r.old)cardsTries=0;
    // No prices yet. Or not public, or Steam refused: cardsview.js reads them through a page out of sight, which takes some seconds
    else if(cardsTries++<12)cardsNext=Date.now()+2000;
    else{cardsNext=Date.now()+20000;if(r?.closed)cardsData=r}
    break;
   }
  }catch{if(cardsUser===id)cardsNext=Date.now()+(cardsTries++<12?2000:20000)}finally{cardsBusy=false}
 }
 if(cardsData?.marketNet&&cardsData.marketCode!==parsePrice(cartData.text)?.code){cardsNext=0;cardsData=null;cardsKey='';detach(cardsBox);return}
 if(!cardsData||!cardsData.closed&&!cardsData.marketNet&&!cardsData.games.some(g=>g.cost>0)){detach(cardsBox);return}
 cardsDraw();
 const spot=cartBox?.isConnected?cartBox:cartSpot();
 if(spot!==document.body&&cardsBox.previousElementSibling!==spot)spot.after(cardsBox);
}

// If the store hides the wallet, the inventory subtracts it locally. No line items or balance cross pages.
let shortfallKey='',shortfallUntil=0;
function rememberShortfall(short,code,total=false){
 if(typeof window.Millennium?.callServerMethod!=='function')return;
 const gapUser=steamId(),amount=Math.max(0,Math.round(short*100)),key=[gapUser,code,amount,total].join('|');
 if(!/^7656\d{13}$/.test(gapUser)||key===shortfallKey&&Date.now()<shortfallUntil)return;
 shortfallKey=key;shortfallUntil=Date.now()+60000;
 askBackend('ProfileLook',{payload:JSON.stringify({gapUser,short:amount,code,total})}).catch(()=>{shortfallKey=''});
}

// A color for every tag, picked beside its own switch. Tags nobody recolored keep their original look.
const tagSelectors={family:'.farq-family-tag',acc:'.farq-acc-tag',epic:'.farq-epic-tag',gog:'.farq-gog-tag',free:'.farq-epic-free-tag,.farq-gog-free-tag',wants:'.farq-store-tag.farq-wants',demo:'.farq-demo'};
const tagDefaults={family:'#2c82f8',acc:'#ffb52e',epic:'#0b0e12',gog:'#86328a',free:'#0b0e12',wants:'#0b0e12',demo:'#5b8bb4'};
const tagSheet=document.createElement('style'),tagInputs={};
let tagColors={};
style.textContent+='#scc-panel label>.farq-tag-color{order:1;flex:none;width:34px;height:22px;min-width:0;margin-inline:auto 12px;padding:2px;border-radius:3px;cursor:pointer}#scc-panel label:has(>.farq-tag-color)>input[type=checkbox]{order:2;margin-inline-start:0}';
try{for(const [k,v] of Object.entries(JSON.parse(localStorage.getItem('farq-tag-colors'))||{}))if(Object.hasOwn(tagSelectors,k)&&/^#[0-9a-f]{6}$/i.test(v))tagColors[k]=v}catch{}
// Black or white, whichever reads better on the picked color
function tagInk(hex){
 const [r,g,b]=[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
 return .2126*r+.7152*g+.0722*b>.179?'#000':'#fff';
}
function paintTags(){
 tagSheet.textContent=Object.entries(tagColors).map(([k,c])=>{
  const ink=tagInk(c),tag=`:root:root body :is(${tagSelectors[k]})`;
  return `${tag}{background:${c}!important;border-color:color-mix(in srgb,${c} 55%,${ink})!important;color:${ink}!important;text-shadow:none!important}${tag} span{color:${ink}!important}${tag}>svg{fill:currentColor!important}`;
 }).join('\n');
 if(!tagSheet.isConnected)document.head.append(tagSheet);
 for(const k in tagInputs)tagInputs[k].value=tagColors[k]||tagDefaults[k];
 tagReset.hidden=!Object.keys(tagColors).length;
}
const tagReset=item('button',famTr('رجّع الألوان الأصلية','Restore original colors','Restaurar colores originales','恢复原始颜色'),options);
tagReset.type='button';tagReset.id='farq-tag-reset';options.insertBefore(tagReset,resetButton);
function resetTagColors(){tagColors={};try{localStorage.removeItem('farq-tag-colors')}catch{}paintTags()}
tagReset.onclick=resetTagColors;
for(const k in tagSelectors){
 const toggle=options.querySelector('#farq-'+k+'-toggle');if(!toggle)continue;
 // After the switch, so the row's label still belongs to the switch
 const pick=document.createElement('input');pick.type='color';pick.className='farq-tag-color';pick.id='farq-'+k+'-color';
 pick.title=famTr('لون العلامة','Tag color','Color de la etiqueta','标记颜色');pick.setAttribute('aria-label',pick.title+': '+toggle.closest('label').textContent);
 pick.oninput=()=>{tagColors[k]=pick.value;paintTags()};
 pick.onchange=()=>{try{localStorage.setItem('farq-tag-colors',JSON.stringify(tagColors))}catch{}};
 toggle.after(pick);tagInputs[k]=pick;
}
paintTags();

function boot(){
 style.textContent+="#scc-options{position:fixed;bottom:14px;left:14px;right:auto;z-index:10001;box-sizing:border-box;min-height:42px;min-width:42px;padding:10px;border:1px solid #485d70;border-radius:30px;background:#1c242d;color:#afc9df;cursor:pointer;font:600 0/20px \"Segoe UI\",Arial;direction:ltr;display:flex;align-items:center}\n#scc-options:hover,#scc-options:focus-visible{font-size:13px;gap:8px;padding-right:14px}\n#scc-options:before{content:\"\";display:block;width:20px;height:20px;background:currentColor;mask:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='9 8 48 48'%3E%3Cpath d='M14 11H44L52 19H23V53H14V11ZM27 29H48V37H34L27 29Z'/%3E%3C/svg%3E\") center/contain no-repeat}\n#scc-options.sc-alert:after{position:absolute;content:\"\";right:0;top:0;width:8px;height:8px;background:currentColor;border-radius:50%}\n#scc-panel{--sc-blue:#a4bed5;--sc-line:#34393f;--sc-muted:#a5afba;position:fixed;bottom:66px;left:14px;right:auto;z-index:10002;width:min(382px,calc(100vw - 28px));max-height:calc(100vh - 82px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 19px 14px;border:1px solid #323840;border-radius:5px;background:#15181c;color:#e4e8ec;box-shadow:0 6px 24px #0005;font:14px/1.45 \"Segoe UI\",Tahoma,Arial,sans-serif;font-variant-numeric:tabular-nums;text-align:start;color-scheme:dark}\n#scc-panel,#scc-panel *{box-sizing:border-box}\n#scc-panel [hidden],#scc-panel[hidden]{display:none!important}\n#scc-panel :is(button,input,select){font:inherit;color:inherit;background:transparent;border:0;margin:0;padding:5px 0;cursor:pointer;border-radius:0;min-width:0;max-width:100%}\n#scc-panel :is(input,select){font-size:13px;background-color:#ffffff08;padding:7px;border:1px solid var(--sc-line);width:100%}\n#scc-panel option{background:#1b222a;color:#eef2f8}\n#scc-panel :is(button,a){color:var(--sc-blue)}\n#scc-panel button:hover{color:#fff;text-decoration:underline}\n#scc-panel button:disabled{opacity:.45;cursor:default}\n#scc-panel :focus-visible,#scc-panel .sc-pick:focus-within{outline:1px solid var(--sc-blue);outline-offset:2px}\n#scc-panel :is(.sc-head,.sc-tabs,.sc-line,.sc-foot,.sc-country,.sc-pair,.sc-pair section>div,details label){display:flex;align-items:center;justify-content:space-between;gap:8px}\n#scc-panel .sc-head{height:50px;font-size:16px}\n#scc-panel .sc-head button{font:23px Arial;padding:4px;color:var(--sc-muted)}\n#scc-panel .sc-tabs{justify-content:flex-start;gap:18px;border-bottom:1px solid var(--sc-line)}\n#scc-panel .sc-tabs button{font-size:13px;padding:6px 0 10px;color:var(--sc-muted);border-bottom:2px solid transparent}\n#scc-panel .sc-tabs button[aria-pressed=true]{color:var(--sc-blue);border-bottom-color:currentColor}\n#scc-panel .sc-hero{margin-top:13px}\n#scc-panel small,#scc-panel .sc-pair label,#scc-panel .sc-info{color:var(--sc-muted);font-size:12px}\n#scc-panel .sc-rate{display:flex;align-items:baseline;gap:8px;color:var(--sc-blue);font-size:19px;white-space:nowrap}\n#scc-panel .sc-rate span:first-child{margin-right:auto;font-size:14px;color:var(--sc-muted)}\n#scc-panel .sc-rate b{font-size:40px;letter-spacing:-1px;line-height:1.25;font-weight:600;color:#e4e8ec}\n#scc-panel .sc-pair{gap:18px;align-items:flex-start;margin:11px 0 15px}\n#scc-panel .sc-pair>section{min-width:0;flex:1}\n#scc-panel .sc-pick{position:relative;display:block;min-width:0;font-weight:600}\n#scc-panel .sc-pick>span{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}\n#scc-panel .sc-pick select{position:absolute;inset:0;opacity:0;height:100%;width:100%}\n#scc-panel .scc-flag{background-repeat:no-repeat;background-size:20px 14px;background-position:left center;padding-left:27px}\n#scc-panel input[type=search]{border:0;border-bottom:1px solid var(--sc-line);background:transparent;padding:6px 0;font-size:12px;cursor:text}\n#scc-panel .scc-results{max-height:135px;overflow:auto}\n#scc-panel .scc-results button{font-size:12px;text-align:start;width:100%;padding-block:6px}\n#scc-panel .scc-choices button{margin-inline-end:10px}\n#scc-panel .sc-line,#scc-panel .sc-foot{border-top:1px solid var(--sc-line);padding-top:9px;margin:9px 0 4px}\n#scc-panel .sc-line button,#scc-panel .sc-foot{font-size:12px}\n#scc-panel .sc-country{font-size:13px;min-height:32px;direction:ltr}\n#scc-panel .sc-country span:first-child{flex:1}\n#scc-panel[dir=rtl] .sc-country{flex-direction:row-reverse}\n#scc-panel[dir=rtl] .sc-country span:first-child{text-align:right;direction:rtl}\n#scc-panel .sc-country span:nth-child(2){color:var(--sc-muted);font-size:12px;letter-spacing:.6px}\n#scc-panel .sc-country .scc-r-flag{display:block;width:21px;height:14px;margin:0;border-radius:1px;background-size:cover}\n#scc-panel .sc-info{margin:9px 0 0;overflow-wrap:anywhere}\n#scc-panel .sc-foot a{font-size:11px;overflow-wrap:anywhere}\n#scc-panel details{padding:8px 0;background:none}\n#scc-panel details label{padding:9px 0;border-bottom:1px solid var(--sc-line);font-size:13px}\n#scc-panel details :is(select,input){width:55%}\n#scc-panel details>select{width:100%}\n#scc-panel input[type=color]{height:30px;padding:3px}\n#scc-panel details button,#scc-panel #scc-save{display:block;padding:10px 0}\n#scc-panel .scc-r-chips{display:flex;flex-wrap:wrap;gap:8px}\n#scc-panel .scc-r-chip{font-size:12px;padding:5px 0;border:0;background:none}\n#scc-panel p{margin:10px 0}\n@media(max-width:365px){#scc-panel{padding-inline:11px}#scc-panel .sc-tabs{gap:12px}#scc-panel .sc-rate b{font-size:30px}#scc-panel .sc-pair section>div{align-items:start;flex-direction:column-reverse}}\n";
 document.head.append(style);
 window.addEventListener('popstate',sync);document.addEventListener('visibilitychange',sync);
 setInterval(sync,1000);sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
// Everything Farq does on steamcommunity.com: converted prices (market.js) and the account value.
// "Account value" on Steam profiles: what the games cost in the store today, in the user's currency. Only on steamcommunity.com.
;(()=>{
"use strict";
if(location.origin!=='https://steamcommunity.com'||window.top!==window.self||window.__farqProfile)return;
window.__farqProfile=true;
const rawLanguage=(document.documentElement.lang||navigator.language||'en').toLowerCase().split(/[-_]/)[0];
const lang=({schinese:'zh',spanish:'es',latam:'es',arabic:'ar'})[rawLanguage]||(['ar','en','zh','es'].includes(rawLanguage)?rawLanguage:'en');
const tl=(a,e,s,z)=>lang==='ar'?a:lang==='es'?s:lang==='zh'?z:e;
let riyalSeen;
const riyal=()=>riyalSeen??=(()=>{try{
 const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});if(!g)return false;
 const draw=t=>{g.clearRect(0,0,40,40);g.font='24px "Motiva Sans","Segoe UI",Arial,sans-serif';g.fillText(t,4,30);return g.getImageData(0,0,40,40).data.join()};
 return draw('\u20c1')!==draw('\u20cf');
}catch{return false}})();
function digits(c){return ['KWD','OMR','BHD','JOD','TND','LYD'].includes(c)?3:['JPY','KRW','VND','CLP','IQD','LBP','YER'].includes(c)?0:2}
function roundFixed(n,d){
 const scale=10**d,x=Math.abs(n)*scale;
 if(x>=Number.MAX_SAFE_INTEGER/4)return n.toFixed(d);
 const whole=Math.floor(x),fraction=x-whole;
 const units=whole+(fraction>=0.5-Math.min(1e-7,x*Number.EPSILON*2)?1:0);
 const s=String(units).padStart(d+1,'0');
 return (n<0&&units?'-':'')+(d?s.slice(0,-d)+'.'+s.slice(-d):s);
}
function grouped(n,d){return roundFixed(n,d).replace(/\B(?=(\d{3})+(?!\d))/g,',')}
function withUnit(text,c){return c==='SAR'&&riyal()?'\u20c1 '+text:text+' '+c}
const iso=t=>'\u2066'+t+'\u2069',SMALL=1500;
const el=(tag,text,parent,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;parent?.append(e);return e};
const ask=async(method,data)=>{
 let t;const r=await Promise.race([Millennium.callServerMethod('steam-currency-converter',method,data?{payload:JSON.stringify(data)}:{}),new Promise((_,no)=>{t=setTimeout(no,20000)})]).finally(()=>clearTimeout(t));
 return typeof r==='string'?JSON.parse(r.trim().startsWith('{')?r:atob(r)):r;
};
let look,rates={},cur='',rate=1;
const money=n=>iso(withUnit(grouped(n,look.digits==='auto'||!/^\d$/.test(look.digits)?n>=1e3?0:digits(cur):Number(look.digits)),cur));
const price=cents=>money(cents/100*rate);
// Kept for an hour, so that not every page asks the backend
async function needRates(){
 if(rates.USD)return;
 const key='farq-rates';
 try{const s=JSON.parse(localStorage.getItem(key)),age=Date.now()-s.at;if(age>=0&&age<36e5&&s.rates.USD===1){rates=s.rates;return}}catch{}
 try{rates=(await ask('GetRates')).rates||{}}catch{}
 if(rates.USD)try{localStorage.setItem(key,JSON.stringify({at:Date.now(),rates}))}catch{}
}
// Prices on the Community Market and in the inventory, and the wallet in the header. Only a label beside Steam's own price:
// nothing is replaced, and windows where something is bought or sold are left alone.
const MARKET=/^\/market(?:\/|$)/.test(location.pathname),BAG=/^\/(?:id|profiles)\/[^/]+\/inventory(?:\/|$)/.test(location.pathname);
const WALLET='#header_wallet_balance,#marketWalletBalanceAmount',BAGPRICE='[id^=iteminfo]';
const LEAVE='script,style,svg,canvas,textarea,input,select,option,[contenteditable],[hidden],dialog,[role=dialog],[aria-modal=true],.newmodal,[id^=market_sell_dialog],[id^=market_buy],#farq-inventory,#farq-sale,#farq-worth';
const source='auto',candidates=new Set();let detected='',ambiguous=false;
const steamIds='USD GBP EUR CHF RUB PLN BRL JPY NOK IDR MYR PHP SGD THB VND KRW TRY UAH MXN CAD AUD NZD CNY INR CLP PEN COP ZAR HKD TWD SAR AED SEK ARS ILS BYN KZT KWD QAR CRC UYU BGN HRK CZK DKK HUF RON'.split(' ');
const displayOnly='OMR BHD JOD IQD EGP MAD DZD TND LYD LBP YER'.split(' ');
const codes=[...steamIds.filter(c=>!['ILS','HRK','BGN'].includes(c)),...displayOnly];
const aliases=['US$|$','£','€','Fr.|SFr.','₽|руб.|руб','zł','R$','¥|円','kr','Rp|Rp.','RM','₱|P','S$','฿','₫|đ','₩','₺|TL','₴|грн.|грн','Mex$|MX$|$','CDN$|C$|CA$|$','A$|AU$|$','NZ$|$','¥|元|CN¥','₹|Rs.','CLP$|$','S/.|S/','COL$|COP$|$','R','HK$','NT$','SR|ر.س|ر.س.|﷼|⃁','د.إ|د.إ.','kr','ARS$|$','Br','₸|тг|тг.','KD|د.ك','QR|ر.ق','₡','$U|U$|$','Kč','kr','Ft','lei','RO|ر.ع','BD|د.ب','JD|د.أ','ID|د.ع','E£|ج.م','DH|د.م','DA|د.ج','DT|د.ت','LD|د.ل','LL|ل.ل','YR|ر.ي'];
const normalize=t=>/^[\x00-\x7f]*$/.test(t)?t.replace(/\s+/g,' ').trim():t.normalize("NFKC").replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/٫/g,'.').replace(/٬/g,',').replace(/\s+/g,' ').trim();
const token=t=>normalize(t).replace(/ /g,'').toUpperCase();
const marks=new Map();
codes.forEach((c,i)=>displayOnly.includes(c)||[c,...aliases[i].split('|')].forEach(a=>{
 const k=token(a);if(!marks.has(k))marks.set(k,new Set());marks.get(k).add(c);
}));
function kwdGrouped(raw,num,english){
 return /^\d{1,3}([.,])\d{3}(?:\1\d{3})+$/.test(num)||
  (/^\d{1,3},\d{3}$/.test(num)&&(raw.includes('٬')||english));
}
const zero=t=>t.replace(/(^|\p{Sc}) ?(?=[.,]\d{1,2}(?!\d))/u,'$10');
const commaCents='EUR RUB PLN BRL NOK TRY UAH ARS SEK BYN DKK CZK HUF RON'.split(' '),wholeMoney='IDR VND CLP COP CRC UYU KZT'.split(' ');
function unclear(num,code){return digits(code)===2&&!wholeMoney.includes(code)&&(commaCents.includes(code)?/^\d{1,3},\d{3}$/:/^\d{1,3}\.\d{3}$/).test(num)}
function parsePrice(raw){
 if(raw.length>85||!/[0-9٠-٩]/.test(raw))return null;
 const t=zero(normalize(raw)).replace(/([.,])[-\u2013]{1,2}(?=\D*$)/,'$100');
 const m=t.match(/^([^0-9]*)(\d(?:[\d., '’]*\d)?)([^0-9]*)$/);
 if(!m)return null;
 const left=token(m[1]),right=token(m[3]);
 if(right==='P'||right==='R'||(left==='P'||left==='R')&&!/^[PR]\s*[\d., ]+$/u.test(t))return null;
 const list=marks.get(left||right);
 if(!list||left&&right&&!marks.has(right))return null;
 const options=Array.from(list).filter(c=>!right||marks.get(right)?.has(c));
 if(!options.length)return null;
 let code=source==='auto'?detected:source;
 if(!code&&options.length===1&& !['R','P'].includes(left||right))code=options[0];
 if(!code){ambiguous=true;for(const c of options)candidates.add(c);return null}
 if(!options.includes(code))return null;
 let num=m[2],decimals=code==='KWD'?3:2;
 if(unclear(num,code))return null;
 let tail=num.match(/[.,](\d{1,3})$/);
 let fraction='';
 if(tail&&tail[1].length<=decimals&&!(code==='KWD'&&kwdGrouped(raw,num,/^en(?:glish)?$/i.test(rawLanguage)))){
   fraction=tail[1];num=num.slice(0,-tail[0].length);
   if(num.includes(tail[0][0]))return null;
 }
 if(!/^(?:\d+|\d{1,3}([., '’])\d{3}(?:\1\d{3})*)$/.test(num))return null;
 const n=Number(num.replace(/\D/g,'')+'.'+(fraction||'0'));
 return Number.isFinite(n)&&n<=1e12?{code,n}:null;
}
const signs=[...new Set(codes.flatMap((c,i)=>displayOnly.includes(c)?[]:[c,...aliases[i].split('|')]).map(normalize))].sort((a,b)=>b.length-a.length);
const letter=c=>!!c&&/[\p{L}\p{N}]/u.test(c);
// A short text with one price in it, like "From $0.43"
function priceIn(raw){
 if(!/\d|[٠-٩]/.test(raw)||raw.length>200)return null;
 const t=zero(normalize(raw)),hits=[];
 for(const m of t.matchAll(/\d(?:[\d., '’]*\d)?(?:[.,][-–]{1,2})?/g)){
  const a=t.slice(0,m.index).trimEnd(),b=t.slice(m.index+m[0].length).trimStart();
  const left=signs.find(s=>a.endsWith(s)&&!letter(a.at(-s.length-1))),right=signs.find(s=>b.startsWith(s)&&!(letter(s.at(-1))&&letter(b[s.length])));
  const sign=left||right;if(!sign)continue;
  let options=[...marks.get(token(sign))];if(left&&right)options=options.filter(c=>marks.get(token(right)).has(c));
  // Here a bare $ is the US one, the others are written A$, CDN$ and so on. Letters alone ("P250", "kr") count only as the wallet's own currency
  const code=!/\p{Sc}/u.test(sign)&&token(sign)!==own?options.find(c=>c===own):sign==='$'&&!right?'USD':options.length===1?options[0]:options.find(c=>c===own);
   // P250 and R8 are weapons
  if(!code||/^[PR]$/.test(sign)&&!/^[PR] ?[\d.,]*[.,]\d\d$/.test(t))continue;
  detected=code;const p=parsePrice(code+' '+m[0]);if(p)hits.push(p);
 }
 return hits.length===1?hits[0]:null;
}
let own='';
const labelled=new Set(),PRICE='data-farq-price';
const unlabel=e=>{labelled.delete(e);e.removeAttribute(PRICE)};
function label(e){
 const text=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.data).join(e.childElementCount?' ':''),p=!e.closest(LEAVE)&&priceIn(text);
 // An item's own description can talk about in-game dollars, so in the inventory only the wallet's currency counts
 if(!p||p.code===cur||BAG&&p.code!==own||!rates[p.code]||!rates[cur]||getComputedStyle(e).textDecorationLine.includes('line-through')){if(labelled.has(e))unlabel(e);return}
 const t='≈ '+money(p.n/rates[p.code]*rates[cur]);
 if(e.getAttribute(PRICE)===t)return;
 if(!labelled.has(e)&&!['none','normal'].includes(getComputedStyle(e,'::after').content))return;
 e.setAttribute(PRICE,t);labelled.add(e);
 // Half a number is worse than none
 if(getComputedStyle(e).overflowX!=='visible'&&e.scrollWidth>e.clientWidth+1)unlabel(e);
}
function look4(root){
 if(!root.isConnected)return;
 const all=new Set([root]),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while(n=walk.nextNode())if(/[0-9٠-٩]/.test(n.data))all.add(n.parentElement);
 for(const e of all)if(MARKET||e.closest(WALLET)||BAG&&e.closest(BAGPRICE))label(e);
}
const priced=()=>MARKET||BAG||!!document.querySelector(WALLET);
async function market(){
 if(!look.conv||!priced())return;
 const sheet=document.createElement('style'),c=/^#[0-9a-f]{6}$/i.test(look.tint)?look.tint:'#a4ffdd',light=[1,3,5].reduce((v,n,i)=>v+parseInt(c.slice(n,n+2),16)*[.299,.587,.114][i],0)>145;
 sheet.textContent=`[${PRICE}]::after{content:attr(${PRICE});display:inline-block;direction:ltr;unicode-bidi:isolate;vertical-align:middle;white-space:nowrap;margin:1px 5px;padding:1px 6px;border-radius:4px;font:600 ${/^\d\d$/.test(look.size)?look.size:12}px/1.4 Arial,sans-serif;background:${light?'#112d35':'#edf6fa'};color:${c}}`;
 // The page's own start must be over before anything is added to it
 if(document.readyState!=='complete')await new Promise(ok=>window.addEventListener('load',ok,{once:true}));
 await needRates();if(!rates[cur])return;
 own=steamIds[Number(window.g_rgWalletInfo?.wallet_currency)-1]||look.cur;
 document.head.append(sheet);
 if(!MARKET&&!BAG){for(const e of document.querySelectorAll(WALLET))look4(e);return}
 const waiting=new Set();let timer;
 new MutationObserver(list=>{
  for(const r of list)if(r.type==='characterData'){if(r.target.parentElement)waiting.add(r.target.parentElement)}else waiting.add(r.target)
  timer??=setTimeout(()=>{
   timer=null;const now=new Set(waiting);waiting.clear();
   for(const e of labelled)if(!e.isConnected)labelled.delete(e);
   for(const e of now){let p=e.parentElement;while(p&&!now.has(p))p=p.parentElement;if(!p)look4(e)}
  },100);
 }).observe(document.body,{subtree:true,childList:true,characterData:true});
 look4(document.body);
}

const count=n=>iso(grouped(n,0)),hours=min=>{const h=min/60,n=iso(h<10?(Math.round(h*10)/10||(min?.1:0)):grouped(h,0));return tl(n+' ساعة',n+' h',n+' h',n+' 小时')};
const games=n=>lang==='ar'?n===1?'لعبة وحدة':n===2?'لعبتين':n%100>=3&&n%100<=10?count(n)+' ألعاب':count(n)+' لعبة':tl('',count(n)+(n===1?' game':' games'),count(n)+(n===1?' juego':' juegos'),count(n)+' 款游戏');

// The games page carries the list this viewer may see. A private one has none.
async function library(id){
 const r=await fetch('/profiles/'+id+'/games/?tab=all',{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error();
 const ssr=JSON.parse(new DOMParser().parseFromString(await r.text(),'text/html').getElementById('valve-ssr-data')?.textContent||'{}');
 const all=JSON.parse(ssr.renderContext?.queryData||'{}').queries||[],q=all.find(q=>q.queryKey?.[0]==='OwnedGames'&&String(q.queryKey[1])===id)?.state?.data;
 // Your own list is always there, so without it the page has changed
 if(!Array.isArray(q)&&String(window.g_steamID)===id)throw Error();
 // Only the owner's own page lists the games they marked private
 const out=new Map(),secret=new Set(JSON.stringify(all.find(q=>q.queryKey?.[0]==='AccountPrivateApps')?.state?.data||'').match(/\d+/g)?.map(Number));
 // Family games someone else owns are in the list too
 for(const g of Array.isArray(q)?q:[])if(!g?.family_shared&&Number.isSafeInteger(g?.appid)&&g.appid>0)out.set(g.appid,{id:g.appid,name:String(g.name||''),min:Number(g.playtime_forever)||0,hide:secret.has(g.appid)||[3,4].some(n=>g.content_descriptorids?.includes?.(n))});
 return [...out.values()];
}
async function items(ids,assets){
 const q={ids:ids.map(appid=>({appid})),context:{language:'english',country_code:look.cc.toUpperCase()},data_request:assets?{include_assets:true}:{include_all_purchase_options:true}};
 const r=await fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json='+encodeURIComponent(JSON.stringify(q)),{credentials:'omit',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error();
 const list=(await r.json()).response?.store_items;if(!Array.isArray(list))throw Error(); // no data is a failure, not "no price"
 return list;
}
async function worth(list,step){
 const parts=[],byId=new Map(list.map(g=>[g.id,{...g}]));let done=0;
 for(let i=0;i<list.length;i+=150)parts.push(list.slice(i,i+150).map(g=>g.id));
 const all=parts.length,next=async()=>{while(parts.length){
  const part=parts.shift();
  for(const x of await items(part).catch(()=>items(part))){
   const g=byId.get(x.appid);if(!g)continue;
   if(x.is_free){g.free=true;continue}
   // The price on the game's own page, never a bundle. A hub page (Call of Duty) sells other games and has no best option.
   // A month of a subscription is not the price of a game
   const o=x.success===1&&x.best_purchase_option&&!x.unvailable_for_country_restriction&&(x.purchase_options||[]).find(o=>o.packageid),now=o?.recurrence_info?0:Number(o?.final_price_in_cents);
   if(now>0){
    g.now=now;
    // Poland gets the sale price as the original one, the discount is only in the list
    g.was=Math.max(now,Number(o.original_price_in_cents)||0,(o.active_discounts||[]).reduce((n,d)=>n+(Number(d.discount_amount)||0),now));g.pack=o.packageid;
   }
  }
  step?.(++done/all);
 }};
 // Four at a time. Half a sum would be wrong, so one failure stops it all
 await Promise.all([next(),next(),next(),next()]);
 // Games sold only together (GTA Trilogy) share one price
 const packs=Map.groupBy([...byId.values()].filter(g=>g.was),g=>g.pack);
 for(const a of packs.values())for(const g of a){g.was/=a.length;g.now/=a.length}
 const gs=[...byId.values()],sold=gs.filter(g=>g.was),sum=(a,k)=>a.reduce((n,g)=>n+g[k],0),shut=sold.filter(g=>!g.min),minutes=sum(gs,'min'),most=(a,k)=>a.reduce((b,g)=>g[k]>(b?.[k]||0)?g:b,null);
 return {ids:new Set(byId.keys()),list:gs.toSorted((a,b)=>b.min-a.min||(b.was||0)-(a.was||0)),n:gs.length,sold:sold.length,free:gs.filter(g=>g.free).length,full:sum(sold,'was'),now:sum(sold,'now'),
  // People can hide their playtime: then every game shows zero
  minutes,shut:minutes?shut.length:null,shutFull:sum(shut,'was'),dear:most(sold,'was'),played:most(gs,'min')};
}

// Trading cards that can be sold. Only asked for when the backend could not read the inventory because it is not public
async function cards(id,again=2){
 const games={},rest='farq-cards-wait';let from='',total,rows=0,short=false;
 // After a refusal or an answer without its data Steam is left alone for ten minutes
 try{const age=Date.now()-Number(localStorage.getItem(rest));if(age>=0&&age<6e5)return}catch{}
 const stop=()=>{try{localStorage.setItem(rest,String(Date.now()))}catch{}};
 for(let page=0;;page++){
  if(page===10){short=true;break}
  const r=await fetch('/inventory/'+id+'/753/6?l=english&count=2000'+from,{signal:AbortSignal.timeout(30000)});
  // Steam refuses the same list twice at a time, and its own inventory page asks for it too
  if(r.status===500&&again){await new Promise(ok=>setTimeout(ok,4000));return cards(id,again-1)}
  if(!r.ok)return stop();
  const d=await r.json(),kind=new Map(),known=new Set();
  if(d?.success!==1||!Number.isInteger(d.total_inventory_count)||!from&&d.total_inventory_count&&!d.assets?.length)return stop();
  // Something came or went between two pages: start over, or cards are missed or counted twice
  total??=d.total_inventory_count;if(d.total_inventory_count!==total)return again?cards(id,again-1):undefined;
  for(const x of d.descriptions||[]){
   known.add(x.classid+'_'+x.instanceid);
   const has=n=>x.tags?.some(t=>t.internal_name===n);
   if(x.marketable===1&&has('item_class_2')&&!has('cardborder_1')&&x.market_fee_app>0)kind.set(x.classid+'_'+x.instanceid,x);
  }
  rows+=d.assets?.length||0;
  for(const a of d.assets||[]){const k=a.classid+'_'+a.instanceid,x=kind.get(k);if(!known.has(k))short=true;if(!x)continue;
   const g=games[x.market_fee_app]??={app:x.market_fee_app,n:0,icon:String(x.icon_url||'')},qty=Number(a.amount)||1;
   g.n+=qty;
   const name=x.market_hash_name;
   if(typeof name==='string'&&name.startsWith(x.market_fee_app+'-')){
    g.names??={};g.names[name]=(g.names[name]||0)+qty;
   }
  }
  if(!d.more_items)break;
  // More is promised: without a new place to go on from, the rest is lost
  const next='&start_assetid='+d.last_assetid;if(!/^\d+$/.test(d.last_assetid)||next===from)return stop();
  from=next;
 }
 if(rows<total)short=true;
 await ask('CardsLeave',{id,games:Object.values(games),...short&&{short}});
}
const box=document.createElement('div');box.id='farq-worth';box.dir=lang==='ar'?'rtl':'ltr';
const css=document.createElement('style');
css.textContent=`#farq-worth,#farq-worth *{box-sizing:border-box}#farq-worth{margin:0 0 16px;padding:18px 20px;border:1px solid #2b3947;border-inline-start:3px solid #5B8BB4;border-radius:4px;background:#0B0E12;color:#c3d0db;font:14px/1.45 "Motiva Sans","Segoe UI",Arial,sans-serif;text-align:start}
#farq-worth .fw-top{display:flex;justify-content:space-between;color:#8cb8da;font-size:15px;font-weight:600}
#farq-worth .fw-big{margin-top:6px;color:#fff;font-size:42px;line-height:1.2;font-weight:700;overflow-wrap:anywhere}
#farq-worth .fw-soft{color:#a3b3c0}
#farq-worth .fw-stats{display:flex;flex-wrap:wrap;gap:12px 32px;margin:16px 0;padding:14px 0;border-block:1px solid #222d38}
#farq-worth .fw-stats small,#farq-worth .fw-pair small{display:block;color:#a3b3c0;font-size:13px}
#farq-worth .fw-stats b{color:#fff;font-size:20px;font-weight:700}
#farq-worth .fw-pair{display:flex;flex-wrap:wrap;gap:14px}
#farq-worth .fw-pair>a{display:flex;flex:1 1 260px;gap:12px;align-items:center;min-width:0;min-height:65px;border-radius:3px;background:#141b22;color:inherit;text-decoration:none;overflow:hidden}
#farq-worth .fw-pair>a:hover{background:#1d2731}
#farq-worth .fw-pair img{flex:none;width:138px;height:65px;object-fit:cover}
#farq-worth .fw-pair span{min-width:0;padding:4px 0;padding-inline-end:10px}
#farq-worth .fw-pair b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;color:#fff;font-size:14px;line-height:1.25;font-weight:600}
#farq-worth table{width:100%;margin-top:16px;border-collapse:collapse;background:#141b22}
#farq-worth th,#farq-worth td{padding:9px 14px;text-align:start;color:#c3d0db;font-weight:400}
#farq-worth thead th{overflow-wrap:anywhere;color:#8cb8da;font-weight:600}#farq-worth td{color:#fff;font-size:16px;font-weight:600}#farq-worth tbody tr{border-top:1px solid #222d38}
#farq-worth .fw-both{margin-top:10px;color:#8cb8da}
#farq-worth .fw-do{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}#farq-worth .fw-do:empty{display:none}
#farq-worth button{padding:8px 15px;border:0;border-radius:3px;background:#1d2731;color:#dbe4ec;font:600 14px/1.4 "Motiva Sans","Segoe UI",Arial,sans-serif;cursor:pointer}
#farq-worth button:hover{background:#2a3845}#farq-worth button.fw-main{background:#5B8BB4;color:#0B0E12}#farq-worth button.fw-main:hover{background:#74a3cb}#farq-worth button:disabled{opacity:.6;cursor:default}
#farq-worth button:focus-visible,#farq-worth a:focus-visible{outline:2px solid #66c0f4;outline-offset:2px}
#farq-worth .fw-note{margin-top:12px;color:#8b9ba9;font-size:12.5px}
#farq-worth dialog{width:min(860px,94vw);max-width:none;padding:18px;border:1px solid #2b3947;border-radius:6px;background:#12171d;color:#dbe4ec}#farq-worth dialog::backdrop{background:#000a}
#farq-worth canvas{display:block;width:min(100%,105vh);height:auto;margin:0 auto;border-radius:3px}
#farq-worth [hidden]{display:none}#farq-worth dialog>.fw-do:first-child{margin:0 0 12px}#farq-worth button[aria-pressed=true]{box-shadow:inset 0 0 0 2px #66c0f4;color:#fff}#farq-worth dialog .fw-note{margin-top:8px}#farq-worth dialog .fw-note:empty{display:none}
#farq-worth .fw-choose{margin-top:12px}#farq-worth label{display:flex;align-items:center;gap:12px;margin-bottom:10px;color:#a3b3c0;font-size:13px}#farq-worth input[type=range]{flex:1;min-width:0;accent-color:#66c0f4}
#farq-worth input[type=search]{width:100%;padding:8px 12px;border:1px solid #3a4a59;border-radius:3px;background:#0b0e12;color:#fff;font:14px/1.4 "Motiva Sans","Segoe UI",Arial,sans-serif}#farq-worth input::placeholder{color:#8b9ba9;opacity:1}#farq-worth input:focus-visible{outline:2px solid #66c0f4;outline-offset:1px}
#farq-worth .fw-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;height:128px;margin-top:10px;padding:3px;overflow-y:auto;align-content:start}#farq-worth .fw-list>.fw-soft{grid-column:1/-1}
#farq-worth .fw-list button{position:relative;height:54px;padding:3px 5px;overflow:hidden;font-size:11px;line-height:1.2;overflow-wrap:anywhere}#farq-worth .fw-list img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#farq-worth .fw-list button[aria-pressed=true]{box-shadow:none;outline:3px solid #66c0f4;outline-offset:0}#farq-worth .fw-list button:focus-visible{outline:3px solid #fff}
#farq-worth .fw-end{position:sticky;bottom:-18px;margin:12px -18px -18px;padding:12px 18px;background:#12171d}`;
const title=tl('قيمة الحساب','Account value','Valor de la cuenta','账户价值');
function head(){box.replaceChildren();const t=el('div','',box,'fw-top');el('span',title,t);el('span','Farq',t).dir='ltr'}
function note(text,button,run){head();el('div',text,box,'fw-soft').setAttribute('role','status');if(button){const b=el('button',button,el('div','',box,'fw-do'),'fw-main');b.type='button';b.onclick=run}}
const percent=p=>tl('نحسب الأسعار… ','Adding up prices… ','Sumando precios… ','正在计算价格… ')+iso(Math.round(p*100)+'%');
const failed=(text,run)=>note(text,tl('حاول مرة ثانية','Try again','Reintentar','重试'),run);

function draw(w,name,mine,viewer){
 head();
 el('div',price(w.full),box,'fw-big');
 el('div',tl(games(w.sold)+' بالسعر الكامل اليوم',games(w.sold)+' at full price today',games(w.sold)+' a precio completo hoy',games(w.sold)+'，按今日原价计算'),box,'fw-soft');
 const stats=el('div','',box,'fw-stats'),stat=(a,b)=>{const d=el('div','',stats);el('small',a,d);el('b',b,d)};
 stat(tl('بتخفيضات اليوم','With today\'s discounts','Con los descuentos de hoy','按今日折扣'),price(w.now));
 if(w.minutes){
  stat(tl('ما انفتحت أبدًا','Never opened','Sin abrir nunca','从未打开')+' · '+games(w.shut),price(w.shutFull));
  stat(tl('وقت اللعب','Time played','Tiempo jugado','游戏时长'),hours(w.minutes));
 }
 const pair=el('div','',box,'fw-pair'),show=(g,a,b)=>{if(!g)return;const d=el('a','',pair);d.href='https://store.steampowered.com/app/'+g.id+'/';if(g.img){const i=el('img','',d);i.alt='';i.src=g.img}const s=el('span','',d);el('small',a,s);el('b',g.name,s).dir='auto';el('small',b,s)};
 show(w.dear,tl('الأغلى','Worth the most','El más caro','最贵'),price(w.dear?.was||0));
 show(w.played,tl('الأكثر لعبًا','Played the most','El más jugado','玩得最久'),hours(w.played?.min||0));
 const table=el('div','',box),buttons=el('div','',box,'fw-do');
 if(viewer&&!mine){
  const text=tl('قارنه بحسابي','Compare with mine','Comparar con la mía','与我的账户比较'),b=el('button',text,buttons,'fw-main');b.type='button';b.setAttribute('aria-expanded','false');
  let own;
  b.onclick=async()=>{
   if(table.childElementCount){table.replaceChildren();b.textContent=text;b.setAttribute('aria-expanded','false');return}
   b.disabled=true;
   try{
    if(!own){const list=await library(viewer);if(!list.length)throw Error();own=await worth(list,p=>{b.textContent=percent(p)})}
    versus(table,own,w,name);b.textContent=tl('إخفاء المقارنة','Hide comparison','Ocultar comparación','隐藏比较');b.setAttribute('aria-expanded','true');
   }catch{el('div',tl('ما قدرنا نحسب حسابك. جرّب بعد دقيقة.','Could not work out your account. Try again in a minute.','No se pudo calcular tu cuenta. Prueba en un minuto.','无法计算你的账户，请稍后再试。'),table,'fw-both');setTimeout(()=>table.replaceChildren(),6000);b.textContent=text}
   b.disabled=false;
  };
 }
 const s=el('button',tl('شاركه كصورة','Share as picture','Compartir como imagen','分享为图片'),buttons);s.type='button';s.onclick=()=>share(w,name);
 const gone=w.n-w.sold-w.free,left=[gone&&tl(games(gone)+' بدون سعر الحين',games(gone)+' without a price now',games(gone)+' sin precio ahora',games(gone)+'目前没有售价'),w.free&&tl(games(w.free)+' مجانية',count(w.free)+' free '+(w.free===1?'game':'games'),games(w.free)+' gratis',games(w.free)+'为免费游戏')].filter(Boolean);
 el('div',tl('أسعار متجر Steam اليوم بعد التحويل، مو المبلغ المدفوع.','Steam store prices today, converted. Not what was paid.','Precios de hoy en Steam, convertidos. No es lo que se pagó.','按 Steam 商店今日价格换算，并非实际支付金额。')+(left.length?' '+tl('ما انحسبت: ','Not counted: ','Sin contar: ','未计入：')+left.join(tl('، ',', ',', ','、')):''),box,'fw-note');
}
function versus(to,a,b,name){
 const t=el('table','',to),h=el('tr','',el('thead','',t)),body=el('tbody','',t);
 el('th','',h);for(const x of [tl('أنت','You','Tú','你'),iso(name)])el('th',x,h).scope='col';
 const row=(x,...v)=>{const r=el('tr','',body);el('th',x,r).scope='row';for(const c of v)el('td',c,r)};
 row(tl('القيمة','Value','Valor','价值'),price(a.full),price(b.full));
 row(tl('الألعاب','Games','Juegos','游戏'),count(a.n),count(b.n));
 if(a.minutes&&b.minutes){row(tl('ما انفتحت','Never opened','Sin abrir','从未打开'),count(a.shut),count(b.shut));row(tl('وقت اللعب','Time played','Tiempo jugado','游戏时长'),hours(a.minutes),hours(b.minutes))}
 const both=[...a.ids].filter(id=>b.ids.has(id)).length;
 el('div',both?tl('عندكم '+games(both)+' مشتركة','You both own '+games(both),'Ambos tenéis '+games(both),'你们共同拥有 '+games(both)):tl('ما عندكم ألعاب مشتركة','You own no games in common','No tenéis juegos en común','你们没有共同的游戏'),to,'fw-both');
}
const loadImage=src=>new Promise((ok,no)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=no;i.src=src});
// Art links for these games, asked once per game
async function arts(gs){
 const need=gs.filter(g=>!g.art);if(!need.length)return;
 const got=new Map((await items(need.map(g=>g.id),true)).map(x=>[x.appid,x.assets||{}]));
 for(const g of need){
  const a=got.get(g.id)||{},url=(...k)=>{const f=k.map(k=>a[k]).find(Boolean);return a.asset_url_format&&f?'https://shared.fastly.steamstatic.com/store_item_assets/'+a.asset_url_format.replace('${FILENAME}',()=>f):''};
  g.art={hero:url('library_hero_2x','library_hero','main_capsule','header'),cover:url('library_capsule_2x','library_capsule'),thumb:url('header')};
 }
}
// Where to cut the wide art: the cut with the most detail on the right, away from the text
function focus(img){
 const w=Math.round(img.naturalWidth/img.naturalHeight*60),win=Math.round(1200/630*60);if(w<=win)return .5;
 const c=document.createElement('canvas');c.width=w;c.height=60;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,60);
 const d=g.getImageData(0,0,w,60).data,col=new Float64Array(w);
 for(let y=0;y<60;y++)for(let x=1;x<w;x++){const i=(y*w+x)*4;col[x]+=Math.abs(d[i]-d[i-4])+Math.abs(d[i+1]-d[i-3])+Math.abs(d[i+2]-d[i-2])}
 let best=-1,at=0;
 for(let s=0;s<=w-win;s++){let n=0;for(let j=0;j<win;j++)n+=col[s+j]*Math.max(0,j/win-.4);if(n>best){best=n;at=s}}
 return at/(w-win);
}
function picture(c,w,name,s){
 const g=c.getContext('2d'),W=1200,H=630,M=60,ar=lang==='ar',grid=s.look==='grid',rtl=ar&&grid,at=rtl?W-M:M,x=n=>rtl?W-n:n; // Game art keeps its people on the right, so the text over it is on the left in every language
 const fill=(i,l,t,w,h,pos)=>{const k=Math.max(w/i.naturalWidth,h/i.naturalHeight),iw=w/k,ih=h/k;g.drawImage(i,(i.naturalWidth-iw)*pos,(i.naturalHeight-ih)/2,iw,ih,l,t,w,h)};
 const text=(t,left,y,size,color,weight=600,max=W-2*M)=>{g.direction=ar?'rtl':'ltr';g.textAlign=rtl?'right':'left';g.fillStyle=color;for(let s=size;;s-=2){g.font=weight+' '+s+'px "Motiva Sans","Segoe UI",Arial,sans-serif';if(s<=18||g.measureText(t).width<=max)break}g.fillText(t,left,y,max)};
 const logo=(left,y)=>{g.save();g.translate(left,y);g.scale(.72,.72);g.fillStyle='#fff';g.fill(new Path2D('M0 0H30L38 8H9V42H0V0Z'));g.fillStyle='#5B8BB4';g.fill(new Path2D('M13 18H34V26H20L13 18Z'));g.restore();g.direction='ltr';g.textAlign='left';g.fillStyle='#fff';g.font='700 28px "Motiva Sans","Segoe UI",Arial,sans-serif';g.fillText('Farq',left+37,y+25)};
 g.imageSmoothingQuality='high';g.fillStyle='#0B0E12';g.fillRect(0,0,W,H);
 const room=grid?560:690,who=tl('حساب '+iso(name)+' في Steam',iso(name)+"'s Steam account",'Cuenta de Steam de '+iso(name),iso(name)+' 的 Steam 账户'),sold=tl(games(w.sold)+' بالسعر الكامل اليوم',games(w.sold)+' at full price today',games(w.sold)+' a precio completo hoy',games(w.sold)+'，按今日原价计算');
 if(grid){
  const n=s.covers.length,cols=n>=6?3:n>=4?2:n,rows=n>=4?2:1,cw=(536-4*(cols-1))/cols,ch=(H-4*(rows-1))/rows;
  s.covers.slice(0,cols*rows).forEach((i,k)=>{const l=664+k%cols*(cw+4);fill(i,rtl?W-l-cw:l,Math.floor(k/cols)*(ch+4),cw,ch,.5)});
  text(who,at,84,30,'#fff',600,room);text(price(w.full),at,268,136,'#fff',700,room);text(sold,at,326,28,'#a9b9c8',400,room);
  if(w.minutes)[[hours(w.minutes),tl('وقت اللعب','Time played','Tiempo jugado','游戏时长')],[count(w.shut),tl('ما انفتحت أبدًا','Never opened','Sin abrir nunca','从未打开')]].forEach(([a,b],i)=>{text(a,x(M+i*260),442,42,'#fff',700,240);text(b,x(M+i*260),480,24,'#a9b9c8',400,240)});
  logo(rtl?W-M-98:M,546);return;
 }
 if(s.hero){
  fill(s.hero,0,0,W,H,s.at);
  const d=g.createLinearGradient(0,0,W,0);d.addColorStop(0,'#0B0E12');d.addColorStop(.34,'#0B0E12E8');d.addColorStop(.74,'#0B0E1200');g.fillStyle=d;g.fillRect(0,0,W,H);
 }
 text(who,at,90,30,'#fff',600,room);text(price(w.full),at,312,150,'#fff',700,room);text(sold,at,384,32,'#c9d6e2',400,room);
 if(w.minutes){
  const parts=tl([0,hours(w.minutes),' لعب، ',games(w.shut),' ما انفتحت'],[0,hours(w.minutes),' played, ',games(w.shut),' never opened'],[0,hours(w.minutes),' jugadas, ',games(w.shut),' sin abrir'],['已玩 ',hours(w.minutes),'，',games(w.shut),'从未打开']);
  let p=at;(ar?parts.map((t,i)=>[t,i]).reverse():parts.map((t,i)=>[t,i])).forEach(([t,i])=>{if(!t)return;text(t,p,546,27,i%2?'#fff':'#c9d6e2',i%2?700:400);p+=g.measureText(t).width});
 }
 g.save();g.shadowColor='#000';g.shadowBlur=10;logo(W-M-98,546);g.restore();
}
function share(w,name){
 const d=el('dialog','',box),tabs=el('div','',d,'fw-do'),c=el('canvas','',d),s={look:'hero',covers:[],hero:null,at:.5};
 d.setAttribute('aria-label',title);c.width=1200;c.height=630;c.setAttribute('role','img');c.setAttribute('aria-label',title+' '+price(w.full));
 const say=el('div','',d,'fw-note');say.setAttribute('role','status');
 const paint=()=>picture(c,w,name,s),none=tl('ما قدرنا نحمّل الصورة. جرّب لعبة ثانية.','Could not load the art. Try another game.','No se pudo cargar la imagen. Prueba otro juego.','无法加载图片，请换一款游戏。');
 // Background: any game in the list
 const choose=el('div','',d,'fw-choose'),move=el('label',tl('حرّك الخلفية','Move the background','Mover el fondo','移动背景'),choose),slide=el('input','',move),find=el('input','',choose),list=el('div','',choose,'fw-list');
 slide.type='range';slide.max=1;slide.step=.01;slide.dir='ltr';slide.oninput=()=>{s.at=Number(slide.value);paint()};move.hidden=true;
 find.type='search';find.placeholder=tl('اختر أي لعبة خلفية','Pick any game as the background','Elige cualquier juego de fondo','选择任意游戏作为背景');find.setAttribute('aria-label',find.placeholder);
 let game,ready,found=w.list,shown=0,wait;
 const mark=()=>{for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.game===game))};
 const pick=g=>{
  game=g;mark();say.textContent='';
  return ready=(async()=>{
   let img=null;try{await arts([g]);img=await loadImage(g.art.hero)}catch{}
   if(game!==g)return;
   if(!img){say.textContent=none;return}
   s.hero=img;s.at=focus(img);slide.value=s.at;move.hidden=img.naturalWidth/img.naturalHeight<1.95;paint();
  })();
 };
 const more=()=>{
  const part=found.slice(shown,shown+24);shown+=part.length;
  const tiles=part.map(g=>{const b=el('button',g.name,list);b.type='button';b.game=g;b.title=g.name;b.setAttribute('aria-label',g.name);b.onclick=()=>pick(g);return b});
  mark();
  arts(part).then(()=>{for(const b of tiles)if(b.game.art.thumb){const i=new Image();i.alt='';i.crossOrigin='anonymous';i.onload=()=>b.replaceChildren(i);i.src=b.game.art.thumb}}).catch(()=>{});
 };
 list.onscroll=()=>{if(shown<found.length&&list.scrollTop+list.clientHeight>list.scrollHeight-80)more()};
 find.oninput=()=>{clearTimeout(wait);wait=setTimeout(()=>{const q=find.value.trim().toLowerCase();found=w.list.filter(g=>g.name.toLowerCase().includes(q));shown=0;list.replaceChildren();if(found.length)more();else el('div',tl('ما فيه لعبة بهذا الاسم','No game by that name','Ningún juego con ese nombre','没有这个名称的游戏'),list,'fw-soft')},200)};
 const looks=[['hero',tl('خلفية لعبة','Game background','Fondo de un juego','游戏背景')],['grid',tl('أغلفة الألعاب','Game covers','Portadas','游戏封面')]].map(([k,t])=>{const b=el('button',t,tabs);b.type='button';b.onclick=()=>{s.look=k;choose.hidden=k==='grid';for(const o of looks)o.setAttribute('aria-pressed',String(o===b));say.textContent='';paint()};b.setAttribute('aria-pressed',String(k==='hero'));return b});
 const bar=el('div','',d,'fw-do fw-end'),blob=async()=>{await ready;return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(),'image/png'))};
 const copy=el('button',tl('نسخ الصورة','Copy picture','Copiar imagen','复制图片'),bar,'fw-main'),save=el('button',tl('حفظ','Save','Guardar','保存'),bar),x=el('button',tl('إغلاق','Close','Cerrar','关闭'),bar);
 for(const b of [copy,save,x])b.type='button';
 copy.onclick=async()=>{const was=copy.textContent;try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob()})]);copy.textContent=tl('تم النسخ','Copied','Copiado','已复制')}catch{copy.textContent=tl('تعذّر النسخ','Could not copy','No se pudo copiar','复制失败')}setTimeout(()=>{copy.textContent=was},2000)};
 save.onclick=async()=>{const a=document.createElement('a');a.download='farq-account-value.png';a.href=URL.createObjectURL(await blob());a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
 x.onclick=()=>d.close();d.onclose=()=>{clearTimeout(wait);d.remove()};
 d.onpointerdown=e=>{const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close()};
 paint();d.showModal();more();
 // What Farq picks by itself skips private and adult games. The user may still pick one
 const auto=w.list.filter(g=>!g.hide).slice(0,24);
 ready=(async()=>{
  try{await arts(auto)}catch{say.textContent=none;return}
  const first=auto.find(g=>g.art.hero);
  const covers=Promise.all(auto.filter(g=>g.art.cover).slice(0,9).map(g=>loadImage(g.art.cover).catch(()=>null))).then(a=>{s.covers=a.filter(Boolean).slice(0,6);paint()});
  await Promise.all([covers,first&&!game&&pick(first)]);
 })();
}

async function start(id,name,viewer){
 let list;
 const mount=()=>{if(!box.isConnected){document.head.append(css);document.querySelector('.profile_leftcol').prepend(box)}};
 // Somebody else's page may be closed to this viewer. Your own opens, so a failure there is said
 try{list=await library(id)}catch{
  if(id===viewer){mount();failed(tl('ما قدرنا نقرأ ألعابك من Steam. يمكن Steam غيّر الصفحة.','Could not read your games from Steam. Steam may have changed the page.','No se pudieron leer tus juegos. Puede que Steam haya cambiado la página.','无法从 Steam 读取你的游戏，Steam 可能已更改页面。'),()=>{note(percent(0));start(id,name,viewer).catch(()=>{})})}
  return;
 }
 // A private list, or nothing in it
 if(!list.length){box.remove();return}
 const run=async()=>{
  note(percent(0));
  const line=box.querySelector('.fw-soft');
  try{
   const w=await worth(list,p=>{line.textContent=percent(p)});
   if(!w.sold){box.remove();return}
   const pics=new Map((await items([...new Set([w.dear,w.played].filter(Boolean).map(g=>g.id))],true).catch(()=>[])).map(x=>[x.appid,x]));
   for(const g of [w.dear,w.played]){const x=g&&pics.get(g.id),a=x?.assets;if(a?.asset_url_format&&a.header)g.img='https://shared.fastly.steamstatic.com/store_item_assets/'+a.asset_url_format.replace('${FILENAME}',()=>a.header);if(x?.name)g.name=x.name}
   draw(w,name,viewer===id,viewer);
  }catch{failed(tl('ما قدرنا نجيب كل الأسعار.','Could not get all the prices.','No se pudieron obtener todos los precios.','无法获取全部价格。'),run)}
 };
 mount();
 // A very big library takes many requests, so it waits for a click
 if(list.length>SMALL)note(games(list.length),tl('احسب القيمة','Work out the value','Calcular el valor','计算价值'),run);else await run();
}
// A short queue shared by the inventory and price worksheet. Never send a listing request.
async function marketQuotes(rows,code,currency,net,show,active){
 const controller=new AbortController();
 window.addEventListener('pagehide',()=>controller.abort(),{once:true});
 const key=r=>(r.app||'753')+'/'+(r.hash||r.name);
 const pending=[],save=[];
 const flush=async()=>{
  if(!save.length)return;
  await ask('ProfileLook',{quoteCode:code,quotes:save.splice(0,100)}).catch(()=>{});
 };
 for(let i=0;i<rows.length;i+=100){
  const group=rows.slice(i,i+100);
  const data=await ask('ProfileLook',{quoteCode:code,keys:group.map(key)}).catch(()=>null);
  for(const row of group){
   const q=data?.quotes?.[key(row)];
   if(q?.ask>0)show(row,q);
   else pending.push(row);
  }
 }
 let cursor=0,stop=false;
 async function worker(){
  while(cursor<pending.length&&!stop&&!controller.signal.aborted){
   if(!active())return;
   const r=pending[cursor++];
   let q={};
   try{
    const url='/market/listings/'+(r.app||'753')+'/'+encodeURIComponent(r.hash||r.name);
    const res=await fetch(url,{redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8500)])});
    if(res.status===429||res.status===403)stop=true;
    if(!res.ok)throw Error();
    const match=(await res.text()).match(/\{\\"amtMaxBuyOrder\\":[^{}]{1,250000}?\}/);
    if(!match)throw Error();
    const b=JSON.parse(JSON.parse('"'+match[0]+'"'));
    if(b.eCurrency!==currency)throw Error();
    const bid=b.amtMaxBuyOrder,askPrice=b.amtMinSellOrder;
    q={key:key(r),card:r.card===true&&!r.foil,bid,ask:askPrice,net:askPrice>0?net(askPrice):0,depth:b.rgCompactBuyOrders?.[0]===bid?b.rgCompactBuyOrders[1]:0};
    if(q.net>0)save.push(q);
   }catch{}
   show(r,q);
   if(save.length>=10)await flush();
  }
 }
 await Promise.all(Array.from({length:Math.min(4,pending.length)},worker));
 if(stop)for(const r of pending.slice(cursor))show(r,{});
 await flush();
}

// A price worksheet for Farq links only. Steam owns the final review and all listings.
async function saleSheet(){
 if(location.pathname.replace(/\/$/,'')!=='/market/multisell'||location.hash!=='#farq-cards')return;
 const params=new URLSearchParams(location.search);
 if(params.get('appid')!=='753'||params.get('contextid')!=='6')return;
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 for(let i=0;i<80&&(!document.querySelector('#sell_'+window.g_rgItemNameIds?.[0]+'_qty_owned')?.textContent.trim()||!document.querySelector('.market_multi_table')?.getClientRects().length);i++)await sleep(250);
 const wallet=window.g_rgWalletInfo,ids=window.g_rgItemNameIds,names=window.g_rgMarketHashNames;
 if(!wallet||!ids?.length||ids.length>100||!names||typeof window.GetItemPriceFromTotal!=='function'||typeof window.GetTotalWithFees!=='function')return;
 const currency=Number(wallet.wallet_currency),code=GetCurrencyCode(currency);
 const fmt=n=>Number.isSafeInteger(n)&&n>0?iso(v_currencyformat(n,code)):'—';
 const fee=Number(wallet.wallet_publisher_fee_percent_default??.1),steamFee=Number(wallet.wallet_fee_percent??.05);
 function customPrice(input){
  const raw=input.value.trim();
  if(!raw||raw.length>32)return 0;
  const p=GetPriceValueAsInt(raw);
  if(!Number.isSafeInteger(p)||p<=0)return 0;
  if(raw===v_currencyformat(p,code).trim())return p;
  if(!/^\d+(?:[.,]\d{1,2})?$/.test(raw))return 0;
  return Math.round(Number(raw.replace(',','.'))*100)===p?p:0;
 }
 const received=p=>GetItemPriceFromTotal(p,wallet);
 const total=n=>GetTotalWithFees(n,fee,steamFee,wallet);
 const field=(id,key)=>document.getElementById('sell_'+id+'_'+key);
 const requested=new Set(params.getAll('items[]'));
 const rows=[],quantities=new Map();
 for(let i=0;i<ids.length;i++){
  const id=ids[i],name=names[i],qty=field(id,'qty'),paid=field(id,'price_paid'),recv=field(id,'price_recv');
  if(!qty||!paid||!recv||!requested.has(name)||!/^\d+-.+/.test(name))return;
  quantities.set(qty,qty.value);
  if(!Number(qty.value))continue;
  const tr=paid.closest('tr');
  if(!tr||!Number.isSafeInteger(+qty.value)||+qty.value<1||+qty.value>Number(field(id,'qty_owned')?.textContent))return;
  const desc=window.g_rgAssets?.[753]?.[6]?.[tr.dataset.assetid]?.description;
  if(desc?.market_hash_name&&desc.market_hash_name!==name)return;
  const tags=desc?.tags||[];
  const card=tags.some(t=>t.internal_name==='item_class_2')&&!tags.some(t=>t.internal_name==='cardborder_1');
  rows.push({name,card,qty,paid,recv,tr,n:+qty.value,custom:paid.value,desc});
 }
 if(!rows.length)return;
 const table=rows[0].tr.closest('table');
 if(!table||document.getElementById('farq-sale'))return;
 const root=el('section','');root.id='farq-sale';root.dir=lang==='ar'?'rtl':'ltr';
 const css=el('style','',root);
 css.textContent=`
 #farq-sale{background:#0b0e12;color:#eaf0f5;font:14px/1.45 "Segoe UI",Arial,sans-serif;text-align:start;margin:0 0 24px;padding:20px;border-radius:5px;font-variant-numeric:tabular-nums}
 #farq-sale *{box-sizing:border-box}#farq-sale .brand{color:#8cc8f0;font-weight:700}#farq-sale h2{font:700 25px/1.4 "Segoe UI",Arial;color:white;margin:4px 0 14px;text-transform:none;letter-spacing:0}
 #farq-sale nav,#farq-sale footer,#farq-sale .summary,#farq-sale .card{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 #farq-sale nav{background:#18212b;border-radius:6px;padding:4px;gap:4px}
 #farq-sale button{font:600 14px "Segoe UI",Arial;color:#dce7ef;background:transparent;border:0;border-radius:4px;cursor:pointer;padding:11px;flex:1}
 #farq-sale button:hover{background:#283946}#farq-sale button[aria-pressed=true],#farq-sale .review{background:#5b8bb4;color:#060b10}
 #farq-sale button:disabled{opacity:.5;cursor:default}#farq-sale .hint,#farq-sale small{display:block;color:#b2c1cf;font-size:13px;margin:8px 0}
 #farq-sale .grid{display:grid;grid-template-columns:minmax(140px,1fr) 9% 16% 16% 20%;align-items:center;text-align:end;padding:10px 0;border-bottom:1px solid #26313b}
 #farq-sale .grid>:first-child{text-align:start;overflow-wrap:anywhere}#farq-sale .card{flex-wrap:nowrap}#farq-sale img{width:44px;height:54px;object-fit:contain}
 #farq-sale .head{color:#aebdca;font-size:12px}#farq-sale .amount{color:#8cc8f0;font-weight:700}#farq-sale input{width:calc(100% - 12px);max-width:135px;padding:7px;background:#18212b;color:white;border:1px solid #5b8bb4;text-align:end;border-radius:4px}
 #farq-sale .summary,#farq-sale footer{justify-content:space-between;margin-top:16px}#farq-sale .summary{border-inline-start:3px solid #5b8bb4;padding-inline:14px}
 #farq-sale strong{font-size:26px;color:white}#farq-sale .review{flex:none}#farq-sale .list{max-height:420px;overflow:auto;scrollbar-gutter:stable}
 #farq-sale .warning{color:#f3c58d}#farq-sale input[aria-invalid=true]{border-color:#f3c58d}
 @media(max-width:650px){#farq-sale{padding:10px}#farq-sale .grid{grid-template-columns:1fr 14% 33%}#farq-sale .grid>:nth-child(3),#farq-sale .grid>:nth-child(4){display:none}#farq-sale img{width:30px}#farq-sale button{font-size:12px;padding:9px 5px}}
 `;
 el('div','Farq   /   Steam Community Market',root,'brand');
 el('h2',tl('بيع البطاقات','Sell trading cards','Vender cromos','出售集换式卡牌'),root);
 const nav=el('nav','',root),hint=el('div','',root,'hint');
 const list=el('div','',root,'list'),head=el('div','',list,'grid head');
 for(const label of [tl('البطاقة','Card','Cromo','卡牌'),tl('العدد','Qty','Cant.','数量'),tl('أعلى طلب','Top bid','Mejor oferta','最高求购'),tl('أقل عرض','Lowest ask','Precio mínimo','最低售价'),tl('يدفع المشتري للبطاقة','Buyer pays per card','Precio por cromo','买家单价')])el('span',label,head);
 for(const row of rows){
  const line=el('div','',list,'grid'),card=el('div','',line,'card'),src=row.tr.querySelector('img')?.src;
  if(src?.startsWith('https://')){const img=el('img','',card);img.alt='';img.src=src}
  const title=row.desc?.name||row.name.replace(/^\d+-/,'');
  const label=el('div',title,card);if(row.desc?.type)el('small',row.desc.type,label);
  el('span',String(row.n),line);row.bidEl=el('span','…',line);row.askEl=el('span','…',line);
  const cell=el('div','',line,'amount');row.value=el('span','',cell);
  const input=row.input=el('input','',cell);input.dir='ltr';input.value=row.custom;input.inputMode='decimal';input.setAttribute('aria-label',title+' '+code);input.oninput=()=>{row.changed=true;draw()};
 }
 const summary=el('div','',root,'summary'),left=el('div','',summary);
 el('small',tl('الصافي المتوقع','Estimated payout','Neto estimado','预计收入')+' · '+rows.reduce((n,r)=>n+r.n,0)+' '+tl('بطاقة','cards','cromos','张卡牌'),left);
 const net=el('strong','',left),right=el('div','',summary),gross=el('div','',right),fees=el('div','',right);
 const status=el('div','',root,'warning');status.setAttribute('role','status');
 const mix=el('button',tl('استخدم سعر السوق للبطاقات المحددة فقط','Use market price for highlighted cards only','Usar precio de mercado solo para los cromos marcados','仅对标记卡牌使用市场价'),root,'review');
 mix.type='button';
 mix.onclick=()=>{
  for(const r of rows)r.input.value=v_currencyformat(r.valid?r.bid:r.ask,code);
  mode=2;draw();
 };
 const footer=el('footer','',root);
 el('small',tl('راجع الأسعار وأكّد البيع بنفسك في Steam.','Review prices and confirm on Steam.','Revisa los precios y confirma en Steam.','在 Steam 上核对价格并确认。'),footer);
 const review=el('button',tl('مراجعة في Steam','Review on Steam','Revisar en Steam','在 Steam 上查看'),footer,'review');review.type='button';
 let mode=0,pending=rows.length;
 const tabs=[tl('بيع سريع','Quick sell','Venta rápida','快速出售'),tl('سعر السوق','Market price','Precio de mercado','市场价'),tl('سعر مخصص','Custom','Personalizado','自定义')].map((t,i)=>{
  const btn=el('button',t,nav);btn.type='button';btn.onclick=()=>{
   if(i===2&&mode!==2)for(const r of rows){
    if(!r.changed){
     const seed=r.valid?r.price:validPrice(r.ask)?r.ask:0;
     if(seed)r.input.value=v_currencyformat(seed,code);
    }
   }
   mode=i;draw();
  };return btn;
 });
 function validPrice(p){
  if(!Number.isSafeInteger(p)||p<=0)return false;
  const n=received(p);
  return Number.isSafeInteger(n)&&n>0&&total(n)===p&&GetPriceValueAsInt(v_currencyformat(p,code))===p;
 }
 function draw(){
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
  hint.textContent=[
   tl('أعلى طلب شراء متاح. الطلبات تتغير وقد لا تكفي لكل النسخ.','Match the highest buy order. Demand may change or cover only some copies.','Iguala la mejor oferta de compra. Puede que no cubra todas las copias.','匹配最高求购价。订单可能变化或数量不足。'),
   tl('أقل سعر معروض للبيع. قد تنتظر مشتري.','Match the lowest listing. You may have to wait for a buyer.','Iguala el precio mínimo. Puede tardar en venderse.','匹配最低售价，可能需要等待买家。'),
   tl('سعر البطاقة الواحدة بعملة','Enter the buyer’s price per card in','Precio por cromo en','输入买家单价')+' '+code
  ][mode];
  let sum=0,payout=0,ok=true,thin=false;
  for(const r of rows){
   const p=mode===0?r.bid:mode===1?r.ask:customPrice(r.input);
   const n=Number.isSafeInteger(p)&&p>0?received(p):0;
   const valid=r.valid=validPrice(p);
   r.value.classList.toggle('warning',!valid);
   r.input.hidden=mode!==2;r.value.hidden=mode===2;r.value.textContent=(valid?'':'⚠ ')+fmt(p);
   r.input.setAttribute('aria-invalid',String(!valid));
   if(!valid)ok=false;
   if(mode===0&&r.depth<r.n)thin=true;
   r.price=p;r.net=n;sum+=p*r.n;payout+=n*r.n;
  }
  mix.hidden=mode!==0||!!pending||ok||!rows.every(r=>r.valid||validPrice(r.ask));
  review.disabled=!ok;
  net.textContent=ok?fmt(payout):'—';
  gross.textContent=tl('الإجمالي','Buyer total','Total','买家总计')+'  '+(ok?fmt(sum):'—');
  fees.textContent=tl('رسوم Steam واللعبة','Steam & game fees','Comisiones','手续费')+'  '+(ok?fmt(sum-payout):'—');
  status.textContent=mode!==2&&pending?tl('جارٍ تحميل الأسعار','Loading prices','Cargando precios','正在加载')+' · '+(rows.length-pending)+' / '+rows.length:
   !ok?mode===2?tl('تحقق من الأسعار المحددة.','Check the highlighted prices.','Revisa los precios marcados.','请检查标出的价格。'):tl('بعض الأسعار غير متاحة. اختر سعر مخصص أو راجع نموذج Steam.','Some prices are unavailable. Use Custom or the Steam form below.','Faltan precios. Usa Personalizado o el formulario de Steam.','部分价格不可用。请自定义或使用下方的 Steam 表单。'):
   thin?tl('أعلى طلب ما يغطي كل النسخ.','Not enough buyers for every copy at the top bid.','La mejor oferta no cubre todas las copias.','最高求购价无法覆盖全部数量。'):'';
 }
 review.onclick=()=>{
  draw();if(review.disabled)return;
  const before=rows.map(r=>[r.paid.value,r.recv.value]);
  try{
   if(rows.some(r=>!r.paid.isConnected||r.paid.disabled||r.recv.disabled||Number(r.qty.value)!==r.n)||[...quantities].some(([q,v])=>q.value!==v))throw Error();
   for(const r of rows){
    r.paid.value=v_currencyformat(r.price,code);
    r.paid.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true}));
    if(GetPriceValueAsInt(r.recv.value)!==r.net||GetPriceValueAsInt(r.paid.value)!==r.price)throw Error();
   }
   table.scrollIntoView({block:'start'});
  }catch{
   rows.forEach((r,i)=>{[r.paid.value,r.recv.value]=before[i]});
   window.UpdateOrderTotal?.();
   status.textContent=tl('راجع الكميات والأسعار في Steam.','Check quantities and prices in the Steam form.','Revisa cantidades y precios en Steam.','请在 Steam 表单中核对数量和价格。');
  }
 };
 draw();table.before(root);
 await marketQuotes(rows,code,currency,received,(r,q)=>{
  r.bid=q.bid;r.ask=q.ask;r.depth=q.depth||0;
  r.bidEl.textContent=fmt(r.bid);r.askEl.textContent=fmt(r.ask);
  pending--;draw();
 },()=>root.isConnected);
}

// Farq inventory is opened explicitly. Inventory, selection and quotes live only in this page.
async function inventoryPanel(viewer){
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const mine=()=>/^7656\d{13}$/.test(viewer)&&String(window.g_ActiveUser?.GetSteamId?.()||window.UserYou?.strSteamId)===viewer&&String(window.g_steamID)===viewer;
 for(let i=0;i<40&&!mine();i++)await wait(250);
 const anchor=document.querySelector('#games_list_tabs,.games_list_tabs_ctn,#inventory_pagecontrols')||document.querySelector('#inventories')?.parentElement;
 if(!mine()||!anchor||document.querySelector('#farq-inventory'))return;
 const root=el('section','');root.id='farq-inventory';root.dir=lang==='ar'?'rtl':'ltr';
 const t=(ar,en,es,zh)=>tl(ar,en,es,zh);
 const button=(parent,label,click,cls='')=>{const b=el('button',label,parent,cls);b.type='button';b.onclick=click;return b};
 const title=t('قيمة مخزونك','Inventory value','Valor del inventario','库存价值');
 const launch=button(root,'Farq   /   '+title,()=>{panel.hidden=!panel.hidden;launch.setAttribute('aria-expanded',String(!panel.hidden));if(!started)load()});
 launch.setAttribute('aria-expanded','false');
 const panel=el('div','',root,'iv-panel');panel.hidden=true;
 el('style',`
 #farq-inventory{clear:both;margin:14px 0;text-align:start;color:#e5edf6;font:14px/1.45 "Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}
 #farq-inventory *{box-sizing:border-box}#farq-inventory [hidden]{display:none!important}
 #farq-inventory .iv-panel{background:#0b0e12;border-radius:6px;padding:20px;margin-top:6px}
 #farq-inventory button,#farq-inventory select,#farq-inventory a{display:inline-block;background:#19232d;border:1px solid #324354;border-radius:5px;padding:8px 12px;font:600 13px "Segoe UI",Arial;color:#deebf6;cursor:pointer;text-decoration:none}
 #farq-inventory button:hover,#farq-inventory a:hover{border-color:#8dc0e9}#farq-inventory button:disabled{opacity:.45;cursor:default}
 #farq-inventory button.on,#farq-inventory .primary{background:#83b6df;color:#07121c}
 #farq-inventory .bar,#farq-inventory nav,#farq-inventory .group,#farq-inventory .metrics{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
 #farq-inventory .bar,#farq-inventory .metrics{justify-content:space-between;margin:12px 0}
 #farq-inventory .metrics strong{display:block;font-size:25px;color:white}#farq-inventory .metrics>div:nth-child(2) strong{color:#8dc0e9}
 #farq-inventory small{display:block;color:#aec0d1;font-size:12px}#farq-inventory nav{border-bottom:1px solid #28323c}
 #farq-inventory nav button,#farq-inventory .row button,#farq-inventory .row a{background:none;border:0;color:#9ecdf4;padding:8px 3px}
 #farq-inventory nav button.on{background:none;border-bottom:2px solid #83b6df;color:#9ecdf4}
 #farq-inventory .gap{background:#152331;border-inline-start:3px solid #5b8bb4;padding:14px}
 #farq-inventory .list{max-height:475px;overflow:auto}
 #farq-inventory .row{display:grid;grid-template-columns:30px minmax(140px,1fr) 9% 15% 15% 14%;padding:8px 6px;align-items:center;text-align:end;border-bottom:1px solid #202a33;min-width:520px}
 #farq-inventory .row>:nth-child(2){text-align:start;flex-wrap:nowrap;overflow-wrap:anywhere}#farq-inventory .selected{background:#12202c}
 #farq-inventory img{width:40px;height:48px;object-fit:contain}#farq-inventory input{accent-color:#89b9de;width:16px;height:16px;cursor:pointer}
 #farq-inventory .head{position:sticky;top:0;background:#0b0e12;color:#aec0d1;font-size:12px}
 #farq-inventory .notice{color:#f3ca93;margin-block:8px}#farq-inventory .bar b{font-size:16px}
 @media(max-width:640px){#farq-inventory .iv-panel{padding:10px}#farq-inventory .row{min-width:0;grid-template-columns:22px 1fr 10% 22% 18%;font-size:12px}#farq-inventory .row>:nth-child(4),#farq-inventory img{display:none}#farq-inventory .row button{font-size:11px}#farq-inventory .metrics strong{font-size:19px}}
 `,root);
 anchor.before(root);
 const wallet=window.g_rgWalletInfo,currency=Number(wallet?.wallet_currency||steamIds.indexOf(look.cur)+1),code=steamIds[currency-1];
 if(!code||!codes.includes(code)){root.remove();return}
 let unit=code,scale=1,started=false,busy=false,items=[],tab='',dupes=false,partial=false,short=0;
 const fmt=n=>n==null?'—':iso(withUnit(grouped(n/100*scale,digits(unit)),unit));
 const tr=t;
 const progress=el('small','',panel);
 const metrics=el('div','',panel,'metrics');
 const gapBox=el('div','',panel,'bar gap');gapBox.hidden=true;
 const tabs=el('nav','',panel),toolbar=el('div','',panel,'bar');
 const dup=button(toolbar,tr('المكررات فقط','Duplicates only','Solo duplicados','仅重复物品'),()=>{dupes=!dupes;clear();render()});
 el('small',tr('اللامعة والغالية محمية','Foils & high-value items protected','Reflectantes y caros protegidos','保护闪卡和高价物品'),toolbar);
 const notice=el('div','',panel,'notice'),list=el('div','',panel,'list'),foot=el('div','',panel,'bar'),links=el('div','',panel,'group');
 const clear=()=>{for(const r of items)r.chosen=0;links.replaceChildren();notice.textContent=''};
 const available=r=>Math.max(0,r.n-(dupes?1:0));
 const visible=()=>items.filter(r=>(!tab||tab===r.app)&&available(r)>0);
 const eligible=r=>!r.locked&&r.ask>0&&r.multi;
 const market=r=>'https://steamcommunity.com/market/listings/'+r.app+'/'+encodeURIComponent(r.hash);
 const safe=()=>mine();
 function review(selected){
  if(!safe())return;
  links.replaceChildren();
  const groups=new Map();
  for(const [r,q] of selected){
   if(!eligible(r)||!q||q>available(r))return;
   const key=r.app+'/'+r.ctx;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push([r,q]);
  }
  const batches=[];
  for(const group of groups.values()){
   const [first]=group[0],base='https://steamcommunity.com/market/multisell?appid='+first.app+'&contextid='+first.ctx;
   let url=base,n=0;
   for(const [r,q] of group){
    const pair='&items%5B%5D='+encodeURIComponent(r.hash)+'&qty%5B%5D='+q;
    if(n===100||url.length+pair.length>6900){batches.push(url);url=base;n=0}
    url+=pair;n++;
   }
   if(n)batches.push(url);
  }
  batches.forEach((url,i)=>{
   const a=el('a',tr('مراجعة في Steam','Review on Steam','Revisar en Steam','在 Steam 上查看')+(batches.length>1?' '+(i+1)+'/'+batches.length:''),links,'primary');
   a.href=url+(url.includes('?appid=753&contextid=6&')?'#farq-cards':'');
   a.onclick=e=>{if(!safe())e.preventDefault()};
  });
  if(batches.length===1)links.firstChild.click();
  else links.scrollIntoView({block:'nearest'});
 }
 function findGap(){
  clear();tab='';dupes=true;
  let left=short;
  const pool=items.filter(r=>eligible(r)&&r.card&&r.fast>0&&r.n>1&&r.depth>0);
  while(left>0){
   const choices=pool.filter(r=>r.chosen<Math.min(r.n-1,r.depth));
   if(!choices.length)break;
   const fit=choices.filter(r=>r.fast>=left).sort((a,b)=>a.fast-b.fast)[0]||choices.sort((a,b)=>b.fast-a.fast)[0];
   fit.chosen++;left-=fit.fast;
  }
  notice.textContent=left>0?tr('المكررات ما تكفي. باقي ','Duplicates fall short by ','Faltan ','还差 ')+fmt(left):tr('صافي البيع السريع المتوقع ','Estimated quick sell payout ','Neto estimado ','预计收入 ')+fmt(short-left);
  render();
 }
 function render(){
  const view=visible(),selectable=view.filter(eligible);
  const sum=(a,k)=>a.reduce((n,r)=>n+(r[k]||0)*available(r),0);
  dup.classList.toggle('on',dupes);dup.setAttribute('aria-pressed',String(dupes));
  metrics.replaceChildren();
  for(const [label,k] of [[tr('قيمة السوق','Market value','Valor de mercado','市场价值'),'ask'],[tr('الصافي · السوق','After fees · Market','Neto · Mercado','市场净额'),'net'],[tr('الصافي · السريع','After fees · Quick sell','Neto · Rápido','快速出售净额'),'fast'],[tr('عناصر قابلة للبيع','Marketable items','Artículos','可出售物品'),'']]){
   const box=el('div','',metrics);el('small',label,box);
   const valued=view.filter(r=>r[k]>0);
   el('strong',k?fmt(valued.length?valued.reduce((n,r)=>n+r[k]*(k==='fast'?Math.min(available(r),r.depth):available(r)),0):null):count(view.reduce((s,r)=>s+available(r),0)),box);
   if(k&&(valued.length<view.length||k==='fast'&&view.some(r=>r.depth<available(r))))el('small',tr('تقدير جزئي','Partial estimate','Estimación parcial','部分估价'),box);
  }
  tabs.replaceChildren();
  const all=items.filter(r=>available(r)>0);
  for(const app of ['',...new Set(items.map(r=>r.app))]){
   const group=all.filter(r=>!app||r.app===app);
   button(tabs,(app?items.find(r=>r.app===app).game:tr('الكل','All items','Todos','全部'))+'  '+fmt(group.some(r=>r.ask)?sum(group,'ask'):null),()=>{tab=app;clear();render()},tab===app?'on':'');
  }
  const scroll=list.scrollTop;list.replaceChildren();
  const line=el('div','',list,'row head'),check=el('input','',line);check.type='checkbox';check.disabled=!selectable.length;
  check.setAttribute('aria-label',tr('تحديد الكل','Select all','Seleccionar todo','全选'));
  check.checked=!!selectable.length&&selectable.every(r=>r.chosen===available(r));check.indeterminate=!check.checked&&selectable.some(r=>r.chosen);
  check.onchange=()=>{clear();if(check.checked)for(const r of selectable)r.chosen=available(r);render()};
  for(const label of [tr('العنصر','Item','Artículo','物品'),tr('العدد','Qty','Cant.','数量'),tr('سعر الواحد','Unit price','Unidad','单价'),tr('المجموع','Total','Total','总计'),''])el('span',label,line);
  view.sort((a,b)=>((b.ask||0)*available(b)-(a.ask||0)*available(a)));
  for(const r of view){
   const row=el('div','',list,'row'+(r.chosen?' selected':''));
   if(!r.ask)el('span',busy?'…':'—',row);
   else if(r.locked)el('span','🔒',row).title=r.reason;
   else{
    const c=el('input','',row);c.type='checkbox';c.checked=r.chosen>0;c.disabled=!eligible(r);c.setAttribute('aria-label',r.name);
    c.onchange=()=>{links.replaceChildren();notice.textContent='';r.chosen=c.checked?available(r):0;render()};
   }
   const name=el('div','',row,'group');
   if(r.icon){const img=el('img','',name);img.alt='';img.loading='lazy';img.src='https://community.fastly.steamstatic.com/economy/image/'+r.icon+'/96fx96f'}
   const desc=el('div',r.name,name);el('small',r.type||r.game,desc);
   if(r.locked&&r.ask)el('small',r.reason,desc);
   el('span',(r.chosen&&r.chosen!==available(r)?r.chosen+'/':'')+available(r),row);
   el('span',fmt(r.ask),row);el('b',fmt(r.ask?r.ask*available(r):null),row);
   if(r.locked&&r.ask)button(row,tr('فتح','Unlock','Liberar','解锁'),()=>{r.locked=false;render()}).disabled=busy;
   else if(r.multi&&r.ask)button(row,tr('بيع','Sell','Vender','出售'),()=>review([[r,available(r)]])).disabled=false;
   else el('a',tr('السوق','Market','Mercado','市场'),row).href=market(r);
  }
  list.scrollTop=scroll;
  foot.replaceChildren();
  const chosen=selectable.filter(r=>r.chosen);
  const label=el('div','',foot);
  el('b',count(chosen.reduce((n,r)=>n+r.chosen,0))+tr(' محدد',' selected',' seleccionados',' 已选')+' · '+fmt(chosen.reduce((n,r)=>n+r.chosen*r.ask,0)),label);
  el('small',tr('قبل الرسوم · التأكيد في Steam','Before fees · Confirm on Steam','Antes de comisiones · Confirma en Steam','手续费前 · 在 Steam 中确认'),label);
  const actions=el('div','',foot,'group');
  button(actions,tr('بيع الكل غير المقفل','Sell all unlocked','Vender desbloqueados','出售未锁定物品'),()=>review(selectable.map(r=>[r,available(r)]))).disabled=busy||!selectable.length;
  button(actions,tr('بيع المحدد','Sell selected','Vender selección','出售所选'),()=>review(chosen.map(r=>[r,r.chosen])),'primary').disabled=!chosen.length;
 }
 async function inventory(){
  const groups=new Map();
  for(const [app,game] of Object.entries(window.g_rgAppContextData||{})){
   if(!/^\d+$/.test(app))continue;
   for(const [ctx,context] of Object.entries(game.rgContexts||{})){
    if(!/^[1-9]\d*$/.test(ctx)||Number(context.asset_count)===0)continue;
    let from='',seen=0;
    for(let page=0;page<20;page++){
     if(!mine())throw Error();
     const read=()=>fetch('/inventory/'+viewer+'/'+app+'/'+ctx+'?l=english&count=2000'+from,{signal:AbortSignal.timeout(15000),redirect:'error'});
     let res=await read();
     // The Steam inventory tab can already be reading this exact page.
     if(res.status===500&&mine()){await wait(1400);res=await read()}
     if(res.status===429)throw Error();
     if(!res.ok){partial=true;break}
     const data=await res.json();
     if(!data.success){partial=true;break}
     const types=new Map((data.descriptions||[]).map(d=>[d.classid+'_'+d.instanceid,d]));
     for(const a of data.assets||[]){
      seen++;
      const d=types.get(a.classid+'_'+a.instanceid);
      if(!d){partial=true;continue}
      if(!Number(d.marketable)||!d.market_hash_name)continue;
      const hash=d.market_hash_name,key=app+'/'+ctx+'/'+hash;
      const tag=v=>d.tags?.some(x=>x.internal_name===v);
      if(!groups.has(key))groups.set(key,{app,ctx,hash,name:d.name||hash,type:d.type,game:game.name||app,card:app==='753'&&tag('item_class_2'),foil:tag('cardborder_1'),multi:Number(d.commodity)===1,icon:/^[\w-]+$/.test(d.icon_url||'')?d.icon_url:'',n:0,chosen:0,locked:true,depth:0});
      const qty=Number(a.amount);
      if(Number.isSafeInteger(qty)&&qty>0)groups.get(key).n+=qty;
     }
     if(!data.more_items){if(seen<data.total_inventory_count)partial=true;break}
     const next='&start_assetid='+data.last_assetid;
     if(!/^\d+$/.test(data.last_assetid)||next===from||page===19){partial=true;break}
     from=next;
    }
   }
  }
  return [...groups.values()].filter(r=>r.n);
 }
 function proceeds(p){
  if(!Number.isSafeInteger(p)||p<1)return 0;
  if(wallet&&typeof window.GetItemPriceFromTotal==='function')return Math.max(0,GetItemPriceFromTotal(p,wallet));
  const step='RUB JPY IDR VND KRW UAH INR CLP COP TWD KZT CRC UYU'.split(' ').includes(code)?100:1;
  let lo=0,hi=Math.floor(p/step);
  while(lo<hi){
   const n=Math.ceil((lo+hi)/2);
   if(n+Math.max(1,Math.floor(n*.05))+Math.max(1,Math.floor(n*.1))<=p/step)lo=n;else hi=n-1;
  }
  return lo*step;
 }
 async function load(){
  if(busy||!mine())return;
  started=busy=true;partial=false;clear();items=[];tab='';gapBox.hidden=true;
  progress.textContent=tr('جارٍ قراءة المخزون…','Reading inventory…','Leyendo inventario…','读取库存中…');
  render();
  try{
   const [,gap,bag]=await Promise.all([needRates(),ask('ProfileLook',{gapUser:viewer}).catch(()=>({})),inventory()]);
   if(rates[look.target]>0&&rates[code]>0){unit=look.target;scale=rates[unit]/rates[code]}
   short=gap.code===code&&Number.isSafeInteger(gap.amount)?gap.amount:0;
   if(gap.total&&short){
    const balance=priceIn(document.querySelector(WALLET)?.textContent||'');
    short=balance?.code===code?Math.max(0,short-Math.round(balance.n*100)):0;
   }
   if(!bag.length&&partial)throw Error();
   items=bag;render();
   const threshold=code==='USD'?400:rates[code]>0?rates[code]*400:0;
   let i=0,lastPaint=0;
   await marketQuotes(items,code,currency,proceeds,(r,q)=>{
    progress.textContent=tr('جارٍ قراءة المخزون…','Reading inventory…','Leyendo inventario…','读取库存中…')+' · '+(++i)+' / '+items.length;
    if(q.ask>0){
     r.ask=q.ask;r.net=q.net;r.locked=r.foil||r.ask>=threshold;
     if(r.locked)r.reason=r.foil?tr('بطاقة لامعة محمية','Protected foil','Reflectante protegido','闪卡保护'):!threshold?tr('تعذر التحقق من القيمة','Value unverified','Valor sin verificar','价值未确认'):tr('محمي من ','Protected from ','Protegido desde ','保护起价 ')+fmt(threshold);
    }
    if(q.bid>0&&q.depth>0){r.fast=proceeds(q.bid);r.depth=q.depth}
    if(Date.now()-lastPaint>400){render();lastPaint=Date.now()}
   },()=>mine()&&root.isConnected&&!panel.hidden);
   if(!mine()){root.remove();return}
   if(panel.hidden){started=false;return}
   if(short>0&&items.some(r=>r.card)){
    gapBox.replaceChildren();gapBox.hidden=false;
    const text=el('div',tr('ناقصك في السلة ','Cart shortfall · ','Falta en el carrito · ','购物车差额 · ')+fmt(short),gapBox);
    el('small',tr('آخر سلة شفتها · نترك نسخة من كل بطاقة','Last cart viewed · Keep one of each card','Último carrito · Conserva una copia','上次购物车 · 每种保留一张'),text);
    button(gapBox,tr('اختر المكررات','Find duplicate cards','Buscar duplicados','查找重复卡牌'),findGap);
   }
   progress.hidden=true;
   if(partial||items.some(r=>!r.ask))notice.textContent=tr('بعض العناصر ما تسعّرت. الإجمالي جزئي.','Some items could not be priced. Totals are partial.','Faltan precios. Totales parciales.','部分物品无法估价，总计不完整。');
   else if(!items.length)notice.textContent=tr('ما فيه عناصر قابلة للبيع.','No marketable items.','Sin artículos vendibles.','没有可出售物品。');
  }catch{started=false;progress.textContent=tr('تعذرت القراءة. جرّب لاحقًا.','Inventory unavailable. Try again later.','Vuelve a intentarlo más tarde.','请稍后再试。')}
  finally{busy=false;render()}
 }
}


async function boot(){
 if(typeof window.Millennium?.callServerMethod!=='function')return;
 const saved='farq-look';
 let needCards='';const viewer=String(window.g_steamID||'');
 try{const r=await ask('ProfileLook',{});look=r.look;needCards=r.cards}catch{}
 if(needCards&&needCards===viewer&&!location.pathname.startsWith('/market/multisell'))setTimeout(()=>cards(needCards).catch(()=>{}),/\/inventory\/?$/.test(location.pathname)?3000:0);
 // A card that is put up for sale, crafted or broken down is no longer there
 if(/^7656\d{13}$/.test(viewer))new PerformanceObserver(l=>{
  if(l.getEntries().some(e=>/\/market\/(?:sellitem|multisell|removelisting)|\/ajax(?:craftbadge|grindintogoo|createbooster|unpackbooster)|\/tradeoffer\/\d+\/accept/.test(e.name)))
   setTimeout(()=>ask('CardsStale',{id:viewer}).then(r=>{if(r.need)return cards(viewer)}).catch(()=>{}),1500);
 }).observe({type:'resource'});
 // After a Steam restart the store may not have been open yet. The last look is kept here.
 if(look)try{localStorage.setItem(saved,JSON.stringify(look))}catch{}else try{look=JSON.parse(localStorage.getItem(saved))}catch{}
 // Another account on this PC has its own country and currency
 if(viewer&&look?.user!==viewer)return;
 if(BAG&&look?.conv)inventoryPanel(viewer).catch(()=>{});
 saleSheet().catch(()=>{});
 if(!look||look.off&&!look.conv||!/^[a-z]{2}$/.test(look.cc)||!/^[A-Z]{3}$/.test(look.cur))return;
 const p=window.g_rgProfileData,id=String(p?.steamid||'');
 const worthHere=!look.off&&/^\/(id|profiles)\/[^/]+\/?$/.test(location.pathname)&&/^7656\d{13}$/.test(id)&&!!document.querySelector('.profile_leftcol');
 if(!worthHere&&!(look.conv&&priced()))return;
 cur=look.cur;
 if(look.target&&look.target!==cur){
  await needRates();
  if(rates[cur]>0&&rates[look.target]>0){rate=rates[look.target]/rates[cur];cur=look.target}
 }
 market().catch(()=>{});
 if(!worthHere)return;
 await start(id,String(p.personaname||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,''),/^7656\d{13}$/.test(viewer)?viewer:'');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>boot().catch(()=>{}),{once:true});else boot().catch(()=>{});
})();
