chrome.action.onClicked.addListener(tab=>{
 if(!tab.id||!/^https:\/\/web\.telegram\.org\//.test(tab.url||''))return;
 chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:()=>window.dispatchEvent(new Event('tgx-toggle'))});
});
