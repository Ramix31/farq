const MAX_REGIONS=5;

export function makeSettings({t,ar,codes,paid,regions,save,get}){
 const {jsx,jsxs,Fragment}=SP_JSX,{useState}=SP_REACT,{PanelSection,PanelSectionRow,DropdownItem,ToggleField}=DFL;
 const locale=ar?'ar':'en';
 const currNames=new Intl.DisplayNames(locale,{type:'currency'});
 const regNames=new Intl.DisplayNames(locale,{type:'region'});
 const currOpt=c=>({data:c,label:c+' - '+currNames.of(c)});
 const all=codes.map(currOpt),paidOpts=paid.map(currOpt);
 const regOpts=[...new Set(regions.map(r=>r.toLowerCase()))]
  .map(r=>({data:r,label:regNames.of(r.toUpperCase())}))
  .sort((a,b)=>a.label.localeCompare(b.label,locale));

 return function Settings(){
  const [s,set]=useState(()=>(get()));
  const change=x=>{set(p=>({...p,...x}));save(x)};
  const row=child=>jsx(PanelSectionRow,{children:child});
  const toggle=(label,key)=>row(jsx(ToggleField,{label,checked:!!s[key],onChange:v=>change({[key]:v})}));
  const pick=(label,key,options,more={})=>row(jsx(DropdownItem,{layout:'below',label,rgOptions:options,selectedOption:s[key]||null,onChange:o=>change({[key]:o.data}),...more}));

  const active=Boolean(s.on&&s.target);
  const chosen=s.regions.slice(0,MAX_REGIONS);
  const avail=regOpts.filter(o=>!chosen.includes(o.data));

  const sections=[
   jsxs(PanelSection,{children:[
    toggle(t('تحويل الأسعار','Convert prices'),'on'),
    pick(t('عملتك','Your currency'),'target',all,{strDefaultLabel:t('اختر عملة','Choose a currency')}),
    pick(t('عملة ثانية','Second currency'),'second',[{data:'off',label:t('إيقاف','Off')},...all]),
    pick(t('عملة المتجر','Store currency'),'source',[{data:'auto',label:t('تلقائي','Automatic')},...paidOpts])
   ]})
  ];

  if(active){
   const regRows=chosen.map((code,i)=>{
    const opts=[{data:'',label:t('إزالة','Remove')},...regOpts.filter(o=>o.data===code||!chosen.includes(o.data))];
    return row(jsx(DropdownItem,{
     layout:'below',
     label:t('منطقة '+(i+1),'Region '+(i+1)),
     rgOptions:opts,
     selectedOption:code,
     onChange:o=>{
      const next=[...chosen];
      if(!o.data)next.splice(i,1);
      else next[i]=o.data;
      change({regions:next});
     }
    }));
   });
   if(chosen.length<MAX_REGIONS&&avail.length){
    regRows.push(row(jsx(DropdownItem,{
     layout:'below',
     label:t('أضف منطقة','Add a region'),
     rgOptions:avail,
     selectedOption:null,
     strDefaultLabel:t('اختر منطقة','Choose a region'),
     onChange:o=>{if(o.data&&chosen.length<MAX_REGIONS&&!chosen.includes(o.data))change({regions:[...chosen,o.data]})}
    })));
   }
   sections.push(
    jsxs(PanelSection,{title:t('مقارنة المناطق','Compare regions'),children:regRows}),
    jsx(PanelSection,{title:t('صفحة اللعبة','Game page'),children:toggle(t('آخر سعر','Last price'),'watch')}),
    jsxs(PanelSection,{title:t('العلامات','Badges'),children:[
     toggle(t('ألعاب العائلة','Steam Family games'),'family'),
     toggle(t('المجاني الحين على Epic وGOG','Free now on Epic and GOG'),'free')
    ]})
   );
  }

  sections.push(
   jsx(PanelSection,{children:row(jsx('div',{style:{fontSize:12,opacity:.6},children:'Rates by ExchangeRate-API'}))})
  );

  return jsxs(Fragment,{children:sections});
 };
}
