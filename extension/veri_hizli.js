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
  // v17.20: 300 bin+ ilan her yenilemede baştan okunursa bellek dolar ve Chrome çöker.
  // Tam okuma en fazla 2 dakikada bir yapılır; arada önbellekteki liste kullanılır.
  var onbellek = null, onbellekZaman = 0, okunuyor = false, bekleyenler = [];
  var TAZELEME_MS = 2 * 60 * 1000;
  function veriGetir(cb){
    if (onbellek && Date.now() - onbellekZaman < TAZELEME_MS) { cb(onbellek); return; }
    bekleyenler.push(cb);
    if (okunuyor) return;
    okunuyor = true;
    idbHepsi(function(veri){
      okunuyor = false;
      if (veri !== null) { onbellek = veri; onbellekZaman = Date.now(); }
      var l = bekleyenler; bekleyenler = [];
      l.forEach(function(f){ f(veri !== null ? veri : onbellek); });
    });
  }
  // Panelde veri değiştiren işlemlerden (silme, içe aktarma vb.) sonra bir sonraki okuma taze olsun
  window.arVeriTazele = function(){ onbellekZaman = 0; };
  chrome.runtime.sendMessage = function(msg, a, b){
    var cb = typeof a === 'function' ? a : (typeof b === 'function' ? b : null);
    if (msg && msg.action === 'veriAl' && cb) {
      orj({action:'veriAlMeta'}, function(meta){
        void chrome.runtime.lastError;
        veriGetir(function(veri){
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
