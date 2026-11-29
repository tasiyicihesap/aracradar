// AraçRadar v17.9 — GitHub anahtarı kutusu ve yükleme durumu
(function(){
  var inp=document.getElementById('gh-token-inp'), btn=document.getElementById('gh-token-kaydet'),
      yukle=document.getElementById('gh-yukle-simdi'), dur=document.getElementById('gh-token-durum'),
      son=document.getElementById('gh-son-sync');
  if(!inp) return;
  function yaz(el,t,renk){ el.textContent=t; el.style.color=renk||'var(--mut)'; }
  function tarih(ts){ try{ return new Date(ts).toLocaleString('tr-TR'); }catch(e){ return ''; } }
  function sonGoster(){
    chrome.storage.local.get(['gh_son_sync','gh_token'],function(r){
      if(r.gh_token){ inp.placeholder='Anahtar kayıtlı (değiştirmek için yenisini yapıştırın)'; }
      var s=r.gh_son_sync; if(!s){ yaz(son, r.gh_token?'Henüz yükleme yapılmadı.':'⚠ Anahtar girilmemiş — ilanlar GitHub\'a yüklenmiyor.', r.gh_token?null:'#f87171'); return; }
      var renk = s.ok===true?'#3fb950':(s.ok===false?'#f87171':'#d29922');
      yaz(son,'Son yükleme: '+tarih(s.zaman)+' — '+(s.mesaj||''),renk);
    });
  }
  function dene(tok,cb){
    fetch('https://api.github.com/repos/tasiyicihesap/aracradar',{headers:{'Authorization':'token '+tok}})
      .then(function(r){ return r.json().then(function(d){ return {st:r.status,d:d}; }); })
      .then(function(x){ cb(x.st===200 && x.d.permissions && x.d.permissions.push, x.st); })
      .catch(function(){ cb(false,0); });
  }
  btn.addEventListener('click',function(){
    var tok=(inp.value||'').trim();
    if(!tok){ yaz(dur,'Önce anahtarı yapıştırın.','#f87171'); return; }
    yaz(dur,'Deneniyor...');
    dene(tok,function(ok,st){
      if(!ok){ yaz(dur,'✗ Anahtar çalışmıyor (kod '+st+'). Depo: aracradar, Contents: Read and write olmalı.','#f87171'); return; }
      chrome.storage.local.set({gh_token:tok},function(){
        try{ localStorage.setItem('gh_token',tok); }catch(e){}
        inp.value=''; yaz(dur,'✓ Anahtar kaydedildi ve çalışıyor. Yükleme artık otomatik.','#3fb950'); sonGoster();
      });
    });
  });
  yukle.addEventListener('click',function(){
    yaz(dur,'Yükleme başlatıldı. 300 bin+ ilan birkaç dakika sürer; sonuç aşağıda görünecek.');
    chrome.runtime.sendMessage({action:'tamSync'},function(){ sonGoster(); });
  });
  var cek=document.getElementById('gh-son-cekme');
  function cekGoster(){ if(!cek) return; chrome.storage.local.get(['gh_son_cekme'],function(r){ var s=r.gh_son_cekme; if(!s){ yaz(cek,''); return; } yaz(cek,'GitHub\'dan alma: '+tarih(s.zaman)+' — '+(s.mesaj||''), s.ok===true?'#3fb950':(s.ok===false?'#f87171':'#d29922')); }); }
  chrome.storage.onChanged.addListener(function(ch,alan){ if(alan==='local' && (ch.gh_son_sync||ch.gh_token)) sonGoster(); if(alan==='local' && ch.gh_son_cekme) cekGoster(); });
  cekGoster();
  sonGoster();
})();

// v17.12: Aynı anda yalnızca bir panel sekmesi açık kalsın.
// Eklenti yenilenince Chrome eski panel sekmelerini geri getirebiliyor; yeni açılan panel
// diğer panel sekmelerini kapatır.
(function(){
  try{
    var pUrl = chrome.runtime.getURL('panel.html');
    chrome.tabs.getCurrent(function(ben){
      if(!ben) return;
      chrome.tabs.query({}, function(tabs){
        (tabs||[]).forEach(function(t){
          if(t.id!==ben.id && t.url && t.url.indexOf(pUrl)===0){ try{ chrome.tabs.remove(t.id); }catch(e){} }
        });
      });
    });
  }catch(e){}
})();


// v17.14: sürüm bilgisini panelde göster
(function(){
  try{
    var v=chrome.runtime.getManifest().version;
    document.title='ARAÇRADAR v'+v+' — Araç Fiyat Takip';
    var els=document.querySelectorAll('div');
    for(var i=0;i<els.length;i++){
      var d=els[i];
      if(d.children.length===0 && d.textContent.trim()==='ARAÇRADAR'){
        var s=document.createElement('span'); s.textContent=' v'+v;
        s.style.cssText='font-size:11px;font-weight:700;color:#8b949e;margin-left:6px;letter-spacing:0';
        d.appendChild(s); break;
      }
    }
  }catch(e){}
})();

