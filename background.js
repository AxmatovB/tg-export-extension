// Клик по значку расширения в панели Chrome показывает или скрывает панель TG Export.
// Работает только на вкладках web.telegram.org: отправляет в страницу событие
// 'tgx-toggle', которое слушает content.js.
chrome.action.onClicked.addListener(tab=>{
 if(!tab.id||!/^https:\/\/web\.telegram\.org\//.test(tab.url||''))return;
 chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:()=>window.dispatchEvent(new Event('tgx-toggle'))});
});
