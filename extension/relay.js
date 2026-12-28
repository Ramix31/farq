// Hands the family list from Steam's own page to the extension
document.addEventListener('farq-library',e=>{try{chrome.runtime.sendMessage({method:'FamilySnapshot',payload:e.detail}).catch(()=>{})}catch{}});