// v17.15: Yedekle — büyük veride çökmesin diye yedek panelde, parça parça hazırlanır
(function(){
  function bildir(m){ try{ if(typeof flash==='function') flash(m); }catch(e){} var b=document.getElementById('btn-yedekle'); if(b) b.title=m; }
  function yedekAl(btn){
    if(btn.dataset.calisiyor==='1') return;
    btn.dataset.calisiyor='1'; var eski=btn.textContent; btn.textContent='⏳ Hazırlanıyor…';
    var bitir=function(m){ btn.dataset.calisiyor=''; btn.textContent=eski; bildir(m); };
    var req=indexedDB.open('aracradar_db',1);
    req.onerror=function(){ bitir('Hata: veritabanı açılamadı'); };
    req.onsuccess=function(e){
      var db=e.target.result, parca=['{"versiyon":2,"yedekTarihi":'+Date.now()+',"veri":['], tampon=[], sayi=0;
      var tx=db.transaction('ilanlar','readonly'), cur=tx.objectStore('ilanlar').openCursor();
      cur.onsuccess=function(ev){
        var c=ev.target.result;
        if(c){ tampon.push(JSON.stringify(c.value)); sayi++;
          if(tampon.length>=2000){ parca.push((sayi>2000?',':'')+tampon.join(',')); tampon=[]; if(sayi%20000===0) btn.textContent='⏳ '+sayi.toLocaleString('tr-TR'); }
          c.continue(); return; }
        if(tampon.length) parca.push((sayi>tampon.length?',':'')+tampon.join(','));
        parca.push(']}');
        var blob=new Blob(parca,{type:'application/json'}), url=URL.createObjectURL(blob);
        var g=new Date(), ad='aracradar-yedek-'+g.toISOString().slice(0,10)+'-'+String(g.getHours()).padStart(2,'0')+String(g.getMinutes()).padStart(2,'0')+'.json';
        chrome.storage.local.get(['yedekKlasor'],function(r){
          var klasor=(r&&r.yedekKlasor)||'AracRadar-Yedek';
          chrome.downloads.download({url:url,filename:klasor+'/'+ad,saveAs:false,conflictAction:'uniquify'},function(id){
            if(chrome.runtime.lastError||!id){
              var a=document.createElement('a'); a.href=url; a.download=ad; document.body.appendChild(a); a.click(); a.remove();
            }
            setTimeout(function(){ URL.revokeObjectURL(url); },120000);
            bitir('✓ '+sayi.toLocaleString('tr-TR')+' ilan yedeklendi → İndirilenler\\'+klasor+'\\'+ad);
          });
        });
      };
      cur.onerror=function(){ bitir('Hata: veriler okunamadı'); };
    };
  }
  function bagla(id){
    var b=document.getElementById(id); if(!b) return;
    var yeni=b.cloneNode(true); b.parentNode.replaceChild(yeni,b);   // eski (çöken) dinleyicileri kaldır
    yeni.addEventListener('click',function(){ yedekAl(yeni); });
  }
  function kur(){ bagla('btn-yedekle'); bagla('p-btn-yedekle'); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(kur,0); }); else setTimeout(kur,0);
})();

// v17.16: GitHub'dan çekme durumu üst çubukta görünsün (parça X/65)
(function(){
  function kur(){
    var y=document.getElementById('btn-yedekle'); if(!y||document.getElementById('gh-cekme-ust')) return;
    var s=document.createElement('span'); s.id='gh-cekme-ust';
    s.style.cssText='font-size:11px;margin-right:8px;padding:3px 8px;border-radius:6px;background:rgba(124,58,237,.18);color:#c4b5fd;display:none;white-space:nowrap';
    y.parentNode.insertBefore(s,y);
    function goster(o){
      if(!o||!o.mesaj){ s.style.display='none'; return; }
      var bitti=o.ok!==null && o.ok!==undefined;
      if(bitti && Date.now()-(o.zaman||0)>10*60000){ s.style.display='none'; return; }
      s.textContent='☁ '+o.mesaj; s.style.display='inline-block';
      s.style.color = o.ok===false ? '#fca5a5' : (o.ok ? '#86efac' : '#c4b5fd');
    }
    chrome.storage.local.get(['gh_son_cekme'],function(r){ goster(r&&r.gh_son_cekme); });
    chrome.storage.onChanged.addListener(function(c,a){ if(a==='local'&&c.gh_son_cekme) goster(c.gh_son_cekme.newValue); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(kur,0); }); else setTimeout(kur,0);
})();
