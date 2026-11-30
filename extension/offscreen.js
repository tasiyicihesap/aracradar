// v17.24: Otomatik yedek dosyasını parça parça hazırlar (servis çalışanı Blob URL yapamaz).
chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse){
  if(!msg || msg.hedef!=='offscreen' || msg.action!=='yedekHazirla') return;
  var req=indexedDB.open('aracradar_db',1);
  req.onerror=function(){ sendResponse({ok:false,hata:'db'}); };
  req.onsuccess=function(e){
    var db=e.target.result, parca=['{"versiyon":2,"otomatik":true,"yedekTarihi":'+Date.now()+',"veri":['], tampon=[], sayi=0;
    var cur;
    try{ cur=db.transaction('ilanlar','readonly').objectStore('ilanlar').openCursor(); }catch(x){ sendResponse({ok:false,hata:'tx'}); return; }
    cur.onsuccess=function(ev){
      var c=ev.target.result;
      if(c){ tampon.push(JSON.stringify(c.value)); sayi++;
        if(tampon.length>=2000){ parca.push((sayi>2000?',':'')+tampon.join(',')); tampon=[]; }
        c.continue(); return; }
      if(tampon.length) parca.push((sayi>tampon.length?',':'')+tampon.join(','));
      parca.push(']}');
      db.close();
      var url=URL.createObjectURL(new Blob(parca,{type:'application/json'}));
      parca=null;
      sendResponse({ok:true,url:url,sayi:sayi});
    };
    cur.onerror=function(){ sendResponse({ok:false,hata:'cursor'}); };
  };
  return true;
});
