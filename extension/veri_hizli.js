// v17.18: Panel, büyük veriyi arka plandan mesajla istemek yerine doğrudan IndexedDB'den okur
// (300 bin+ ilan tek mesaja sığmıyor, ekran boş kalıyordu).
(function(){
  var orj = chrome.runtime.sendMessage.bind(chrome.runtime);
  function idbHepsi(cb){
    try{
      var r = indexedDB.open('aracradar_db', 1);
      r.onupgradeneeded = function(e){ var db=e.target.result; if(!db.objectStoreNames.contains('ilanlar')) db.createObjectStore('ilanlar',{keyPath:'url'}); };
      r.onsuccess = function(e){
        var db = e.target.result;
        try{
          var q = db.transaction('ilanlar','readonly').objectStore('ilanlar').getAll();
          q.onsuccess = function(){ cb(q.result || []); db.close(); };
          q.onerror = function(){ cb(null); db.close(); };
        }catch(x){ cb(null); }
      };
      r.onerror = function(){ cb(null); };
    }catch(x){ cb(null); }
  }
  chrome.runtime.sendMessage = function(msg, a, b){
    var cb = typeof a === 'function' ? a : (typeof b === 'function' ? b : null);
    if (msg && msg.action === 'veriAl' && cb) {
      orj({action:'veriAlMeta'}, function(meta){
        void chrome.runtime.lastError;
        idbHepsi(function(veri){
          if (veri === null) { orj(msg, cb); return; }
          var r = meta || {ayarlar:{}, tarama:{aktif:false}, bildirimSayisi:0, otarama:{}};
          r.veri = veri;
          cb(r);
        });
      });
      return;
    }
    return orj.apply(null, arguments);
  };
})();
