
function ghdenAlBasildi(btn) {
  if (!confirm("GitHub'dan TÜM ilanlar çekilecek. Mevcut veriler güncellenecek. Devam?")) return;
  btn.disabled = true;
  btn.textContent = '⏳ Çekiliyor...';
  chrome.runtime.sendMessage({ action: 'firebaseCek' }, function(r) {
    btn.disabled = false;
    btn.textContent = "🐙 GitHub'dan Al";
    if (chrome.runtime.lastError) {
      flash('✗ Bağlantı hatası');
    } else {
      var yeni = r && r.yeni ? r.yeni : 0;
      flash('✓ ' + yeni + ' ilan alındı');
      if (yeni > 0) setTimeout(function(){ yukle(); }, 500);
    }
  });
}

function adGoster(il) {
  if (il.ad && il.ad.length > 3 && il.ad !== 'Öne Çıkan') return il.ad;
  var url = il.url || '';
  var ad = '';
  if (url.includes('arabam.com')) {
    var m = url.match(/satilik-([a-z0-9-]+?)\/[a-z0-9-]+?\/\d+/);
    if (m) ad = m[1].replace(/-/g,' ').replace(/\b\w/g, function(c){ return c.toUpperCase(); });
  } else if (url.includes('sahibinden.com')) {
    var m = url.match(/otomobil-([a-z0-9-]+?)-[^/]+\/detay/);
    if (m) ad = m[1].replace(/-/g,' ').replace(/\b\w/g, function(c){ return c.toUpperCase(); });
  } else if (url.includes('letgo.com')) {
    var m = url.match(/item\/([a-z0-9-]+?)-iid-/);
    if (m) ad = m[1].replace(/-/g,' ').replace(/\b\w/g, function(c){ return c.toUpperCase(); });
  }
  return ad || (il.kaynak === 'arabam' ? 'Arabam İlanı' : il.kaynak === 'sahibinden' ? 'Sahibinden İlanı' : 'Letgo İlanı');
}

// Chrome/Edge cross-browser uyumluluk
if (typeof globalThis !== 'undefined' && typeof globalThis.chrome === 'undefined' && typeof browser !== 'undefined') { globalThis.chrome = browser; }

// Sayfa ↔ Max İlan karşılıklı sıfırlama (DOMContentLoaded dışında)
function sayfaIlanBagla(sayfaId, ilanId) {
  var sayfaEl = document.getElementById(sayfaId);
  var ilanEl  = document.getElementById(ilanId);
  if (sayfaEl) sayfaEl.addEventListener('input', function() {
    if (this.value && ilanEl) ilanEl.value = '';
  });
  if (ilanEl) ilanEl.addEventListener('input', function() {
    if (this.value && sayfaEl) sayfaEl.value = '';
  });
}


// ── Otomatik Karşılaştırma Araması ───────────────────────────────────────────
function otomatikKarsilastirmaAra(marka, model, yil, fiyat, cb) {
  // Sahibinden arama URL'i - filtreli
  var minYil = Math.max(2000, (parseInt(yil)||2015) - 3);
  var maxYil = (parseInt(yil)||2025) + 3;
  var minFiyat = fiyat ? Math.floor(fiyat * 0.6) : '';
  var maxFiyat = fiyat ? Math.floor(fiyat * 1.4) : '';

  // Sahibinden format: /otomobil?query=marka+model&minYear=X&maxYear=Y&minPrice=Z&maxPrice=W
  // Sahibinden arama - kategori bazlı URL
  var aramaUrl = 'https://www.sahibinden.com/otomobil/' +
    encodeURIComponent(marka.toLowerCase().replace(/\s+/g,'-')) + '-' +
    encodeURIComponent(model.toLowerCase().replace(/\s+/g,'-')) +
    '?a116445=' + minYil + '&a116454=' + maxYil +
    (minFiyat ? '&minPrice=' + minFiyat : '') +
    (maxFiyat ? '&maxPrice=' + maxFiyat : '') +
    '&pagingSize=50';
  console.log('[ARAÇRADAR] Otomatik arama:', aramaUrl);

  console.log('[ARAÇRADAR] Otomatik arama URL:', aramaUrl);

  chrome.runtime.sendMessage({ action:'karsilastirmaAra', url: aramaUrl }, function(resp) {
    if (chrome.runtime.lastError || !resp || !resp.ilanlar) { cb([]); return; }
    console.log('[ARAÇRADAR] Otomatik arama sonuç:', resp.ilanlar.length, 'ilan');
    cb(resp.ilanlar);
  });
}

function kmListeyiDoldur(tumListe, grupALen) {
  if (!tumListe.length) { flash('Benzer araç bulunamadı.'); return; }
  function sonFiyat(il){ return il.gecmis&&il.gecmis.length?il.gecmis[il.gecmis.length-1].fiyat:(il.fiyat||0); }
  function kmDeger(il){ return parseInt((il.km||'').replace(/\D/g,''))||0; }
  kmAraclar=[];
  tumListe.forEach(function(il, idx) {
    var id=++kmAracId;
    var f=sonFiyat(il);
    var km=kmDeger(il);
    kmAraclar.push({
      id:id, url:il.url, kaynak:il.kaynak||'sahibinden',
      _grup: idx < grupALen ? 'A' : 'B',
      _p:{ ad:il.ad||'', fiyat:f, yil:il.yil||0, km:km }
    });
  });
  kmAraclariRender();
  kmAraclar.forEach(function(ar) {
    chrome.runtime.sendMessage({action:'ilanDetayCek', url:ar.url}, function(resp) {
      if (chrome.runtime.lastError || !resp || !resp.ok) return;
      var d=resp.detay;
      var el=document.getElementById('km-arac-'+ar.id);
      if (!el) return;
      function sv(id,v){var e=el.querySelector('#'+id+'-'+ar.id);if(e&&v)e.value=v;}
      function ss(id,v){var e=el.querySelector('#'+id+'-'+ar.id);if(!e||!v)return;for(var i=0;i<e.options.length;i++)if(e.options[i].value===v||e.options[i].text===v){e.selectedIndex=i;break;}}
      sv('km-url',ar.url);
      sv('km-fiyat', d.fiyat||ar._p.fiyat||'');
      sv('km-yil',   d.yil||ar._p.yil||'');
      sv('km-km',    d.km||ar._p.km||'');
      sv('km-marka', d.marka||'');
      sv('km-model', d.model||'');
      ss('km-yakit',  d.yakit||'');
      ss('km-vites',  d.vites||'');
      // Hasar & durum bilgileri — yeni alanlar
      if (d.hasar)   ss('km-hasar',   d.hasar);
      if (typeof d.tramer !== 'undefined' && d.tramer >= 0) sv('km-tramer', d.tramer);
      if (typeof d.boya    !== 'undefined' && d.boya    >= 0) sv('km-boya',    d.boya);
      if (typeof d.degisen !== 'undefined' && d.degisen >= 0) sv('km-degisen', d.degisen);
      if (d.servis)  ss('km-servis',   d.servis);
      if (d.garanti) ss('km-garanti',  d.garanti);
      if (d.renk) {
        // "Orijinal" renk bilgisi → orijinal, boyalıysa → boya
        var renkVal = (d.renk||'').toLowerCase().indexOf('boya') !== -1 ? 'boya' : 'orijinal';
        ss('km-renk', renkVal);
      }
    });
  });
}

// ── GERİ SAYIM YÖNETİCİSİ ────────────────────────────────────────────────────
var geriSayimlar = {}; // site -> {kalan, toplam, interval}

// Geri sayım — tek merkezi sistem
// window._geriSayimSaniye[site] dışarıdan güncellenir, döngü onu okur
if (!window._geriSayimSaniye) window._geriSayimSaniye = {};

function geriSayimBaslat(site, saniye, tamCb) {
  // KULLANILMIYOR — geriSayimlariDongule direkt yönetiyor
  if(tamCb) tamCb();
}

function geriSayimlariDongule(site, saniye) {
  if (!window._geriSayimAktif) window._geriSayimAktif = {};
  // Zaten çalışıyorsa sadece saniyeyi güncelle, yeniden başlatma (DÜZELTME v17.2)
  if (window._geriSayimAktif[site]) {
    if (saniye && saniye !== window._geriSayimSaniye[site]) {
      window._geriSayimSaniye[site] = saniye; // aralik değiştiyse güncelle
    }
    return;
  }
  window._geriSayimAktif[site] = true;
  window._geriSayimSaniye[site] = saniye;

  var prefix = 'sayac-' + (site === 'sahibinden' ? 'sb' : site === 'arabam' ? 'ar' : 'lg');
  var barEl = document.getElementById(prefix + '-bar');
  var snEl  = document.getElementById(prefix + '-sn');
  if (!barEl || !snEl) { window._geriSayimAktif[site] = false; return; }

  var baslangicMs = Date.now();
  var toplamSaniye = window._geriSayimSaniye[site];

  // Tek interval — hiç yeniden başlatılmaz, sadece durdurulur
  if (geriSayimlar[site] && geriSayimlar[site].interval) {
    clearInterval(geriSayimlar[site].interval);
  }

  baslangicMs = Date.now();
  toplamSaniye = window._geriSayimSaniye[site];
  barEl.style.transition = 'none';
  barEl.style.width = '100%';
  snEl.textContent = toplamSaniye + 's';

  geriSayimlar[site] = {
    interval: setInterval(function() {
      if (!window._geriSayimAktif[site]) {
        clearInterval(geriSayimlar[site] && geriSayimlar[site].interval);
        barEl.style.width = '0%';
        snEl.textContent = '—';
        return;
      }
      var gecenMs = Date.now() - baslangicMs;
      var guncelToplam = window._geriSayimSaniye[site] || toplamSaniye;
      var kalanGercek = Math.max(0, guncelToplam - gecenMs / 1000);
      var pct = (kalanGercek / guncelToplam) * 100;
      barEl.style.width = pct + '%';
      snEl.textContent = kalanGercek > 0 ? Math.ceil(kalanGercek) + 's' : '↺';

      // Süre dolunca yeniden başlat
      if (kalanGercek <= 0) {
        baslangicMs = Date.now();
        toplamSaniye = window._geriSayimSaniye[site];
        barEl.style.width = '100%';
      }
    }, 250)
  };
}

function geriSayimDurdur(site) {
  if (geriSayimlar[site] && geriSayimlar[site].interval) {
    clearInterval(geriSayimlar[site].interval);
    geriSayimlar[site] = null;
  }
  // Aktif flag'i temizle ki bir sonraki taramada yeniden başlayabilsin (DÜZELTME v17.2)
  if (window._geriSayimAktif) window._geriSayimAktif[site] = false;
  var prefix = 'sayac-' + (site === 'sahibinden' ? 'sb' : site === 'arabam' ? 'ar' : 'lg');
  var barEl = document.getElementById(prefix + '-bar');
  var snEl  = document.getElementById(prefix + '-sn');
  if (barEl) { barEl.style.transition = 'none'; barEl.style.width = '0%'; }
  if (snEl)  snEl.textContent = '✓';
}

var veri = [];
var filtreler = { marka: '', kasaYil: '', minFiyat: '', maxFiyat: '', siralama: '' };
var _takipSet = {};

function takipYukle(cb) {
  chrome.storage.local.get(['takip_listesi'], function(r) {
    var arr = []; try { if (r.takip_listesi) arr = JSON.parse(r.takip_listesi); } catch(e) {}
    _takipSet = {};
    arr.forEach(function(id){ _takipSet[id]=true; });
    if (cb) cb();
  });
}
function takipKaydet() {
  chrome.storage.local.set({takip_listesi: JSON.stringify(Object.keys(_takipSet))});
}
function takipToggle(id) {
  if (_takipSet[id]) delete _takipSet[id]; else _takipSet[id]=true;
  takipKaydet(); goster();
}

// ════════════════════════════════════════════════════════════════════════
// ANALİZ PANELİ — Kapsamlı veri analizi
// ════════════════════════════════════════════════════════════════════════
function analizGoster() {
  var el = document.getElementById('analiz-panel');
  if (!el) return;
  if (!veri || !veri.length) {
    el.innerHTML = '<div style="text-align:center;padding:60px;color:var(--mut)"><div style="font-size:48px;margin-bottom:12px">📊</div><div style="font-size:15px">Analiz için önce ilan taraması yapın.</div></div>';
    return;
  }

  var simdi = Date.now();
  var gunMs = 24*60*60*1000;
  function para(n){return(n||0).toLocaleString('tr-TR')+' ₺';}
  function kmSayi(kmStr){return parseInt((kmStr||'').replace(/\D/g,''))||0;}

  // Temel hesaplamalar
  var toplamIlan = veri.length;
  var degisimOlanlar = veri.filter(function(i){return i.gecmis.length>1;});
  var fiyatDusenler = degisimOlanlar.filter(function(i){
    return i.gecmis[i.gecmis.length-1].fiyat < i.gecmis[i.gecmis.length-2].fiyat;
  });
  var fiyatArtan = degisimOlanlar.filter(function(i){
    return i.gecmis[i.gecmis.length-1].fiyat > i.gecmis[i.gecmis.length-2].fiyat;
  });
  var son24Eklenen = veri.filter(function(i){return(simdi-i.gecmis[0].tarih)<gunMs;});
  var son24Degisen = veri.filter(function(i){
    return i.gecmis.length>1&&(simdi-i.gecmis[i.gecmis.length-1].tarih)<gunMs&&
           i.gecmis[i.gecmis.length-1].fiyat!==i.gecmis[i.gecmis.length-2].fiyat;
  });
  var fiyatlar = veri.map(function(i){return i.gecmis[i.gecmis.length-1].fiyat;}).filter(Boolean).sort(function(a,b){return a-b;});
  var ortFiyat = fiyatlar.length?Math.round(fiyatlar.reduce(function(a,b){return a+b;},0)/fiyatlar.length):0;
  var medyanFiyat = fiyatlar.length?fiyatlar[Math.floor(fiyatlar.length/2)]:0;
  var minFiyat = fiyatlar[0]||0;
  var maxFiyat = fiyatlar[fiyatlar.length-1]||0;
  var toplamDus=0,dusSayisi=0;
  fiyatDusenler.forEach(function(i){
    var son=i.gecmis[i.gecmis.length-1].fiyat,onceki=i.gecmis[i.gecmis.length-2].fiyat;
    toplamDus+=(onceki-son)/onceki*100;dusSayisi++;
  });
  var ortDusYuzde = dusSayisi?(toplamDus/dusSayisi).toFixed(1):0;

  // Marka analizi
  var markaSayac={},markaDus={},markaDusMiktar={},markaFiyatT={},markaFiyatA={};
  veri.forEach(function(i){
    var m=(i.marka||(i.ad||'').split(' ')[0]||'Diğer').trim();
    if(!m||m.length<2)m='Diğer';
    m=m.charAt(0).toUpperCase()+m.slice(1).toLowerCase();
    markaSayac[m]=(markaSayac[m]||0)+1;
    var f=i.gecmis[i.gecmis.length-1].fiyat;
    if(f){markaFiyatT[m]=(markaFiyatT[m]||0)+f;markaFiyatA[m]=(markaFiyatA[m]||0)+1;}
    if(i.gecmis.length>1){
      var fark=i.gecmis[i.gecmis.length-1].fiyat-i.gecmis[i.gecmis.length-2].fiyat;
      if(fark<0){markaDus[m]=(markaDus[m]||0)+1;markaDusMiktar[m]=(markaDusMiktar[m]||0)+Math.abs(fark);}
    }
  });
  var topMarkalar=Object.keys(markaSayac).sort(function(a,b){return markaSayac[b]-markaSayac[a];}).slice(0,10);
  var markaDusOran={};
  Object.keys(markaDus).forEach(function(m){markaDusOran[m]=markaSayac[m]?(markaDus[m]/markaSayac[m]*100).toFixed(1):0;});
  var topDusMarkalar=Object.keys(markaDus).filter(function(m){return markaSayac[m]>=3;})
    .sort(function(a,b){return parseFloat(markaDusOran[b])-parseFloat(markaDusOran[a]);}).slice(0,8);

  // Fiyat aralığı
  var araliklar=[
    {e:'0-500K',min:0,max:500000},{e:'500K-1M',min:500000,max:1000000},
    {e:'1M-1.5M',min:1000000,max:1500000},{e:'1.5M-2M',min:1500000,max:2000000},
    {e:'2M-3M',min:2000000,max:3000000},{e:'3M+',min:3000000,max:Infinity}
  ];
  araliklar.forEach(function(a){
    a.sayi=veri.filter(function(i){var f=i.gecmis[i.gecmis.length-1].fiyat;return f>=a.min&&f<a.max;}).length;
  });
  var maxAr=Math.max.apply(null,araliklar.map(function(a){return a.sayi;}));

  // Yıl dağılımı
  var yilSayac={};
  veri.forEach(function(i){if(i.yil&&i.yil>1990&&i.yil<=2026)yilSayac[i.yil]=(yilSayac[i.yil]||0)+1;});
  var yillar=Object.keys(yilSayac).sort().slice(-15);
  var maxYil=Math.max.apply(null,yillar.map(function(y){return yilSayac[y];}));

  // KM dağılımı
  var kmAr=[
    {e:'0-50K km',min:0,max:50000},{e:'50-100K km',min:50000,max:100000},
    {e:'100-150K km',min:100000,max:150000},{e:'150-200K km',min:150000,max:200000},
    {e:'200-250K km',min:200000,max:250000},{e:'250K+ km',min:250000,max:Infinity}
  ];
  kmAr.forEach(function(a){a.sayi=veri.filter(function(i){var k=kmSayi(i.km);return k>0&&k>=a.min&&k<a.max;}).length;});
  var maxKm=Math.max.apply(null,kmAr.map(function(a){return a.sayi;}));

  // Kaynak
  var shbS=veri.filter(function(i){return(i.kaynak||'sahibinden')==='sahibinden';}).length;
  var arbS=veri.filter(function(i){return i.kaynak==='arabam';}).length;
  var ltgS=veri.filter(function(i){return i.kaynak==='letgo';}).length;

  // Günlük trend (14 gün)
  var gunTrend=[];
  for(var g=13;g>=0;g--){
    var gb=simdi-(g+1)*gunMs,gbt=simdi-g*gunMs;
    var ek=veri.filter(function(i){var t=i.gecmis[0].tarih;return t>=gb&&t<gbt;}).length;
    var dg=veri.filter(function(i){if(i.gecmis.length<2)return false;var t=i.gecmis[i.gecmis.length-1].tarih;return t>=gb&&t<gbt&&i.gecmis[i.gecmis.length-1].fiyat!==i.gecmis[i.gecmis.length-2].fiyat;}).length;
    gunTrend.push({gun:new Date(gbt).toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit'}),eklenen:ek,degisen:dg});
  }
  var maxTrend=Math.max.apply(null,gunTrend.map(function(g){return Math.max(g.eklenen,g.degisen);}))||1;

  // Değişim büyüklüğü
  var degByk=[
    {e:'%0-1',min:0,max:1,dus:0,artti:0},{e:'%1-3',min:1,max:3,dus:0,artti:0},
    {e:'%3-5',min:3,max:5,dus:0,artti:0},{e:'%5-10',min:5,max:10,dus:0,artti:0},
    {e:'%10+',min:10,max:Infinity,dus:0,artti:0}
  ];
  degisimOlanlar.forEach(function(i){
    var son=i.gecmis[i.gecmis.length-1].fiyat,onceki=i.gecmis[i.gecmis.length-2].fiyat;
    var pct=Math.abs((son-onceki)/onceki*100);
    degByk.forEach(function(b){if(pct>=b.min&&pct<b.max){if(son<onceki)b.dus++;else b.artti++;}});
  });

  // HTML yardımcıları
  function krt(ust,alt,renk,ikon){
    return '<div style="background:var(--yuz);border-radius:14px;padding:18px 20px;box-shadow:0 2px 8px rgba(0,0,0,.06);border-left:4px solid '+(renk||'var(--blu)')+'">'+
      '<div style="font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--mut);margin-bottom:6px">'+ust+'</div>'+
      '<div style="font-size:26px;font-weight:700;color:'+(renk||'var(--txt)')+'">'+ikon+' '+alt+'</div></div>';
  }
  function bar(etiket,sayi,mx,renk,ek){
    var pct=mx?Math.max(2,Math.round(sayi/mx*100)):0;
    return '<div style="margin-bottom:10px">'+
      '<div style="display:flex;justify-content:space-between;margin-bottom:3px;font-size:12px"><span>'+etiket+'</span>'+
      '<span style="color:var(--mut)">'+(ek||sayi.toLocaleString('tr-TR'))+'</span></div>'+
      '<div style="background:var(--bg2);border-radius:6px;height:10px;overflow:hidden">'+
      '<div style="height:100%;width:'+pct+'%;background:'+(renk||'var(--blu)')+';border-radius:6px"></div></div></div>';
  }
  function sec(baslik){
    return '<div style="font-size:16px;font-weight:700;margin:28px 0 14px">'+baslik+'</div>';
  }

  // HTML üretimi
  var H='<div style="padding:20px;max-width:1100px">';

  // Özet kartlar
  H+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px;margin-bottom:24px">';
  H+=krt('Toplam Takip',toplamIlan.toLocaleString('tr-TR'),'var(--blu)','📋');
  H+=krt('Fiyat Düştü',fiyatDusenler.length.toLocaleString('tr-TR'),'#dc2626','▼');
  H+=krt('Fiyat Arttı',fiyatArtan.length.toLocaleString('tr-TR'),'#16a34a','▲');
  H+=krt('Son 24s Eklenen',son24Eklenen.length.toLocaleString('tr-TR'),'#7c3aed','🆕');
  H+=krt('Son 24s Değişen',son24Degisen.length.toLocaleString('tr-TR'),'#ea580c','⚡');
  H+=krt('Ort. Düşüş','%'+ortDusYuzde,'#dc2626','📉');
  H+='</div>';

  // Fiyat istatistikleri
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">💰 Fiyat İstatistikleri</div>';
  H+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:16px">';
  [['En Düşük',minFiyat,'#16a34a'],['Medyan',medyanFiyat,''],['Ortalama',ortFiyat,''],['En Yüksek',maxFiyat,'#dc2626']].forEach(function(r){
    H+='<div style="text-align:center"><div style="font-size:11px;color:var(--mut);margin-bottom:4px">'+r[0]+'</div>'+
       '<div style="font-size:17px;font-weight:700;color:'+(r[2]||'var(--txt)')+'">'+para(r[1])+'</div></div>';
  });
  H+='</div></div>';

  // Kaynak dağılımı
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">🌐 Site Dağılımı</div>';
  H+='<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">';
  [['Sahibinden',shbS,'#e85d00'],['Arabam',arbS,'#c0392b'],['Letgo',ltgS,'#6B3FA0']].forEach(function(r){
    var pct=toplamIlan?Math.round(r[1]/toplamIlan*100):0;
    var dusMarka=fiyatDusenler.filter(function(i){return(i.kaynak||'sahibinden')===r[0].toLowerCase();}).length;
    H+='<div style="text-align:center;padding:14px;border-radius:10px;background:var(--bg2)">'+
       '<div style="font-size:13px;font-weight:700;color:'+r[2]+'">'+r[0]+'</div>'+
       '<div style="font-size:26px;font-weight:700;margin:6px 0">'+r[1].toLocaleString('tr-TR')+'</div>'+
       '<div style="font-size:12px;color:var(--mut)">%'+pct+' · <span style="background:'+r[2]+';color:#fff;padding:2px 6px;border-radius:8px;font-size:10px">'+dusMarka+' düşüş</span></div></div>';
  });
  H+='</div></div>';

  // En çok ilan ve fiyat düşüşü
  H+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">';
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">🏆 En Çok İlan (Marka)</div>';
  var mxM=markaSayac[topMarkalar[0]]||1;
  topMarkalar.forEach(function(m,i){
    var ort=markaFiyatA[m]?Math.round(markaFiyatT[m]/markaFiyatA[m]):0;
    H+=bar('<span style="font-weight:'+(i<3?700:400)+'">'+(i+1)+'. '+m+'</span>',
      markaSayac[m],mxM,i===0?'#f59e0b':i===1?'#94a3b8':i===2?'#cd7f32':'var(--blu)',
      markaSayac[m].toLocaleString('tr-TR')+' · ort.'+(ort?para(ort):'—'));
  });
  H+='</div>';
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">📉 En Çok Fiyat Düşen</div>';
  if(topDusMarkalar.length){
    var mxD=parseFloat(markaDusOran[topDusMarkalar[0]])||1;
    topDusMarkalar.forEach(function(m){
      var od=markaDus[m]?Math.round(markaDusMiktar[m]/markaDus[m]):0;
      H+=bar(m,parseFloat(markaDusOran[m]),mxD,'#dc2626',
        markaDus[m]+' ilan · ort.▼'+para(od)+' (%'+markaDusOran[m]+')');
    });
  } else { H+='<div style="color:var(--mut);padding:20px;text-align:center">Henüz fiyat değişimi yok</div>'; }
  H+='</div></div>';

  // Fiyat aralığı — sütun grafik
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">💸 Fiyat Aralığı Dağılımı</div>';
  H+='<div style="display:flex;align-items:flex-end;gap:8px;height:120px;padding-bottom:24px;position:relative">';
  araliklar.forEach(function(a){
    var h=maxAr?Math.max(4,Math.round(a.sayi/maxAr*100)):4;
    var pct=toplamIlan?Math.round(a.sayi/toplamIlan*100):0;
    H+='<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px" title="'+a.e+': '+a.sayi+' ilan (%'+pct+')">'+
       '<div style="font-size:11px;font-weight:600;color:var(--blu)">'+pct+'%</div>'+
       '<div style="width:100%;background:linear-gradient(180deg,var(--blu),#93c5fd);border-radius:6px 6px 0 0;height:'+h+'px;min-height:4px"></div>'+
       '<div style="font-size:10px;text-align:center;color:var(--mut);position:absolute;bottom:0;width:'+(100/araliklar.length)+'%">'+a.e+'</div></div>';
  });
  H+='</div></div>';

  // Yıl ve KM dağılımı
  H+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">';
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">📅 Yıl Dağılımı</div>';
  yillar.forEach(function(y){H+=bar(y,yilSayac[y],maxYil,'#7c3aed');});
  H+='</div>';
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">🛣️ KM Dağılımı</div>';
  kmAr.forEach(function(a){H+=bar(a.e,a.sayi,maxKm,'#16a34a');});
  H+='</div></div>';

  // Değişim büyüklüğü
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:14px">📊 Fiyat Değişim Büyüklüğü</div>';
  H+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px">';
  degByk.forEach(function(b){
    H+='<div style="background:var(--bg2);border-radius:10px;padding:14px;text-align:center">'+
       '<div style="font-size:13px;font-weight:700;margin-bottom:6px">'+b.e+'</div>'+
       '<div style="font-size:20px;font-weight:700">'+(b.dus+b.artti)+'</div>'+
       '<div style="font-size:11px;margin-top:4px"><span style="color:#dc2626">▼'+b.dus+'</span> · <span style="color:#16a34a">▲'+b.artti+'</span></div></div>';
  });
  H+='</div></div>';

  // Günlük trend
  H+='<div style="background:var(--yuz);border-radius:14px;padding:20px;margin-bottom:20px;box-shadow:0 2px 8px rgba(0,0,0,.06)">';
  H+='<div style="font-size:14px;font-weight:700;margin-bottom:4px">📈 Son 14 Gün Aktivite</div>';
  H+='<div style="font-size:11px;color:var(--mut);margin-bottom:14px">'+
     '<span style="display:inline-block;width:10px;height:10px;background:var(--blu);border-radius:2px;margin-right:4px"></span>Yeni Eklenen '+
     '<span style="display:inline-block;width:10px;height:10px;background:#ea580c;border-radius:2px;margin:0 4px 0 10px"></span>Değişen</div>';
  H+='<div style="display:flex;align-items:flex-end;gap:3px;height:110px">';
  gunTrend.forEach(function(g){
    var hE=Math.max(2,Math.round(g.eklenen/maxTrend*90));
    var hD=Math.max(2,Math.round(g.degisen/maxTrend*90));
    H+='<div style="flex:1;display:flex;flex-direction:column;align-items:center" title="'+g.gun+': +'+g.eklenen+' yeni, '+g.degisen+' değişti">'+
       '<div style="width:100%;display:flex;gap:1px;align-items:flex-end;height:90px">'+
       '<div style="flex:1;background:var(--blu);border-radius:2px 2px 0 0;height:'+hE+'px;opacity:.8"></div>'+
       '<div style="flex:1;background:#ea580c;border-radius:2px 2px 0 0;height:'+hD+'px;opacity:.8"></div></div>'+
       '<div style="font-size:9px;color:var(--mut);margin-top:3px">'+g.gun+'</div></div>';
  });
  H+='</div></div>';

  // En yüksek düşüş ilanları
  H+=sec('🏅 En Yüksek Fiyat Düşüşü Yapan İlanlar');
  var topDusIl=fiyatDusenler.map(function(i){
    var son=i.gecmis[i.gecmis.length-1].fiyat,onceki=i.gecmis[i.gecmis.length-2].fiyat;
    return{il:i,miktar:onceki-son,yuzde:((onceki-son)/onceki*100).toFixed(1),son:son};
  }).sort(function(a,b){return b.yuzde-a.yuzde;}).slice(0,5);
  H+='<div style="background:var(--yuz);border-radius:14px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.06);margin-bottom:20px">';
  topDusIl.forEach(function(it,i){
    var il=it.il;
    H+='<div style="display:flex;align-items:center;gap:14px;padding:14px 18px;'+(i<topDusIl.length-1?'border-bottom:1px solid var(--brd)':'')+'">' +
       '<div style="font-size:20px">'+(i===0?'🥇':i===1?'🥈':i===2?'🥉':'#'+(i+1))+'</div>'+
       '<div style="flex:1;min-width:0">'+
         '<div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+adGoster(il)+'</div>'+
         '<div style="font-size:11px;color:var(--mut)">'+(il.marka||'')+' · '+(il.yil||'')+' · '+(il.km||'')+'</div>'+
         (il.url?'<a href="'+il.url+'" target="_blank" style="font-size:11px;color:var(--blu)">İlana git ↗</a>':'')+
       '</div>'+
       '<div style="text-align:right;flex-shrink:0">'+
         '<div style="font-size:16px;font-weight:700;color:#dc2626">▼'+para(it.miktar)+'</div>'+
         '<div style="font-size:12px;color:#dc2626">%'+it.yuzde+'</div>'+
         '<div style="font-size:11px;color:var(--mut)">Şu an: '+para(it.son)+'</div>'+
       '</div></div>';
  });
  if(!topDusIl.length)H+='<div style="padding:30px;text-align:center;color:var(--mut)">Henüz fiyat değişimi yok</div>';
  H+='</div>';

  // Özet rapor
  var enCokM=topMarkalar[0]||'—';
  var enCokDM=topDusMarkalar[0]||'—';
  H+='<div style="background:linear-gradient(135deg,var(--blu),#7c3aed);border-radius:14px;padding:24px;color:#fff;margin-bottom:20px">';
  H+='<div style="font-size:16px;font-weight:700;margin-bottom:16px">📋 Özet Rapor</div>';
  H+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;font-size:13px">';
  [
    ['En çok takip edilen', enCokM+' ('+(markaSayac[enCokM]||0).toLocaleString('tr-TR')+' ilan)'],
    ['En çok düşen marka', enCokDM+(topDusMarkalar.length?' (%'+markaDusOran[enCokDM]+')':'')],
    ['Fiyat düşüş oranı', '%'+(toplamIlan?((fiyatDusenler.length/toplamIlan)*100).toFixed(1):0)+' ilanda düştü'],
    ['Fiyat artış oranı', '%'+(toplamIlan?((fiyatArtan.length/toplamIlan)*100).toFixed(1):0)+' ilanda arttı'],
    ['Ortalama fiyat', para(ortFiyat)+' · Medyan: '+para(medyanFiyat)],
    ['Son 24s aktivite', son24Eklenen.length+' eklendi, '+son24Degisen.length+' değişti'],
  ].forEach(function(r){
    H+='<div style="background:rgba(255,255,255,.12);border-radius:8px;padding:12px">'+
       '<div style="font-size:10px;opacity:.7;margin-bottom:4px;text-transform:uppercase">'+r[0]+'</div>'+
       '<div style="font-weight:600">'+r[1]+'</div></div>';
  });
  H+='</div></div>';
  H+='</div>';

  el.innerHTML=H;
}

function anaSekmeDegistir(sekme) {
  document.querySelectorAll('.ana-sekme').forEach(function(el) {
    el.classList.remove('aktif');
  });
  document.querySelectorAll('.ana-icerik').forEach(function(el) {
    el.classList.remove('aktif');
  });
  var hedefSekme = document.getElementById('btn-sekme-' + sekme);
  if (hedefSekme) hedefSekme.classList.add('aktif');
  var hedefIcerik = document.getElementById('icerik-' + sekme);
  if (hedefIcerik) hedefIcerik.classList.add('aktif');

  if (sekme === 'analiz') {
    // Veri yoksa önce yükle, sonra analiz göster
    if (!veri || !veri.length) {
      var el = document.getElementById('analiz-panel');
      if (el) el.innerHTML = '<div style="text-align:center;padding:40px;color:var(--mut)"><div style="font-size:32px;margin-bottom:8px">⏳</div>Veriler yükleniyor...</div>';
      chrome.runtime.sendMessage({action:'veriAl'}, function(r) {
        if (chrome.runtime.lastError || !r) { analizGoster(); return; }
        veri = r.veri || [];
        analizGoster();
      });
    } else {
      analizGoster();
    }
  }
}

// Türkiye'de en çok satılan araçların kasa yılları veritabanı
var KASA_DB = {
  'Renault': {
    'Clio':    [{nesil:'Clio II',yildan:1998,yilbitti:2005},{nesil:'Clio III',yildan:2005,yilbitti:2012},{nesil:'Clio IV',yildan:2012,yilbitti:2019},{nesil:'Clio V',yildan:2019,yilbitti:2030}],
    'Megane':  [{nesil:'Megane II',yildan:2002,yilbitti:2008},{nesil:'Megane III',yildan:2008,yilbitti:2016},{nesil:'Megane IV',yildan:2016,yilbitti:2023},{nesil:'Megane E-Tech',yildan:2023,yilbitti:2030}],
    'Fluence': [{nesil:'Fluence',yildan:2009,yilbitti:2017}],
    'Symbol':  [{nesil:'Symbol I',yildan:1999,yilbitti:2008},{nesil:'Symbol II',yildan:2008,yilbitti:2013},{nesil:'Symbol III',yildan:2013,yilbitti:2021}],
    'Kadjar':  [{nesil:'Kadjar',yildan:2015,yilbitti:2022},{nesil:'Kadjar II',yildan:2022,yilbitti:2030}],
    'Captur':  [{nesil:'Captur I',yildan:2013,yilbitti:2019},{nesil:'Captur II',yildan:2019,yilbitti:2030}],
  },
  'Volkswagen': {
    'Golf':    [{nesil:'Golf IV',yildan:1997,yilbitti:2003},{nesil:'Golf V',yildan:2003,yilbitti:2008},{nesil:'Golf VI',yildan:2008,yilbitti:2012},{nesil:'Golf VII',yildan:2012,yilbitti:2019},{nesil:'Golf VIII',yildan:2019,yilbitti:2030}],
    'Polo':    [{nesil:'Polo IV (9N)',yildan:2001,yilbitti:2009},{nesil:'Polo V (6R)',yildan:2009,yilbitti:2017},{nesil:'Polo VI (AW)',yildan:2017,yilbitti:2030}],
    'Passat':  [{nesil:'Passat B6',yildan:2005,yilbitti:2010},{nesil:'Passat B7',yildan:2010,yilbitti:2014},{nesil:'Passat B8',yildan:2014,yilbitti:2023},{nesil:'Passat B9',yildan:2023,yilbitti:2030}],
    'Tiguan':  [{nesil:'Tiguan I',yildan:2007,yilbitti:2016},{nesil:'Tiguan II',yildan:2016,yilbitti:2023},{nesil:'Tiguan III',yildan:2023,yilbitti:2030}],
    'Jetta':   [{nesil:'Jetta V',yildan:2005,yilbitti:2010},{nesil:'Jetta VI',yildan:2010,yilbitti:2018},{nesil:'Jetta VII',yildan:2018,yilbitti:2030}],
  },
  'Toyota': {
    'Corolla': [{nesil:'E120 (9.nesil)',yildan:2001,yilbitti:2006},{nesil:'E150 (10.nesil)',yildan:2006,yilbitti:2013},{nesil:'E170 (11.nesil)',yildan:2013,yilbitti:2019},{nesil:'E210 (12.nesil)',yildan:2019,yilbitti:2030}],
    'Yaris':   [{nesil:'Yaris II',yildan:2005,yilbitti:2011},{nesil:'Yaris III',yildan:2011,yilbitti:2020},{nesil:'Yaris IV',yildan:2020,yilbitti:2030}],
    'C-HR':    [{nesil:'C-HR I',yildan:2016,yilbitti:2023},{nesil:'C-HR II',yildan:2023,yilbitti:2030}],
    'RAV4':    [{nesil:'RAV4 IV',yildan:2013,yilbitti:2018},{nesil:'RAV4 V',yildan:2018,yilbitti:2030}],
  },
  'Fiat': {
    'Egea':    [{nesil:'Egea I',yildan:2015,yilbitti:2022},{nesil:'Egea II',yildan:2022,yilbitti:2030}],
    'Linea':   [{nesil:'Linea',yildan:2007,yilbitti:2017}],
    'Doblo':   [{nesil:'Doblo II',yildan:2009,yilbitti:2022},{nesil:'Doblo III',yildan:2022,yilbitti:2030}],
    '500':     [{nesil:'500 (312)',yildan:2007,yilbitti:2019},{nesil:'500e',yildan:2020,yilbitti:2030}],
  },
  'Ford': {
    'Focus':   [{nesil:'Focus II',yildan:2004,yilbitti:2011},{nesil:'Focus III',yildan:2011,yilbitti:2018},{nesil:'Focus IV',yildan:2018,yilbitti:2030}],
    'Fiesta':  [{nesil:'Fiesta VI',yildan:2008,yilbitti:2017},{nesil:'Fiesta VII',yildan:2017,yilbitti:2023}],
    'Kuga':    [{nesil:'Kuga I',yildan:2008,yilbitti:2012},{nesil:'Kuga II',yildan:2012,yilbitti:2019},{nesil:'Kuga III',yildan:2019,yilbitti:2030}],
    'Mondeo':  [{nesil:'Mondeo IV',yildan:2007,yilbitti:2014},{nesil:'Mondeo V',yildan:2014,yilbitti:2022}],
  },
  'Opel': {
    'Astra':   [{nesil:'Astra G',yildan:1998,yilbitti:2004},{nesil:'Astra H',yildan:2004,yilbitti:2009},{nesil:'Astra J',yildan:2009,yilbitti:2015},{nesil:'Astra K',yildan:2015,yilbitti:2021},{nesil:'Astra L',yildan:2021,yilbitti:2030}],
    'Corsa':   [{nesil:'Corsa C',yildan:2000,yilbitti:2006},{nesil:'Corsa D',yildan:2006,yilbitti:2014},{nesil:'Corsa E',yildan:2014,yilbitti:2019},{nesil:'Corsa F',yildan:2019,yilbitti:2030}],
    'Insignia':[{nesil:'Insignia A',yildan:2008,yilbitti:2017},{nesil:'Insignia B',yildan:2017,yilbitti:2030}],
  },
  'Hyundai': {
    'i20':     [{nesil:'i20 I',yildan:2008,yilbitti:2014},{nesil:'i20 II',yildan:2014,yilbitti:2020},{nesil:'i20 III',yildan:2020,yilbitti:2030}],
    'i30':     [{nesil:'i30 I',yildan:2007,yilbitti:2012},{nesil:'i30 II',yildan:2012,yilbitti:2017},{nesil:'i30 III',yildan:2017,yilbitti:2030}],
    'Tucson':  [{nesil:'Tucson II',yildan:2009,yilbitti:2015},{nesil:'Tucson III',yildan:2015,yilbitti:2020},{nesil:'Tucson IV',yildan:2020,yilbitti:2030}],
    'Elantra': [{nesil:'Elantra V',yildan:2010,yilbitti:2016},{nesil:'Elantra VI',yildan:2016,yilbitti:2020},{nesil:'Elantra VII',yildan:2020,yilbitti:2030}],
  },
  'Honda': {
    'Civic':   [{nesil:'Civic VIII',yildan:2005,yilbitti:2011},{nesil:'Civic IX',yildan:2011,yilbitti:2015},{nesil:'Civic X',yildan:2015,yilbitti:2021},{nesil:'Civic XI',yildan:2021,yilbitti:2030}],
    'CR-V':    [{nesil:'CR-V III',yildan:2006,yilbitti:2011},{nesil:'CR-V IV',yildan:2011,yilbitti:2017},{nesil:'CR-V V',yildan:2017,yilbitti:2023},{nesil:'CR-V VI',yildan:2023,yilbitti:2030}],
    'Jazz':    [{nesil:'Jazz II',yildan:2008,yilbitti:2015},{nesil:'Jazz III',yildan:2015,yilbitti:2020},{nesil:'Jazz IV',yildan:2020,yilbitti:2030}],
  },
  'BMW': {
    '3 Serisi':[{nesil:'E46',yildan:1998,yilbitti:2005},{nesil:'E90',yildan:2005,yilbitti:2012},{nesil:'F30',yildan:2012,yilbitti:2018},{nesil:'G20',yildan:2018,yilbitti:2030}],
    '5 Serisi':[{nesil:'E60',yildan:2003,yilbitti:2010},{nesil:'F10',yildan:2010,yilbitti:2016},{nesil:'G30',yildan:2016,yilbitti:2023},{nesil:'G60',yildan:2023,yilbitti:2030}],
    '1 Serisi':[{nesil:'E87',yildan:2004,yilbitti:2011},{nesil:'F20',yildan:2011,yilbitti:2019},{nesil:'F40',yildan:2019,yilbitti:2030}],
    'X3':      [{nesil:'E83',yildan:2003,yilbitti:2010},{nesil:'F25',yildan:2010,yilbitti:2017},{nesil:'G01',yildan:2017,yilbitti:2030}],
  },
  'Mercedes-Benz': {
    'C Serisi': [{nesil:'W203',yildan:2000,yilbitti:2007},{nesil:'W204',yildan:2007,yilbitti:2014},{nesil:'W205',yildan:2014,yilbitti:2021},{nesil:'W206',yildan:2021,yilbitti:2030}],
    'E Serisi': [{nesil:'W211',yildan:2002,yilbitti:2009},{nesil:'W212',yildan:2009,yilbitti:2016},{nesil:'W213',yildan:2016,yilbitti:2023},{nesil:'W214',yildan:2023,yilbitti:2030}],
    'A Serisi': [{nesil:'W168',yildan:1997,yilbitti:2004},{nesil:'W169',yildan:2004,yilbitti:2012},{nesil:'W176',yildan:2012,yilbitti:2018},{nesil:'W177',yildan:2018,yilbitti:2030}],
    'GLC':      [{nesil:'X253',yildan:2015,yilbitti:2022},{nesil:'X254',yildan:2022,yilbitti:2030}],
  },
  'Audi': {
    'A3':      [{nesil:'8P',yildan:2003,yilbitti:2012},{nesil:'8V',yildan:2012,yilbitti:2020},{nesil:'8Y',yildan:2020,yilbitti:2030}],
    'A4':      [{nesil:'B7',yildan:2004,yilbitti:2008},{nesil:'B8',yildan:2008,yilbitti:2015},{nesil:'B9',yildan:2015,yilbitti:2023},{nesil:'B10',yildan:2023,yilbitti:2030}],
    'Q5':      [{nesil:'8R',yildan:2008,yilbitti:2017},{nesil:'FY',yildan:2017,yilbitti:2030}],
  },
  'Skoda': {
    'Octavia':  [{nesil:'Mk2',yildan:2004,yilbitti:2013},{nesil:'Mk3',yildan:2013,yilbitti:2020},{nesil:'Mk4',yildan:2020,yilbitti:2030}],
    'Fabia':    [{nesil:'Mk2',yildan:2007,yilbitti:2014},{nesil:'Mk3',yildan:2014,yilbitti:2021},{nesil:'Mk4',yildan:2021,yilbitti:2030}],
    'Superb':   [{nesil:'Mk2',yildan:2008,yilbitti:2015},{nesil:'Mk3',yildan:2015,yilbitti:2023},{nesil:'Mk4',yildan:2023,yilbitti:2030}],
  },
  'Peugeot': {
    '208':     [{nesil:'208 I',yildan:2012,yilbitti:2019},{nesil:'208 II',yildan:2019,yilbitti:2030}],
    '301':     [{nesil:'301 I',yildan:2012,yilbitti:2020},{nesil:'301 II',yildan:2020,yilbitti:2030}],
    '3008':    [{nesil:'3008 I',yildan:2009,yilbitti:2016},{nesil:'3008 II',yildan:2016,yilbitti:2023},{nesil:'3008 III',yildan:2023,yilbitti:2030}],
  },
  'Dacia': {
    'Duster':  [{nesil:'Duster I',yildan:2010,yilbitti:2017},{nesil:'Duster II',yildan:2017,yilbitti:2023},{nesil:'Duster III',yildan:2023,yilbitti:2030}],
    'Sandero': [{nesil:'Sandero I',yildan:2008,yilbitti:2012},{nesil:'Sandero II',yildan:2012,yilbitti:2020},{nesil:'Sandero III',yildan:2020,yilbitti:2030}],
  },
  'Kia': {
    'Sportage':[{nesil:'Mk3',yildan:2010,yilbitti:2015},{nesil:'Mk4',yildan:2015,yilbitti:2021},{nesil:'Mk5',yildan:2021,yilbitti:2030}],
    'Ceed':    [{nesil:'ED',yildan:2006,yilbitti:2012},{nesil:'JD',yildan:2012,yilbitti:2018},{nesil:'CD',yildan:2018,yilbitti:2030}],
    'Rio':     [{nesil:'UB',yildan:2011,yilbitti:2017},{nesil:'YB',yildan:2017,yilbitti:2030}],
  }
};


function siteIkonHtml(kaynak) {
  var cfg = {
    sahibinden: { bg:'#FF6600', text:'SHB' },
    arabam:     { bg:'#E31837', text:'ARB' },
    letgo:      { bg:'#6B3FA0', text:'LTG' }
  };
  var c = cfg[kaynak] || { bg:'#888', text:(kaynak||'?').substring(0,3).toUpperCase() };
  return '<span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:5px;background:'+c.bg+';color:#fff;font-size:9px;font-weight:700;flex-shrink:0;margin-right:8px;">'+c.text+'</span>';
}

function para(f){ return Number(f).toLocaleString('tr-TR') + ' ₺'; }
function tarih(ts){ var d=new Date(ts); return d.toLocaleDateString('tr-TR')+' '+d.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}); }

function kaydet(){
  chrome.runtime.sendMessage({ action: 'veriKaydet', veri: veri });
}

// ── TARAMA SAYACI ────────────────────────────────────────────────────────────
var taramaSayacInterval = null;
var taramaBekleModu = false;
var ot_interval = null;
// Bekle state - panel.js kendi yönetir
var bekleState = null; // {baseUrl, etiket, bas, bitis, aralik, eklenen}

function taramaSayacGuncelle() {
  chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
    if (!res || !res.tarama) return;
    var td = res.tarama;
    var sayacEl = document.getElementById('tarama-sayac');
    if (!sayacEl) return;

    // Uzun aralik bekleme yönetimi (>25sn için panel devreye girer)
    if (td.aktif && td.bekliyor && td.sonSonraki) {
      var kalanMs = td.sonSonraki - Date.now();
      if (kalanMs <= 500) {
        chrome.runtime.sendMessage({ action: 'devamEt' });
      }
    }

    if (td.aktif) {
      sayacEl.style.display = 'block';
      // Statik grid gizle
      var _sg = document.getElementById('sayac-grid'); if(_sg) _sg.style.display='none';
      if (window._widgetGuncelle) window._widgetGuncelle(td);
      var sc = td.siteSayac || {};

      // Geri sayım — aralik güncelle + ilk kez başlat
      var _aralikSn = td.aralik ? Math.round(td.aralik/1000) : 45;
      if (!window._geriSayimSaniye) window._geriSayimSaniye = {};
      // siteSayac key'lerini iterate et (sahibinden, arabam, letgo, sahibinden_2 vs.)
      var _scKeys = Object.keys(td.siteSayac || {});
      // Geriye dönük uyum: eğer key yoksa 3 siteyi de dene
      if (!_scKeys.length) _scKeys = ['sahibinden','arabam','letgo'];
      _scKeys.forEach(function(key) {
        var sd2 = (td.siteSayac||{})[key] || {};
        // Geri sayım bar: site adına göre temel key bul (sahibinden_2 → sahibinden)
        var sBase = sd2.site || key.replace(/_\d+$/,'');
        if (sd2.bitti) {
          geriSayimDurdur(sBase);
          if (window._geriSayimAktif) window._geriSayimAktif[sBase] = false;
          return;
        }
        if (!td.aktif) return;
        // Site bazlı aralik varsa onu kullan, yoksa global
        var siteAralikSn = sd2.aralik ? Math.round(sd2.aralik/1000) : _aralikSn;
        window._geriSayimSaniye[sBase] = siteAralikSn;
        geriSayimlariDongule(sBase, siteAralikSn);
      });

      function guncelleKutu(prefix, renkSite, siteData) {
  if (!siteData) siteData = {};
  var prefixKisa = prefix.replace('sayac-',''); // sb, ar, lg
  
  function sv(id,v){ var el=document.getElementById(id); if(el) el.textContent=v; }
  function swidth(id,pct){ var el=document.getElementById(id); if(el) el.style.width=Math.min(100,Math.max(0,pct))+'%'; }

  var eklenen    = siteData.eklenen    || 0;
  var guncellenen = siteData.guncellenen || 0;

  // Sayılar
  sv(prefix+'-yeni', eklenen.toLocaleString('tr-TR'));
  sv(prefix+'-gunc', guncellenen > 0 ? '+'+guncellenen : '0');

  // Sayfa
  var pct = 0;
  if (siteData.toplamSayfa) {
    sv(prefix+'-sayfa', (siteData.sayfa||0)+'/'+(siteData.toplamSayfa||'?'));
    pct = siteData.toplamSayfa ? Math.round((siteData.sayfa||0)/siteData.toplamSayfa*100) : 0;
  } else {
    sv(prefix+'-sayfa', (siteData.sayfa||0)+'/? ');
  }

  // Progress bar
  swidth('tup-'+prefixKisa+'-prog', pct);

  // URL kısa göster
  if (siteData.url) {
    try {
      var u = new URL(siteData.url);
      sv(prefix+'-url-kisa', u.hostname.replace('www.',''));
    } catch(e) {}
  }

  // Tüp class ve durum badge
  var tupEl   = document.getElementById('tup-'+prefixKisa);
  var durumEl = document.getElementById('tup-'+prefixKisa+'-durum');
  var durumTxt = document.getElementById(prefix+'-durum-txt');

  if (siteData.bitti) {
    if (tupEl) tupEl.classList.remove('aktif');
    if (durumEl) { durumEl.className='tup-durum-badge bitti'; durumEl.textContent = siteData.yeniden ? (siteData.ilanYok ? '⚠ İlan gelmiyor' : '⏳ Bekliyor') : '✓ Bitti'; }
    if (durumTxt) durumTxt.textContent = siteData.yeniden ? ('Yeniden başlayacak: '+new Date(siteData.yeniden).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})) : (eklenen+' yeni eklendi');
  } else if (siteData.sayfa > 0 || siteData.eklenen > 0) {
    if (tupEl) tupEl.classList.add('aktif');
    if (durumEl) { durumEl.className='tup-durum-badge aktif'; durumEl.textContent='⚡ Aktif'; }
    if (durumTxt) durumTxt.textContent = 'Taranıyor...';
  } else {
    if (tupEl) tupEl.classList.remove('aktif');
    if (durumEl) { durumEl.className='tup-durum-badge'; durumEl.textContent='Bekliyor'; }
    if (durumTxt) durumTxt.textContent = 'Başlıyor...';
  }
}

      // Aynı siteden birden fazla URL olabilir (arabam, arabam_2, arabam_3 gibi)
      // Hepsini toplayarak tek bir siteData nesnesi oluştur
      function _toplamaYap(sitAdi) {
        var birlesik = {eklenen:0, guncellenen:0, sayfa:0, toplamSayfa:0, bitti:true, aralik:0, site:sitAdi, url:''};
        var bulundu = false;
        Object.keys(sc).forEach(function(k) {
          var sd = sc[k];
          if ((sd.site || k.replace(/_\d+$/,'')) !== sitAdi) return;
          bulundu = true;
          birlesik.eklenen    += (sd.eklenen    || 0);
          birlesik.guncellenen += (sd.guncellenen || 0);
          birlesik.sayfa      = Math.max(birlesik.sayfa, sd.sayfa || 0);
          birlesik.toplamSayfa = Math.max(birlesik.toplamSayfa, sd.toplamSayfa || 0);
          if (!sd.bitti) birlesik.bitti = false; // herhangi biri aktifse aktif say
          birlesik.aralik  = birlesik.aralik  || sd.aralik  || 0;
          birlesik.url     = birlesik.url     || sd.url     || '';
        });
        return bulundu ? birlesik : null;
      }
      guncelleKutu('sayac-sb', '#FF6600', _toplamaYap('sahibinden') || sc.sahibinden);
      guncelleKutu('sayac-ar', '#E31837', _toplamaYap('arabam')     || sc.arabam);
      guncelleKutu('sayac-lg', '#6B3FA0', _toplamaYap('letgo')      || sc.letgo);
      siteDurumlariniGuncelle(sc);
      _headerDurGuncelle(true, sc);

      // DB sayısını gerçek zamanlı al — tüm sayaçları güncelle
      chrome.runtime.sendMessage({action:'dbSayisiAl'}, function(r){
        if(chrome.runtime.lastError||!r) return;
        var n = r.sayi||0;
        var dbEl = document.getElementById('sayac-db-toplam');
        if(dbEl) dbEl.textContent = n.toLocaleString('tr-TR');
        var durumEl = document.getElementById('durum-txt');
        if(durumEl && n) durumEl.textContent = n.toLocaleString('tr-TR')+' ilan';
        // Üst istatistik "TAKİP EDİLEN" de güncelle
        var stEl = document.getElementById('st');
        if(stEl) stEl.textContent = n.toLocaleString('tr-TR');
      });

      var toplamEl = document.getElementById('sayac-toplam');
      if (toplamEl) {
        var topEk = td.eklenen||0;
        var topGn = td.guncellenen||0;
        toplamEl.textContent = topEk.toLocaleString('tr-TR');
        var topGuncEl = document.getElementById('sayac-toplam-gunc');
        if (topGuncEl) topGuncEl.textContent = topGn.toLocaleString('tr-TR') + ' güncellendi';
      }

      if (!taramaSayacInterval) {
        taramaSayacInterval = setInterval(function() { taramaSayacGuncelle(); yukle(); }, 10000); // v17fix: 3s→10s piyasa kutusu için
      }
    } else {
      if (taramaBekleModu) {
        // Bekle modunda — her iki interval'ı da durdur
        if (taramaSayacInterval) { clearInterval(taramaSayacInterval); taramaSayacInterval = null; }
        if (ot_interval) { clearInterval(ot_interval); ot_interval = null; }
        return;
      }
      // Gerçekten bitti
      if (taramaSayacInterval) { clearInterval(taramaSayacInterval); taramaSayacInterval = null; }
      ['sb','ar','lg'].forEach(function(p) {
        var d = document.getElementById('sayac-'+p+'-durum');
        if (d && d.textContent === 'Taranıyor...') {
          d.textContent = '✓ Tamamlandı';
          d.style.color = 'var(--grn)';
        }
      });
      setTimeout(function() {
        var sayacEl2 = document.getElementById('tarama-sayac');
        if (sayacEl2) sayacEl2.style.display = 'none';
      }, 5000);
    }
  });
}

var _sonYukleme = 0;
function yukle(zorla){
  taramaSayacGuncelle();
  var simdi = Date.now();
  if (!zorla && (simdi - _sonYukleme) < 60000 && veri.length > 0) {
    goster(); return;
  }
  _sonYukleme = simdi;
  takipYukle(function() {
    chrome.runtime.sendMessage({action:'veriAl'}, function(r){
      if (chrome.runtime.lastError) return;
      if (!r) return;
      veri = r.veri || [];
      document.getElementById('durum-txt').textContent = veri.length ? veri.length+' ilan' : '';
      // Veritabanı toplam sayısını tarama kutusuna da yaz
      var dbToplam = document.getElementById('sayac-db-toplam');
      if (dbToplam) dbToplam.textContent = veri.length.toLocaleString('tr-TR');
      // Başlık sayacını da güncelle
      var durumTxt = document.getElementById('durum-txt');
      if (durumTxt) durumTxt.textContent = veri.length ? veri.length.toLocaleString('tr-TR')+' ilan' : '';
      olusturEtiketSec();
      olusturMarkaSec();
      olusturKasaSec();
      goster();
    });
  });
}

function kaydet(){} // IndexedDB kullanılıyor, direkt kayıt yok

function olusturEtiketSec() {
  var etiketler = {};
  veri.forEach(function(i){ if(i.etiket) etiketler[i.etiket] = (etiketler[i.etiket]||0)+1; });
  var sel = document.getElementById('f-etiket');
  if (!sel) return;
  var secili = sel.value;
  sel.innerHTML = '<option value="">Tüm Gruplar</option>';
  Object.keys(etiketler).sort().forEach(function(e){
    var o = document.createElement('option');
    o.value = e; o.textContent = e + ' (' + etiketler[e] + ')';
    if (e === secili) o.selected = true;
    sel.appendChild(o);
  });
}

function olusturMarkaSec() {
  var etiketFlt = document.getElementById('f-etiket') ? document.getElementById('f-etiket').value : '';
  var markalar = {};
  veri.forEach(function(i){
    if(i.marka && (!etiketFlt || i.etiket === etiketFlt)) markalar[i.marka] = true;
  });
  var sel = document.getElementById('f-marka');
  var secili = sel.value;
  sel.innerHTML = '<option value="">Tüm Markalar</option>';
  Object.keys(markalar).sort().forEach(function(m){
    var o = document.createElement('option');
    o.value = m; o.textContent = m;
    if (m === secili) o.selected = true;
    sel.appendChild(o);
  });
}

function olusturKasaSec() {
  var marka = document.getElementById('f-marka').value;
  var sel = document.getElementById('f-kasa');
  var secili = sel.value;
  sel.innerHTML = '<option value="">Tüm Kasalar</option>';
  if (!marka || !KASA_DB[marka]) {
    sel.disabled = true; return;
  }
  sel.disabled = false;
  var modeller = KASA_DB[marka];
  Object.keys(modeller).forEach(function(model){
    modeller[model].forEach(function(k){
      var o = document.createElement('option');
      o.value = model+'|'+k.nesil+'|'+k.yildan+'|'+k.yilbitti;
      o.textContent = model + ' — ' + k.nesil + ' (' + k.yildan + '-' + (k.yilbitti >= 2030 ? 'günümüz' : k.yilbitti) + ')';
      if (o.value === secili) o.selected = true;
      sel.appendChild(o);
    });
  });
}

var _aktifSekme = 'liste';
var _minDegisim = 0;
var _degFltVal = '';
var _secilenIller = {}; // seçili iller seti (boşsa = tümü)
var _ILLER = ['Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kilis', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Şanlıurfa', 'Siirt', 'Sinop', 'Şırnak', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak'];
var _sayfaOffset = 0;       // Gösterilen ilan sayısı (sayfalama)
var _SAYFA_BOYUTU = 50;     // İlk yükleme / her adım
var _gosterTimeout = null;  // Debounce için
// ── Site Bazlı Kontrol ────────────────────────────────────────────────────────
var siteDurum = { sb: 'bos', ar: 'bos', lg: 'bos' }; // bos|taranıyor|beklemede|bitti

function siteKontrol(btn) {
  var prefix = btn.getAttribute('data-site');
  var durum = siteDurum[prefix];
  
  if (durum === 'taranıyor') {
    // Beklet
    siteDurum[prefix] = 'beklemede';
    chrome.runtime.sendMessage({ action: 'siteBeklet', site: prefix });
    siteButonGuncelle(prefix);
  } else if (durum === 'beklemede') {
    // Devam ettir
    siteDurum[prefix] = 'taranıyor';
    chrome.runtime.sendMessage({ action: 'siteDevam', site: prefix });
    siteButonGuncelle(prefix);
  }
}

function siteButonGuncelle(prefix) {
  var btn = document.getElementById('btn-site-' + prefix);
  if (!btn) return;
  var durum = siteDurum[prefix];
  var renkler = { sb: '#FF6600', ar: '#E31837', lg: '#6B3FA0' };
  var renk = renkler[prefix];
  
  if (durum === 'taranıyor') {
    btn.style.display = '';
    btn.textContent = '⏸ Beklet';
    btn.style.background = 'transparent';
    btn.style.color = renk;
    btn.style.borderColor = renk;
  } else if (durum === 'beklemede') {
    btn.style.display = '';
    btn.textContent = '▶ Devam';
    btn.style.background = renk;
    btn.style.color = '#fff';
    btn.style.borderColor = renk;
  } else {
    btn.style.display = 'none';
  }
}

function siteDurumlariniGuncelle(siteSayac) {
  ['sb','ar','lg'].forEach(function(prefix) {
    var siteAd = prefix === 'sb' ? 'sahibinden' : prefix === 'ar' ? 'arabam' : 'letgo';
    var sd = (siteSayac || {})[siteAd] || {};
    
    if (sd.bitti) {
      if (siteDurum[prefix] !== 'bos') siteDurum[prefix] = 'bitti';
    } else if (sd.sayfa > 0 || sd.eklenen > 0) {
      if (siteDurum[prefix] !== 'beklemede') siteDurum[prefix] = 'taranıyor';
    }
    siteButonGuncelle(prefix);
  });
}

function guncelleGlobalAralikDurum() {
  var satirlar = document.querySelectorAll('#p-manuel-url-listesi > div');
  var globalDiv = document.getElementById('global-aralik-div');
  var globalSel = document.getElementById('p-inp-aralik');
  var durum = document.getElementById('global-aralik-durum');
  if (!globalDiv || !globalSel) return;

  // URL girilmiş satırları say
  var doluSatirlar = Array.from(satirlar).filter(function(div) {
    var u = div.querySelector('.manuel-url-inp');
    return u && u.value.trim().length > 5;
  });

  if (!doluSatirlar.length) {
    // Hiç URL yok — global aktif
    globalSel.disabled = false;
    globalDiv.style.opacity = '1';
    if (durum) { durum.textContent = ''; durum.style.color = 'var(--grn)'; }
    return;
  }

  // Herhangi bir dolu satırda özel aralik var mı?
  var ozelAralikVar = doluSatirlar.some(function(div) {
    var sel = div.querySelector('.manuel-aralik-inp');
    return sel && parseInt(sel.value) > 0;
  });

  // Tüm dolu satırlarda özel aralik var mı?
  var hepsiOzel = doluSatirlar.every(function(div) {
    var sel = div.querySelector('.manuel-aralik-inp');
    return sel && parseInt(sel.value) > 0;
  });

  if (hepsiOzel) {
    globalSel.disabled = true;
    globalDiv.style.opacity = '0.35';
    if (durum) {
      durum.textContent = '⊘ Devre dışı';
      durum.style.color = 'var(--red)';
    }
  } else if (ozelAralikVar) {
    var kacGlobal = doluSatirlar.filter(function(div) {
      var sel = div.querySelector('.manuel-aralik-inp');
      return !sel || parseInt(sel.value) === 0;
    }).length;
    globalSel.disabled = false;
    globalDiv.style.opacity = '1';
    if (durum) {
      durum.textContent = '✓ ' + kacGlobal + ' site kullanıyor';
      durum.style.color = 'var(--grn)';
    }
  } else {
    globalSel.disabled = false;
    globalDiv.style.opacity = '1';
    if (durum) {
      durum.textContent = '✓ Tüm siteler kullanıyor';
      durum.style.color = 'var(--grn)';
    }
  }
}

function sekmeSec(sekme) {
  _aktifSekme = sekme;
  _sayfaOffset = 0;
  goster();
}

// Filtreler değişince offset sıfırla + debounce ile goster çağır
function filtreDegisti() {
  _sayfaOffset = 0;
  if (_gosterTimeout) clearTimeout(_gosterTimeout);
  _gosterTimeout = setTimeout(goster, 50);
}

// ── Şehir Filtresi ────────────────────────────────────────────────────────────
function sehirPanelAc() {
  var modal = document.getElementById('sehir-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  ilButonlariniOlustur('');
  document.getElementById('il-ara').value = '';
}

function sehirPanelKapat() {
  var modal = document.getElementById('sehir-modal');
  if (modal) modal.style.display = 'none';
}

function ilButonlariniOlustur(filtreTxt) {
  var kapsam = document.getElementById('il-butonlar');
  if (!kapsam) return;
  var html = '';
  _ILLER.forEach(function(il) {
    if (filtreTxt && il.toLowerCase().indexOf(filtreTxt.toLowerCase()) === -1) return;
    var secili = !!_secilenIller[il];
    var bg = secili ? 'var(--blu)' : 'var(--yuz)';
    var clr = secili ? '#fff' : 'var(--txt)';
    var brd = secili ? 'var(--blu)' : 'var(--brd2)';
    html += '<button data-il-btn data-il="'+il+'" style="padding:6px 12px;border-radius:20px;border:1px solid '+brd+';font-size:12px;cursor:pointer;font-family:inherit;background:'+bg+';color:'+clr+'">'+(secili?'✓ ':'')+il+'</button>';
  });
  kapsam.innerHTML = html;
}

function ilToggle(il) {
  if (_secilenIller[il]) delete _secilenIller[il];
  else _secilenIller[il] = true;
  // Butonu güncelle
  var btn = document.querySelector('[data-il="' + il + '"]');
  if (btn) {
    var secili = !!_secilenIller[il];
    btn.style.background = secili ? 'var(--blu)' : 'var(--yuz)';
    btn.style.color = secili ? '#fff' : 'var(--txt)';
    btn.style.borderColor = secili ? 'var(--blu)' : 'var(--brd2)';
    btn.textContent = (secili ? '✓ ' : '') + il;
  }
}

function tumIlleriSec() {
  _ILLER.forEach(function(il){ _secilenIller[il] = true; });
  ilButonlariniOlustur(document.getElementById('il-ara').value);
}

function hepsiniKaldir() {
  _secilenIller = {};
  ilButonlariniOlustur(document.getElementById('il-ara').value);
}

function illeriFiltrele(txt) {
  ilButonlariniOlustur(txt);
}

function sehirFiltreyiUygula() {
  sehirPanelKapat();
  // Etiket güncelle
  var secSayisi = Object.keys(_secilenIller).length;
  var lbl = document.getElementById('sehir-filtre-lbl');
  if (lbl) {
    if (secSayisi === 0 || secSayisi === _ILLER.length) {
      lbl.textContent = 'Tüm Şehirler';
      _secilenIller = {};
    } else if (secSayisi === 1) {
      lbl.textContent = Object.keys(_secilenIller)[0];
    } else {
      lbl.textContent = secSayisi + ' Şehir';
    }
    // Aktif filtre varsa butonu vurgula
    document.getElementById('btn-sehir-filtre').style.background = secSayisi > 0 && secSayisi < _ILLER.length ? 'var(--blu)' : 'var(--yuz)';
    document.getElementById('btn-sehir-filtre').style.color = secSayisi > 0 && secSayisi < _ILLER.length ? '#fff' : 'var(--txt)';
  }
  goster();
}

// Event delegation — şehir + site kontrol butonları
document.addEventListener('click', function(e) {
  // Şehir il butonları
  var ilBtn = e.target.closest('[data-il-btn]');
  if (ilBtn) { ilToggle(ilBtn.getAttribute('data-il')); return; }

  // Site beklet/devam butonları
  var siteBtn = e.target.closest('[data-site-btn]');
  if (siteBtn) { siteKontrol(siteBtn); return; }

  // Modal dışına tıklayınca kapat
  var modal = document.getElementById('sehir-modal');
  if (modal && modal.style.display === 'flex' && e.target === modal) {
    sehirPanelKapat();
  }
});

function flash(m){
  var e=document.getElementById('flash');
  e.textContent=m; e.classList.add('goster');
  setTimeout(function(){e.classList.remove('goster');},2500);
}

function fiyatGuncelle(id){
  var inp=document.getElementById('g-'+id);
  var f=parseInt(inp.value);
  if(!f||isNaN(f)){flash('Geçerli fiyat girin!');return;}
  var il=veri.find(function(i){return i.id===id;});
  if(!il)return;
  var eskiFiyat = il.gecmis[il.gecmis.length-1].fiyat;
  il.gecmis.push({fiyat:f,tarih:Date.now()});
  kaydet(); inp.value='';
  if (f < eskiFiyat) {
    var fark = eskiFiyat - f;
    flash('✓ Fiyat güncellendi — ▼ '+fark.toLocaleString('tr-TR')+' ₺ düştü!');
  } else {
    flash('✓ Fiyat güncellendi');
  }
  goster();
}

function ilanSil(id){
  if(!confirm('Bu ilan silinsin mi?'))return;
  veri=veri.filter(function(i){return i.id!==id;});
  kaydet(); goster();
}

function hepsiniSil(){
  if(!confirm('Tüm ilanlar silinsin mi?'))return;
  veri=[]; kaydet(); goster();
}

function rozet(g){
  if(!g||g.length<2)return '<span class="rozet r-yeni">Yeni</span>';
  var sonF=parseInt(g[g.length-1].fiyat)||0;
  var oncF=parseInt(g[g.length-2].fiyat)||0;
  if(!sonF)return '<span class="rozet r-yeni">Yeni</span>';
  if(!oncF)return '<span class="rozet r-ayni">Değişmedi</span>';
  var f=sonF-oncF;
  var p=(Math.abs(f)/oncF*100).toFixed(1);
  if(f<0)return '<span class="rozet r-indi">▼ '+Math.abs(f).toLocaleString('tr-TR')+' ₺ ('+p+'%)</span>';
  if(f>0)return '<span class="rozet r-yuk">▲ '+f.toLocaleString('tr-TR')+' ₺ ('+p+'%)</span>';
  return '<span class="rozet r-ayni">Değişmedi</span>';
}

function kasaBilgisi(il) {
  if (!il.marka || !il.yil || !KASA_DB[il.marka]) return '';
  var modeller = KASA_DB[il.marka];
  // Seri adından model bul
  var bulunan = null;
  Object.keys(modeller).forEach(function(model) {
    if ((il.seri||'').toLowerCase().indexOf(model.toLowerCase()) !== -1 ||
        (il.ad||'').toLowerCase().indexOf(model.toLowerCase()) !== -1) {
      modeller[model].forEach(function(k) {
        if (il.yil >= k.yildan && il.yil <= k.yilbitti) bulunan = k.nesil;
      });
    }
  });
  return bulunan ? '<span class="kasa-badge">'+bulunan+'</span>' : '';
}

function goster(){
  // Açık piyasa kutularını koru
  var _acikPiyasalar = {};
  document.querySelectorAll('[id^="pr-sonuc-"]').forEach(function(el){
    if(el.style.display !== 'none' && el.innerHTML){
      _acikPiyasalar[el.id] = el.innerHTML;
    }
  });

  var ara=(document.getElementById('ara').value||'').toLowerCase();
  var sir=document.getElementById('f-siralama').value;
  var kaynak=(document.getElementById('f-kaynak')||{value:''}).value;
  var markaFlt=document.getElementById('f-marka').value;
  var kasaFlt=document.getElementById('f-kasa').value;
  var minF=parseInt(document.getElementById('f-min').value)||0;
  var maxF=parseInt(document.getElementById('f-max').value)||999999999;
  var etiketFlt=document.getElementById('f-etiket')?document.getElementById('f-etiket').value:'';
  var el=document.getElementById('liste');
  var sek=_aktifSekme||'degisim';

  // İstatistikler (hafif — sadece sayılar)
  var dt=0,dy=0,da=0;
  veri.forEach(function(i){
    if(i.gecmis.length<2)return;
    var f=i.gecmis[i.gecmis.length-1].fiyat-i.gecmis[i.gecmis.length-2].fiyat;
    if(f<0)dt++;else if(f>0)dy++;else da++;
  });
  document.getElementById('st').textContent=veri.length;
  document.getElementById('sd').textContent=dt;
  document.getElementById('sy').textContent=dy;
  document.getElementById('sa').textContent=da;

  if(!veri.length){
    el.innerHTML='<div class="bos">Henüz ilan yok.<br>Sahibinden.com ilan listesini açın.</div>';
    return;
  }

  // İlan kart HTML — sadece gerektiğinde çağrılır
  function ilanKartHtml(il){
    var son=il.gecmis[il.gecmis.length-1];
    var sonF = il.gecmis[il.gecmis.length-1];
    var oncF = il.gecmis.length>1 ? il.gecmis[il.gecmis.length-2] : null;
    var sonFiyat = sonF ? (parseInt(sonF.fiyat)||0) : 0;
    var oncFiyat = oncF ? (parseInt(oncF.fiyat)||0) : 0;
    var fark = (sonFiyat&&oncFiyat) ? sonFiyat-oncFiyat : 0;
    var cls=fark<0?'indi':fark>0?'yukseldi':'';
    var gecmisArr=[].concat(il.gecmis).reverse();
    var di=0;
    var gecmis=gecmisArr.slice(0,6).map(function(g,i){
      var onceki=gecmisArr[i+1];
      var gF=parseInt(g.fiyat)||0;
      var oF=onceki?(parseInt(onceki.fiyat)||0):0;
      var deg=onceki&&gF&&oF&&gF!==oF;
      var fs='',sc='normal';
      if(deg){
        var d2=gF-oF;
        var pct=(Math.abs(d2)/oF*100).toFixed(1);
        fs=d2<0?'<span class="gec-fark">▼ '+Math.abs(d2).toLocaleString('tr-TR')+' ₺ (%'+pct+')</span>':'<span class="gec-fark artti">▲ '+d2.toLocaleString('tr-TR')+' ₺ (%'+pct+')</span>';
        sc='degisti-'+Math.min(di,3);di++;
      }
      return '<div class="gec-satir '+sc+'"><span class="gec-tarih">'+tarih(g.tarih)+'</span>'+
        '<span style="display:flex;align-items:center;gap:4px"><span style="font-weight:'+(i===0?600:400)+'">'+(gF?para(gF):'—')+'</span>'+fs+'</span></div>';
    }).join('');
    var urlStr=il.url?'<div class="kart-url"><a href="'+il.url+'" target="_blank">'+il.url+'</a></div>':'';
    // Meta satırı: marka · model · yıl · km · yakıt · vites
    var metaParcalar=[];
    if(il.marka) metaParcalar.push('<strong>'+il.marka+'</strong>');
    if(il.seri && il.seri!==il.marka) metaParcalar.push(il.seri);
    if(il.model && il.model!==il.seri) metaParcalar.push(il.model);
    if(il.yil) metaParcalar.push(il.yil);
    if(il.km) metaParcalar.push(il.km.toLocaleString?il.km.toLocaleString('tr-TR')+' km':il.km+' km');
    if(il.yakit) metaParcalar.push(il.yakit);
    if(il.vites) metaParcalar.push(il.vites);
    var meta=metaParcalar.length?'<span class="meta"> · '+metaParcalar.join(' · ')+'</span>':'';
    var kasa=kasaBilgisi(il);
    var si=siteIkonHtml(il.kaynak);
    var ta=!!_takipSet[il.id];
    var tb='<button title="'+(ta?'Takipten çıkar':'Takibe al')+'" style="padding:3px 7px;font-size:14px;background:transparent;border:none;cursor:pointer;color:'+(ta?'#f59e0b':'var(--mut)')+'" data-action="takip" data-id="'+il.id+'">'+(ta?'★':'☆')+'</button>';
    return '<div class="kart '+cls+(ta?' takipte':'')+'" style="'+(ta?'border-left:3px solid #f59e0b;':'')+'">' +
      '<div class="kart-ust">'+si+'<div class="kart-ad" style="flex:1">'+adGoster(il)+' '+meta+'</div>'+tb+
      '<button class="kirmizi" style="padding:3px 9px;font-size:11px;white-space:nowrap" data-action="sil" data-id="'+il.id+'">Sil</button></div>'+
      (kasa?'<div style="margin-bottom:6px">'+kasa+'</div>':'')+urlStr+
      '<div class="fiyat-satir"><span class="fiyat">'+para(son.fiyat)+'</span>'+rozet(il.gecmis)+
        '<button class="pr-btn" data-action="piyasa" data-id="'+il.id+'"'+
          ' data-marka="'+(il.marka||'').replace(/"/g,"&quot;")+'"'+
          ' data-seri="'+(il.seri||'').replace(/"/g,"&quot;")+'"'+
          ' data-yil="'+(il.yil||0)+'"'+
          ' data-fiyat="'+(sonFiyat||0)+'">📊 Piyasa</button>'+
      '</div>'+
      '<div id="pr-sonuc-'+il.id+'" style="display:none"></div>'+
      '<div class="gec"><div class="gec-baslik">Fiyat geçmişi</div>'+gecmis+'</div>'+
      '<div class="guncelle"><input type="number" id="g-'+il.id+'" placeholder="Yeni fiyatı girin (₺)">'+
      '<button class="mavi" style="white-space:nowrap" data-action="guncelle" data-id="'+il.id+'">Güncelle</button></div>'+
      '</div>';
  }

  // Filtre uygula — sadece aktif sekme için gereken listeyi hazırla
  function uygulaSort(liste, srt) {
    if(!srt||srt==='tarih-desc') liste.sort(function(a,b){return b.gecmis[b.gecmis.length-1].tarih-a.gecmis[a.gecmis.length-1].tarih;});
    else if(srt==='tarih-asc') liste.sort(function(a,b){return a.gecmis[a.gecmis.length-1].tarih-b.gecmis[b.gecmis.length-1].tarih;});
    else if(srt==='ucuz') liste.sort(function(a,b){return a.gecmis[a.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-1].fiyat;});
    else if(srt==='pahali') liste.sort(function(a,b){return b.gecmis[b.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-1].fiyat;});
    else if(srt==='marka') liste.sort(function(a,b){return(a.marka||a.ad||'').localeCompare(b.marka||b.ad||'','tr');});
    else if(srt==='model') liste.sort(function(a,b){return(a.seri||a.ad||'').localeCompare(b.seri||b.ad||'','tr');});
    else if(srt==='yil-yeni') liste.sort(function(a,b){return(b.yil||0)-(a.yil||0);});
    else if(srt==='km-az') liste.sort(function(a,b){return(parseInt((a.km||'').replace(/\D/g,''))||0)-(parseInt((b.km||'').replace(/\D/g,''))||0);});
    return liste;
  }

  function filtrele(kaynak_liste){
    var r=kaynak_liste.slice();
    if(kaynak)  r=r.filter(function(i){return(i.kaynak||'sahibinden')===kaynak;});
    if(etiketFlt) r=r.filter(function(i){return(i.etiket||'')===etiketFlt;});
    if(ara)     r=r.filter(function(i){return(i.ad||'').toLowerCase().indexOf(ara)!==-1;});
    if(markaFlt)r=r.filter(function(i){return(i.marka||'')===markaFlt;});
    if(kasaFlt){
      var pts=kasaFlt.split('|');
      var km=pts[0],yn=parseInt(pts[2]),yb=parseInt(pts[3]);
      r=r.filter(function(i){return i.yil>=yn&&i.yil<=yb&&((i.seri||'').toLowerCase().indexOf(km.toLowerCase())!==-1||(i.ad||'').toLowerCase().indexOf(km.toLowerCase())!==-1);});
    }
    r=r.filter(function(i){var f=i.gecmis[i.gecmis.length-1].fiyat;return f>=minF&&f<=maxF;});
    // Şehir filtresi
    var secIller=Object.keys(_secilenIller);
    if(secIller.length>0){
      r=r.filter(function(i){
        var s=(i.sehir||'').toLowerCase();
        if(!s){
          // Başlıktan şehir bul
          var ad=(i.ad||'').toLowerCase();
          return secIller.some(function(il){ return ad.indexOf(il.toLowerCase())!==-1; });
        }
        return secIller.some(function(il){ return s.indexOf(il.toLowerCase())!==-1; });
      });
    }
    return r;
  }

  function sirala(r){
    if(sir==='ucuz') r.sort(function(a,b){return a.gecmis[a.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-1].fiyat;});
    else if(sir==='pahali') r.sort(function(a,b){return b.gecmis[b.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-1].fiyat;});
    else if(sir==='indi') r.sort(function(a,b){var fa=a.gecmis.length>1?a.gecmis[a.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-2].fiyat:0,fb=b.gecmis.length>1?b.gecmis[b.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-2].fiyat:0;return fa-fb;});
    else if(sir==='yil-yeni') r.sort(function(a,b){return(b.yil||0)-(a.yil||0);});
    else if(sir==='yil-eski') r.sort(function(a,b){return(a.yil||0)-(b.yil||0);});
    else if(sir==='km-az') r.sort(function(a,b){return(parseInt((a.km||'').replace(/\D/g,''))||0)-(parseInt((b.km||'').replace(/\D/g,''))||0);});
    else if(sir==='km-cok') r.sort(function(a,b){return(parseInt((b.km||'').replace(/\D/g,''))||0)-(parseInt((a.km||'').replace(/\D/g,''))||0);});
    else if(sir==='ad-az') r.sort(function(a,b){return(a.ad||'').localeCompare(b.ad||'','tr');});
    else if(sir==='marka-az') r.sort(function(a,b){return(a.marka||'').localeCompare(b.marka||'','tr');});
    return r;
  }

  // ── Sekme butonları (her zaman göster) ───────────────────────────────
  var simdiMs=Date.now();
  var ks=48*60*60*1000;
  // Hızlı sayım — sadece sayı, render değil
  var degSayisi=veri.filter(function(i){
    return i.gecmis.length>1&&i.gecmis[i.gecmis.length-1].fiyat!==i.gecmis[i.gecmis.length-2].fiyat&&(simdiMs-i.gecmis[i.gecmis.length-1].tarih)<ks;
  }).length;
  var takipSayisi=veri.filter(function(i){return !!_takipSet[i.id];}).length;

  function sBtn(s,lbl,aktifRenk){
    var ak=(sek===s);
    return '<button data-sekme-btn="'+s+'" style="padding:7px 14px;border-radius:6px 6px 0 0;font-size:12px;font-weight:600;cursor:pointer;border:1px solid #444;border-bottom:none;transition:background 0.15s;background:'+(ak?(aktifRenk||'var(--blu,#185FA5)'):'#2a2a2a')+';color:#fff">'+lbl+'</button>';
  }

  // Sıralama seçici — tüm sekmelerde kullanılır
  function srtSel(id, secili, ekSecenek) {
    var ops = [
      ['tarih-desc','📅 Tarih (Yeni→Eski)'],['tarih-asc','📅 Tarih (Eski→Yeni)'],
      ['ucuz','💰 Ucuzdan Pahalıya'],['pahali','💸 Pahalıdan Ucuya'],
      ['marka','🏷 Markaya Göre'],['model','🚗 Modele Göre'],
      ['yil-yeni','📆 Yıl (Yeni→Eski)'],['km-az','🛣️ KM (Az→Çok)']
    ];
    if(ekSecenek) ekSecenek.forEach(function(e){ops.push(e);});
    return '<select id="'+id+'" style="font-size:11px;padding:4px 8px;border:1px solid var(--brd2);border-radius:6px;background:var(--yuz);color:var(--txt);cursor:pointer">'+
      ops.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===secili?' selected':'')+'>'+o[1]+'</option>';}).join('')+
    '</select>';
  }

  var _srtDeg  = (document.getElementById('srt-degisim')||{value:''}).value||'';
  var _srtTakip= (document.getElementById('srt-takip')  ||{value:'tarih-desc'}).value||'tarih-desc';
  var _srtGnc  = (document.getElementById('srt-guncel') ||{value:'tarih-desc'}).value||'tarih-desc';
  var _srtList = (document.getElementById('srt-liste')  ||{value:'tarih-desc'}).value||'tarih-desc';

  var sekmeButonlari =
    '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
    sBtn('degisim','⚡ Değişenler ('+degSayisi+')') +
    sBtn('takip','★ Takip'+(takipSayisi?' ('+takipSayisi+')':''),'#f59e0b') +
    sBtn('guncel','🕐 Yeni Eklenenler') +
    sBtn('liste','📋 Tüm Liste') +
    '</div>';

  var sekmeFiltre = '<div style="margin-left:auto;display:flex;align-items:center;gap:6px">' +
    (sek==='degisim' ? srtSel('srt-degisim', _srtDeg, [
      ['indi','▼ Yalnız İnenler'],['yukseldi','▲ Yalnız Yükselenler'],
      ['inis-miktari','📉 En Çok İnen'],['yukselis-miktari','📈 En Çok Yükselen']
    ]) : '') +
    (sek==='takip'  ? srtSel('srt-takip',   _srtTakip) : '') +
    (sek==='guncel' ? srtSel('srt-guncel',   _srtGnc)   : '') +
    (sek==='liste'  ? srtSel('srt-liste',    _srtList)  : '') +
    '</div>';

  var sekmeBar = '<div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:14px;border-bottom:2px solid var(--brd);padding-bottom:8px">' +
    sekmeButonlari + sekmeFiltre + '</div>';

  // ── İçerik — sadece aktif sekme render edilir ─────────────────────────
  var icerik='';

  if(sek==='takip'){
    var tl=filtrele(veri).filter(function(i){return !!_takipSet[i.id];});
    uygulaSort(tl, _srtTakip);
    icerik=tl.length
      ?'<div style="border-left:3px solid #f59e0b;border-radius:8px;padding:10px 14px;background:rgba(245,158,11,0.04)">'+sayfala(tl.map(ilanKartHtml),tl.length)+'</div>'
      :'<div class="bos" style="padding:30px;text-align:center">★ Henüz takibe aldığınız ilan yok.<br><small style="color:var(--mut)">İlan kartındaki ☆ butonuna basarak takibe alabilirsiniz.</small></div>';

  } else if(sek==='guncel'){
    var gl=filtrele(veri).slice();
    if(_srtGnc && _srtGnc!=='tarih-desc') uygulaSort(gl, _srtGnc);
    else gl.sort(function(a,b){return b.gecmis[0].tarih-a.gecmis[0].tarih;});
    document.getElementById('sonuc-sayisi').textContent=gl.length!==veri.length?gl.length+' sonuç':'';
    icerik=gl.length
      ?sayfala(gl.map(ilanKartHtml),gl.length)
      :'<div class="bos">Sonuç bulunamadı.</div>';

  } else if(sek==='liste'){
    var ll=filtrele(veri).slice();
    uygulaSort(ll, _srtList);
    document.getElementById('sonuc-sayisi').textContent=ll.length!==veri.length?ll.length+' sonuç':'';
    icerik=ll.length?sayfala(ll.map(ilanKartHtml),ll.length):'<div class="bos">Filtreye uyan ilan bulunamadı.</div>';

  } else {
    // degisim sekmesi — varsayılan
    var degFltVal=_degFltVal;
    var minDegisim=_minDegisim;
    var dl=filtrele(veri).filter(function(i){
      if(i.gecmis.length<2)return false;
      var f1=parseInt(i.gecmis[i.gecmis.length-1].fiyat)||0;
      var f2=parseInt(i.gecmis[i.gecmis.length-2].fiyat)||0;
      if(!f1||!f2)return false;
      var fark=f1-f2;
      if(fark===0)return false;
      if(Math.abs(fark) < minDegisim) return false;
      if((degFltVal==='indi'||degFltVal==='inis-miktari')&&fark>=0)return false;
      if((degFltVal==='yukseldi'||degFltVal==='yukselis-miktari')&&fark<=0)return false;
      return(simdiMs-i.gecmis[i.gecmis.length-1].tarih)<ks;
    });

    if(degFltVal==='ucuz') dl.sort(function(a,b){return a.gecmis[a.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-1].fiyat;});
    else if(degFltVal==='pahali') dl.sort(function(a,b){return b.gecmis[b.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-1].fiyat;});
    else if(degFltVal==='tarih-eski') dl.sort(function(a,b){return a.gecmis[a.gecmis.length-1].tarih-b.gecmis[b.gecmis.length-1].tarih;});
    else if(degFltVal==='marka') dl.sort(function(a,b){return(a.marka||a.ad||'').localeCompare(b.marka||b.ad||'','tr');});
    else if(degFltVal==='model') dl.sort(function(a,b){return(a.seri||a.ad||'').localeCompare(b.seri||b.ad||'','tr');});
    else if(degFltVal==='inis-miktari') dl.sort(function(a,b){return(a.gecmis[a.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-2].fiyat)-(b.gecmis[b.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-2].fiyat);});
    else if(degFltVal==='yukselis-miktari') dl.sort(function(a,b){return(b.gecmis[b.gecmis.length-1].fiyat-b.gecmis[b.gecmis.length-2].fiyat)-(a.gecmis[a.gecmis.length-1].fiyat-a.gecmis[a.gecmis.length-2].fiyat);});
    else dl.sort(function(a,b){return b.gecmis[b.gecmis.length-1].tarih-a.gecmis[a.gecmis.length-1].tarih;});

    var degBaslik='<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px">'+
      '<div style="font-size:13px;font-weight:600;color:#16a34a">⚡ Son 48 Saatte Değişenler <span style="background:#22c55e;color:#fff;font-size:11px;padding:2px 8px;border-radius:10px;margin-left:6px">'+dl.length+'</span></div>'+
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+
        '<div style="display:flex;align-items:center;gap:4px">'+
          '<span style="font-size:11px;color:var(--mut)">Min değişim:</span>'+
          '<select id="f-min-degisim" style="font-size:11px;padding:3px 6px;border:1px solid var(--brd2);border-radius:5px;background:var(--yuz);cursor:pointer;color:var(--txt)">'+
            '<option value="0"'+(minDegisim===0?' selected':'')+'>Hepsi</option>'+
            '<option value="5000"'+(minDegisim===5000?' selected':'')+'>5.000 ₺</option>'+
            '<option value="10000"'+(minDegisim===10000?' selected':'')+'>10.000 ₺</option>'+
            '<option value="15000"'+(minDegisim===15000?' selected':'')+'>15.000 ₺</option>'+
            '<option value="20000"'+(minDegisim===20000?' selected':'')+'>20.000 ₺</option>'+
            '<option value="25000"'+(minDegisim===25000?' selected':'')+'>25.000 ₺</option>'+
            '<option value="30000"'+(minDegisim===30000?' selected':'')+'>30.000 ₺ ✓</option>'+
            '<option value="35000"'+(minDegisim===35000?' selected':'')+'>35.000 ₺</option>'+
            '<option value="50000"'+(minDegisim===50000?' selected':'')+'>50.000 ₺</option>'+
            '<option value="100000"'+(minDegisim===100000?' selected':'')+'>100.000 ₺</option>'+
          '</select>'+
        '</div>'+
        '<select id="f-degisim-srt" style="font-size:11px;padding:3px 8px;border:1px solid var(--brd2);border-radius:5px;background:var(--yuz);cursor:pointer">'+
          '<option value="">Tarih (Yeni→Eski)</option>'+
          '<option value="indi"'+(degFltVal==='indi'?' selected':'')+'>▼ Yalnız İnenler</option>'+
          '<option value="yukseldi"'+(degFltVal==='yukseldi'?' selected':'')+'>▲ Yalnız Yükselenler</option>'+
          '<option value="ucuz"'+(degFltVal==='ucuz'?' selected':'')+'>💰 Ucuzdan Pahalıya</option>'+
          '<option value="pahali"'+(degFltVal==='pahali'?' selected':'')+'>💸 Pahalıdan Ucuya</option>'+
          '<option value="tarih-eski"'+(degFltVal==='tarih-eski'?' selected':'')+'>📅 Tarih (Eski→Yeni)</option>'+
          '<option value="marka"'+(degFltVal==='marka'?' selected':'')+'>🏷 Markaya Göre</option>'+
          '<option value="model"'+(degFltVal==='model'?' selected':'')+'>🚗 Modele Göre</option>'+
          '<option value="inis-miktari"'+(degFltVal==='inis-miktari'?' selected':'')+'>📉 En Çok İnen</option>'+
          '<option value="yukselis-miktari"'+(degFltVal==='yukselis-miktari'?' selected':'')+'>📈 En Çok Yükselen</option>'+
        '</select>'+
      '</div>'+
    '</div>';

    if(!dl.length){
      icerik='<div class="bos" style="padding:20px;text-align:center">Son 48 saatte fiyat değişimi yok.</div>';
    } else {
      icerik='<div style="background:linear-gradient(90deg,rgba(34,197,94,0.06),transparent);border-left:3px solid #22c55e;border-radius:8px;padding:10px 14px">'+
        degBaslik+sayfala(dl.map(ilanKartHtml),dl.length)+'</div>';
    }
  }

  // Sayfalama: büyük listeler için sadece ilk N ilanı göster
  function sayfala(html_parcalari, toplam) {
    var gosterilen = Math.min(_sayfaOffset + _SAYFA_BOYUTU, html_parcalari.length);
    var gorunen = html_parcalari.slice(0, gosterilen).join('');
    if (gosterilen < html_parcalari.length) {
      var kalan = html_parcalari.length - gosterilen;
      gorunen += '<button data-daha-fazla style="display:block;width:100%;padding:14px;margin-top:10px;background:var(--bg2);border:1px solid var(--brd);border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;color:var(--txt)">'+
        '↓ Daha fazla göster ('+kalan.toLocaleString('tr-TR')+' ilan daha)</button>';
    }
    return gorunen;
  }

  // İçerik HTML'ini ilan kartı listesine ve diğer elemanlara ayır
  // Sayfalama sadece ilan kartlarına uygulanır
  el.innerHTML = sekmeBar + icerik;

  // Açık piyasa kutularını geri yükle
  Object.keys(_acikPiyasalar).forEach(function(kid){
    var restored = document.getElementById(kid);
    if(restored){
      restored.innerHTML = _acikPiyasalar[kid];
      restored.style.display = 'block';
      var bid = kid.replace('pr-sonuc-','');
      var pbtn = document.querySelector('[data-action="piyasa"][data-id="'+bid+'"]');
      if(pbtn) pbtn.textContent = '📊 Kapat';
    }
  });

  // Değişim filtresi event
  var df=document.getElementById('f-degisim-srt');
  if(df&&!df._b){df._b=true;df.addEventListener('change',function(){_sayfaOffset=0;goster();});}

  // Sekme filtreleri event (srt-* select'leri)
  ['srt-degisim','srt-takip','srt-guncel','srt-liste'].forEach(function(id){
    var sel=document.getElementById(id);
    if(sel&&!sel._b){sel._b=true;sel.addEventListener('change',function(){_sayfaOffset=0;goster();});}
  });
}

// Tüm event listener'lar

// Event delegation for dynamic card buttons
document.getElementById('liste').addEventListener('click', function(e) {
  // Sekme butonları
  var sekmeBtn = e.target.closest('[data-sekme-btn]');
  if (sekmeBtn) { sekmeSec(sekmeBtn.getAttribute('data-sekme-btn')); return; }
  // İlan butonları
  var btn = e.target.closest('[data-action]');
  if (!btn) return;
  var action = btn.getAttribute('data-action');
  var id = btn.getAttribute('data-id');
  if (action === 'sil') ilanSil(id);
  if (action === 'guncelle') fiyatGuncelle(id);
  if (action === 'takip') takipToggle(id);
  if (action === 'piyasa') piyasaKarsilastir(btn);
});

document.getElementById('btn-yedekle').addEventListener('click', driveYedekle);
var btnKlasor = document.getElementById('btn-klasor-sec');
if (btnKlasor) btnKlasor.addEventListener('click', yedekKlasorSec);
document.getElementById('btn-yukle-ac').addEventListener('click', function(){ document.getElementById('drive-yukle-inp').click(); });
document.getElementById('drive-yukle-inp').addEventListener('change', function(){ driveYukle(this); });
document.getElementById('btn-yenile').addEventListener('click', yukle);

  // GitHub'a Yükle
  var _btnGhYukle = document.getElementById('btn-gh-yukle');
  if (_btnGhYukle) _btnGhYukle.addEventListener('click', function() {
    if (!confirm("GitHub'a TÜM ilanlar yüklenecek. Birkaç dakika sürebilir. Devam?")) return;
    _btnGhYukle.disabled = true;
    _btnGhYukle.textContent = '⏳ Yükleniyor...';
    chrome.runtime.sendMessage({ action: 'tamSync' }, function(r) {
      _btnGhYukle.disabled = false;
      _btnGhYukle.textContent = "🐙 GitHub'a Yükle";
      if (chrome.runtime.lastError || !r || !r.ok) {
        flash('✗ GitHub yükleme hatası');
      } else {
        flash("✓ GitHub'a başarıyla yüklendi!");
      }
    });
  });

  // GitHub'dan Al
  var _btnFbCek = document.getElementById('btn-fb-cek');
  if (_btnFbCek) _btnFbCek.addEventListener('click', function() {
    if (!confirm("GitHub'dan TÜM ilanlar çekilecek. Devam?")) return;
    _btnFbCek.disabled = true;
    _btnFbCek.textContent = '⏳ Çekiliyor...';
    chrome.runtime.sendMessage({ action: 'firebaseCek' }, function(r) {
      _btnFbCek.disabled = false;
      _btnFbCek.textContent = "🐙 GitHub'dan Al";
      if (chrome.runtime.lastError) {
        flash('✗ Bağlantı hatası');
      } else {
        var yeni = r && r.yeni ? r.yeni : 0;
        flash('✓ ' + yeni + ' ilan alındı');
        if (yeni > 0) setTimeout(yukle, 500);
      }
    });
  });

// GitHub'dan Al butonu — TÜM Supabase ilanlarını çek

// Tam Sync butonu — TÜM yerel ilanları Supabase'e gönder
(function(){
  var btnYukle = document.getElementById('btn-yukle');
  if (!btnYukle) return;
  btnYukle.addEventListener('click', function() {
    if (!confirm('Tüm ilanlar Supabase e gönderilecek. Uzun sürebilir. Devam?')) return;
    btnYukle.disabled = true;
    btnYukle.textContent = '⏳ Sync...';
    chrome.runtime.sendMessage({ action: 'tamSync' }, function(r) {
      if (chrome.runtime.lastError || !r || !r.ok) {
        btnYukle.disabled = false; btnYukle.textContent = '↑ Yükle';
        flash('⚠️ Sync hatası'); return;
      }
      btnYukle.disabled = false; btnYukle.textContent = '↑ Yükle';
      flash('Tüm ilanlar Supabase e gönderildi!');
    });
  });
})();
// Tümünü Yükle — IndexedDB'deki tüm ilanları Supabase'e gönder

document.getElementById('btn-hepsisil').addEventListener('click', hepsiniSil);
document.getElementById('f-etiket').addEventListener('change', function(){ _sayfaOffset=0; olusturMarkaSec(); olusturKasaSec(); goster(); });
document.getElementById('f-kaynak').addEventListener('change', function(){ _sayfaOffset=0; goster(); });
document.getElementById('f-marka').addEventListener('change', function(){ _sayfaOffset=0; olusturKasaSec(); goster(); });
document.getElementById('f-kasa').addEventListener('change', function(){ _sayfaOffset=0; goster(); });
document.getElementById('f-siralama').addEventListener('change', function(){ _sayfaOffset=0; goster(); });
document.getElementById('ara').addEventListener('input', filtreDegisti);
document.getElementById('f-min').addEventListener('input', filtreDegisti);
document.getElementById('f-max').addEventListener('input', filtreDegisti);
document.getElementById('btn-kose-kapat').addEventListener('click', function(){ document.getElementById('kose-panel').style.display='none'; });
document.getElementById('btn-kose-temizle').addEventListener('click', kosePanelTemizle);
document.getElementById('btn-kose-test').addEventListener('click', koseTestBildirimi);
document.getElementById('kose-btn-ac').addEventListener('click', kosePanelAc);

yukle();

// Sayfa açılınca tarama devam ediyorsa interval'ı başlat
chrome.runtime.sendMessage({action:'taramaDurumu'}, function(res) {
  if (chrome.runtime.lastError) return;
  var td = res && res.tarama ? res.tarama : {};
  if (td.aktif && !taramaSayacInterval) {
    taramaSayacInterval = setInterval(function() { taramaSayacGuncelle(); }, 3000);
  }
});

// Köşe bildirim paneli
var BLD_KEY = 'sb_bildirimler';

function kosePanelYukle() {
  chrome.storage.local.get(['sb_bildirimler'], function(r) {
    var bildirimler = [];
    try { if(r['sb_bildirimler']) bildirimler = JSON.parse(r['sb_bildirimler']); } catch(e) {}
    
    // Sadece okunmamışları say
    var okunmamis = bildirimler.filter(function(b){ return !b.okundu; }).length;
    var sayi = bildirimler.length;
    
    document.getElementById('kose-sayi').textContent = okunmamis > 0 ? okunmamis + ' yeni' : sayi + ' bildirim';
    var btn = document.getElementById('kose-btn-ac');
    btn.style.background = okunmamis > 0 ? '#2d7a2d' : '#185FA5';
    btn.style.boxShadow = okunmamis > 0 ? '0 4px 16px rgba(45,122,45,0.6)' : '0 4px 16px rgba(24,95,165,0.5)';
    if (!sayi) {
      document.getElementById('kose-alt').textContent = 'Henüz düşüş yok';
      document.getElementById('kose-liste').innerHTML = '<div style="padding:20px;text-align:center;color:rgba(255,255,255,0.4);font-size:13px">Fiyat düşünce burada görünür</div>';
      return;
    }
    document.getElementById('kose-alt').textContent = sayi + ' fiyat düşüşü' + (okunmamis > 0 ? ' · ' + okunmamis + ' yeni' : '');
    var sirali = [].concat(bildirimler).reverse();
    document.getElementById('kose-liste').innerHTML = sirali.map(function(b) {
      var fark = b.eskiFiyat - b.yeniFiyat;
      var pct = ((fark/b.eskiFiyat)*100).toFixed(1);
      var t = new Date(b.tarih);
      var tarihStr = t.toLocaleDateString('tr-TR')+' '+t.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
      var bg = b.okundu ? 'transparent' : 'rgba(45,122,45,0.12)';
      var dot = b.okundu ? '' : '<span style="display:inline-block;width:7px;height:7px;background:#4ade80;border-radius:50%;margin-right:5px;vertical-align:middle"></span>';
      return '<div style="padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.07);background:'+bg+'">'+
        '<div style="font-size:11px;color:rgba(255,255,255,0.6);margin-bottom:5px;line-height:1.4">'+dot+b.ad.substring(0,70)+' <span style="opacity:.5">· '+tarihStr+'</span></div>'+
        '<div style="display:flex;align-items:center;gap:8px;margin-top:6px">'+
        '<span style="font-size:13px;text-decoration:line-through;color:rgba(255,255,255,0.35)">'+b.eskiFiyat.toLocaleString('tr-TR')+' ₺</span>'+
        '<span style="color:#4ade80;font-size:12px">→</span>'+
        '<span style="font-size:16px;font-weight:700;color:#4ade80">'+b.yeniFiyat.toLocaleString('tr-TR')+' ₺</span>'+
        '<span style="margin-left:auto;background:rgba(74,222,128,0.15);color:#4ade80;padding:2px 8px;border-radius:20px;font-size:11px">▼'+fark.toLocaleString('tr-TR')+' ₺ (%'+pct+')</span>'+
        '</div>'+
        (b.url ? '<a href="'+b.url+'" target="_blank" style="display:inline-block;margin-top:7px;padding:4px 12px;background:#185FA5;color:#fff;border-radius:5px;font-size:11px;text-decoration:none">İlana Git →</a>' : '')+
        '</div>';
    }).join('');
  });
}

function kosePanelAc() {
  var panel = document.getElementById('kose-panel');
  var acik = panel.style.display !== 'none';
  panel.style.display = acik ? 'none' : 'block';
  if (!acik) {
    kosePanelYukle();
    // Paneli açınca tüm bildirimleri "okundu" olarak işaretle
    chrome.storage.local.get(['sb_bildirimler'], function(r) {
      var bildirimler = [];
      try { if(r['sb_bildirimler']) bildirimler = JSON.parse(r['sb_bildirimler']); } catch(e){}
      // Hepsine okundu damgası vur
      bildirimler.forEach(function(b){ b.okundu = true; });
      chrome.storage.local.set({'sb_bildirimler': JSON.stringify(bildirimler)}, function(){
        // Sayacı sıfırla
        document.getElementById('kose-sayi').textContent = '0 bildirim';
        var btn = document.getElementById('kose-btn-ac');
        btn.style.background = '#185FA5';
        btn.style.boxShadow = '0 4px 16px rgba(24,95,165,0.5)';
      });
    });
  }
}

function kosePanelTemizle() {
  chrome.storage.local.set({'sb_bildirimler': '[]'}, function(){ kosePanelYukle(); });
}

function koseTestBildirimi() {
  // Önce mevcut ilanlardan bir tane al, gerçek URL ile test yap
  chrome.storage.local.get(['sb_fiyat_v2', 'sb_bildirimler'], function(r) {
    var ilanlar = []; try { ilanlar = JSON.parse(r['sb_fiyat_v2']||'[]'); } catch(e){}
    var mevcut = []; try { if(r['sb_bildirimler']) mevcut = JSON.parse(r['sb_bildirimler']); } catch(e){}

    // Gerçek bir ilan varsa onu kullan
    var ornek = ilanlar.length > 0 ? ilanlar[0] : null;
    mevcut.push({
      ad: ornek ? ornek.ad : 'Volkswagen Golf 1.4 TSI — TEST İLANI',
      url: ornek ? ornek.url : 'https://www.sahibinden.com/otomobil',
      eskiFiyat: ornek ? ornek.gecmis[0].fiyat : 1350000,
      yeniFiyat: ornek ? Math.round(ornek.gecmis[0].fiyat * 0.95) : 1290000,
      tarih: Date.now()
    });
    chrome.storage.local.set({'sb_bildirimler': JSON.stringify(mevcut)}, function(){
      kosePanelYukle();
      document.getElementById('kose-panel').style.display = 'block';
    });
  });
}

// Her 5 saniyede köşe paneli güncelle
kosePanelYukle();
// Köşe panel güncelleme - sadece panel açıkken aktif
setInterval(function(){ var p=document.getElementById("kose-panel"); if(p && p.style.display!=="none") kosePanelYukle(); }, 30000);

// ─── GOOGLE DRIVE YEDEKLEME / YÜKLEME ───────────────────────────────────────

function driveYedekle() {
  chrome.runtime.sendMessage({ action: 'veriIndir' }, function(resp) {
    if (!resp || !resp.ok) { flash('Hata: İndirme başlatılamadı.'); return; }
    flash('✓ ' + (resp.sayi||0).toLocaleString('tr-TR') + ' ilan yedeklendi!');
  });
}

function yedekKlasorSec() {
  var klasor = prompt('Yedek klasor adi girin:\nOrnek: AracRadar-Yedek', 'AracRadar-Yedek');
  if (!klasor) return;
  klasor = klasor.replace(/[^a-zA-Z0-9_\-]/g, '').trim();
  if (!klasor) return;
  chrome.runtime.sendMessage({ action: 'yedekKlasorAyarla', klasor: klasor }, function() {
    flash('✓ Yedek klasörü ayarlandı: ' + klasor);
  });
}

function driveYukle(input) {
  var dosya = input.files[0];
  if (!dosya) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      var gelenVeri = data.veri || data;
      if (!Array.isArray(gelenVeri)) throw new Error('Geçersiz');
      if (!gelenVeri.length) { flash('Hata: Yedek dosyası boş!'); return; }
      // IndexedDB'ye yaz
      chrome.runtime.sendMessage({ action: 'veriyukle', veri: gelenVeri }, function(r) {
        if (chrome.runtime.lastError) { flash('Hata: ' + chrome.runtime.lastError.message); return; }
        input.value = '';
        flash('✓ ' + gelenVeri.length + ' ilan yüklendi');
        yukle();
      });
    } catch(err) { flash('Hata: Geçersiz yedek dosyası! ' + err.message); }
  };
  reader.readAsText(dosya);
}

// ─── ANA SEKME DEĞİŞTİRİCİ ─────────────────────────────────────────────────

// ─── KARŞILAŞTIRMA MODÜLÜ ──────────────────────────────────────────────────

var kmRef = {};
var kmAraclar = [];
var kmAracId = 0;

var KM_KRITERLER = [
  {key:'hasar',    label:'Ağır hasar',     agirlik:20},
  {key:'tramer',   label:'Tramer',         agirlik:15},
  {key:'boya',     label:'Boya durumu',    agirlik:12},
  {key:'degisen',  label:'Değişen parça',  agirlik:12},
  {key:'km',       label:'Kilometre',      agirlik:10},
  {key:'servis',   label:'Servis geçmişi', agirlik:8},
  {key:'ekspertiz',label:'Ekspertiz',      agirlik:7},
  {key:'garanti',  label:'Garanti',        agirlik:6},
  {key:'renk',     label:'Orijinal renk',  agirlik:5},
  {key:'kaporta',  label:'Kaporta',        agirlik:5},
];

function kmV(id){ return (document.getElementById(id)||{}).value||''; }
// kmN: boş input → null (bilinmiyor), sayı girilmişse → o sayı (0 dahil)
function kmN(id){
  var el = document.getElementById(id);
  if (!el) return null;
  var v = el.value.trim();
  if (v === '' || v === null) return null; // Bilinmiyor
  var n = parseFloat(v);
  return isNaN(n) ? null : n;
}

function kmRefGuncelle(){
  kmRef = {
    marka:kmV('ref-marka'), model:kmV('ref-model'),
    yil:kmN('ref-yil'), km:kmN('ref-km'), fiyat:kmN('ref-fiyat'),
    yakit:kmV('ref-yakit'), vites:kmV('ref-vites'), motor:kmN('ref-motor'),
    hasar:kmV('ref-hasar'), tramer:kmN('ref-tramer'),
    boya:kmN('ref-boya'), degisen:kmN('ref-degisen'),
    servis:kmV('ref-servis'), garanti:kmV('ref-garanti'),
    ekspertiz:kmV('ref-ekspertiz'), renk:kmV('ref-renk'),
    kaporta:kmV('ref-kaporta'), not:kmV('ref-not')
  };
}

function kmSekme(s){
  document.querySelectorAll('.km-tab').forEach(function(el,i){
    el.classList.toggle('aktif',['referans','liste','sonuc'][i]===s);
  });
  document.querySelectorAll('.km-sec').forEach(function(el){
    el.classList.toggle('aktif', el.id==='kms-'+s);
  });
}


// ─── REF LİNK ÇEK ────────────────────────────────────────────────────────────
function refLinkCek() {
  var url = (document.getElementById('ref-link')||{}).value||'';
  var durum = document.getElementById('ref-link-durum');
  if (!url || (!url.includes('sahibinden.com') && !url.includes('arabam.com') && !url.includes('letgo.com'))) {
    if (durum) { durum.style.color='var(--red)'; durum.textContent='Geçerli bir sahibinden/arabam/letgo linki girin.'; }
    return;
  }
  if (durum) { durum.style.color='var(--mut)'; durum.textContent='Yükleniyor...'; }
  chrome.runtime.sendMessage({ action:'ilanDetayCek', url:url }, function(resp) {
    if (!resp||!resp.ok) {
      if (durum) { durum.style.color='var(--red)'; durum.textContent='Veri çekilemedi. Linki kontrol edin.'; }
      return;
    }
    var d = resp.detay;
    function sv(id, val) { var el=document.getElementById(id); if(el&&val) el.value=val; }
    function ss(id, val) { var el=document.getElementById(id); if(!el||!val) return; for(var i=0;i<el.options.length;i++) if(el.options[i].value===val||el.options[i].text===val){el.selectedIndex=i;break;} }
    // URL'den marka/model çıkar
    function markaModelUrlden(url) {
      var SKIP = ['sahibinden','satilik','ikinci','el','otomatik','manuel',
                  'dizel','benzin','lpg','hatchback','sedan','suv','coupe',
                  'yeni','model','ilan','otomobil','arabalar','arac'];

      // Arabam /ilan/ formatı: .../sahibinden-satilik-renault-megane.../
      if (url.indexOf('/ilan/') !== -1) {
        var parts = url.split('/').filter(Boolean);
        for (var i = 0; i < parts.length; i++) {
          var words = parts[i].split('-').filter(function(w){
            return w.length > 1 && !SKIP.includes(w) && isNaN(w);
          });
          if (words.length >= 2) {
            return { marka: words[0], model: words[1] };
          }
        }
      }

      // Sahibinden /otomobil/renault-megane/ formatı
      var m = url.match(/\/otomobil\/([a-z]+)-([a-z0-9]+)/);
      if (m && !SKIP.includes(m[1])) {
        return { marka: m[1], model: m[2] };
      }

      // Letgo /arabalar_XXX/ — başlıktan çıkar
      return null;
    }

    var marka = d.marka || '';
    var model = d.model || '';

    // Marka/model boşsa URL'den çıkar
    if (!marka) {
      var mm = markaModelUrlden(url);
      if (mm) { marka = mm.marka; if (!model) model = mm.model; }
    }

    // URL'den marka çıkaramadıysak ilan adından al
    if (!marka && d.ad) {
      var adParcalar = d.ad.split(/[\s,]+/);
      if (adParcalar.length >= 1) marka = adParcalar[0];
    }

    // Marka düzelt: ilk harf büyük
    if (marka) marka = marka.charAt(0).toUpperCase() + marka.slice(1).toLowerCase();

    // Model: sadece gerçek model adı (motor tipi/trim değil)
    // Sahibinden'de d.model genellikle "Megane" gibi gelir — trim gelirse URL'den düzelt
    if (!model) {
      // URL'den model bul: vasita-otomobil-MARKA-...-MODEL-SAYI
      var urlParts2 = url.split('/').filter(Boolean);
      for (var ui2=0; ui2<urlParts2.length; ui2++) {
        if (urlParts2[ui2].indexOf('-') !== -1) {
          var slugWords = urlParts2[ui2].split('-');
          // Bilinen marka listesi
          var MARKALAR = ['renault','volkswagen','ford','opel','fiat','toyota','hyundai',
                          'honda','bmw','mercedes','audi','skoda','peugeot','dacia','kia',
                          'seat','citroen','nissan','mazda','volvo'];
          var markaIdx = -1;
          for (var mi=0; mi<slugWords.length; mi++) {
            if (MARKALAR.indexOf(slugWords[mi]) !== -1) { markaIdx = mi; break; }
          }
          if (markaIdx >= 0) {
            // Marka + 1 kelime sonrası model olabilir, ama sayıyı atla
            var sonKelimeler = slugWords.slice(markaIdx+1).filter(function(w){
              return w.length > 2 && isNaN(w) && w !== 'detay' && w !== 'vasita' && w !== 'otomobil';
            });
            // Son anlamlı kelime genellikle model (megane, corsa, focus vb.)
            var MODELLER = ['megane','clio','symbol','captur','kadjar','fluence',
                            'golf','polo','passat','tiguan','jetta',
                            'focus','fiesta','kuga','mondeo',
                            'astra','corsa','insignia',
                            'egea','linea','doblo',
                            'corolla','yaris','chr','rav4',
                            'i20','i30','tucson','elantra',
                            'civic','crv','jazz',
                            'octavia','fabia','superb',
                            '208','301','3008','duster','sandero',
                            'sportage','ceed','rio',
                            'a3','a4','q5','3serisi','5serisi',
                            'cserisi','eserisi','aserisi','glc'];
            for (var ki=0; ki<sonKelimeler.length; ki++) {
              if (MODELLER.indexOf(sonKelimeler[ki]) !== -1) {
                model = sonKelimeler[ki].charAt(0).toUpperCase() + sonKelimeler[ki].slice(1);
                break;
              }
            }
            // Bulamadıysak ilk anlamlı kelimeyi al
            if (!model && sonKelimeler.length > 0) {
              model = sonKelimeler[0].charAt(0).toUpperCase() + sonKelimeler[0].slice(1);
            }
            break;
          }
        }
      }
    }

    sv('ref-marka',  marka);
    sv('ref-model',  model);
    sv('ref-yil',    d.yil||''); sv('ref-km',     d.km||'');
    sv('ref-fiyat',  d.fiyat||''); sv('ref-motor', d.motor||'');
    ss('ref-yakit',  d.yakit);   ss('ref-vites',  d.vites);
    // Hasar & durum
    ss('ref-hasar',  d.hasar || 'yok');
    if (typeof d.tramer !== 'undefined') sv('ref-tramer', d.tramer >= 0 ? d.tramer : 0);
    if (typeof d.boya   !== 'undefined') sv('ref-boya',   d.boya   >= 0 ? d.boya   : 0);
    if (typeof d.degisen!== 'undefined') sv('ref-degisen',d.degisen>= 0 ? d.degisen: 0);
    if (d.servis)   ss('ref-servis',   d.servis);
    if (d.garanti)  ss('ref-garanti',  d.garanti);
    if (d.ekspertiz)ss('ref-ekspertiz',d.ekspertiz);
    if (d.renk) {
      var renkVal2 = (d.renk||'').toLowerCase().indexOf('boya') !== -1 ? 'boya' : 'orijinal';
      ss('ref-renk', renkVal2);
    }
    if (d.kaporta)  ss('ref-kaporta',  d.kaporta);
    kmRefGuncelle();
    var eksik = !marka || !model || !d.fiyat;
    if (durum) { 
      durum.style.color = eksik ? '#BA7517' : 'var(--grn)'; 
      durum.textContent = eksik ? '✓ Kısmen dolduruldu. Eksik alanları tamamlayın.' : '✓ Bilgiler dolduruldu!';
    }
  });
}

// ─── TAKİP LİSTESİNDEN KARŞILAŞTIRMAYA EKLE ──────────────────────────────────
function kmListedenEkle() {
  kmRefGuncelle();
  var refFiyat = parseInt(kmRef.fiyat)||0;
  var refYil   = parseInt(kmRef.yil)||0;
  var refMarka = (kmRef.marka||'').toLowerCase().trim();
  var refModel = (kmRef.model||'').toLowerCase().trim();

  // Marka boşsa ref-link URL'inden çıkarmayı dene
  if (!refMarka) {
    var refLink = (document.getElementById('ref-link')||{}).value||'';
    if (refLink.indexOf('arabam.com')!==-1 || refLink.indexOf('sahibinden.com')!==-1) {
      // URL'den marka/model çıkar
      var urlParts = refLink.split('/').filter(Boolean);
      for (var i=0;i<urlParts.length;i++) {
        if (urlParts[i].indexOf('-')!==-1 && urlParts[i].length>3) {
          var parts = urlParts[i].split('-');
          refMarka = parts[0];
          refModel = parts.slice(1,3).join(' ');
          break;
        }
      }
    }
    if (!refMarka) { flash('Önce 1. Referans Araç sekmesinde marka bilgisini doldurun.'); return; }
  }

  flash('Araçlar aranıyor... (sahibinden + arabam)');

  function sonFiyat(il){ return il.gecmis&&il.gecmis.length?il.gecmis[il.gecmis.length-1].fiyat:(il.fiyat||0); }

  chrome.runtime.sendMessage({ action:'listeyiGetir' }, function(resp) {
    if (chrome.runtime.lastError) { resp = {ok:false,veri:[]}; }
    var listeVeri = (resp&&resp.veri)||[];

    // Listeden filtrele
    var grupA = listeVeri.filter(function(il){
      var m  = (il.marka||'').toLowerCase();
      var mo = (il.model||il.seri||'').toLowerCase();
      var ad = (il.ad||'').toLowerCase();
      var markaOk = m.indexOf(refMarka)!==-1 || refMarka.indexOf(m)!==-1;
      var modelOk = !refModel || mo.indexOf(refModel)!==-1 || ad.indexOf(refModel)!==-1;
      var yilOk   = !refYil || (il.yil>=(refYil-3)&&il.yil<=(refYil+3));
      var fiyatOk = !refFiyat || (sonFiyat(il)>=refFiyat*0.6&&sonFiyat(il)<=refFiyat*1.4);
      return markaOk && modelOk && yilOk && fiyatOk;
    });
    grupA.sort(function(a,b){ return Math.abs(sonFiyat(a)-refFiyat)-Math.abs(sonFiyat(b)-refFiyat); });
    grupA = grupA.slice(0,20);

    console.log('[ARAÇRADAR] Listeden bulunan:', grupA.length, 'araç');

    // Her durumda otomatik ara (liste + canlı)
    otomatikKarsilastirmaAra(refMarka, refModel, refYil, refFiyat, function(canliIlanlar) {
      var canliUrls = grupA.map(function(x){return x.url;});
      var canliEkle = (canliIlanlar||[]).filter(function(il){
        // URL'de zaten olan ilanı tekrar ekleme
        if (canliUrls.indexOf(il.url) !== -1) return false;
        // Marka kontrolü: yanlış marka araç GrupA'ya girmesin
        var ilAd = (il.ad||'').toLowerCase();
        var ilMarka = (il.marka||'').toLowerCase();
        var markaUyumlu = ilMarka.indexOf(refMarka)!==-1 || refMarka.indexOf(ilMarka)!==-1 ||
                          ilAd.indexOf(refMarka)!==-1;
        // Model kontrolü (gevşek - model içinde geçiyorsa yeterli)
        var modelUyumlu = !refModel || ilAd.indexOf(refModel)!==-1 ||
                          (il.seri||'').toLowerCase().indexOf(refModel)!==-1;
        return markaUyumlu && modelUyumlu;
      }).slice(0,20);

      var tumListe = grupA.concat(canliEkle);
      console.log('[ARAÇRADAR] Toplam:', tumListe.length, '(liste:'+grupA.length+', canlı:'+canliEkle.length+')');

      if (!tumListe.length) { flash('Benzer araç bulunamadı.'); return; }

      kmAraclar = [];
      tumListe.forEach(function(il, idx) {
        var id = ++kmAracId;
        var f  = sonFiyat(il);
        var km = parseInt((il.km||'').replace(/\D/g,''))||0;
        // Gerçek marka kontrolü ile grup ata
        var ilMarka2 = (il.marka||'').toLowerCase().trim();
        var ilAd2    = (il.ad||'').toLowerCase();
        var gercekMarkaA = ilMarka2 === refMarka ||
                           ilMarka2.indexOf(refMarka) !== -1 ||
                           refMarka.indexOf(ilMarka2) !== -1 ||
                           (ilMarka2 === '' && ilAd2.indexOf(refMarka) !== -1);
        // Model de uyuşmalı
        var gercekModelA = !refModel || ilAd2.indexOf(refModel) !== -1 ||
                           (il.seri||'').toLowerCase().indexOf(refModel) !== -1;
        kmAraclar.push({
          id:id, url:il.url, kaynak:il.kaynak||'sahibinden',
          _grup: (gercekMarkaA && gercekModelA) ? 'A' : 'B',
          _p:{ ad:il.ad||'', fiyat:f, yil:il.yil||0, km:km }
        });
      });

      kmAraclariRender();
      kmAraclar.forEach(function(ar) {
        if (!ar._p) return;
        function sv(id,v){var el=document.getElementById(id);if(el&&v)el.value=v;}
        sv('ka'+ar.id+'-ad', ar._p.ad);
        sv('ka'+ar.id+'-fiyat', ar._p.fiyat||'');
        sv('ka'+ar.id+'-yil', ar._p.yil||'');
        sv('ka'+ar.id+'-km', ar._p.km||'');
      });

      flash('✓ '+grupA.length+' listeden, '+canliEkle.length+' canlı araç eklendi.');
      kmSekme('liste');
    });
  });
}

function kmAracEkle(){
  var id = ++kmAracId;
  kmAraclar.push({id:id});
  kmAraclariRender();
}

function kmAracKaldir(id){
  kmAraclar = kmAraclar.filter(function(c){return c.id!==id;});
  kmAraclariRender();
}

function kmAraclariRender(){
  var c = document.getElementById('km-araclar');
  if(!kmAraclar.length){
    c.innerHTML='<div style="text-align:center;padding:24px;color:var(--mut);font-size:13px">Henüz araç eklenmedi. "+ Araç ekle" butonuna bas.</div>';
    return;
  }
  // Grup ayırıcılar ekle
  var html_parts = [];
  var sonGrup = '';
  kmAraclar.forEach(function(ar,i){
    var grup = ar._grup || '';
    if (grup !== sonGrup) {
      if (grup === 'A') html_parts.push('<div style="font-size:11px;font-weight:600;color:var(--blu);text-transform:uppercase;letter-spacing:.07em;margin:8px 0 4px">Aynı Marka & Model</div>');
      if (grup === 'B') html_parts.push('<div style="font-size:11px;font-weight:600;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;margin:12px 0 4px">Benzer Fiyat / Farklı Model</div>');
      sonGrup = grup;
    }
    html_parts.push(kartHtml(ar, i));
  });
  c.innerHTML = html_parts.join('');
}

function kartHtml(ar, i){
    return '<div class="km-kart" style="margin-bottom:10px">'+
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">'+
      '<span style="font-size:13px;font-weight:500">'+(i+1)+'. Araç</span>'+
      '<button class="kirmizi km-kaldir-btn" data-id="'+ar.id+'" style="padding:3px 9px;font-size:11px">Kaldır</button></div>'+
      '<div class="km-row2">'+
        '<div><div class="km-label">Marka & Model</div><input placeholder="örn. Toyota Corolla" id="ka'+ar.id+'-ad"></div>'+
        '<div><div class="km-label">Fiyat (₺)</div><input type="number" placeholder="750000" id="ka'+ar.id+'-fiyat"></div>'+
      '</div>'+
      '<div class="km-row3">'+
        '<div><div class="km-label">Yıl</div><input type="number" placeholder="2020" id="ka'+ar.id+'-yil"></div>'+
        '<div><div class="km-label">KM</div><input type="number" placeholder="85000" id="ka'+ar.id+'-km"></div>'+
        '<div><div class="km-label">Motor (cc)</div><input type="number" placeholder="1600" id="ka'+ar.id+'-motor"></div>'+
      '</div>'+
      '<div class="km-row3">'+
        '<div><div class="km-label">Ağır hasar</div>'+
          '<select id="ka'+ar.id+'-hasar"><option value="">Seçin</option><option value="yok">Yok</option><option value="var">Var</option></select></div>'+
        '<div><div class="km-label">Tramer (₺)</div><input type="number" placeholder="0" id="ka'+ar.id+'-tramer"></div>'+
        '<div><div class="km-label">Boyalı parça #</div><input type="number" placeholder="0" id="ka'+ar.id+'-boya"></div>'+
      '</div>'+
      '<div class="km-row3">'+
        '<div><div class="km-label">Değişen parça #</div><input type="number" placeholder="0" id="ka'+ar.id+'-degisen"></div>'+
        '<div><div class="km-label">Servis geçmişi</div>'+
          '<select id="ka'+ar.id+'-servis"><option value="">Seçin</option><option value="tam">Tam</option><option value="kismi">Kısmi</option><option value="yok">Yok</option></select></div>'+
        '<div><div class="km-label">Garanti</div>'+
          '<select id="ka'+ar.id+'-garanti"><option value="">Seçin</option><option value="var">Var</option><option value="yok">Yok</option></select></div>'+
      '</div>'+
      '<div class="km-row3">'+
        '<div><div class="km-label">Ekspertiz</div>'+
          '<select id="ka'+ar.id+'-ekspertiz"><option value="">Seçin</option><option value="yapildi">Yapıldı</option><option value="yapilmadi">Yapılmadı</option></select></div>'+
        '<div><div class="km-label">Orijinal renk</div>'+
          '<select id="ka'+ar.id+'-renk"><option value="">Seçin</option><option value="orijinal">Orijinal</option><option value="boya">Boyalı</option></select></div>'+
        '<div><div class="km-label">Kaporta</div>'+
          '<select id="ka'+ar.id+'-kaporta"><option value="">Seçin</option><option value="yok">Yok</option><option value="hafif">Hafif</option><option value="agir">Ağır</option></select></div>'+
      '</div>'+
    '</div>';
}

function kmAraclariOku(){
  return kmAraclar.map(function(ar){
    return {
      id:ar.id,
      url: ar.url||'',
      kaynak: ar.kaynak||'',
      _grup: ar._grup||'',
      ad: kmV('ka'+ar.id+'-ad')||('Araç '+ar.id),
      fiyat: kmN('ka'+ar.id+'-fiyat'),
      yil:   kmN('ka'+ar.id+'-yil'),
      km:    kmN('ka'+ar.id+'-km'),
      motor: kmN('ka'+ar.id+'-motor'),
      hasar: kmV('ka'+ar.id+'-hasar'),
      tramer:kmN('ka'+ar.id+'-tramer'),
      boya:  kmN('ka'+ar.id+'-boya'),
      degisen:kmN('ka'+ar.id+'-degisen'),
      servis:kmV('ka'+ar.id+'-servis'),
      garanti:kmV('ka'+ar.id+'-garanti'),
      ekspertiz:kmV('ka'+ar.id+'-ekspertiz'),
      renk:  kmV('ka'+ar.id+'-renk'),
      kaporta:kmV('ka'+ar.id+'-kaporta'),
    };
  });
}

function kmPuanla(arac, ref){
  var toplam=0, maxToplam=0, detaylar={};
  KM_KRITERLER.forEach(function(k){
    var pts=0, max=k.agirlik;
    if(k.key==='hasar'){
      pts = arac.hasar==='yok'?max:arac.hasar==='var'?0:max*0.5;
      detaylar[k.key]={pts:pts,max:max,badge:arac.hasar==='yok'?'ok':arac.hasar==='var'?'bad':'na',val:arac.hasar||'?'};
    } else if(k.key==='tramer'){
      pts = arac.tramer===0?max:arac.tramer<5000?max*0.8:arac.tramer<15000?max*0.5:arac.tramer<30000?max*0.2:0;
      detaylar[k.key]={pts:pts,max:max,badge:pts>=max?'ok':pts>=max*0.5?'warn':'bad',val:arac.tramer===0?'Temiz':'₺'+arac.tramer.toLocaleString('tr-TR')};
    } else if(k.key==='boya'){
      pts = arac.boya===0?max:arac.boya<=1?max*0.8:arac.boya<=3?max*0.5:arac.boya<=6?max*0.2:0;
      detaylar[k.key]={pts:pts,max:max,badge:pts>=max?'ok':pts>=max*0.5?'warn':'bad',val:arac.boya===0?'Yok':arac.boya+' parça'};
    } else if(k.key==='degisen'){
      pts = arac.degisen===0?max:arac.degisen<=1?max*0.7:arac.degisen<=3?max*0.4:0;
      detaylar[k.key]={pts:pts,max:max,badge:pts>=max?'ok':pts>=max*0.5?'warn':'bad',val:arac.degisen===0?'Yok':arac.degisen+' parça'};
    } else if(k.key==='km'){
      var refKm=ref.km||100000, ratio=arac.km/refKm;
      pts = ratio<=0.6?max:ratio<=0.85?max*0.85:ratio<=1.0?max*0.7:ratio<=1.2?max*0.4:max*0.1;
      detaylar[k.key]={pts:pts,max:max,badge:pts>=max*0.8?'ok':pts>=max*0.5?'warn':'bad',val:(arac.km||0).toLocaleString('tr-TR')+' km'};
    } else if(k.key==='servis'){
      pts = arac.servis==='tam'?max:arac.servis==='kismi'?max*0.5:arac.servis==='yok'?0:max*0.4;
      detaylar[k.key]={pts:pts,max:max,badge:arac.servis==='tam'?'ok':arac.servis==='kismi'?'warn':arac.servis==='yok'?'bad':'na',val:arac.servis||'?'};
    } else if(k.key==='ekspertiz'){
      pts = arac.ekspertiz==='yapildi'?max:arac.ekspertiz==='yapilmadi'?max*0.3:max*0.5;
      detaylar[k.key]={pts:pts,max:max,badge:arac.ekspertiz==='yapildi'?'ok':arac.ekspertiz==='yapilmadi'?'bad':'na',val:arac.ekspertiz||'?'};
    } else if(k.key==='garanti'){
      pts = arac.garanti==='var'?max:arac.garanti==='yok'?max*0.3:max*0.5;
      detaylar[k.key]={pts:pts,max:max,badge:arac.garanti==='var'?'ok':arac.garanti==='yok'?'warn':'na',val:arac.garanti||'?'};
    } else if(k.key==='renk'){
      pts = arac.renk==='orijinal'?max:arac.renk==='boya'?max*0.3:max*0.6;
      detaylar[k.key]={pts:pts,max:max,badge:arac.renk==='orijinal'?'ok':arac.renk==='boya'?'warn':'na',val:arac.renk||'?'};
    } else if(k.key==='kaporta'){
      pts = arac.kaporta==='yok'?max:arac.kaporta==='hafif'?max*0.5:0;
      detaylar[k.key]={pts:pts,max:max,badge:arac.kaporta==='yok'?'ok':arac.kaporta==='hafif'?'warn':'bad',val:arac.kaporta||'?'};
    }
    toplam+=pts; maxToplam+=max;
  });
  return {toplam:Math.round(toplam), maxToplam:maxToplam, pct:maxToplam>0?Math.round((toplam/maxToplam)*100):0, detaylar:detaylar};
}

function kmBarRenk(pct){ return pct>=75?'#3B6D11':pct>=50?'#BA7517':'#A32D2D'; }

function kmBadgeHtml(tip, val){
  var cls = {ok:'km-badge-ok',warn:'km-badge-warn',bad:'km-badge-bad',na:'km-badge-na'}[tip]||'km-badge-na';
  return '<span class="km-badge '+cls+'">'+val+'</span>';
}

function kmKriterDetay(detaylar, refDetaylar){
  return KM_KRITERLER.map(function(k){
    var d=detaylar[k.key], rd=refDetaylar?refDetaylar[k.key]:null;
    if(!d) return '';
    var kotu = rd && d.pts < rd.pts;
    return '<span style="font-size:11px;color:var(--mut)'+(kotu?';border-bottom:1px dashed var(--red)':'')+'" title="'+k.label+'">'+
      k.label+': '+kmBadgeHtml(d.badge,d.val)+'</span>';
  }).join(' ');
}

function yildizHtml(pct) {
  // 0-100 → 1-5 yıldız (0.5 hassasiyetle)
  var yildiz = Math.round((pct / 100) * 5 * 2) / 2;
  var html = '';
  for (var i = 1; i <= 5; i++) {
    if (yildiz >= i) html += '<span style="color:#F59E0B;font-size:14px">★</span>';
    else if (yildiz >= i - 0.5) html += '<span style="color:#F59E0B;font-size:14px">⯨</span>';
    else html += '<span style="color:#D1D5DB;font-size:14px">★</span>';
  }
  return html;
}

function degerSkoru(ar, ref) {
  // ── Çok kriterli değer skoru ─────────────────────────────────────────
  // Kural: null/undefined = BİLİNMİYOR → ne bonus ne ceza (nötr)
  //        Sayısal 0 veya açık seçim = gerçek değer → bonus/ceza uygulanır
  // Başlangıç 100 = referansla tam eşit

  var skor = 100;

  // ── 1. Ağır hasar ────────────────────────────────────────────────────
  if      (ar.hasar === 'var') skor -= 40; // Diskalifiye
  else if (ar.hasar === 'yok') skor += 5;  // Açıkça temiz

  // ── 2. Tramer ────────────────────────────────────────────────────────
  if (ar.tramer !== null && ar.tramer !== undefined) {
    if      (ar.tramer === 0)              skor += 5;  // Açıkça temiz
    else if (ar.tramer < 5000)             skor -= 8;
    else if (ar.tramer < 15000)            skor -= 18;
    else if (ar.tramer < 30000)            skor -= 28;
    else                                   skor -= 38;
  }
  // null/undefined → nötr

  // ── 3. Boyalı parça ──────────────────────────────────────────────────
  if (ar.boya !== null && ar.boya !== undefined) {
    if (ar.boya === 0) {
      skor += 3;  // Açıkça boyasız
    } else {
      var boyaCeza = ar.boya * 4;
      if (ar.boya >= 5) boyaCeza += 10;
      skor -= Math.min(boyaCeza, 35);
    }
  }

  // ── 4. Değişen parça ─────────────────────────────────────────────────
  if (ar.degisen !== null && ar.degisen !== undefined) {
    if (ar.degisen === 0) {
      skor += 3;  // Açıkça değişen yok
    } else {
      var degisenCeza = ar.degisen * 5;
      if (ar.degisen >= 3) degisenCeza += 8;
      skor -= Math.min(degisenCeza, 30);
    }
  }

  // ── 5. KM ────────────────────────────────────────────────────────────
  var refKm = ref.km || 0;
  if (ar.km !== null && ar.km !== undefined && ar.km > 0 && refKm > 0) {
    var kmOran = ar.km / refKm;
    if      (kmOran <= 0.5)  skor += 12;
    else if (kmOran <= 0.75) skor += 7;
    else if (kmOran <= 0.9)  skor += 3;
    else if (kmOran <= 1.1)  skor += 0;
    else if (kmOran <= 1.3)  skor -= 8;
    else if (kmOran <= 1.6)  skor -= 16;
    else                     skor -= 24;
  }

  // ── 6. Servis geçmişi ────────────────────────────────────────────────
  if      (ar.servis === 'tam')   skor += 8;
  else if (ar.servis === 'kismi') skor += 2;
  else if (ar.servis === 'yok')   skor -= 8;

  // ── 7. Ekspertiz ─────────────────────────────────────────────────────
  if      (ar.ekspertiz === 'yapildi')   skor += 6;
  else if (ar.ekspertiz === 'yapilmadi') skor -= 5;

  // ── 8. Garanti ───────────────────────────────────────────────────────
  if      (ar.garanti === 'var') skor += 5;
  else if (ar.garanti === 'yok') skor -= 3;

  // ── 9. Orijinal renk ─────────────────────────────────────────────────
  if      (ar.renk === 'orijinal') skor += 4;
  else if (ar.renk === 'boya')     skor -= 6;

  // ── 10. Kaporta ──────────────────────────────────────────────────────
  if      (ar.kaporta === 'yok')   skor += 3;
  else if (ar.kaporta === 'hafif') skor -= 5;
  else if (ar.kaporta === 'agir')  skor -= 15;

  // ── 11. Fiyat farkı (en önemli kriter) ───────────────────────────────
  var refFiyat = ref.fiyat || 0;
  if (ar.fiyat && refFiyat) {
    var fiyatFarki = (ar.fiyat - refFiyat) / refFiyat;
    skor -= Math.round(fiyatFarki * 50); // %10 ucuz → +5, %10 pahalı → -5
  }

  // ── 12. Yıl ──────────────────────────────────────────────────────────
  var refYil = ref.yil || 0;
  if (ar.yil && refYil) {
    var yilFark = ar.yil - refYil;
    if      (yilFark >= 3)  skor += 8;
    else if (yilFark >= 1)  skor += 4;
    else if (yilFark >= -2) skor -= 4;
    else if (yilFark < -2)  skor -= 8;
  }

  return Math.round(skor);
}

function kmHesapla(){
  kmRefGuncelle();
  // Eğer kmAraclar form render edilmemişse, DOM'daki formları tara
  if (!kmAraclar.length) {
    var formEl = document.getElementById('km-araclar');
    if (formEl) {
      var kartEl = formEl.querySelectorAll('.km-kart');
      if (kartEl.length) {
        kartEl.forEach(function(kart, idx) {
          var kaldir = kart.querySelector('.km-kaldir-btn');
          var id = kaldir ? parseInt(kaldir.getAttribute('data-id')) : (idx+1);
          if (!kmAraclar.find(function(a){return a.id===id;})) {
            kmAraclar.push({id:id, url:'', kaynak:'', _grup:'A', _p:{}});
          }
        });
      }
    }
  }
  var araclar = kmAraclariOku();
  // fiyatı olan araçları filtrele
  araclar = araclar.filter(function(ar){ return ar.fiyat || ar.km || ar.yil; });
  if(!araclar.length){ flash('Önce araç ekleyip bilgilerini doldurun!'); return; }

  var refPuan = kmPuanla(kmRef, kmRef);
  var sonuclar = araclar.map(function(ar){
    return Object.assign({}, ar, {puan: kmPuanla(ar, kmRef)});
  });

  // Değer skorunu hesapla
  sonuclar.forEach(function(ar) {
    ar.degerSkoru = degerSkoru(ar, { fiyat: kmRef.fiyat||0, km: kmRef.km||0, yil: kmRef.yil||0, hasar: kmRef.hasar, tramer: kmRef.tramer||0, boya: kmRef.boya||0, degisen: kmRef.degisen||0, servis: kmRef.servis, garanti: kmRef.garanti, ekspertiz: kmRef.ekspertiz, renk: kmRef.renk, kaporta: kmRef.kaporta });
  });

  // Sıralama: Kategori önceliği (İyi>Makul>Pahalı), sonra degerSkoru azalan
  var katSira = {'cok-iyi':0, 'iyi':1, 'makul':2, 'pahali':3};
  function tmpKat(skor) {
    if (skor >= 115) return 'cok-iyi';
    if (skor >= 100) return 'iyi';
    if (skor >= 80)  return 'makul';
    return 'pahali';
  }
  sonuclar.sort(function(a,b){
    var katA = katSira[tmpKat(a.degerSkoru)] || 99;
    var katB = katSira[tmpKat(b.degerSkoru)] || 99;
    if (katA !== katB) return katA - katB;          // Önce kategori
    return b.degerSkoru - a.degerSkoru;             // Aynı kategoride skor azalan
  });

  var refAd = ((kmRef.marka||'')+(kmRef.model?' '+kmRef.model:'')).trim() || 'Referans araç';
  var daha_iyi = sonuclar.filter(function(r){return r.puan.pct >= refPuan.pct;}).length;
  var elendi = sonuclar.length - daha_iyi;

  // Değer kategorisi — 100=referansla eşit, +yüksek=daha iyi, -düşük=daha kötü
  function degerKategori(skor) {
    if (skor >= 115) return 'cok-iyi';  // Referanstan belirgin iyi
    if (skor >= 100) return 'iyi';       // Referansa eşit veya biraz iyi
    if (skor >= 80)  return 'makul';     // Kabul edilebilir
    return 'pahali';                      // Referansa göre kötü değer
  }

  // Global: aktif filtre (sonuç sayfası yeniden render için)
  window._kmAktifFiltre = window._kmAktifFiltre || '';
  window._kmSonuclar   = sonuclar;
  window._kmRefPuan    = refPuan;
  window._kmRef        = kmRef;

  var html = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px">'+
    '<div class="km-stat"><div class="km-stat-num">'+sonuclar.length+'</div><div class="km-stat-lbl">Toplam araç</div></div>'+
    '<div class="km-stat"><div class="km-stat-num" style="color:var(--grn)">'+daha_iyi+'</div><div class="km-stat-lbl">Daha iyi / eşit</div></div>'+
    '<div class="km-stat"><div class="km-stat-num" style="color:var(--red)">'+elendi+'</div><div class="km-stat-lbl">Elendi</div></div>'+
  '</div>';

  // ── Değer filtresi ─────────────────────────────────────────────────────
  var sayiCokIyi = sonuclar.filter(function(r){ return degerKategori(r.degerSkoru)==='cok-iyi'; }).length;
  var sayiIyi    = sonuclar.filter(function(r){ return degerKategori(r.degerSkoru)==='iyi';     }).length;
  var sayiMakul  = sonuclar.filter(function(r){ return degerKategori(r.degerSkoru)==='makul';   }).length;
  var sayiPahali = sonuclar.filter(function(r){ return degerKategori(r.degerSkoru)==='pahali';  }).length;

  html += '<div id="km-deger-filtre" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;align-items:center">'+
    '<span style="font-size:11px;color:var(--mut);margin-right:2px">Filtrele:</span>'+
    '<button class="km-filtre-btn km-filtre-aktif" data-filtre="" style="padding:5px 12px;border-radius:20px;border:1px solid var(--brd2);font-size:12px;cursor:pointer;font-family:inherit;background:var(--txt);color:var(--yuz)">Tümü ('+sonuclar.length+')</button>'+
    (sayiCokIyi ? '<button class="km-filtre-btn" data-filtre="cok-iyi" style="padding:5px 12px;border-radius:20px;border:1px solid #166534;font-size:12px;cursor:pointer;font-family:inherit;background:#f0fdf4;color:#166534">🔥 Çok İyi Fiyat ('+sayiCokIyi+')</button>' : '')+
    (sayiIyi    ? '<button class="km-filtre-btn" data-filtre="iyi"     style="padding:5px 12px;border-radius:20px;border:1px solid #3B6D11;font-size:12px;cursor:pointer;font-family:inherit;background:#f0fdf4;color:#3B6D11">✓ İyi Fiyat ('+sayiIyi+')</button>' : '')+
    (sayiMakul  ? '<button class="km-filtre-btn" data-filtre="makul"   style="padding:5px 12px;border-radius:20px;border:1px solid #BA7517;font-size:12px;cursor:pointer;font-family:inherit;background:#fffbeb;color:#BA7517">~ Makul ('+sayiMakul+')</button>' : '')+
    (sayiPahali ? '<button class="km-filtre-btn" data-filtre="pahali"  style="padding:5px 12px;border-radius:20px;border:1px solid #7f1d1d;font-size:12px;cursor:pointer;font-family:inherit;background:#fef2f2;color:#7f1d1d">✗ Pahalı ('+sayiPahali+')</button>' : '')+
  '</div>';

  // Referans kart
  html += '<div class="km-kart" style="border-left:3px solid var(--blu);margin-bottom:12px">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'+
      '<span style="font-size:13px;font-weight:500">Referans: '+refAd+'</span>'+
      '<div style="display:flex;align-items:baseline;gap:4px"><span style="font-size:22px;font-weight:300">'+refPuan.pct+'</span><span style="font-size:11px;color:var(--mut)">/100</span></div>'+
    '</div>'+
    '<div class="km-score-bar" style="margin-bottom:8px"><div class="km-score-fill" style="width:'+refPuan.pct+'%;background:'+kmBarRenk(refPuan.pct)+'"></div></div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:6px">'+kmKriterDetay(refPuan.detaylar, null)+'</div>'+
  '</div>';

  html += '<div class="km-baslik" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">'+
    '<span>Sıralanmış karşılaştırma</span>'+
    '<span style="font-size:10px;color:var(--mut);font-weight:400">En iyi değer → En pahalı</span>'+
  '</div>';

  // ── Kart HTML üret (filtreden bağımsız, veriyi _html'e yaz) ──────────
  sonuclar.forEach(function(ar, i){
    var s = ar.puan;
    var fark = s.pct - refPuan.pct;
    ar._rank = i + 1;
    ar._kategori = degerKategori(ar.degerSkoru);

    var degerEtiket = '';
    if (ar.degerSkoru >= 115) degerEtiket = '<span style="background:#166534;color:#fff;font-size:10px;padding:2px 7px;border-radius:10px;font-weight:600">🔥 Çok İyi Fiyat</span>';
    else if (ar.degerSkoru >= 100) degerEtiket = '<span style="background:#3B6D11;color:#fff;font-size:10px;padding:2px 7px;border-radius:10px;font-weight:600">✓ İyi Fiyat</span>';
    else if (ar.degerSkoru >= 80) degerEtiket = '<span style="background:#BA7517;color:#fff;font-size:10px;padding:2px 7px;border-radius:10px;font-weight:600">~ Makul</span>';
    else degerEtiket = '<span style="background:#7f1d1d;color:#fff;font-size:10px;padding:2px 7px;border-radius:10px;font-weight:600">✗ Pahalı</span>';

    var kenarlk = fark >= 0 ? 'border-left:4px solid #22c55e' : fark >= -15 ? 'border-left:4px solid #f59e0b' : 'border-left:4px solid #ef4444';
    var ilanBtn = ar.url ? '<a href="'+ar.url+'" target="_blank" style="display:inline-block;padding:4px 12px;background:var(--blu);color:#fff;border-radius:5px;font-size:11px;text-decoration:none;margin-top:8px">İlana Git ↗</a>' : '';

    ar._html = '<div class="km-kart km-kart-sonuc" data-kategori="'+ar._kategori+'" style="'+kenarlk+';margin-bottom:10px">'+
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">'+
        '<div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0">'+
          '<div style="background:'+(fark>=0?'#22c55e':fark>=-15?'#f59e0b':'#ef4444')+';color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex-shrink:0">'+ar._rank+'</div>'+
          '<div style="min-width:0;flex:1">'+
            '<div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+ar.ad+'</div>'+
            '<div style="font-size:11px;color:var(--mut);margin-top:2px">'+(ar.yil?ar.yil+' yıl · ':'')+(ar.fiyat?'₺'+ar.fiyat.toLocaleString('tr-TR'):'')+(ar.km?' · '+ar.km.toLocaleString('tr-TR')+' km':'')+'</div>'+
            '<div style="margin-top:4px">'+yildizHtml(s.pct)+' <span style="font-size:10px;color:var(--mut)">('+s.pct+'/100)</span></div>'+
          '</div>'+
        '</div>'+
        '<div style="text-align:right;flex-shrink:0;margin-left:8px">'+
          degerEtiket+'<br>'+
          (fark>=0?'<span style="font-size:11px;color:#22c55e;font-weight:500">▲ +'+fark+' puan</span>':'<span style="font-size:11px;color:#ef4444;font-weight:500">▼ '+fark+' puan</span>')+
        '</div>'+
      '</div>'+
      '<div class="km-score-bar" style="margin-bottom:8px"><div class="km-score-fill" style="width:'+s.pct+'%;background:'+kmBarRenk(s.pct)+'"></div></div>'+
      '<div style="display:flex;flex-wrap:wrap;gap:5px">'+kmKriterDetay(s.detaylar, refPuan.detaylar)+'</div>'+
      ilanBtn+
    '</div>';
  });

  // ── Grup A / B ayrımı + container ────────────────────────────────────
  var grupA = sonuclar.filter(function(ar){ return ar._grup === 'A'; });
  var grupB = sonuclar.filter(function(ar){ return ar._grup !== 'A'; });

  function grupHtml(baslik, renk, liste) {
    if (!liste.length) return '';
    return '<div class="km-grup-baslik" style="font-size:12px;font-weight:600;color:'+renk+';text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px;border-bottom:1px solid var(--brd);padding-bottom:4px">'+baslik+'</div>'+
      liste.map(function(ar){ return ar._html; }).join('');
  }

  var refMarka = (kmRef.marka||'').toLowerCase();
  var refModel = (kmRef.model||'').toLowerCase();

  html += '<div id="km-liste-container">';
  html += grupHtml('🎯 Aynı Marka & Model — '+refMarka.toUpperCase()+' '+refModel.toUpperCase(), 'var(--blu)', grupA);
  if (grupB.length) html += grupHtml('📊 Farklı Model / Alternatifler', '#6B3FA0', grupB);
  html += '</div>';

  // Özet tavsiye
  var enIyi = sonuclar[0];
  var tavsiye = '';
  if (enIyi && enIyi._kategori === 'cok-iyi') tavsiye = '💡 <b>'+enIyi.ad+'</b> listede en iyi fiyat/kalite oranına sahip araç.';
  else if (enIyi && enIyi.degerSkoru >= 95) tavsiye = '💡 Listenin en iyi değerlisi <b>'+(enIyi.ad||'1. araç')+'</b>. Referans araçla yakın kalitede.';
  else if (refPuan.pct >= 80) tavsiye = '✅ Referans araç kalite açısından listedeki araçlardan iyi durumda.';
  else tavsiye = '⚠️ Referans araçta eksik bilgiler var, daha doğru karşılaştırma için tüm alanları doldurun.';
  html += '<div style="background:var(--bg);border-radius:8px;padding:10px 14px;font-size:12px;color:var(--txt);margin-top:8px">'+tavsiye+'</div>';

  document.getElementById('km-sonuc-icerik').innerHTML = html;
  kmSekme('sonuc');

  // ── Filtre buton event'leri ───────────────────────────────────────────
  document.getElementById('km-deger-filtre').addEventListener('click', function(e) {
    var btn = e.target.closest('.km-filtre-btn');
    if (!btn) return;
    var filtre = btn.getAttribute('data-filtre');

    // Aktif buton stilini güncelle
    document.querySelectorAll('.km-filtre-btn').forEach(function(b) {
      var isAktif = b === btn;
      b.classList.toggle('km-filtre-aktif', isAktif);
      b.style.background = isAktif ? 'var(--txt)' : '';
      b.style.color      = isAktif ? 'var(--yuz)' : '';
      b.style.fontWeight = isAktif ? '600' : '400';
    });

    // Kartları filtrele
    var kartlar = document.querySelectorAll('.km-kart-sonuc');
    var gorunenGruplar = {};
    kartlar.forEach(function(kart) {
      var kat = kart.getAttribute('data-kategori');
      var goster = !filtre || kat === filtre;
      kart.style.display = goster ? '' : 'none';
      if (goster) gorunenGruplar[kat] = true;
    });

    // Grup başlıklarını gizle (tüm kartları gizliyse)
    document.querySelectorAll('.km-grup-baslik').forEach(function(gb) {
      // Bir sonraki kardeş kartlara bak
      var sonraki = gb.nextElementSibling;
      var grubGorunur = false;
      while (sonraki && sonraki.classList.contains('km-kart-sonuc')) {
        if (sonraki.style.display !== 'none') { grubGorunur = true; break; }
        sonraki = sonraki.nextElementSibling;
      }
      gb.style.display = grubGorunur ? '' : 'none';
    });

    // Boş sonuç mesajı
    var container = document.getElementById('km-liste-container');
    var mevcutBos = document.getElementById('km-filtre-bos');
    var tumGizli = Array.from(kartlar).every(function(k){ return k.style.display === 'none'; });
    if (tumGizli) {
      if (!mevcutBos) {
        var bos = document.createElement('div');
        bos.id = 'km-filtre-bos';
        bos.style.cssText = 'text-align:center;padding:30px;color:var(--mut);font-size:13px';
        bos.textContent = 'Bu kategoride araç bulunamadı.';
        container.appendChild(bos);
      }
    } else {
      if (mevcutBos) mevcutBos.remove();
    }
  });
}

// Karşılaştırma listesini başlat
kmAraclariRender();

// KM arac kaldır butonu — event delegation
document.addEventListener('click', function(e) {
  var btn = e.target.closest('.km-kaldir-btn');
  if (btn) kmAracKaldir(parseInt(btn.getAttribute('data-id')));
});

// ─── ANA SEKME & KM BUTON LISTENER'LARI ────────────────────────────────────

function linkExportEt() {
  var links = [];
  var sabitler = [
    {url:'p-ot-url-sb',site:'sahibinden'},{url:'p-ot-url-ar',site:'arabam'},{url:'p-ot-url-lg',site:'letgo'}
  ];
  sabitler.forEach(function(a){
    var u=(document.getElementById(a.url)||{value:''}).value.trim();
    if(u) links.push({tip:'otomatik',site:a.site,url:u});
  });
  var extra=document.getElementById('p-ot-extra-listesi');
  if(extra) extra.querySelectorAll('.ot-extra-url').forEach(function(el){
    var u=el.value.trim(); if(!u) return;
    var site=u.indexOf('arabam')!==-1?'arabam':u.indexOf('letgo')!==-1?'letgo':'sahibinden';
    links.push({tip:'otomatik',site:site,url:u});
  });
  var manuel=document.getElementById('p-manuel-url-listesi');
  if(manuel) manuel.querySelectorAll('.manuel-url-inp').forEach(function(el){
    var u=el.value.trim(); if(!u) return;
    var site=u.indexOf('arabam')!==-1?'arabam':u.indexOf('letgo')!==-1?'letgo':'sahibinden';
    links.push({tip:'manuel',site:site,url:u});
  });
  if(!links.length){flash('Aktarılacak link yok');return;}
  var blob=new Blob([JSON.stringify({tarih:new Date().toLocaleString('tr-TR'),links:links},null,2)],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='aracradar_linkler_'+new Date().toISOString().slice(0,10)+'.json';
  a.click();URL.revokeObjectURL(a.href);
  flash('✓ '+links.length+' link indirildi');
}

function linkImportEt(metin) {
  var links;
  try {
    var v=JSON.parse(metin); links=v.links||v;
  } catch(e) {
    links=metin.split('\n').map(function(s){return s.trim();}).filter(function(s){return s.startsWith('http');})
      .map(function(u){return {tip:'otomatik',url:u,site:u.indexOf('arabam')!==-1?'arabam':u.indexOf('letgo')!==-1?'letgo':'sahibinden'};});
  }
  if(!links||!links.length){flash('Dosyada link bulunamadı');return;}
  var sabitMap={sahibinden:'p-ot-url-sb',arabam:'p-ot-url-ar',letgo:'p-ot-url-lg'};
  var dolu={sahibinden:false,arabam:false,letgo:false};
  links.forEach(function(l){
    if(l.tip==='manuel') return;
    var site=l.site||(l.url.indexOf('arabam')!==-1?'arabam':l.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
    var id=sabitMap[site];
    if(id&&!dolu[site]){var el=document.getElementById(id);if(el){el.value=l.url;dolu[site]=true;}}
  });
  flash('✓ '+links.length+' link yüklendi');
}


// ── Hazır tarama linkleri ────────────────────────────────────────────────────
var HAZIR_LINKLER = [
  // Otomobil grubu
  { site:'sahibinden', url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', aralik:240, etiket:'Otomobil', prefix:'sb' },
  { site:'arabam',     url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50', aralik:240, etiket:'Otomobil', prefix:'ar' },
  { site:'letgo',      url:'https://www.letgo.com/arabalar_c15706?filter=yil:[2005-];km:[-350000];yakit-tipi:benzin,dizel;vites-tipi:otomatik;agir-hasar-kayitli:hayir;lpg:var,yok;takas-durumu:evet,hayir', aralik:240, etiket:'Otomobil', prefix:'lg' },
  // Arazi grubu
  { site:'sahibinden', url:'https://www.sahibinden.com/arazi-suv-pickup/dizel,benzin-lpg/otomatik/sahibinden?a277_min=2005&a116446=1263360&a276_min=100000', aralik:480, etiket:'Arazi', prefix:'sb2' },
  { site:'arabam',     url:'https://www.arabam.com/ikinci-el/arazi-suv-pick-up-sahibinden?minkm=100000&fuel=Benzin&fuel=Dizel&fuel=LPG&gear=Otomatik&gear=Yar%C4%B1+Otomatik&status=%C4%B0kinci+El&severaldamaged=false', aralik:480, etiket:'Arazi', prefix:'ar2' },
  // Tarihe göre
  { site:'sahibinden', url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&sorting=date_desc&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', aralik:720, etiket:'Tarih', prefix:'sb3' },
  { site:'arabam',     url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50&sort=startedAt.desc', aralik:720, etiket:'Tarih', prefix:'ar3' },
];

function hizliKurulumYukle() {
  var btn = document.getElementById('btn-hizli-kur');
  if (btn) { btn.disabled=true; btn.textContent='⏳ Yükleniyor...'; }

  // Tüm ayarları oluştur — baslatTarama()'nın beklediği format
  var ayarlar = {
    urls: [
      // Otomobil grubu — 4 dk
      { url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', site:'sahibinden', sayfa:9999, maxIlan:0, aralik:240000, etiket:'Otomobil' },
      { url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50', site:'arabam', sayfa:9999, maxIlan:0, aralik:240000, etiket:'Otomobil' },
      { url:'https://www.letgo.com/arabalar_c15706?filter=yil:[2005-];km:[-350000];yakit-tipi:benzin,dizel;vites-tipi:otomatik;agir-hasar-kayitli:hayir;lpg:var,yok;takas-durumu:evet,hayir', site:'letgo', sayfa:9999, maxIlan:0, aralik:240000, etiket:'Otomobil' },
      // Arazi grubu — 8 dk
      { url:'https://www.sahibinden.com/arazi-suv-pickup/dizel,benzin-lpg/otomatik/sahibinden?a277_min=2005&a116446=1263360&a276_min=100000', site:'sahibinden', sayfa:9999, maxIlan:0, aralik:480000, etiket:'Arazi' },
      { url:'https://www.arabam.com/ikinci-el/arazi-suv-pick-up-sahibinden?minkm=100000&fuel=Benzin&fuel=Dizel&fuel=LPG&gear=Otomatik&gear=Yar%C4%B1+Otomatik&status=%C4%B0kinci+El&severaldamaged=false', site:'arabam', sayfa:9999, maxIlan:0, aralik:480000, etiket:'Arazi' },
      // Tarihe göre — 12 dk
      { url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&sorting=date_desc&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', site:'sahibinden', sayfa:9999, maxIlan:0, aralik:720000, etiket:'Tarih' },
      { url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50&sort=startedAt.desc', site:'arabam', sayfa:9999, maxIlan:0, aralik:720000, etiket:'Tarih' }
    ],
    etiket: 'Otomobil',
    aralik: 240000,
    toplamSayfa: 9999,
    baseUrl: 'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000'
  };

  // Önce kaydet
  chrome.runtime.sendMessage({ action: 'otaramaKaydet', ayarlar: ayarlar }, function() {
    // Taramayı başlat
    chrome.runtime.sendMessage({ action: 'otaramaBaslat', ayarlar: ayarlar }, function(r) {
      if (btn) { btn.disabled=false; btn.textContent='⬇ Linkleri Yükle'; }
      if (r && r.ok) {
        flash('▶ 7 link yüklendi, tarama başladı!');
        // Ayarlar sekmesinden İlan Takip'e geç
        var btnTakip = document.getElementById('btn-sekme-takip');
        if (btnTakip) btnTakip.click();
      } else {
        flash('⚠ Tarama zaten çalışıyor veya başlatılamadı');
      }
    });
  });
}

// Otomatik tarama — sayfa açılınca yüklü ayarlar varsa otomatik başlat
function otomatikBaslat() {
  chrome.storage.local.get(['ot_ayarlar', 'ot_oto_baslat'], function(items) {
    if (!items.ot_oto_baslat) return; // Otomatik başlatma aktif değil
    var ayarlar = items.ot_ayarlar;
    if (!ayarlar) return;
    // Zaten çalışıyorsa başlatma
    chrome.runtime.sendMessage({action:'durumAl'}, function(r) {
      if (r && r.aktif) return; // Zaten taranıyor
      // 2sn bekle sonra başlat
      setTimeout(function() {
        var btnBaslat = document.getElementById('btn-tarama-baslat') || document.querySelector('[id*="baslat"]');
        if (btnBaslat) { btnBaslat.click(); }
      }, 2000);
    });
  });
}


function bildirimPanelToggle(btn) {
  if (!('Notification' in window)) { return; }
  if (Notification.permission === 'granted') {
    var sesiz = localStorage.getItem('ar_sesiz') === '1';
    localStorage.setItem('ar_sesiz', sesiz ? '0' : '1');
    btn.textContent = sesiz ? '🔔 Açık' : '🔕 Sessiz';
    btn.style.color  = sesiz ? '#3fb950' : 'var(--mut)';
    // Korna sesi test
    if (sesiz && typeof vroomSesiCal === 'function') vroomSesiCal();
    return;
  }
  if (Notification.permission === 'denied') {
    flash('Tarayıcı ayarlarından bildirimlere izin verin');
    return;
  }
  Notification.requestPermission().then(function(p) {
    if (p === 'granted') {
      btn.textContent = '🔔 Açık';
      btn.style.color = '#3fb950';
      if (typeof vroomSesiCal === 'function') vroomSesiCal();
      chrome.runtime.sendMessage({action: 'bildirimIzinVerildi'});
    }
  });
}


// ── İlan silme butonları ────────────────────────────────────────────────────
function ilanSilBasildi(btn) {
  var gun    = parseInt(btn.getAttribute('data-gun'))  || 0;
  var sifir  = btn.getAttribute('data-sifir') === '1';
  var durumEl = document.getElementById('sil-durum');
  
  var mesaj = '';
  if (gun > 0 && sifir) mesaj = gun + ' günden eski VE sıfır TL olanlar silinecek';
  else if (gun > 0)     mesaj = gun + ' günden eski ilanlar silinecek';
  else if (sifir)       mesaj = 'Fiyatı sıfır olan tüm ilanlar silinecek';

  if (!confirm(mesaj + '.\nEmin misiniz? Bu işlem geri alınamaz.')) return;

  btn.disabled = true;
  btn.textContent = '⏳ Siliniyor...';
  if (durumEl) durumEl.textContent = 'Silme işlemi başladı...';

  chrome.runtime.sendMessage({
    action: 'ilanSil',
    gun: gun,
    sifirSil: sifir
  }, function(r) {
    btn.disabled = false;
    // Butonu eski haline getir
    var btnMetinMap = {
      '30-false':  '📅 30 Gün Eskisini Sil',
      '45-false':  '📅 45 Gün Eskisini Sil',
      '60-false':  '📅 60 Gün Eskisini Sil',
      '0-true':    '💰 Sıfır TL Olanları Sil',
      '30-true':   '🔥 30 Gün + Sıfır TL',
      '45-true':   '🔥 45 Gün + Sıfır TL',
      '60-true':   '🔥 60 Gün + Sıfır TL',
    };
    var key = gun + '-' + sifir;
    btn.textContent = btnMetinMap[key] || btn.textContent;

    if (chrome.runtime.lastError || !r) {
      if (durumEl) durumEl.textContent = '✗ Hata oluştu';
      return;
    }
    if (r.silinen === 0) {
      if (durumEl) durumEl.textContent = '✓ Silinecek ilan bulunamadı';
    } else {
      if (durumEl) durumEl.style.color = '#3fb950';
      if (durumEl) { durumEl.style.color="#3fb950"; durumEl.textContent = String(r.silinen) + " ilan silindi, " + String(r.kalan||0) + " kalan. Yukleniyor..."; }
      // Listeyi yenile
      setTimeout(function(){ if(typeof yukle==='function') yukle(true); }, 1000);
    }
  });
}


function aktifKontrolBasildi() {
  var btn = document.getElementById('btn-aktif-kontrol');
  var durumEl = document.getElementById('sil-durum');
  if (!confirm('Tüm ilanların linki kontrol edilecek (bu 10-20 dakika sürebilir).\n404 dönen ilanlar silinecek. Devam?')) return;
  btn.disabled = true;
  btn.textContent = '⏳ Kontrol ediliyor...';
  if (durumEl) { durumEl.style.color='var(--mut2)'; durumEl.textContent = 'Linkler kontrol ediliyor... (lütfen paneli kapatmayın)'; }

  // İlerleme mesajlarını dinle
  var ilerlemeDinleyici = function(msg) {
    if (msg.action === 'aktifKontrolIlerleme' && durumEl) {
      var pct = msg.toplam ? Math.round(msg.tamamlanan/msg.toplam*100) : 0;
      durumEl.textContent = msg.tamamlanan.toLocaleString('tr-TR') + ' / ' + msg.toplam.toLocaleString('tr-TR') + ' kontrol edildi (%' + pct + ') — ' + msg.silinen + ' silinecek bulundu';
    }
  };
  chrome.runtime.onMessage.addListener(ilerlemeDinleyici);

  chrome.runtime.sendMessage({action:'aktifKontrol'}, function(r) {
    chrome.runtime.onMessage.removeListener(ilerlemeDinleyici);
    btn.disabled = false;
    btn.textContent = '🔗 Aktif Olmayan İlanları Sil (Tümü)';
    if (!r || r.silinen === 0) {
      if (durumEl) durumEl.textContent = 'Silinecek ilan bulunamadi (tum ilanlar aktif)';
    } else {
      if (durumEl) { durumEl.style.color='#3fb950'; durumEl.textContent = r.silinen.toLocaleString('tr-TR') + ' ilan silindi, ' + (r.kalan||0).toLocaleString('tr-TR') + ' kaldi'; }
      setTimeout(function(){ if(typeof yukle==='function') yukle(true); }, 1000);
    }
  });
}


function tumunuSilBasildi() {
  if (!confirm('DİKKAT! TÜM ilanlar silinecek. Emin misiniz?')) return;
  if (!confirm('Son onay: Tüm veri silinecek, geri alınamaz!')) return;

  var btn = document.getElementById('btn-tumunu-sil-gh');
  var durumEl = document.getElementById('sil-durum');
  btn.disabled = true;
  btn.textContent = 'Siliniyor...';
  if (durumEl) { durumEl.style.color='#f87171'; durumEl.textContent = 'DB temizleniyor...'; }

  // 1. DB'yi temizle
  chrome.runtime.sendMessage({action:'tumunuSil'}, function() {});

  // 2. GitHub'ı direkt sıfırla — Token storage'dan okunur
  var GH_TOKEN = (typeof localStorage !== 'undefined' && localStorage.getItem('gh_token')) || '';
  var GH_REPO  = 'tasiyicihesap/aracradar';
  var GH_API   = 'https://api.github.com';

  function ghSha(path, cb) {
    fetch(GH_API+'/repos/'+GH_REPO+'/contents/'+path, {
      headers: {'Authorization': 'token '+GH_TOKEN}
    }).then(function(r){ return r.json(); })
    .then(function(d){ cb(d.sha||null); })
    .catch(function(){ cb(null); });
  }

  function ghSifirla(path, sha, cb) {
    fetch(GH_API+'/repos/'+GH_REPO+'/contents/'+path, {
      method: 'PUT',
      headers: {'Authorization':'token '+GH_TOKEN,'Content-Type':'application/json'},
      body: JSON.stringify({message:'Sifirlandı', content: btoa('[]'), sha: sha, branch:'main'})
    }).then(function(r){ cb(r.ok||r.status===201); })
    .catch(function(){ cb(false); });
  }

  if (durumEl) durumEl.textContent = 'GitHub sifirlanıyor...';

  // Tüm parçaları sıfırla
  var parcaların = [];
  for (var i=0; i<20; i++) parcaların.push('data/ilanlar_'+i+'.json');
  var idx = 0;
  var hata = 0;

  function siraSifirla() {
    if (idx >= parcaların.length) {
      // meta.json sıfırla
      var meta = JSON.stringify({toplam:0,guncelleme:Date.now(),versiyon:3,parca_sayisi:1,parcalar:['data/ilanlar_0.json']});
      ghSha('data/meta.json', function(sha) {
        fetch(GH_API+'/repos/'+GH_REPO+'/contents/data/meta.json', {
          method:'PUT',
          headers:{'Authorization':'token '+GH_TOKEN,'Content-Type':'application/json'},
          body: JSON.stringify({message:'Meta sifirlandı', content: btoa(meta), sha: sha, branch:'main'})
        }).then(function() {
          btn.disabled = false;
          btn.textContent = 'Tum ilanları Sil + GitHub Sifirla';
          if (durumEl) { durumEl.style.color='#3fb950'; durumEl.textContent = 'GitHub sifirlandı! Taramayı baslatin.'; }
        });
      });
      return;
    }
    ghSha(parcaların[idx], function(sha) {
      if (!sha) { idx++; siraSifirla(); return; } // Dosya yok, atla
      ghSifirla(parcaların[idx], sha, function(ok) {
        if (!ok) hata++;
        idx++;
        if (durumEl) durumEl.textContent = 'GitHub: '+idx+'/17 silindi...';
        setTimeout(siraSifirla, 300);
      });
    });
  }

  siraSifirla();
}


// ── Tema Sistemi ─────────────────────────────────────────────────────────────
var TEMALAR = [
  {
    ad: 'Gece', ikon: '🌑',
    bg:'#0d1117', yuz:'#161b22', brd:'rgba(255,255,255,0.08)', brd2:'rgba(255,255,255,0.15)',
    txt:'#e8e8e8', mut:'#8a8f9a', blu:'#1f6feb', blud:'#58a6ff',
    grn:'#3fb950', red:'#f85149', ora:'#f0883e', pur:'#bc8cff'
  },
  {
    ad: 'Lacivert', ikon: '🌊',
    bg:'#050d1a', yuz:'#0a1628', brd:'rgba(88,166,255,0.12)', brd2:'rgba(88,166,255,0.25)',
    txt:'#cdd9e5', mut:'#768390', blu:'#2188ff', blud:'#79c0ff',
    grn:'#56d364', red:'#ff7b72', ora:'#ffa657', pur:'#d2a8ff'
  },
  {
    ad: 'Mor', ikon: '🔮',
    bg:'#0d0d1a', yuz:'#13132b', brd:'rgba(188,140,255,0.12)', brd2:'rgba(188,140,255,0.25)',
    txt:'#e2d9f3', mut:'#8b7fad', blu:'#8957e5', blud:'#bc8cff',
    grn:'#3fb950', red:'#f85149', ora:'#d29922', pur:'#d2a8ff'
  },
  {
    ad: 'Zümrüt', ikon: '🌿',
    bg:'#0a1512', yuz:'#0f2018', brd:'rgba(63,185,80,0.12)', brd2:'rgba(63,185,80,0.25)',
    txt:'#d4e8d4', mut:'#6a9a72', blu:'#2ea043', blud:'#56d364',
    grn:'#56d364', red:'#f85149', ora:'#e3b341', pur:'#bc8cff'
  },
  {
    ad: 'Kızıl', ikon: '🔥',
    bg:'#130a0a', yuz:'#1e1010', brd:'rgba(248,81,73,0.12)', brd2:'rgba(248,81,73,0.25)',
    txt:'#f0d0d0', mut:'#9a7070', blu:'#da3633', blud:'#ff7b72',
    grn:'#3fb950', red:'#ff7b72', ora:'#f0883e', pur:'#bc8cff'
  },
  {
    ad: 'Altın', ikon: '✨',
    bg:'#12100a', yuz:'#1c1a0f', brd:'rgba(210,153,34,0.15)', brd2:'rgba(210,153,34,0.3)',
    txt:'#f0e4b0', mut:'#9a8a5a', blu:'#d29922', blud:'#e3b341',
    grn:'#3fb950', red:'#f85149', ora:'#f0883e', pur:'#bc8cff'
  },
  {
    ad: 'Gündüz', ikon: '☀️',
    bg:'#f0f2f5', yuz:'#ffffff', brd:'rgba(0,0,0,0.1)', brd2:'rgba(0,0,0,0.2)',
    txt:'#1a1a2e', mut:'#666680', blu:'#1f6feb', blud:'#0969da',
    grn:'#1a7f37', red:'#cf222e', ora:'#bc4c00', pur:'#6e40c9'
  },
];

var _aktifTema = 0;

function temaUygula(idx) {
  var t = TEMALAR[idx % TEMALAR.length];
  var root = document.documentElement;
  root.style.setProperty('--bg',   t.bg);
  root.style.setProperty('--yuz',  t.yuz);
  root.style.setProperty('--brd',  t.brd);
  root.style.setProperty('--brd2', t.brd2);
  root.style.setProperty('--txt',  t.txt);
  root.style.setProperty('--mut',  t.mut);
  root.style.setProperty('--blu',  t.blu);
  root.style.setProperty('--blud', t.blud);
  root.style.setProperty('--grn',  t.grn);
  root.style.setProperty('--red',  t.red);
  root.style.setProperty('--ora',  t.ora || '#f0883e');
  root.style.setProperty('--pur',  t.pur || '#bc8cff');
  _aktifTema = idx % TEMALAR.length;
  // Butonu güncelle
  var btn = document.getElementById('btn-tema');
  if (btn) btn.textContent = t.ikon + ' ' + t.ad;
  // Kaydet
  try { localStorage.setItem('ar_tema', String(_aktifTema)); } catch(e) {}
}

function temaSonraki() {
  temaUygula(_aktifTema + 1);
}


// ── Hızlı Kurulum Link Yönetimi ──────────────────────────────────────────────
var HIZLI_LINK_KEY = 'ar_hizli_linkler';

var HIZLI_LINKLER_VARSAYILAN = [
  { url:'https://www.sahibinden.com/otomobil/sahibinden?a116445=1263354', aralik:240, etiket:'Otomobil', aktif:true },
  { url:'https://www.arabam.com/ikinci-el/otomobil', aralik:240, etiket:'Otomobil', aktif:true },
  { url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&sorting=date_desc&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', aralik:240, etiket:'Tarih', aktif:true },
  { url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50&sort=startedAt.desc', aralik:240, etiket:'Tarih', aktif:true },
  { url:'https://www.letgo.com/arabalar_c15706?filter=yil:[2005-];km:[-350000];yakit-tipi:benzin,dizel;vites-tipi:otomatik;agir-hasar-kayitli:hayir;lpg:var,yok;takas-durumu:evet,hayir&sorting=desc-creation', aralik:240, etiket:'Tarih', aktif:true },
  { url:'https://www.sahibinden.com/otomobil/dizel,benzin-lpg/otomatik/sahibinden?pagingSize=50&a116445=1263354&a4_max=350000&favoriteSearchTitle=arama1&a5_min=2005&price_min=50000&price_max=750000', aralik:480, etiket:'Otomobil', aktif:true },
  { url:'https://www.arabam.com/ikinci-el/otomobil-sahibinden?minYear=2005&gear=Otomatik&gear=Yar%C4%B1+Otomatik&fuel=Benzin&fuel=Dizel&fuel=LPG&maxkm=350000&severaldamaged=false&take=50', aralik:480, etiket:'Otomobil', aktif:true },
  { url:'https://www.letgo.com/arabalar_c15706?filter=yil:[2005-];km:[-350000];yakit-tipi:benzin,dizel;vites-tipi:otomatik;agir-hasar-kayitli:hayir;lpg:var,yok;takas-durumu:evet,hayir', aralik:480, etiket:'Otomobil', aktif:true },
  { url:'https://www.sahibinden.com/arazi-suv-pickup/dizel,benzin-lpg/otomatik/sahibinden?a277_min=2005&a116446=1263360&a276_min=100000', aralik:480, etiket:'Arazi', aktif:true },
];

// chrome.storage.local'dan async yükle — callback(linkler) ile döner
function hizliLinkleriYukleAsync(callback) {
  try {
    chrome.storage.local.get(HIZLI_LINK_KEY, function(res) {
      if (chrome.runtime.lastError) {
        var ls = null;
        try { ls = JSON.parse(localStorage.getItem(HIZLI_LINK_KEY)); } catch(e) {}
        return callback(ls && ls.length ? ls : HIZLI_LINKLER_VARSAYILAN.slice());
      }
      var val = res[HIZLI_LINK_KEY];
      if (val && val.length) {
        try { localStorage.setItem(HIZLI_LINK_KEY, JSON.stringify(val)); } catch(e) {}
        callback(val);
      } else {
        var ls = null;
        try { ls = JSON.parse(localStorage.getItem(HIZLI_LINK_KEY)); } catch(e) {}
        callback(ls && ls.length ? ls : HIZLI_LINKLER_VARSAYILAN.slice());
      }
    });
  } catch(e) {
    var ls = null;
    try { ls = JSON.parse(localStorage.getItem(HIZLI_LINK_KEY)); } catch(e2) {}
    callback(ls && ls.length ? ls : HIZLI_LINKLER_VARSAYILAN.slice());
  }
}

// Sync okuma (localStorage cache'den)
function hizliLinkleriYukle() {
  var kaydedilen = null;
  try { kaydedilen = JSON.parse(localStorage.getItem(HIZLI_LINK_KEY)); } catch(e) {}
  return kaydedilen && kaydedilen.length ? kaydedilen : HIZLI_LINKLER_VARSAYILAN.slice();
}

function hizliLinkleriKaydet(linkler) {
  try { localStorage.setItem(HIZLI_LINK_KEY, JSON.stringify(linkler)); } catch(e) {}
  try {
    var obj = {};
    obj[HIZLI_LINK_KEY] = linkler;
    chrome.storage.local.set(obj);
  } catch(e) {}
}

function siteTespit(url) {
  if (url.includes('sahibinden.com')) return { ad:'SHB', renk:'#f0883e' };
  if (url.includes('arabam.com'))    return { ad:'ARB', renk:'#f85149' };
  if (url.includes('letgo.com'))     return { ad:'LTG', renk:'#bc8cff' };
  return { ad:'URL', renk:'#94a3b8' };
}

function hizliListeRenderWith(linkler) {
  var el = document.getElementById('hizli-link-listesi');
  if (!el) return;
  el.innerHTML = '';
  linkler.forEach(function(link, idx) {
    _hizliSatirEkle(el, link, idx);
  });
}

// v17.29: tek liste kuralı — sayfa arası en az 4 dk (240 sn); aynı adres iki kez varsa biri kalır (kısa aralıklı olan)
function hizliTemizle(linkler) {
  var gorulen = {}, sonuc = [], degisti = false;
  (linkler || []).forEach(function(l) {
    if (!l) { degisti = true; return; }
    var ar = parseInt(l.aralik) || 240;
    if (ar < 240) ar = 240;
    if (ar !== l.aralik) { l.aralik = ar; degisti = true; }
    var u = (l.url || '').trim();
    if (u && gorulen[u] !== undefined) {
      var onceki = sonuc[gorulen[u]];
      if (ar < onceki.aralik) onceki.aralik = ar;
      if (l.aktif !== false) onceki.aktif = true;
      degisti = true;
      return;
    }
    if (u) gorulen[u] = sonuc.length;
    sonuc.push(l);
  });
  return { linkler: sonuc, degisti: degisti };
}

function hizliListeRender() {
  var el = document.getElementById('hizli-link-listesi');
  if (!el) return;
  // Önce async yükle (chrome.storage), sonra render et
  hizliLinkleriYukleAsync(function(linkler) {
    var _tm = hizliTemizle(linkler);
    linkler = _tm.linkler;
    if (_tm.degisti) hizliLinkleriKaydet(linkler);
    // localStorage cache'i güncelle
    try { localStorage.setItem(HIZLI_LINK_KEY, JSON.stringify(linkler)); } catch(e) {}
    el.innerHTML = '';
    linkler.forEach(function(link, idx) {
      _hizliSatirEkle(el, link, idx);
    });
  }); // async callback sonu
}

// Tek satır HTML'i oluştur ve el'e ekle
function _hizliSatirEkle(el, link, idx) {
    var site = siteTespit(link.url);
    var aralikDk = Math.round((link.aralik||240) / 60);
    var satir = document.createElement('div');
    satir.style.cssText = 'display:flex;flex-direction:column;gap:6px;background:rgba(255,255,255,0.03);border:1px solid var(--brd);border-radius:8px;padding:10px';
    satir.innerHTML =
      '<div style="display:flex;gap:6px;align-items:center">'
      + '<span style="font-size:10px;font-weight:800;color:#fff;background:'+site.renk+';padding:2px 8px;border-radius:4px;flex-shrink:0">'+site.ad+'</span>'
      + '<input type="text" class="hl-url" data-idx="'+idx+'" value="'+link.url.replace(/"/g,'&quot;')+'" style="flex:1;font-size:11px;padding:5px 10px;background:var(--bg);border:1px solid var(--brd2);border-radius:6px;color:var(--txt);font-family:monospace;min-width:0" placeholder="https://www.sahibinden.com/...">'
      + '<button class="hl-sil" data-idx="'+idx+'" style="padding:4px 9px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.2);border-radius:5px;color:#f87171;font-size:11px;cursor:pointer;flex-shrink:0">✕</button>'
      + '</div>'
      + '<div style="display:flex;gap:6px;align-items:center">'
      + '<input type="text" class="hl-etiket" data-idx="'+idx+'" value="'+(link.etiket||'')+'" style="width:90px;font-size:11px;padding:4px 8px;background:var(--bg);border:1px solid var(--brd2);border-radius:5px;color:var(--txt);font-family:inherit" placeholder="Etiket">'
      + '<select class="hl-aralik" data-idx="'+idx+'" style="font-size:11px;padding:4px 8px;background:var(--bg);border:1px solid var(--brd2);border-radius:5px;color:var(--txt);font-family:inherit;cursor:pointer">'
      + [4,5,6,8,10,12,15,20,30].map(function(dk){
          return '<option value="'+dk*60+'"'+(aralikDk==dk?' selected':'')+'>'+(dk)+' dk</option>';
        }).join('')
      + '</select>'
      + '<label style="display:flex;align-items:center;gap:4px;font-size:11px;color:var(--mut2);cursor:pointer;flex-shrink:0;margin-left:4px">'
      + '<input type="checkbox" class="hl-aktif" data-idx="'+idx+'"'+(link.aktif!==false?' checked':'')+' style="cursor:pointer"> Aktif'
      + '</label>'
      + '</div>';
    el.appendChild(satir);
}

function hizliKaydetBasildi() {
  var el = document.getElementById('hizli-link-listesi');
  if (!el) return;
  var linkler = hizliLinkleriYukle();
  // URL güncelle
  el.querySelectorAll('.hl-url').forEach(function(inp) {
    var i = parseInt(inp.getAttribute('data-idx'));
    if (linkler[i]) linkler[i].url = inp.value.trim();
  });
  el.querySelectorAll('.hl-etiket').forEach(function(inp) {
    var i = parseInt(inp.getAttribute('data-idx'));
    if (linkler[i]) linkler[i].etiket = inp.value.trim();
  });
  el.querySelectorAll('.hl-aralik').forEach(function(sel) {
    var i = parseInt(sel.getAttribute('data-idx'));
    if (linkler[i]) linkler[i].aralik = parseInt(sel.value);
  });
  el.querySelectorAll('.hl-aktif').forEach(function(chk) {
    var i = parseInt(chk.getAttribute('data-idx'));
    if (linkler[i]) linkler[i].aktif = chk.checked;
  });
  hizliLinkleriKaydet(linkler);
  flash('✓ Linkler kaydedildi');
  hizliListeRender();
}

// Silme ve ekleme event delegation
document.addEventListener('click', function(e) {
  if (e.target.classList.contains('hl-sil')) {
    var idx = parseInt(e.target.getAttribute('data-idx'));
    var linkler = hizliLinkleriYukle();
    linkler.splice(idx, 1);
    hizliLinkleriKaydet(linkler);
    hizliListeRender();
  }
});

function hizliEkleBasildi() {
  var linkler = hizliLinkleriYukle();
  linkler.push({ url:'', aralik:240, etiket:'', aktif:true });
  hizliLinkleriKaydet(linkler);
  hizliListeRender();
  // Son satırın URL alanına focus
  var el = document.getElementById('hizli-link-listesi');
  if (el) {
    var inputs = el.querySelectorAll('.hl-url');
    if (inputs.length) inputs[inputs.length-1].focus();
  }
}

function hizliKurulumYukle() {
  // Önce kaydet
  hizliKaydetBasildi();
  var linkler = hizliLinkleriYukle().filter(function(l){ return l.aktif !== false && l.url; });
  if (!linkler.length) { flash('Aktif link yok!'); return; }

  var btn = document.getElementById('btn-hizli-kur');
  if (btn) { btn.disabled=true; btn.textContent='⏳ Yükleniyor...'; }

  var urls = linkler.map(function(l) {
    var site = l.url.includes('arabam') ? 'arabam' : l.url.includes('letgo') ? 'letgo' : 'sahibinden';
    return { url:l.url, site:site, sayfa:9999, maxIlan:0, aralik:(l.aralik||240)*1000, etiket:l.etiket||'' };
  });

  var ayarlar = {
    urls: urls,
    etiket: urls[0] ? urls[0].etiket : '',
    aralik: (linkler[0].aralik||240)*1000,
    toplamSayfa: 9999,
    baseUrl: urls[0] ? urls[0].url : ''
  };

  chrome.runtime.sendMessage({action:'otaramaKaydet', ayarlar:ayarlar}, function() {
    chrome.runtime.sendMessage({action:'otaramaBaslat', ayarlar:ayarlar}, function(r) {
      if (btn) { btn.disabled=false; btn.textContent='⬇ Yükle ve Tara'; }
      if (r && r.ok) {
        flash('▶ Tarama başladı — '+urls.length+' link');
        var btnTakip = document.getElementById('btn-sekme-takip');
        if (btnTakip) btnTakip.click();
      } else {
        flash('⚠ Tarama zaten çalışıyor');
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', function() {
  // Ana sekmeler
  var btnTakip  = document.getElementById('btn-sekme-takip');
  var btnAnaliz = document.getElementById('btn-sekme-analiz');
  var btnKarsi  = document.getElementById('btn-sekme-karsilastir');
  var btnBenzer = document.getElementById('btn-sekme-benzer');
  var btnAyar   = document.getElementById('btn-sekme-ayarlar');
  if (btnTakip)  btnTakip.addEventListener('click',  function(){ anaSekmeDegistir('takip'); });
  if (btnAnaliz) btnAnaliz.addEventListener('click', function(){ anaSekmeDegistir('analiz'); });
  if (btnKarsi)  btnKarsi.addEventListener('click',  function(){ anaSekmeDegistir('karsilastir'); });
  if (btnBenzer) btnBenzer.addEventListener('click', function(){ anaSekmeDegistir('benzer'); });
  if (btnAyar)   btnAyar.addEventListener('click',   function(){ anaSekmeDegistir('ayarlar'); });

  // KM iç sekmeler
  var kt = document.getElementById('kmtab-referans');
  var kl = document.getElementById('kmtab-liste');
  var ks = document.getElementById('kmtab-sonuc');
  if (kt) kt.addEventListener('click', function(){ kmSekme('referans'); });
  if (kl) kl.addEventListener('click', function(){ kmSekme('liste'); });
  if (ks) ks.addEventListener('click', function(){ kmSekme('sonuc'); });

  // KM eylem butonları
  var btnRI = document.getElementById('btn-ref-ileri');
  var btnEk = document.getElementById('btn-km-arac-ekle');
  var btnGe = document.getElementById('btn-liste-geri');
  var btnHe = document.getElementById('btn-km-hesapla');
  if (btnRI) btnRI.addEventListener('click', function(){ kmSekme('liste'); });
  if (btnEk) btnEk.addEventListener('click', kmAracEkle);
  if (btnGe) btnGe.addEventListener('click', function(){ kmSekme('referans'); });
  if (btnHe) btnHe.addEventListener('click', kmHesapla);
  var btnHeUst = document.getElementById('btn-km-hesapla-ust');
  if (btnHeUst) btnHeUst.addEventListener('click', kmHesapla);
  var btnGeUst = document.getElementById('btn-liste-geri-ust');
  if (btnGeUst) btnGeUst.addEventListener('click', function(){ kmSekme('referans'); });
  // Referans alanları — event delegation ile kmRefGuncelle tetikle
  // (panel.html'deki inline handler'ların yerini alıyor — MV3/Edge uyumu)
  var refAlanlari = ['ref-marka','ref-model','ref-yil','ref-km','ref-fiyat',
    'ref-motor','ref-yakit','ref-vites','ref-hasar','ref-tramer','ref-boya',
    'ref-degisen','ref-servis','ref-garanti','ref-ekspertiz','ref-renk',
    'ref-kaporta','ref-not'];
  refAlanlari.forEach(function(id) {
    var el = document.getElementById(id);
    if (el) {
      el.addEventListener('input',  kmRefGuncelle);
      el.addEventListener('change', kmRefGuncelle);
    }
  });

  // Event delegation - butonlar dinamik render edilse bile çalışır
  document.addEventListener('click', function(e) {
    var btn = e.target.closest('#btn-km-hesapla, #btn-km-hesapla-ust');
    if (btn) { e.preventDefault(); kmHesapla(); }
    var geriBtn = e.target.closest('#btn-liste-geri, #btn-liste-geri-ust');
    if (geriBtn) { e.preventDefault(); kmSekme('referans'); }
    var ekBtn = e.target.closest('#btn-km-arac-ekle');
    if (ekBtn) { e.preventDefault(); kmAracEkle(); }
    var listBtn = e.target.closest('#btn-km-listeden-ekle');
    if (listBtn) { e.preventDefault(); kmListedenEkle(); }
    var refBtn = e.target.closest('#btn-ref-ileri');
    if (refBtn) { e.preventDefault(); kmSekme('liste'); }
    var refLinkBtn = e.target.closest('#btn-ref-link-cek');
    if (refLinkBtn) { e.preventDefault(); refLinkCek(); }
  });

  // Pencere kapat butonu

  // Otomatik taramaya ek site ekleme
  var otSayaci = 0;

// ── Extra site satırı oluştur (tam özellikli) ─────────────────────────────
function otExtraSatirOlustur(url, sayfa, maxIlan, aralik, etiket, renk, numara) {
  url     = url     || '';
  sayfa   = sayfa   || '';
  maxIlan = maxIlan || '';
  aralik  = aralik  || 0;
  etiket  = etiket  || '';
  renk    = renk    || '#888';
  numara  = numara  || '?';

  var div = document.createElement('div');
  div.className = 'p-ot-url-satir';
  div.style.cssText = 'display:flex;align-items:center;gap:5px;margin-bottom:7px;flex-wrap:wrap';

  var aralikOpts = `<option value="0">🌐 Global</option>
<option value="3">3 sn</option>
<option value="5">5 sn</option>
<option value="10">10 sn</option>
<option value="15">15 sn</option>
<option value="20">20 sn</option>
<option value="30">30 sn</option>
<option value="45">45 sn</option>
<option value="60">1 dk</option>
<option value="120">2 dk</option>
<option value="180">3 dk</option>
<option value="300">5 dk</option>`
    .split('\n').map(function(o){ return o.trim(); }).filter(Boolean).join('');

  div.innerHTML =
    '<span style="font-size:10px;background:'+renk+';color:#fff;padding:2px 6px;border-radius:3px;flex-shrink:0;font-weight:700">'+numara+'</span>' +
    '<input type="text" placeholder="https://..." class="ot-extra-url" style="flex:1;min-width:120px" value="'+url.replace(/"/g,'&quot;')+'">' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--mut)">Sayfa</span>' +
      '<input type="number" min="0" class="ot-extra-sayfa" style="width:50px;text-align:center" value="'+sayfa+'">' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--mut)">MaxİL</span>' +
      '<input type="number" min="0" class="ot-extra-maxilan" style="width:52px;text-align:center" value="'+maxIlan+'">' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--blu);font-weight:600">⏱ Aralik</span>' +
      '<select class="ot-extra-aralik" style="width:80px;font-size:11px;padding:3px;border:1px solid var(--blu);border-radius:5px;background:var(--yuz);color:var(--txt);font-weight:600">' +
        aralikOpts +
      '</select>' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--mut)">Etiket</span>' +
      '<select class="ot-extra-etiket ot-satir-etiket" style="width:105px;font-size:11px;padding:3px;border:1px solid var(--brd);border-radius:5px;background:var(--bg);color:var(--txt)">' +
        '<option value="">-- Seçin --</option>' +
      '</select>' +
    '</div>' +
    '<button class="ot-extra-sil" style="padding:3px 8px;background:transparent;color:var(--red);border:1px solid var(--brd2);border-radius:5px;cursor:pointer;font-size:13px;margin-top:12px" title="Sil">✕</button>';

  // Aralik değerini set et
  var selAralik = div.querySelector('.ot-extra-aralik');
  if (selAralik) selAralik.value = String(aralik);

  // Etiket dropdown'ı doldur
  var selEtiket = div.querySelector('.ot-extra-etiket');
  if (selEtiket && window._etiketListesi && window._etiketListesi.length) {
    window._etiketListesi.forEach(function(e){
      var o = document.createElement('option');
      o.value = e; o.textContent = e;
      if (e === etiket) o.selected = true;
      selEtiket.appendChild(o);
    });
  } else if (selEtiket && etiket) {
    var o = document.createElement('option');
    o.value = etiket; o.textContent = etiket; o.selected = true;
    selEtiket.appendChild(o);
  }

  // URL değişince otomatik etiket çıkar
  var urlInp = div.querySelector('.ot-extra-url');
  if (urlInp) {
    urlInp.addEventListener('input', function() {
      var selEt = div.querySelector('.ot-extra-etiket');
      if (!selEt || selEt.value) return; // zaten seçiliyse dokunma
      var oto = window.urldenEtiketCikar && window.urldenEtiketCikar(urlInp.value.trim());
      if (!oto) return;
      // Etiket listede yoksa ekle
      if (window._etiketEkle) window._etiketEkle(oto);
      // Bu select'te seç
      for (var i=0;i<selEt.options.length;i++) {
        if (selEt.options[i].value === oto) { selEt.value = oto; return; }
      }
      var o2 = document.createElement('option'); o2.value=oto; o2.textContent=oto; o2.selected=true;
      selEt.insertBefore(o2, selEt.lastChild); // "Yeni Etiket"'ten önce
      selEt.value = oto;
    });
  }

  // Sil butonu
  div.querySelector('.ot-extra-sil').addEventListener('click', function(){ div.remove(); _otNumaraGuncelle(); });

  return div;
}

function _otNumaraGuncelle() {
  var liste = document.getElementById('p-ot-extra-listesi');
  if (!liste) return;
  var satirlar = liste.querySelectorAll('.p-ot-url-satir');
  satirlar.forEach(function(div, i) {
    var span = div.querySelector('span');
    if (span) span.textContent = String(i + 4);
  });
}

  // Otomatik tarama toplu link yapıştırma
  var btnOtTopluAc = document.getElementById('btn-ot-toplu-ac');
  if (btnOtTopluAc) btnOtTopluAc.addEventListener('click', function() {
    var alan = document.getElementById('ot-toplu-alan');
    var txt  = document.getElementById('ot-toplu-txt');
    if (!alan) return;
    alan.style.display = alan.style.display === 'none' ? 'block' : 'none';
    if (alan.style.display === 'block' && txt) { txt.value = ''; txt.focus(); }
  });

  var btnOtTopluUygula = document.getElementById('btn-ot-toplu-uygula');
  if (btnOtTopluUygula) btnOtTopluUygula.addEventListener('click', function() {
    var txt = document.getElementById('ot-toplu-txt');
    if (!txt || !txt.value.trim()) return;
    var metin = txt.value;
    var satirlar = metin.split('\n');
    var urls = [];
    satirlar.forEach(function(s) {
      s = s.trim();
      if (s.indexOf('http') === 0) {
        s.split(/\s+/).forEach(function(token) {
          if (token.indexOf('http') === 0 && (token.indexOf('sahibinden') !== -1 || token.indexOf('arabam') !== -1 || token.indexOf('letgo') !== -1)) {
            urls.push(token.replace(/[,;'"()]+$/, ''));
          }
        });
      }
    });
    if (!urls.length) { flash('⚠ Geçerli link bulunamadı'); return; }

    // Otomatik tarama extra listesine ekle
    var extraListe = document.getElementById('p-ot-extra-listesi');
    // SHB/ARB/LTG sabit alanlarını önce doldur, fazlası extra'ya
    var sabitMap = {sahibinden:'p-ot-url-sb', arabam:'p-ot-url-ar', letgo:'p-ot-url-lg'};
    var doldurulan = {sahibinden:false, arabam:false, letgo:false};

    urls.forEach(function(url) {
      var site = url.indexOf('arabam') !== -1 ? 'arabam' : url.indexOf('letgo') !== -1 ? 'letgo' : 'sahibinden';
      if (!doldurulan[site]) {
        var el = document.getElementById(sabitMap[site]);
        if (el) { el.value = url; doldurulan[site] = true; return; }
      }
      // Sabit doluysa extra'ya ekle
      if (extraListe) {
        var renkMap2 = {sahibinden:'#FF6600', arabam:'#E31837', letgo:'#6B3FA0'};
        var numara2 = extraListe.querySelectorAll('.p-ot-url-satir').length + 4;
        var div2 = otExtraSatirOlustur(url, '', '', 0, '', renkMap2[site], numara2);
        extraListe.appendChild(div2);
      }
    });

    document.getElementById('ot-toplu-alan').style.display = 'none';
    txt.value = '';
    setTimeout(function(){ if(window._etSelectDoldur) window._etSelectDoldur(); }, 50);
    flash('✓ ' + urls.length + ' link eklendi');
  });

  var btnOtTopluKapat = document.getElementById('btn-ot-toplu-kapat');
  if (btnOtTopluKapat) btnOtTopluKapat.addEventListener('click', function() {
    document.getElementById('ot-toplu-alan').style.display = 'none';
  });

  var btnOtSiteEkle = document.getElementById('p-ot-site-ekle');
  if (btnOtSiteEkle) btnOtSiteEkle.addEventListener('click', function() {
    var ekstraListe = document.getElementById('p-ot-extra-listesi');
    if (!ekstraListe) return;
    var numara = ekstraListe.querySelectorAll('.p-ot-url-satir').length + 4;
    var yeniSatir = otExtraSatirOlustur('','','','',0,'','#888', numara);
    ekstraListe.appendChild(yeniSatir);
    // Etiket dropdown'ını güncelle
    setTimeout(function(){ if(window._etSelectDoldur) window._etSelectDoldur(); }, 50);
  });

  // Sayfa ↔ Max İlan bağlantısı
  sayfaIlanBagla('p-ot-sayfa-sb', 'p-ot-ilan-sb');
  sayfaIlanBagla('p-ot-url-ar-sayfa', 'p-ot-ilan-ar');
  sayfaIlanBagla('p-ot-url-lg-sayfa', 'p-ot-ilan-lg');

  // Arşiv butonları - event delegation (CSP uyumlu)
  document.addEventListener('click', function(e) {
    var yukleBtn  = e.target.closest('.arsiv-yukle-btn');
    var silBtn    = e.target.closest('.arsiv-sil-btn');
    var linkTikla = e.target.closest('.arsiv-link-tikla');
    if (yukleBtn)  arsivYukle(parseInt(yukleBtn.getAttribute('data-arsiv-id')));
    if (silBtn)    arsivSil(parseInt(silBtn.getAttribute('data-arsiv-id')));
    if (linkTikla) arsivYukle(parseInt(linkTikla.getAttribute('data-arsiv-id')));
  });

  var btnKapat = document.getElementById('btn-kapat');
  if (btnKapat) btnKapat.addEventListener('click', function() { window.close(); });

  // ── LİNK EXPORT / IMPORT buton bağlantıları ────────────────────────────
  var btnExport = document.getElementById('btn-link-export');
  if (btnExport) btnExport.addEventListener('click', linkExport);

  var btnImportFile = document.getElementById('btn-link-import-file');
  if (btnImportFile) btnImportFile.addEventListener('change', function(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev) { linkImport(ev.target.result); };
    reader.readAsText(file);
    e.target.value = ''; // Aynı dosyayı tekrar seçebilsin
  });

  var btnPasteAc = document.getElementById('btn-link-paste-ac');
  if (btnPasteAc) btnPasteAc.addEventListener('click', function() {
    var wrap = document.getElementById('link-import-paste-wrap');
    if (wrap) wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
  });

  var btnPasteUygula = document.getElementById('btn-link-import-uygula');
  if (btnPasteUygula) btnPasteUygula.addEventListener('click', function() {
    var txt = document.getElementById('link-import-paste-txt');
    if (!txt || !txt.value.trim()) { flash('⚠ JSON metni boş'); return; }
    linkImport(txt.value.trim());
    document.getElementById('link-import-paste-wrap').style.display = 'none';
    txt.value = '';
  });

  var btnPasteKapat = document.getElementById('btn-link-import-kapat');
  if (btnPasteKapat) btnPasteKapat.addEventListener('click', function() {
    document.getElementById('link-import-paste-wrap').style.display = 'none';
  });

  var btnRefLink = document.getElementById('btn-ref-link-cek');
  if (btnRefLink) btnRefLink.addEventListener('click', refLinkCek);
  var btnListeden = document.getElementById('btn-km-listeden-ekle');
  if (btnListeden) btnListeden.addEventListener('click', kmListedenEkle);
});

// ─── AYARLAR SEKMESİ ─────────────────────────────────────────────────────────

function flash(msg) {
  var el = document.getElementById('flash');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('goster');
  setTimeout(function(){ el.classList.remove('goster'); }, 2500);
}

function panelAyarlariYukle() {
  chrome.runtime.sendMessage({ action: 'veriAl' }, function(r) {
    if (!r) return;
    // Etiket selectlerini doldur (ayarlar yüklendikten sonra)
    setTimeout(function(){ if(window._etSelectDoldur) window._etSelectDoldur(); }, 50);

    // Toggle
    var tog = document.getElementById('p-toggle-aktif');
    if (tog && r.ayarlar) tog.checked = r.ayarlar.aktif !== false;
    panelSliderGuncelle();

    // Otomatik tarama URL'leri
    var ot = r.otarama || {};
    var urls = ot.urls || [];
    var sb = urls.find(function(u){ return u && u.site === 'sahibinden'; }) || {};
    var ar = urls.find(function(u){ return u && u.site === 'arabam'; }) || {};
    var lg = urls.find(function(u){ return u && u.site === 'letgo'; }) || {};

    function sv(id, val) { var el = document.getElementById(id); if (el && val !== undefined) el.value = val; }
    function svSayfa(sayfaId, ilanId, sayfaVal, ilanVal) {
      var sayfaEl = document.getElementById(sayfaId);
      var ilanEl  = document.getElementById(ilanId);
      // maxIlan varsa onu yaz, sayfa boş kalsın
      if (ilanVal && ilanVal > 0) {
        if (sayfaEl) sayfaEl.value = '';
        if (ilanEl)  ilanEl.value  = ilanVal;
      } else {
        if (sayfaEl) sayfaEl.value = sayfaVal || '';
        if (ilanEl)  ilanEl.value  = '';
      }
    }
    sv('p-ot-url-sb',  sb.url  || ot.baseUrl || '');
    sv('p-ot-url-ar',  ar.url  || '');
    sv('p-ot-url-lg',  lg.url  || '');

    // Extra siteler — SHB/ARB/LTG dışındakileri yükle
    (function() {
      var extraListe = document.getElementById('p-ot-extra-listesi');
      if (!extraListe) return;
      extraListe.innerHTML = ''; // Temizle
      var renkMap = {sahibinden:'#FF6600', arabam:'#E31837', letgo:'#6B3FA0'};
      var numara = 4;
      urls.forEach(function(u) {
        if (!u || !u.url) return;
        // SHB/ARB/LTG sabit alanlara zaten yazıldı — atla
        if ((u.site==='sahibinden' && u.url===(sb.url||ot.baseUrl||'')) ||
            (u.site==='arabam'     && u.url===(ar.url||'')) ||
            (u.site==='letgo'      && u.url===(lg.url||''))) return;
        var renk = renkMap[u.site] || '#888';
        var aralikSn = u.aralik ? Math.round(u.aralik/1000) : 0;
        var satir = otExtraSatirOlustur(u.url, u.sayfa||'', u.maxIlan||'', aralikSn, u.etiket||'', renk, numara++);
        extraListe.appendChild(satir);
      });
    })();
    (function(){
      function svSel(id, v) {
        var el = document.getElementById(id); if (!el || !v) return;
        for (var i=0;i<el.options.length;i++) if(el.options[i].value===v){el.value=v;return;}
        var o=document.createElement('option');o.value=v;o.textContent=v;el.appendChild(o);el.value=v;
      }
      svSel('p-ot-etiket-sb', sb.etiket||'');
      svSel('p-ot-etiket-ar', ar.etiket||'');
      svSel('p-ot-etiket-lg', lg.etiket||'');
    })();
    // etiket: select ise value ata, yoksa input gibi davran
    (function(){
      var el = document.getElementById('p-ot-etiket');
      if (!el) return;
      var v = ot.etiket || '';
      if (el.tagName === 'SELECT') {
        for (var i=0;i<el.options.length;i++) { if(el.options[i].value===v){el.selectedIndex=i;return;} }
        if (v) { var o=document.createElement('option');o.value=v;o.textContent=v;el.appendChild(o);el.value=v; }
      } else { el.value = v; }
    })();
    svSayfa('p-ot-sayfa-sb',     'p-ot-ilan-sb', sb.sayfa || ot.toplamSayfa, sb.maxIlan||0);
    svSayfa('p-ot-url-ar-sayfa', 'p-ot-ilan-ar', ar.sayfa, ar.maxIlan||0);
    svSayfa('p-ot-url-lg-sayfa', 'p-ot-ilan-lg', lg.sayfa, lg.maxIlan||0);

    // Aralik ve periyot
    function ss(id, val) {
      var el = document.getElementById(id);
      if (!el || !val) return;
      for (var i = 0; i < el.options.length; i++) {
        if (el.options[i].value == String(val)) { el.selectedIndex = i; break; }
      }
    }
    ss('p-ot-aralik',  ot.aralik ? Math.round(ot.aralik / 1000) : 5);
    ss('p-ot-periyot', ot.periyot || 30);

    // Tarama durumu
    var td = r.tarama || {};
    if (window._widgetGuncelle) window._widgetGuncelle(td);
    // Otomatik tarama butonlarını sync et
    (function(){
      var kg=document.getElementById('p-btn-ot-kaydet');
      var dr=document.getElementById('p-btn-ot-dur');
      var bk=document.getElementById('p-btn-ot-bekle');
      var dv=document.getElementById('p-btn-ot-devam');
      var pr=document.getElementById('p-ot-progress');
      var pt=document.getElementById('p-ot-prog-txt');
      var pb=document.getElementById('p-ot-prog-bar');
      if (!kg) return;
      if (td.aktif) {
        kg.style.display='none'; dr.style.display='';
        bk.style.display=td.bekleme?'none':''; dv.style.display=td.bekleme?'':'none';
        if (pr) pr.style.display='block';
        if (pt) pt.textContent=(td.sayfa||0)+'/'+(td.toplamSayfa||'?')+' sayfa · +'+(td.eklenen||0)+' yeni';
        if (pb&&td.toplamSayfa) pb.style.width=Math.round((td.sayfa/td.toplamSayfa)*100)+'%';
      } else {
        kg.style.display=''; dr.style.display='none';
        bk.style.display='none'; dv.style.display='none';
        if (pr) pr.style.display='none';
      }
    })();
    var durumEl = document.getElementById('p-otarama-durum');
    if (durumEl) {
      if (td.aktif) {
        durumEl.style.display = 'block';
        durumEl.textContent = '▶ Tarama devam ediyor: ' + (td.sayfa||0) + '/' + (td.toplamSayfa||'?') + ' sayfa · +' + (td.eklenen||0) + ' yeni';
        var pbBtn = document.getElementById('p-btn-tarama');
        var durBtn = document.getElementById('p-btn-dur');
        if (pbBtn) pbBtn.style.display = 'none';
        if (durBtn) durBtn.style.display = '';
        var prog = document.getElementById('p-progress');
        var progTxt = document.getElementById('p-prog-txt');
        var progBar = document.getElementById('p-prog-bar');
        if (prog) prog.style.display = 'block';
        if (progTxt) progTxt.textContent = td.sayfa + '/' + (td.toplamSayfa||'?') + ' sayfa · +' + (td.eklenen||0) + ' yeni · ' + (td.guncellenen||0) + ' güncellendi';
        if (progBar && td.toplamSayfa) progBar.style.width = Math.round((td.sayfa/td.toplamSayfa)*100) + '%';
      } else {
        durumEl.style.display = 'none';
      }
    }
  });
}

function panelSliderGuncelle() {
  var tog = document.getElementById('p-toggle-aktif');
  var slider = document.getElementById('p-slider-bg');
  var knob = document.getElementById('p-slider-knob');
  if (!tog) return;
  if (slider) slider.style.background = tog.checked ? 'var(--blu)' : '#ccc';
  if (knob) knob.style.transform = tog.checked ? 'translateX(18px)' : 'translateX(0)';
}

// ── Ortak tarama başlatma fonksiyonu ─────────────────────────────────────────
function panelOtaramayiBaslat(ayarlar) {
  // Butonları hazırla
  var btnT  = document.getElementById('p-btn-tarama');
  var btnD  = document.getElementById('p-btn-dur');
  var btnB  = document.getElementById('p-btn-bekle');
  var btnDv = document.getElementById('p-btn-devam');
  var prog  = document.getElementById('p-progress');
  var progTxt = document.getElementById('p-prog-txt');
  if (btnT)  btnT.style.display  = 'none';
  if (btnD)  btnD.style.display  = '';
  if (btnB)  btnB.style.display  = '';
  if (btnDv) btnDv.style.display = 'none';
  if (prog)  prog.style.display  = 'block';
  if (progTxt) progTxt.textContent = 'Tarama başlatılıyor...';

  taramaBekleModu = false;
  if (ot_interval) { clearInterval(ot_interval); ot_interval = null; }

  chrome.runtime.sendMessage({ action: 'otaramaBaslat', ayarlar: ayarlar }, function() {
    if (chrome.runtime.lastError) return;
    flash('▶ Tarama başladı');

    // Sayaç kutucuklarını + geri sayım için taramaSayacInterval başlat
    if (!taramaSayacInterval) {
      taramaSayacInterval = setInterval(function() { taramaSayacGuncelle(); yukle(); }, 10000); // v17fix: 3s→10s piyasa kutusu için
    }

    ot_interval = setInterval(function() {
      if (taramaBekleModu) { clearInterval(ot_interval); ot_interval = null; return; }
      chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
        var td = res && res.tarama ? res.tarama : {};
        if (progTxt && td.aktif) {
          var sc = td.siteSayac || {};
          // Her sitenin kendi sayfa sayısını topla
          var toplamSayfa = 0, mevcutSayfa = 0;
          ['sahibinden','arabam','letgo'].forEach(function(s) {
            if (sc[s]) {
              mevcutSayfa += (sc[s].sayfa || 0);
              toplamSayfa += (sc[s].toplamSayfa || 0);
            }
          });
          var siteMsj = '';
          if (sc.sahibinden && !sc.sahibinden.bitti) siteMsj += ' SHB:+'+(sc.sahibinden.eklenen||0);
          else if (sc.sahibinden) siteMsj += ' SHB:✓'+(sc.sahibinden.eklenen||0);
          if (sc.arabam && !sc.arabam.bitti) siteMsj += ' ARB:+'+(sc.arabam.eklenen||0);
          else if (sc.arabam) siteMsj += ' ARB:✓'+(sc.arabam.eklenen||0);
          if (sc.letgo && !sc.letgo.bitti) siteMsj += ' LTG:+'+(sc.letgo.eklenen||0);
          else if (sc.letgo) siteMsj += ' LTG:✓'+(sc.letgo.eklenen||0);
          progTxt.textContent = mevcutSayfa+'/'+(toplamSayfa||'?')+' sayfa · +'+(td.eklenen||0)+' yeni'+siteMsj;
        }
        if (!td.aktif && !taramaBekleModu) {
          clearInterval(ot_interval); ot_interval = null;
          if (taramaSayacInterval) { clearInterval(taramaSayacInterval); taramaSayacInterval = null; }
          taramaButonlariSifirla();
          flash('✓ Tarama tamamlandı: +'+(td.eklenen||0)+' yeni ilan');
          yukle();
        }
      });
    }, 2000);
  });
}

function panelOtaramayiKaydet(hemenTara) {
  var urlSb   = (document.getElementById('p-ot-url-sb')       || {value:''}).value.trim();
  var urlAr   = (document.getElementById('p-ot-url-ar')       || {value:''}).value.trim();
  var urlLg   = (document.getElementById('p-ot-url-lg')       || {value:''}).value.trim();
  var sayfaSb = parseInt((document.getElementById('p-ot-sayfa-sb')     || {value:'100'}).value) || 100;
  var sayfaAr = parseInt((document.getElementById('p-ot-url-ar-sayfa') || {value:'50'}).value)  || 50;
  var sayfaLg = parseInt((document.getElementById('p-ot-url-lg-sayfa') || {value:'50'}).value)  || 50;
  var etiket  = (document.getElementById('p-ot-etiket')  || {value:''}).value.trim();
  var aralikSn= parseInt((document.getElementById('p-ot-aralik')  || {value:'5'}).value)  || 5;
  var periyot = parseInt((document.getElementById('p-ot-periyot') || {value:'30'}).value) || 30;

  var ilanSb = parseInt((document.getElementById('p-ot-ilan-sb')||{value:''}).value)||0;
  var ilanAr = parseInt((document.getElementById('p-ot-ilan-ar')||{value:''}).value)||0;
  var ilanLg = parseInt((document.getElementById('p-ot-ilan-lg')||{value:''}).value)||0;

  // Her site için kendi aralığını oku (0 = global aralık kullan)
  var aralikSnSb = parseInt((document.getElementById('p-ot-aralik-sb')||{value:'0'}).value)||0;
  var aralikSnAr = parseInt((document.getElementById('p-ot-aralik-ar')||{value:'0'}).value)||0;
  var aralikSnLg = parseInt((document.getElementById('p-ot-aralik-lg')||{value:'0'}).value)||0;

  var etSb = (document.getElementById('p-ot-etiket-sb')||{value:''}).value.trim();
  var etAr = (document.getElementById('p-ot-etiket-ar')||{value:''}).value.trim();
  var etLg = (document.getElementById('p-ot-etiket-lg')||{value:''}).value.trim();
  var urls = [];
  if (urlSb) urls.push({ url: urlSb, sayfa: sayfaSb, site: 'sahibinden', maxIlan: ilanSb||0, aralik: (aralikSnSb||aralikSn)*1000, etiket: etSb||etiket });
  if (urlAr) urls.push({ url: urlAr, sayfa: sayfaAr, site: 'arabam',     maxIlan: ilanAr||0, aralik: (aralikSnAr||aralikSn)*1000, etiket: etAr||etiket });
  if (urlLg) urls.push({ url: urlLg, sayfa: sayfaLg, site: 'letgo',      maxIlan: ilanLg||0, aralik: (aralikSnLg||aralikSn)*1000, etiket: etLg||etiket });

  // Extra URL'ler (aralik ve etiket de dahil)
  document.querySelectorAll('.ot-extra-url').forEach(function(el) {
    var u = el.value.trim();
    if (!u) return;
    var parent   = el.parentElement;
    var sayfaEl  = parent.querySelector('.ot-extra-sayfa');
    var maxEl    = parent.querySelector('.ot-extra-maxilan');
    var aralikEl = parent.querySelector('.ot-extra-aralik');
    var etiketEl = parent.querySelector('.ot-extra-etiket');
    var s  = parseInt(sayfaEl  ? sayfaEl.value  : '') || 50;
    var m  = parseInt(maxEl    ? maxEl.value    : '') || 0;
    var ar = parseInt(aralikEl ? aralikEl.value : '') || 0; // 0=Global
    var et = (etiketEl ? etiketEl.value : '') || etiket;
    var site = u.indexOf('arabam') !== -1 ? 'arabam' : u.indexOf('letgo') !== -1 ? 'letgo' : 'sahibinden';
    urls.push({ url: u, sayfa: s, site: site, maxIlan: m, aralik: ar ? ar*1000 : undefined, etiket: et });
  });

  if (hemenTara && !urls.length) { flash('En az bir URL girin!'); return; }

  var ayarlar = {
    baseUrl: urlSb || urlAr || urlLg,
    urls: urls,
    etiket: etiket,
    toplamSayfa: sayfaSb || 100,
    aralik: aralikSn * 1000,
    periyot: periyot
  };

  // Arşive kaydet
  arsivKaydet(urls, etiket);

  // Debug: aralik değerlerini konsola yaz
  console.log('[ARAÇRADAR] Kaydet — URL aralikler:', ayarlar.urls.map(function(u){return u.site+':'+Math.round(u.aralik/1000)+'sn';}));
  chrome.runtime.sendMessage({ action: 'otaramaKaydet', ayarlar: ayarlar }, function() {
    flash('✓ Kaydedildi');
    if (hemenTara) {
      chrome.runtime.sendMessage({ action: 'otaramaBaslat', ayarlar: ayarlar }, function() {
        flash('▶ Tarama başladı');
        // Durdur ve Bekle butonlarını göster
        var btnT  = document.getElementById('p-btn-tarama');
        var btnD  = document.getElementById('p-btn-dur');
        var btnB  = document.getElementById('p-btn-bekle');
        var btnDv = document.getElementById('p-btn-devam');
        var prog  = document.getElementById('p-progress');
        if (btnT)  btnT.style.display  = 'none';
        if (btnD)  btnD.style.display  = '';
        if (btnB)  btnB.style.display  = '';
        if (btnDv) btnDv.style.display = 'none';
        if (prog)  prog.style.display  = 'block';
        // Progress güncelleme döngüsü başlat
        var progTxt = document.getElementById('p-prog-txt');
        if (progTxt) progTxt.textContent = 'Tarama başlatıldı...';
        if (ot_interval) { clearInterval(ot_interval); ot_interval = null; }
        ot_interval = setInterval(function() {
          chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
            var td = res && res.tarama ? res.tarama : {};
            if (progTxt) progTxt.textContent = (td.sayfa||0)+'/'+(td.toplamSayfa||'?')+' sayfa · +'+(td.eklenen||0)+' yeni · '+(td.guncellenen||0)+' güncellendi';
            if (!td.aktif) {
              clearInterval(ot_interval);
              taramaButonlariSifirla();
              flash('✓ Tarama tamamlandı: +'+(td.eklenen||0)+' yeni ilan');
              yukle();
            }
          });
        }, 2000);
        setTimeout(panelAyarlariYukle, 1500);
      });
    }
  });
}

// Ayarlar sekmesi listener'ları
document.addEventListener('DOMContentLoaded', function() {
  // Ana sekme: Ayarlar
  var btnAyarlar = document.getElementById('btn-sekme-ayarlar');
  if (btnAyarlar) btnAyarlar.addEventListener('click', function() {
    anaSekmeDegistir('ayarlar');
    panelAyarlariYukle();
    arsivGoster();
    // Bekleyen tarama var mı kontrol et
    chrome.storage.local.get(['sb_tarama_devam'], function(r) {
      try {
        var d = JSON.parse(r['sb_tarama_devam']||'{}');
        if (d.baseUrl && !d.aktif && d.bekle) {
          // Bekleme modunda — Devam butonunu göster
          var dBtn = document.getElementById('p-btn-devam');
          var tBtn = document.getElementById('p-btn-tarama');
          if (dBtn) dBtn.style.display = '';
          if (tBtn) tBtn.style.display = 'none';
          var prog = document.getElementById('p-progress');
          var progTxt = document.getElementById('p-prog-txt');
          if (prog) prog.style.display = 'block';
          if (progTxt) progTxt.textContent = '⏸ Tarama beklemeye alındı — "Devam" ile sürdür';
          flash('⏸ Bekleyen tarama var — "Devam" butonuna basarak sürdürebilirsin');
        }
      } catch(e){}
    });
  });

  // Toggle
  var tog = document.getElementById('p-toggle-aktif');
  if (tog) tog.addEventListener('change', function() {
    panelSliderGuncelle();
    chrome.runtime.sendMessage({ action: 'ayarKaydet', ayarlar: { aktif: tog.checked } });
  });

  // Kaydet & Hemen Tara
  var btnOtKaydet = document.getElementById('p-btn-ot-kaydet');
  if (btnOtKaydet) btnOtKaydet.addEventListener('click', function() { panelOtaramayiKaydet(true); });

  document.getElementById('p-btn-ot-dur') && document.getElementById('p-btn-ot-dur').addEventListener('click', function() {
    chrome.runtime.sendMessage({action:'taramaDurdur'}, function() {
      document.getElementById('p-btn-ot-kaydet').style.display = '';
      document.getElementById('p-btn-ot-dur').style.display = 'none';
      document.getElementById('p-btn-ot-bekle').style.display = 'none';
      document.getElementById('p-btn-ot-devam').style.display = 'none';
      var pr = document.getElementById('p-ot-progress'); if (pr) pr.style.display = 'none';
      flash('■ Durduruldu');
    });
  });

  document.getElementById('p-btn-ot-bekle') && document.getElementById('p-btn-ot-bekle').addEventListener('click', function() {
    chrome.runtime.sendMessage({action:'taramaBekle'}, function() {
      document.getElementById('p-btn-ot-bekle').style.display = 'none';
      document.getElementById('p-btn-ot-devam').style.display = '';
      flash('⏸ Beklemeye alındı');
    });
  });

  document.getElementById('p-btn-ot-devam') && document.getElementById('p-btn-ot-devam').addEventListener('click', function() {
    chrome.runtime.sendMessage({action:'taramaDevam'}, function() {
      document.getElementById('p-btn-ot-bekle').style.display = '';
      document.getElementById('p-btn-ot-devam').style.display = 'none';
      flash('▶ Devam ediyor');
    });
  });

  // Sil (otomatik tarama sıfırla)
  var btnOtSil = document.getElementById('p-btn-ot-sil');
  if (btnOtSil) btnOtSil.addEventListener('click', function() {
    ['p-ot-url-sb','p-ot-url-ar','p-ot-url-lg','p-ot-etiket'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.value = '';
    });
    chrome.runtime.sendMessage({ action: 'otaramaKaydet', ayarlar: {} });
    flash('Otomatik tarama sıfırlandı');
  });

  // Manuel tarama
  var btnTarama = document.getElementById('p-btn-tarama');
  if (btnTarama) btnTarama.addEventListener('click', function() {
    var urls   = manuelUrllerAl();
    var etiket = (document.getElementById('p-inp-etiket') || {value:''}).value.trim() || 'Genel';
    var varsayilanSayfa = parseInt((document.getElementById('p-inp-bitis') || {value:'10'}).value) || 10;
    var aralik = parseInt((document.getElementById('p-inp-aralik') || {value:'10'}).value) || 10;

    if (!urls.length) { flash('En az bir URL girin'); return; }

    // Otomatik tarama ile TAM AYNI yapı
    var ayarlar = {
      urls: urls.map(function(u) {
        return {
          url: u.url,
          sayfa: u.sayfa || varsayilanSayfa,
          maxIlan: u.maxIlan || 0,
          aralik: u.aralik || (aralik * 1000), // Site bazlı aralik — yoksa global
          site: u.url.indexOf('arabam') !== -1 ? 'arabam' :
                u.url.indexOf('letgo')   !== -1 ? 'letgo'  : 'sahibinden'
        };
      }),
      baseUrl: urls[0].url,
      etiket: etiket,
      toplamSayfa: urls[0].sayfa || varsayilanSayfa,
      aralik: aralik * 1000,
      periyot: 9999
    };

    // Arşive kaydet
    arsivKaydet(ayarlar.urls, etiket);

    // Otomatik tarama butonunun yaptığının aynısı
    panelOtaramayiBaslat(ayarlar);
  });

  // Durdur
  var btnDur = document.getElementById('p-btn-dur');
  if (btnDur) btnDur.addEventListener('click', function() {
    chrome.runtime.sendMessage({ action: 'taramaDurdur' }, function() {
      if (chrome.runtime.lastError) return;
      taramaBekleModu = false;
      flash('⏹ Tarama durduruldu');
      taramaButonlariSifirla();
    });
  });

  var btnBekle = document.getElementById('p-btn-bekle');
  if (btnBekle) btnBekle.addEventListener('click', function() {
    // 1. Mevcut tarama bilgisini kaydet
    chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
      var td = res && res.tarama ? res.tarama : {};
      bekleState = {
        eklenen: td.eklenen || 0,
        guncellenen: td.guncellenen || 0
      };
      taramaBekleModu = true;

      // 2. Tüm interval'ları durdur
      if (taramaSayacInterval) { clearInterval(taramaSayacInterval); taramaSayacInterval = null; }
      if (ot_interval) { clearInterval(ot_interval); ot_interval = null; }

      // 3. Background'a durdur mesajı gönder (taramaAktif=false yapar)
      chrome.runtime.sendMessage({ action: 'taramaDurdur' }, function(){ if(chrome.runtime.lastError){} });

      // 4. Butonları ayarla
      var bBtn   = document.getElementById('p-btn-bekle');
      var dBtn   = document.getElementById('p-btn-devam');
      var durBtn = document.getElementById('p-btn-dur');
      var tBtn   = document.getElementById('p-btn-tarama');
      var prog   = document.getElementById('p-progress');
      var progTxt = document.getElementById('p-prog-txt');
      if (bBtn)    bBtn.style.display   = 'none';
      if (dBtn)    dBtn.style.display   = '';
      if (durBtn)  durBtn.style.display = '';
      if (tBtn)    tBtn.style.display   = 'none';
      if (prog)    prog.style.display   = 'block';
      if (progTxt) progTxt.textContent  = '⏸ Beklemeye alındı — "▶ Devam" ile sürdür';

      // 5. Sayaç kutucuklarını "beklemede" göster
      var sayacEl = document.getElementById('tarama-sayac');
      if (sayacEl) sayacEl.style.display = 'block';
      ['sb','ar','lg'].forEach(function(p) {
        var d = document.getElementById('sayac-'+p+'-durum');
        if (d) { d.textContent = '⏸ Beklemede'; d.style.color = '#BA7517'; }
      });

      flash('⏸ Tarama beklemeye alındı');
    });
  });

  var btnDevam = document.getElementById('p-btn-devam');
  if (btnDevam) btnDevam.addEventListener('click', function() {
    taramaBekleModu = false;

    // Storage'dan kayıtlı otarama ayarlarını oku ve yeniden başlat
    chrome.storage.local.get(['sb_otarama'], function(r) {
      var ot = {}; try { if(r['sb_otarama']) ot = JSON.parse(r['sb_otarama']); } catch(e){}
      var urls = ot.urls || [];
      if (!urls.length && ot.baseUrl) urls = [{url:ot.baseUrl, sayfa:ot.toplamSayfa||9999, site:'sahibinden'}];

      if (!urls.length) { flash('Devam edilecek tarama ayarı bulunamadı'); taramaButonlariSifirla(); return; }

      // Butonları ayarla
      var bBtn   = document.getElementById('p-btn-bekle');
      var dBtn   = document.getElementById('p-btn-devam');
      var durBtn = document.getElementById('p-btn-dur');
      var tBtn   = document.getElementById('p-btn-tarama');
      var prog   = document.getElementById('p-progress');
      var progTxt = document.getElementById('p-prog-txt');
      if (bBtn)    bBtn.style.display   = '';
      if (dBtn)    dBtn.style.display   = 'none';
      if (durBtn)  durBtn.style.display = '';
      if (tBtn)    tBtn.style.display   = 'none';
      if (prog)    prog.style.display   = 'block';
      if (progTxt) progTxt.textContent  = '▶ Tarama devam ediyor...';

      // Otomatik taramayı yeniden başlat
      chrome.runtime.sendMessage({ action: 'otaramaBaslat', ayarlar: ot }, function() {
        flash('▶ Tarama devam ediyor');
        // Interval'ları başlat
        if (!taramaSayacInterval) {
          taramaSayacInterval = setInterval(function() { taramaSayacGuncelle(); yukle(); }, 10000); // v17fix: 3s→10s piyasa kutusu için
        }
        if (!ot_interval) {
          ot_interval = setInterval(function() {
            if (taramaBekleModu) { clearInterval(ot_interval); ot_interval = null; return; }
            chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
              var td2 = res && res.tarama ? res.tarama : {};
              var pt = document.getElementById('p-prog-txt');
              if (pt && td2.aktif) pt.textContent = (td2.sayfa||0)+' sayfa · +'+(td2.eklenen||0)+' yeni';
              if (!td2.aktif && !taramaBekleModu) {
                clearInterval(ot_interval); ot_interval = null;
                taramaButonlariSifirla();
                flash('✓ Tarama tamamlandı: +'+(td2.eklenen||0)+' yeni ilan');
                yukle();
              }
            });
          }, 2000);
        }
      });
    });
  });

  // Aralik değişince çalışan taramaya anlık uygula
  var aralikEl = document.getElementById('p-inp-aralik');
  if (aralikEl) aralikEl.addEventListener('change', function() {
    var yeniAralik = parseInt(this.value) * 1000;
    chrome.runtime.sendMessage({ action: 'taramaAralikGuncelle', aralik: yeniAralik }, function() {
      flash('↻ Sayfa arası ' + this.value + ' sn olarak güncellendi');
    }.bind(this));
  });

  // Veri yönetimi
  var btnY = document.getElementById('p-btn-yedekle');
  if (btnY) btnY.addEventListener('click', function() {
    chrome.runtime.sendMessage({ action: 'veriIndir' }, function(r) {
      if (chrome.runtime.lastError) return;
      flash('✓ ' + (r && r.sayi ? r.sayi + ' ilan yedeklendi' : 'Yedeklendi'));
    });
  });
  var btnYA = document.getElementById('p-btn-yukle-ac');
  var btnYI = document.getElementById('p-yukle-inp');
  if (btnYA && btnYI) {
    btnYA.addEventListener('click', function() { btnYI.click(); });
    btnYI.addEventListener('change', function(e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function(ev) {
        try {
          var data = JSON.parse(ev.target.result);
          var veri = data.veri || data;
          if (!Array.isArray(veri)) { flash('Geçersiz yedek dosyası'); return; }
          chrome.storage.local.set({ 'sb_fiyat_v2': JSON.stringify(veri) }, function() {
            flash('✓ ' + veri.length + ' ilan yüklendi');
            yukle();
          });
        } catch(e2) { flash('Dosya okunamadı'); }
      };
      reader.readAsText(file);
    });
  }
  var btnYe = document.getElementById('p-btn-yenile2');
  if (btnYe) btnYe.addEventListener('click', function() { yukle(); flash('↻ Yenilendi'); });
  var btnSil = document.getElementById('p-btn-hepsisil2');
  if (btnSil) btnSil.addEventListener('click', function() {
    if (confirm('Tüm ilanlar silinsin mi?')) {
      chrome.runtime.sendMessage({ action: 'veriTemizle' }, function() { yukle(); flash('Temizlendi'); });
    }
  });
});

function taramaButonlariSifirla() {
  var t = document.getElementById('p-btn-tarama');
  var d = document.getElementById('p-btn-dur');
  var b = document.getElementById('p-btn-bekle');
  var dv = document.getElementById('p-btn-devam');
  var p = document.getElementById('p-progress');
  if (t)  t.style.display = '';
  if (d)  d.style.display = 'none';
  if (b)  b.style.display = 'none';
  if (dv) dv.style.display = 'none';
  if (p)  p.style.display = 'none';
  // Tüm geri sayımları ve site butonlarını sıfırla
  ['sahibinden','arabam','letgo'].forEach(function(s) {
    if (window._geriSayimAktif) window._geriSayimAktif[s] = false;
    geriSayimDurdur(s);
  });
  siteDurum = { sb: 'bos', ar: 'bos', lg: 'bos' };
  ['sb','ar','lg'].forEach(function(p){ siteButonGuncelle(p); });
}

function baslatManuelTarama(url, etiket, bas, bitis, aralik, tamCb) {
  var prog = document.getElementById('p-progress');
  var progTxt = document.getElementById('p-prog-txt');
  var progBar = document.getElementById('p-prog-bar');
  var btnT = document.getElementById('p-btn-tarama');
  var btnD = document.getElementById('p-btn-dur');
  var btnB = document.getElementById('p-btn-bekle');
  if (prog) prog.style.display = 'block';
  if (btnT) btnT.style.display = 'none';
  if (btnD) btnD.style.display = '';
  if (btnB) btnB.style.display = '';
  if (progTxt) progTxt.textContent = 'Başlatılıyor...';
  if (progBar) progBar.style.width = '0%';

  chrome.runtime.sendMessage({
    action: 'topluTaramaBaslat',
    baseUrl: url, etiket: etiket,
    basSayfa: bas, bitisSayfa: bitis,
    aralik: aralik * 1000, toplamSayfa: bitis - bas + 1
  }, function(r) {
    if (r && !r.ok) { flash(r.mesaj || 'Hata'); return; }

    var interval = setInterval(function() {
      chrome.runtime.sendMessage({ action: 'taramaDurumu' }, function(res) {
        var td = res && res.tarama ? res.tarama : {};
        if (progTxt) progTxt.textContent = (td.sayfa||0) + '/' + (td.toplamSayfa||bitis-bas+1) + ' sayfa · +' + (td.eklenen||0) + ' yeni · ' + (td.guncellenen||0) + ' güncellendi';
        if (progBar && td.toplamSayfa) progBar.style.width = Math.min(100, Math.round(((td.sayfa||0)/td.toplamSayfa)*100)) + '%';
        if (!td.aktif) {
          clearInterval(interval);
          if (btnT) btnT.style.display = '';
          if (btnD) btnD.style.display = 'none';
          flash('✓ Tarama tamamlandı: +' + (td.eklenen||0) + ' yeni ilan');
          yukle();
        }
      });
    }, 2000);
  });
}

// ─── LİNK ARŞİVİ ─────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════════════════
// LİNK EXPORT / IMPORT SİSTEMİ (v17.3)
// ═══════════════════════════════════════════════════════════════════════════

function linkExport() {
  // 1. Otomatik tarama linklerini topla
  var otLinks = [];

  // Sabit 3 alan
  var sabitAlanlar = [
    { idUrl:'p-ot-url-sb',    idSayfa:'p-ot-sayfa-sb',     idMax:'p-ot-ilan-sb',  idAralik:'p-ot-aralik-sb',  idEtiket:'p-ot-etiket-sb',  site:'sahibinden' },
    { idUrl:'p-ot-url-ar',    idSayfa:'p-ot-url-ar-sayfa', idMax:'p-ot-ilan-ar',  idAralik:'p-ot-aralik-ar',  idEtiket:'p-ot-etiket-ar',  site:'arabam'     },
    { idUrl:'p-ot-url-lg',    idSayfa:'p-ot-url-lg-sayfa', idMax:'p-ot-ilan-lg',  idAralik:'p-ot-aralik-lg',  idEtiket:'p-ot-etiket-lg',  site:'letgo'      },
  ];
  sabitAlanlar.forEach(function(a) {
    var url = (document.getElementById(a.idUrl)||{value:''}).value.trim();
    if (!url) return;
    otLinks.push({
      tip: 'otomatik',
      site: a.site,
      url: url,
      sayfa: parseInt((document.getElementById(a.idSayfa)||{value:''}).value)||0,
      maxIlan: parseInt((document.getElementById(a.idMax)||{value:''}).value)||0,
      aralik: parseInt((document.getElementById(a.idAralik)||{value:'0'}).value)||0,
      etiket: (document.getElementById(a.idEtiket)||{value:''}).value||''
    });
  });

  // Extra alanlar
  var extraListe = document.getElementById('p-ot-extra-listesi');
  if (extraListe) {
    extraListe.querySelectorAll('.p-ot-url-satir').forEach(function(div) {
      var url = (div.querySelector('.ot-extra-url')||{value:''}).value.trim();
      if (!url) return;
      var site = url.indexOf('arabam')!==-1?'arabam':url.indexOf('letgo')!==-1?'letgo':'sahibinden';
      otLinks.push({
        tip: 'otomatik',
        site: site,
        url: url,
        sayfa: parseInt((div.querySelector('.ot-extra-sayfa')||{value:''}).value)||0,
        maxIlan: parseInt((div.querySelector('.ot-extra-maxilan')||{value:''}).value)||0,
        aralik: parseInt((div.querySelector('.ot-extra-aralik')||{value:'0'}).value)||0,
        etiket: (div.querySelector('.ot-extra-etiket')||{value:''}).value||''
      });
    });
  }

  // 2. Manuel toplu tarama linklerini topla
  var manuelLinks = [];
  var manuelListe = document.getElementById('p-manuel-url-listesi');
  if (manuelListe) {
    manuelListe.querySelectorAll('.manuel-url-inp').forEach(function(inp) {
      var url = inp.value.trim();
      if (!url) return;
      var div = inp.closest('div');
      var site = url.indexOf('arabam')!==-1?'arabam':url.indexOf('letgo')!==-1?'letgo':'sahibinden';
      manuelLinks.push({
        tip: 'manuel',
        site: site,
        url: url,
        sayfa: parseInt((div.querySelector('.manuel-sayfa-inp')||{value:''}).value)||0,
        maxIlan: parseInt((div.querySelector('.manuel-max-inp')||{value:''}).value)||0,
        aralik: parseInt((div.querySelector('.manuel-aralik-sel')||{value:'0'}).value)||0,
        etiket: (div.querySelector('.manuel-etiket-sel')||{value:''}).value||''
      });
    });
  }

  var tumLinks = otLinks.concat(manuelLinks);
  if (!tumLinks.length) { flash('⚠ Aktarılacak link yok'); return; }

  var veri = {
    versiyon: 1,
    tarih: new Date().toLocaleString('tr-TR'),
    otomatik_global_aralik: parseInt((document.getElementById('p-ot-aralik')||{value:'5'}).value)||5,
    otomatik_global_etiket: (document.getElementById('p-ot-etiket')||{value:''}).value||'',
    links: tumLinks
  };

  // JSON dosyası indir
  var blob = new Blob([JSON.stringify(veri, null, 2)], {type:'application/json'});
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'aracradar_linkler_' + new Date().toISOString().slice(0,10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
  flash('✓ ' + tumLinks.length + ' link indirildi');
}

function linkImport(jsonMetin) {
  var veri;
  try { veri = JSON.parse(jsonMetin); } catch(e) { flash('⚠ Geçersiz JSON dosyası'); return; }
  if (!veri || !veri.links || !veri.links.length) { flash('⚠ Dosyada link bulunamadı'); return; }

  var otLinks     = veri.links.filter(function(l){ return l.tip === 'otomatik'; });
  var manuelLinks = veri.links.filter(function(l){ return l.tip === 'manuel';   });
  var ekstraLinks = []; // Sabit 3'e sığmayanlar

  // Global ayarlar
  var aralikSel = document.getElementById('p-ot-aralik');
  if (aralikSel && veri.otomatik_global_aralik) aralikSel.value = String(veri.otomatik_global_aralik);
  var etiketSel = document.getElementById('p-ot-etiket');
  if (etiketSel && veri.otomatik_global_etiket) {
    for(var i=0;i<etiketSel.options.length;i++){if(etiketSel.options[i].value===veri.otomatik_global_etiket){etiketSel.value=veri.otomatik_global_etiket;break;}}
  }

  // Sabit 3 alana yaz
  var sabitMap = {
    sahibinden: { url:'p-ot-url-sb', sayfa:'p-ot-sayfa-sb', max:'p-ot-ilan-sb', aralik:'p-ot-aralik-sb', etiket:'p-ot-etiket-sb' },
    arabam:     { url:'p-ot-url-ar', sayfa:'p-ot-url-ar-sayfa', max:'p-ot-ilan-ar', aralik:'p-ot-aralik-ar', etiket:'p-ot-etiket-ar' },
    letgo:      { url:'p-ot-url-lg', sayfa:'p-ot-url-lg-sayfa', max:'p-ot-ilan-lg', aralik:'p-ot-aralik-lg', etiket:'p-ot-etiket-lg' },
  };
  var dolu = {sahibinden:false, arabam:false, letgo:false};

  otLinks.forEach(function(l) {
    var site = l.site || (l.url.indexOf('arabam')!==-1?'arabam':l.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
    var ids = sabitMap[site];
    if (ids && !dolu[site]) {
      var sv = function(id,val){ var el=document.getElementById(id); if(el&&val!==undefined&&val!=='')el.value=val; };
      sv(ids.url, l.url);
      sv(ids.sayfa, l.sayfa||'');
      sv(ids.max,   l.maxIlan||'');
      if (l.aralik) { var el=document.getElementById(ids.aralik); if(el) el.value=String(Math.round(l.aralik/1000)); }
      if (l.etiket) { var el2=document.getElementById(ids.etiket); if(el2){ for(var i=0;i<el2.options.length;i++){if(el2.options[i].value===l.etiket){el2.value=l.etiket;break;}} } }
      dolu[site] = true;
    } else {
      ekstraLinks.push(l);
    }
  });

  // Extra otomatik linkleri yükle
  var extraListe = document.getElementById('p-ot-extra-listesi');
  if (extraListe) {
    extraListe.innerHTML = '';
    var renkMap = {sahibinden:'#FF6600', arabam:'#E31837', letgo:'#6B3FA0'};
    ekstraLinks.forEach(function(l, i) {
      var site = l.site||(l.url.indexOf('arabam')!==-1?'arabam':l.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
      var satir = otExtraSatirOlustur(l.url, l.sayfa||'', l.maxIlan||'', l.aralik||0, l.etiket||'', renkMap[site]||'#888', i+4);
      extraListe.appendChild(satir);
    });
  }

  // Manuel linkleri yükle
  if (manuelLinks.length) {
    var manuelListe = document.getElementById('p-manuel-url-listesi');
    if (manuelListe) {
      // Boş satırları doldur, fazlası yeni satır olarak ekle
      var boslar = [];
      manuelListe.querySelectorAll('.manuel-url-inp').forEach(function(inp){ if(!inp.value.trim()) boslar.push(inp); });
      manuelLinks.forEach(function(l, i) {
        if (i < boslar.length) {
          boslar[i].value = l.url;
          boslar[i].dispatchEvent(new Event('input'));
        } else {
          manuelUrlEkle(l.url, l.sayfa||9999);
        }
      });
    }
  }

  setTimeout(function(){ if(window._etSelectDoldur) window._etSelectDoldur(); }, 100);
  flash('✓ ' + veri.links.length + ' link yüklendi (' + otLinks.length + ' otomatik, ' + manuelLinks.length + ' manuel)');
}

var ARSIV_KEY = 'sb_link_arsivi';

function arsivKaydet(urls, etiket) {
  chrome.storage.local.get([ARSIV_KEY], function(r) {
    var arsiv = []; try { if(r[ARSIV_KEY]) arsiv = JSON.parse(r[ARSIV_KEY]); } catch(e) {}

    var kayit = {
      id: Date.now(),
      tarih: new Date().toLocaleString('tr-TR'),
      etiket: etiket || 'Genel',
      urls: urls // [{url, sayfa, site}]
    };
    // Aynı URL kombinasyonu varsa güncelle
    var existing = arsiv.findIndex(function(a) {
      return JSON.stringify(a.urls.map(function(u){return u.url;})) ===
             JSON.stringify(urls.map(function(u){return u.url;}));
    });
    if (existing >= 0) {
      arsiv[existing] = kayit;
    } else {
      arsiv.unshift(kayit);
      if (arsiv.length > 20) arsiv = arsiv.slice(0, 20); // max 20 arşiv
    }
    chrome.storage.local.set({ [ARSIV_KEY]: JSON.stringify(arsiv) });
    arsivGoster();
  });
}

function arsivGoster() {
  var container = document.getElementById('arsiv-liste');
  if (!container) return;

  chrome.storage.local.get([ARSIV_KEY], function(r) {
    var arsiv = []; try { if(r[ARSIV_KEY]) arsiv = JSON.parse(r[ARSIV_KEY]); } catch(e) {}

    if (!arsiv.length) {
      container.innerHTML = '<div style="font-size:12px;color:var(--mut);padding:10px 0">Henüz arşiv yok. Tarama yaptıkça linkler buraya kaydedilir.</div>';
      return;
    }

    container.innerHTML = arsiv.map(function(a) {
      var siteBadges = (a.urls||[]).map(function(u) {
        var site = u.site || (u.url.indexOf('arabam')!==-1?'arabam':u.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
        var cfg = {sahibinden:{bg:'#FF6600',txt:'SHB'},arabam:{bg:'#E31837',txt:'ARB'},letgo:{bg:'#6B3FA0',txt:'LTG'}};
        var c = cfg[site]||{bg:'#888',txt:'?'};
        return '<span style="font-size:10px;background:'+c.bg+';color:#fff;padding:1px 5px;border-radius:3px;font-weight:700">'+c.txt+'</span>';
      }).join(' ');

      return '<div style="padding:9px 0;border-bottom:1px solid var(--brd)">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">' +
          '<div style="display:flex;align-items:center;gap:6px">' +
            siteBadges +
            '<span style="font-size:13px;font-weight:500">'+a.etiket+'</span>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px">' +
            '<span style="font-size:11px;color:var(--mut)">'+a.tarih+'</span>' +
            '<button class="arsiv-yukle-btn" data-arsiv-id="'+a.id+'" style="padding:3px 9px;background:var(--blu);color:#fff;border:none;border-radius:5px;font-size:11px;cursor:pointer">Yükle</button>' +
            '<button class="arsiv-sil-btn" data-arsiv-id="'+a.id+'" style="padding:3px 7px;background:transparent;color:var(--red);border:1px solid var(--brd2);border-radius:5px;font-size:11px;cursor:pointer">✕</button>' +
          '</div>' +
        '</div>' +
        '<div style="font-size:11px;color:var(--mut);margin-top:4px">' +
          (a.urls||[]).map(function(u){
            var site = u.site||(u.url.indexOf('arabam')!==-1?'arabam':u.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
            var cfg = {sahibinden:{bg:'#FF6600'},arabam:{bg:'#E31837'},letgo:{bg:'#6B3FA0'}};
            var bg = (cfg[site]||{bg:'#888'}).bg;
            return '<span style="font-size:9px;background:'+bg+';color:#fff;padding:1px 5px;border-radius:3px;margin-right:4px">'+site.substring(0,3).toUpperCase()+'</span>'+
                   '<span style="color:var(--blu);cursor:pointer;text-decoration:underline" class="arsiv-link-tikla" data-arsiv-id="'+a.id+'">'+
                   (u.url||'').substring(0,55)+'...</span> ('+(u.sayfa||'∞')+' sayfa)';
          }).join('<br>') +
        '</div>' +
      '</div>';
    }).join('');
  });
}

function arsivYukle(id) {
  chrome.storage.local.get([ARSIV_KEY], function(r) {
    var arsiv = []; try { if(r[ARSIV_KEY]) arsiv = JSON.parse(r[ARSIV_KEY]); } catch(e) {}
    var kayit = arsiv.find(function(a){ return a.id === id; });
    if (!kayit) return;

    // URL'leri form alanlarına doldur
    (kayit.urls||[]).forEach(function(u) {
      var site = u.site || (u.url.indexOf('arabam')!==-1?'arabam':u.url.indexOf('letgo')!==-1?'letgo':'sahibinden');
      var urlMap   = {sahibinden:'p-ot-url-sb',    arabam:'p-ot-url-ar',       letgo:'p-ot-url-lg'};
      var sayfaMap = {sahibinden:'p-ot-sayfa-sb',  arabam:'p-ot-url-ar-sayfa', letgo:'p-ot-url-lg-sayfa'};
      var ilanMap  = {sahibinden:'p-ot-ilan-sb',   arabam:'p-ot-ilan-ar',      letgo:'p-ot-ilan-lg'};
      var elUrl   = document.getElementById(urlMap[site]);
      var elSayfa = document.getElementById(sayfaMap[site]);
      var elIlan  = document.getElementById(ilanMap[site]);
      if (elUrl) elUrl.value = u.url;
      // maxIlan varsa onu yaz sayfa boş, yoksa sayfa yaz ilan boş
      if (u.maxIlan && u.maxIlan > 0) {
        if (elSayfa) elSayfa.value = '';
        if (elIlan)  elIlan.value  = u.maxIlan;
      } else {
        if (elSayfa) elSayfa.value = u.sayfa || '';
        if (elIlan)  elIlan.value  = '';
      }
    });
    var eEl = document.getElementById('p-ot-etiket');
    if (eEl) eEl.value = kayit.etiket;

    flash('✓ Arşiv yüklendi: ' + kayit.etiket);
  });
}

function arsivSil(id) {
  chrome.storage.local.get([ARSIV_KEY], function(r) {
    var arsiv = []; try { if(r[ARSIV_KEY]) arsiv = JSON.parse(r[ARSIV_KEY]); } catch(e) {}
    arsiv = arsiv.filter(function(a){ return a.id !== id; });
    chrome.storage.local.set({ [ARSIV_KEY]: JSON.stringify(arsiv) });
    arsivGoster();
  });
}

// ── MANUEL TARAMA ÇOKLU URL ─────────────────────────────────────────────────
var manuelUrlSayaci = 0;

function manuelUrlEkle(url, sayfa, maxIlan, etiket) {
  var liste = document.getElementById('p-manuel-url-listesi');
  if (!liste) return;
  var id = ++manuelUrlSayaci;
  var div = document.createElement('div');
  div.id = 'manuel-url-' + id;
  div.style.cssText = 'display:flex;gap:5px;align-items:center;margin-bottom:6px';

  var site = url && url.indexOf('arabam') !== -1 ? 'arabam' :
             url && url.indexOf('letgo') !== -1 ? 'letgo' : 'sahibinden';
  var renkMap = {sahibinden:'#FF6600', arabam:'#E31837', letgo:'#6B3FA0'};
  var renk = renkMap[site] || '#888';

  div.innerHTML =
    '<span style="width:5px;height:34px;background:'+renk+';border-radius:3px;flex-shrink:0"></span>' +
    '<input type="text" placeholder="URL yapıştır..." style="flex:1;min-width:0" class="manuel-url-inp">' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--mut);white-space:nowrap">Sayfa</span>' +
      '<input type="number" min="1" value="9999" style="width:60px;text-align:center" class="manuel-sayfa-inp" title="Kaç sayfa taransın">' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--mut);white-space:nowrap">Max İlan</span>' +
      '<input type="number" min="0" value="0" style="width:60px;text-align:center" class="manuel-maxilan-inp" title="Max ilan (0 = sınırsız)">' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:1px">' +
      '<span style="font-size:9px;color:var(--blu);font-weight:600;white-space:nowrap">⏱ Aralik</span>' +
      '<select class="manuel-aralik-inp" style="width:88px;font-size:11px;padding:4px 3px;border:1px solid var(--blu);border-radius:5px;background:var(--yuz);color:var(--txt);font-weight:600" title="Bu site için sayfa arası bekleme (Global = genel ayarı kullan)">' +
        '<option value="0">🌐 Global</option>' +
        '<option value="5">5 sn</option>' +
        '<option value="10">10 sn</option>' +
        '<option value="15">15 sn</option>' +
        '<option value="20">20 sn</option>' +
        '<option value="25">25 sn</option>' +
        '<option value="30">30 sn</option>' +
        '<option value="45">45 sn</option>' +
        '<option value="60">1 dk</option>' +
        '<option value="90">1.5 dk</option>' +
        '<option value="120">2 dk</option>' +
        '<option value="180">3 dk</option>' +
        '<option value="240">4 dk</option>' +
        '<option value="300">5 dk</option>' +
      '</select>' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;align-items:center;gap:2px">' +
      '<span style="font-size:9px;color:var(--mut);white-space:nowrap">Etiket</span>' +
      '<select class="manuel-etiket-inp" style="width:115px;font-size:11px;padding:3px 4px;border:1px solid var(--brd);border-radius:5px;background:var(--bg);color:var(--txt)" title="Bu URL için özel etiket"><option value="">-- Etiket --</option></select>' +
    '</div>' +
    '<button class="manuel-sil-btn" style="padding:4px 8px;background:transparent;color:var(--red);border:1px solid var(--brd2);border-radius:5px;cursor:pointer;font-size:12px">✕</button>';

  // Eğer URL verilmişse sonradan yaz (arşivden yüklenince)
  if (url) setTimeout(function() {
    var inp = div.querySelector('.manuel-url-inp');
    if (inp) inp.value = url;
  }, 10);
  if (sayfa) setTimeout(function() {
    var inp = div.querySelector('.manuel-sayfa-inp');
    if (inp) inp.value = sayfa;
  }, 10);
  if (maxIlan) setTimeout(function() {
    var inp = div.querySelector('.manuel-maxilan-inp');
    if (inp) inp.value = maxIlan;
  }, 10);
  if (etiket) setTimeout(function() {
    var sel = div.querySelector('.manuel-etiket-inp');
    if (!sel) return;
    for (var i=0;i<sel.options.length;i++) { if(sel.options[i].value===etiket){sel.value=etiket;return;} }
    var o=document.createElement('option');o.value=etiket;o.textContent=etiket;sel.appendChild(o);sel.value=etiket;
  }, 10);

  // Sil butonu event delegation ile - onclick CSP sorunu
  div.querySelector('.manuel-sil-btn').addEventListener('click', function(){ div.remove(); });
  // Etiket listesini doldur
  if (window._etSelectDoldur) window._etSelectDoldur();

  // URL yapıştırılınca otomatik etiket çıkar
  var mUrlInp = div.querySelector('.manuel-url-inp');
  if (mUrlInp) {
    mUrlInp.addEventListener('input', function() {
      var selEt = div.querySelector('.manuel-etiket-inp');
      if (!selEt || selEt.value) return; // zaten seçiliyse dokunma
      var oto = window.urldenEtiketCikar && window.urldenEtiketCikar(mUrlInp.value.trim());
      if (!oto) return;
      if (window._etiketEkle) window._etiketEkle(oto);
      for (var i=0;i<selEt.options.length;i++) {
        if (selEt.options[i].value === oto) { selEt.value = oto; return; }
      }
      var o2=document.createElement('option');o2.value=oto;o2.textContent=oto;o2.selected=true;
      selEt.appendChild(o2); selEt.value=oto;
    });
  }

  // URL değişince renk güncelle
  div.querySelector('.manuel-url-inp').addEventListener('input', function() {
    var u = this.value;
    var s = u.indexOf('arabam') !== -1 ? 'arabam' : u.indexOf('letgo') !== -1 ? 'letgo' : 'sahibinden';
    div.querySelector('span').style.background = renkMap[s] || '#888';
    guncelleGlobalAralikDurum();
  });

  // Site aralik değişince global alanı güncelle + canlı taramaya uygula
  div.querySelector('.manuel-aralik-inp').addEventListener('change', function() {
    guncelleGlobalAralikDurum();
    // Tarama devam ediyorsa, site bazlı aralik güncelle
    var site = div.querySelector('.manuel-url-inp').value;
    var siteAd = site.indexOf('arabam') !== -1 ? 'arabam' : site.indexOf('letgo') !== -1 ? 'letgo' : 'sahibinden';
    var yeniSn = parseInt(this.value) || 0;
    if (yeniSn > 0) {
      var globalSn = parseInt((document.getElementById('p-inp-aralik')||{value:'45'}).value)||45;
      var ms = yeniSn * 1000;
      chrome.runtime.sendMessage({ action: 'siteAralikGuncelle', site: siteAd, aralik: ms });
      flash('↻ ' + siteAd + ' aralik: ' + yeniSn + 'sn');
    } else {
      // Global'e dön
      var globalMs = parseInt((document.getElementById('p-inp-aralik')||{value:'45'}).value)||45;
      chrome.runtime.sendMessage({ action: 'siteAralikGuncelle', site: siteAd, aralik: globalMs * 1000 });
    }
  });

  liste.appendChild(div);
}

function manuelUrllerAl() {
  var satirlar = document.querySelectorAll('#p-manuel-url-listesi > div');
  var globalAralik = (parseInt(document.getElementById('p-inp-aralik').value)||45) * 1000;
  var urls = [];
  satirlar.forEach(function(div) {
    var urlEl     = div.querySelector('.manuel-url-inp');
    var sayfaEl   = div.querySelector('.manuel-sayfa-inp');
    var maxIlanEl = div.querySelector('.manuel-maxilan-inp');
    var aralıkEl  = div.querySelector('.manuel-aralik-inp');
    var etiketInpEl = div.querySelector('.manuel-etiket-inp');
    var url    = urlEl ? urlEl.value.trim() : '';
    url = url.replace(/^(https?:\/\/)+/, 'https://');
    url = url.replace(/^(http:\/\/)+/, 'http://');
    if (url && !url.startsWith('http')) url = 'https://' + url;
    var sayfa  = sayfaEl ? parseInt(sayfaEl.value) || 0 : 0;
    var maxIlan= maxIlanEl ? parseInt(maxIlanEl.value) || 0 : 0;
    var siteAralikSn = aralıkEl ? parseInt(aralıkEl.value) || 0 : 0;
    var siteAralik = siteAralikSn > 0 ? siteAralikSn * 1000 : globalAralik;
    var genelEtiket = (document.getElementById('p-inp-etiket')||{}).value || '';
    var satirEtiket = etiketInpEl ? etiketInpEl.value.trim() : '';
    if (url && url.length > 10) urls.push({ url: url, sayfa: sayfa || 9999, maxIlan: maxIlan, aralik: siteAralik, etiket: satirEtiket || genelEtiket });
  });
  return urls;
}

// Başlangıçta 3 URL satırı ekle
document.addEventListener('DOMContentLoaded', function() {
  // Manuel URL listesi başlat
  setTimeout(function() {
    if (document.getElementById('p-manuel-url-listesi')) {
      var liste = document.getElementById('p-manuel-url-listesi');
      if (!liste.children.length) {
        manuelUrlEkle('', 0);
        manuelUrlEkle('', 0);
        manuelUrlEkle('', 0);
      }
    }
  }, 500);

  // + Site Ekle butonu
  var btnEkle = document.getElementById('p-btn-url-ekle');
  if (btnEkle) btnEkle.addEventListener('click', function() { manuelUrlEkle('', 9999); setTimeout(function(){if(window._etSelectDoldur)window._etSelectDoldur();},50); });

  // Linklerden URL parse et
  function urllerdenAl(metin) {
    var satirlar = metin.split("\n");

    var urls = [];
    satirlar.forEach(function(s) {
      s = s.trim();
      // http ile başlayan veya sahibinden/arabam/letgo içeren satır
      if (s.indexOf('http') === 0) {
        // Birden fazla URL aynı satırda olabilir — boşlukla ayır
        s.split(/\s+/).forEach(function(token) {
          if (token.indexOf('http') === 0 && (token.indexOf('sahibinden') !== -1 || token.indexOf('arabam') !== -1 || token.indexOf('letgo') !== -1)) {
            var clean = token.replace(/[,;'"()]+$/, ''); urls.push(clean); // sondaki noktalama temizle
          }
        });
      }
    });
    return urls;
  }

  function urllerYerles(urls) {
    if (!urls.length) return;
    // Mevcut boş satırları doldur, doluysa yeni satır ekle
    var satirlar = document.querySelectorAll('#p-manuel-url-listesi > div');
    var bosSatirlar = [];
    satirlar.forEach(function(div) {
      var inp = div.querySelector('.manuel-url-inp');
      if (inp && !inp.value.trim()) bosSatirlar.push(inp);
    });

    urls.forEach(function(url, i) {
      if (i < bosSatirlar.length) {
        // Boş satıra yaz
        bosSatirlar[i].value = url;
        bosSatirlar[i].dispatchEvent(new Event('input'));
      } else {
        // Yeni satır ekle
        manuelUrlEkle(url, 9999);
      }
    });
    setTimeout(function(){ if(window._etSelectDoldur) window._etSelectDoldur(); }, 100);
    flash('✓ ' + urls.length + ' link yerleştirildi');
  }

  // Toplu link yapıştırma alanı
  var btnTopluAc = document.getElementById('btn-toplu-link-ac');
  if (btnTopluAc) btnTopluAc.addEventListener('click', function() {
    var alan = document.getElementById('toplu-link-alan');
    var txt  = document.getElementById('toplu-link-txt');
    if (!alan) return;
    alan.style.display = alan.style.display === 'none' ? 'block' : 'none';
    if (alan.style.display === 'block' && txt) { txt.value = ''; txt.focus(); }
  });

  var btnTopluUygula = document.getElementById('btn-toplu-link-uygula');
  if (btnTopluUygula) btnTopluUygula.addEventListener('click', function() {
    var txt = document.getElementById('toplu-link-txt');
    if (!txt || !txt.value.trim()) return;
    var urls = urllerdenAl(txt.value);
    if (urls.length) {
      urllerYerles(urls);
      document.getElementById('toplu-link-alan').style.display = 'none';
      txt.value = '';
    } else {
      flash('⚠ Geçerli link bulunamadı');
    }
  });

  var btnTopluKapat = document.getElementById('btn-toplu-link-kapat');
  if (btnTopluKapat) btnTopluKapat.addEventListener('click', function() {
    document.getElementById('toplu-link-alan').style.display = 'none';
  });

  // Enter ile de uygulansın (Ctrl+Enter)
  var topluTxt = document.getElementById('toplu-link-txt');
  if (topluTxt) {
    topluTxt.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && e.ctrlKey) {
        document.getElementById('btn-toplu-link-uygula').click();
      }
    });
    // Textarea'ya drop desteği
    topluTxt.addEventListener('drop', function(e) {
      e.stopPropagation();
    });
  }

  // Tüm panel'e paste dinle — URL içeriyorsa otomatik yerleştir
  document.addEventListener('paste', function(e) {
    var hedef = e.target;
    var ayarlarSekme = document.getElementById('icerik-ayarlar');
    // Sadece ayarlar sekmesindeyken çalış
    if (ayarlarSekme && ayarlarSekme.style.display === 'none') return;
    // Manuel URL input'larına yapıştırma — normal çalışsın
    if (hedef && hedef.classList && hedef.classList.contains('manuel-url-inp')) return;
    // OTOMATİK TARAMA input'larına yapıştırma — normal çalışsın (DÜZELTME v17.2)
    var otIds = ['p-ot-url-sb','p-ot-url-ar','p-ot-url-lg',
                 'p-ot-url-ar-sayfa','p-ot-url-lg-sayfa','p-ot-sayfa-sb'];
    if (hedef && hedef.id && otIds.indexOf(hedef.id) !== -1) return;
    // Herhangi bir input/textarea'ya yazıyorsa manuel'e gitme
    if (hedef && (hedef.tagName === 'INPUT' || hedef.tagName === 'TEXTAREA')) return;

    var metin = (e.clipboardData || window.clipboardData).getData('text');
    var urls = urllerdenAl(metin);
    if (urls.length > 0) {
      e.preventDefault();
      urllerYerles(urls);
    }
  });

  // Sürükle-bırak — URL listesi alanına
  var listeEl = document.getElementById('p-manuel-url-listesi');
  if (listeEl) {
    listeEl.addEventListener('dragover', function(e) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    listeEl.addEventListener('drop', function(e) {
      e.preventDefault();
      var metin = e.dataTransfer.getData('text');
      if (!metin) return;
      var urls = urllerdenAl(metin);
      if (urls.length) urllerYerles(urls);
    });
  }
});

document.addEventListener('click', function(e) {
  var t = e.target;
  if (t.closest && t.closest('[data-daha-fazla]')) { _sayfaOffset += _SAYFA_BOYUTU; goster(); return; }
  if (t.id === 'btn-sehir-filtre' || (t.closest && t.closest('#btn-sehir-filtre'))) { sehirPanelAc(); return; }
  if (t.id === 'btn-sehir-kapat') { sehirPanelKapat(); return; }
  if (t.id === 'btn-il-tumunu-sec') { tumIlleriSec(); return; }
  if (t.id === 'btn-il-hepsini-kaldir') { hepsiniKaldir(); return; }
  if (t.id === 'btn-sehir-uygula') { sehirFiltreyiUygula(); return; }
  var modal = document.getElementById('sehir-modal');
  if (modal && modal.style.display === 'flex' && t === modal) { sehirPanelKapat(); }
});
document.addEventListener('change', function(e) {
  var id = e.target && e.target.id;
  if (id === 'f-min-degisim') {
    _minDegisim = parseInt(e.target.value) || 0;
    _sayfaOffset = 0; goster();
  } else if (id === 'f-degisim-srt') {
    _degFltVal = e.target.value;
    _sayfaOffset = 0; goster();
  } else if (id === 'srt-degisim' || id === 'srt-takip' || id === 'srt-guncel' || id === 'srt-liste') {
    _sayfaOffset = 0; goster();
  }
});

// ═══════════════════════════════════════════════════════════════════
// BENZER BUL — Tüm özellikler (DB + Canlı Tara + Kasa DB)
// ═══════════════════════════════════════════════════════════════════

var SB_URL = 'https://nnwbdmlqelbadavoslxf.supabase.co';
var SB_KEY = 'sb_publishable_tuG1PYIy0m5fOgnjaFpV9A_trDSYIsg';
var _kasaDB = null;
var _slugDB = null;

// ── Kasa DB yükle ─────────────────────────────────────────────────
function kasaDBYukle(cb) {
  if (_kasaDB && _slugDB) { cb(); return; }
  var done = 0;
  fetch(chrome.runtime.getURL('kasa_db.json'))
    .then(function(r){ return r.json(); })
    .then(function(d){ _kasaDB = d; done++; if(done===2) cb(); })
    .catch(function(){ _kasaDB = {}; done++; if(done===2) cb(); });
  fetch(chrome.runtime.getURL('model_slugs.json'))
    .then(function(r){ return r.json(); })
    .then(function(d){ _slugDB = d; done++; if(done===2) cb(); })
    .catch(function(){ _slugDB = {}; done++; if(done===2) cb(); });
}

// ── Kasa nesli bul ────────────────────────────────────────────────
function kasaNesliSorgula(marka, model, yil) {
  if (!_kasaDB || !marka || !yil) return null;
  var markaKey = Object.keys(_kasaDB).find(function(k){ return k.toLowerCase() === marka.toLowerCase(); });
  if (!markaKey) return null;
  var modelMap = _kasaDB[markaKey];
  var modelKey = Object.keys(modelMap).find(function(k){
    return k.toLowerCase() === model.toLowerCase() || k.toLowerCase().indexOf(model.toLowerCase()) !== -1;
  });
  if (!modelKey) return null;
  return modelMap[modelKey].find(function(k){ return yil >= k.b && yil <= k.e; }) || null;
}

// ── Kasa dropdown güncelle ────────────────────────────────────────
function benzerKasaGuncelle(marka, model, yil) {
  if (!_kasaDB) return;
  var markaKey = Object.keys(_kasaDB).find(function(k){ return k.toLowerCase() === (marka||'').toLowerCase(); });
  if (!markaKey) return;
  var modelMap = _kasaDB[markaKey];
  var modelKey = Object.keys(modelMap).find(function(k){ return k.toLowerCase().indexOf((model||'').toLowerCase()) !== -1; });
  if (!modelKey) return;
  var kasalar = modelMap[modelKey];
  var select = document.getElementById('bz-kasa-nesil');
  if (!select) return;
  select.innerHTML = '<option value="">Tüm Nesiller</option>';
  kasalar.forEach(function(k) {
    var opt = document.createElement('option');
    opt.value = k.b + '-' + k.e;
    opt.textContent = k.n + ' (' + k.b + '\u2013' + (k.e===2025?'Günümüz':k.e) + ')';
    opt.dataset.bas = k.b;
    opt.dataset.bit = k.e;
    if (yil && yil >= k.b && yil <= k.e) opt.selected = true;
    select.appendChild(opt);
  });
  select.onchange = function() {
    var opt = select.options[select.selectedIndex];
    if (!opt || !opt.dataset.bas) return;
    var yb = parseInt(opt.dataset.bas);
    var ye = parseInt(opt.dataset.bit);
    var manuelRadio = document.getElementById('bz-yil-mod-manuel');
    if (manuelRadio) { manuelRadio.checked = true; manuelRadio.dispatchEvent(new Event('change')); }
    var yMinEl = document.getElementById('bz-yil-min');
    var yMaxEl = document.getElementById('bz-yil-max');
    if (yMinEl) yMinEl.value = yb;
    if (yMaxEl) yMaxEl.value = ye === 2025 ? new Date().getFullYear() : ye;
    document.getElementById('bz-yil-preview').textContent = 'Kasa: ' + yb + ' \u2014 ' + (ye===2025?'Günümüz':ye);
  };
}

// ── Yıl preview ───────────────────────────────────────────────────
function benzerYilPreviewGuncelle(refYilParam) {
  var previewEl = document.getElementById('bz-yil-preview');
  if (!previewEl) return;
  var bzYilGeri = document.getElementById('bz-yil-geri');
  var refYil = refYilParam || parseInt((bzYilGeri||{}).dataset && bzYilGeri.dataset.refYil) || 0;
  var mod = (document.querySelector('input[name="bz-yil-mod"]:checked')||{}).value || 'auto';
  if (mod !== 'auto') { previewEl.textContent = ''; return; }
  if (!refYil) { previewEl.textContent = 'Link getirince yıl aralığı otomatik hesaplanır.'; return; }
  var geri  = parseInt((bzYilGeri||{}).value) || 3;
  var ileri = parseInt((document.getElementById('bz-yil-ileri')||{}).value) || 0;
  previewEl.textContent = 'Aranacak yıl: ' + (refYil-geri) + ' \u2014 ' + (refYil+ileri);
}

// ── Sahibinden URL üret ───────────────────────────────────────────
function sbUrlUret(marka, model, yilMin, yilMax, yakit, vites) {
  var fullKey = marka + ' ' + model;
  var slug = _slugDB && _slugDB[fullKey];
  if (!slug) {
    slug = (marka + '-' + model).toLowerCase()
      .replace(/ç/g,'c').replace(/ş/g,'s').replace(/ğ/g,'g')
      .replace(/ü/g,'u').replace(/ö/g,'o').replace(/ı/g,'i')
      .replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-');
  }
  var vitesSlug = vites==='Otomatik'?'otomatik':vites==='Manuel'?'manuel':'';
  var base = 'https://www.sahibinden.com/' + slug + (vitesSlug?'/'+vitesSlug:'');
  base += '?sorting=price_asc';
  if (yilMin) base += '&a5_min=' + yilMin;
  if (yilMax) base += '&a5_max=' + yilMax;
  return base;
}

// ── İlan kartı ────────────────────────────────────────────────────
function benzerIlanSkor(il, refKm) {
  var skor = 100; var notlar = [];
  var km = parseInt(il.km)||0;
  if (refKm && km) {
    var kmF = km-refKm;
    if(kmF<-30000){skor+=8;notlar.push('✅ Düşük KM');}
    else if(kmF<0){skor+=3;notlar.push('✅ Az KM');}
    else if(kmF>50000){skor-=10;notlar.push('⚠ Yüksek KM');}
    else if(kmF>20000){skor-=5;notlar.push('⚠ KM yüksek');}
  } else if(km>200000){skor-=15;notlar.push('⚠ +200k KM');}
  else if(km>0&&km<50000){skor+=5;notlar.push('✅ Az KM');}
  var ac=(il.ad||'').toLowerCase();
  var bs=0,ds=0;
  ['boya','boyalı','dokunma','düzeltme'].forEach(function(k){if(ac.indexOf(k)!==-1)bs++;});
  if(bs>2){skor-=12;notlar.push('🎨 Çok boyalı');}else if(bs>0){skor-=5;notlar.push('🎨 Boyalı');}else{skor+=3;notlar.push('✅ Boyasız');}
  ['değişen','değişmiş','yenilenmiş','kaput','çamurluk','tampon','tramer','kaporta'].forEach(function(k){if(ac.indexOf(k)!==-1)ds++;});
  if(ds>2){skor-=15;notlar.push('🔧 Çok değişen');}else if(ds>0){skor-=6;notlar.push('🔧 Değişen var');}else{skor+=5;notlar.push('✅ Orijinal');}
  if(ac.indexOf('hasar')!==-1||ac.indexOf('kaza')!==-1){skor-=20;notlar.push('❌ Hasarlı');}
  if(ac.indexOf('ekspertiz')!==-1){skor+=5;notlar.push('📋 Ekspertiz');}
  if(ac.indexOf('garanti')!==-1){skor+=4;notlar.push('🛡 Garanti');}
  if(ac.indexOf('servis')!==-1||ac.indexOf('bakım')!==-1){skor+=3;notlar.push('🔩 Servis');}
  return {skor:Math.max(0,Math.min(100,skor)),notlar:notlar.slice(0,4)};
}

function benzerIlanKart(il, refFiyat, refKm) {
  var fiyat=il.fiyat||0;
  var fiyatStr=fiyat?fiyat.toLocaleString('tr-TR')+' ₺':'—';
  var kRenk=il.kaynak==='arabam'?'#E31837':il.kaynak==='letgo'?'#6B3FA0':'#FF6600';
  var kAd=il.kaynak==='arabam'?'ARB':il.kaynak==='letgo'?'LGO':'SHB';
  var ad=(il.ad||(il.marka+' '+(il.model||il.seri||''))).substring(0,80);
  var km=il.km?parseInt(il.km).toLocaleString('tr-TR')+' km':'';
  var yilKm=[il.yil>1990?il.yil:'',km].filter(Boolean).join(' · ');
  var kasa=il.kasa?'<span style="font-size:10px;background:rgba(99,102,241,.15);color:#818cf8;padding:1px 5px;border-radius:3px">'+il.kasa+'</span>':'';
  var farkHtml='';
  if(refFiyat&&fiyat){
    var fark=fiyat-refFiyat;
    var yuzde=Math.round(Math.abs(fark)/refFiyat*100);
    var fr=fark<0?'#4ade80':'#f87171';
    farkHtml='<div style="font-size:10px;color:'+fr+';font-weight:600">'+(fark<0?'▼':'▲')+' '+Math.abs(fark).toLocaleString('tr-TR')+'₺ (%'+yuzde+')</div>';
  }
  var sk=benzerIlanSkor(il,refKm?parseInt(refKm):0);
  var skR=sk.skor>=85?'#4ade80':sk.skor>=65?'#fb923c':'#f87171';
  var skB=sk.skor>=85?'rgba(74,222,128,.12)':sk.skor>=65?'rgba(251,146,60,.12)':'rgba(248,113,113,.12)';
  var nH=sk.notlar.map(function(n){return '<span style="font-size:9px;background:rgba(255,255,255,.06);padding:1px 5px;border-radius:3px;color:var(--mut)">'+n+'</span>';}).join(' ');
  return '<div style="border:1px solid var(--brd);border-radius:10px;margin-bottom:8px;background:var(--yuz);overflow:hidden">'
    +'<div style="display:flex;align-items:center;gap:8px;padding:10px 12px">'
    +'<span style="font-size:10px;background:'+kRenk+';color:#fff;padding:2px 6px;border-radius:3px;flex-shrink:0;font-weight:700">'+kAd+'</span>'
    +'<div style="flex:1;min-width:0">'
    +'<div style="font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+ad+'</div>'
    +'<div style="font-size:11px;color:var(--mut);margin-top:2px;display:flex;gap:6px;align-items:center">'+yilKm+(kasa?' '+kasa:'')+'</div>'
    +'</div>'
    +'<div style="text-align:right;flex-shrink:0">'
    +'<div style="font-size:13px;font-weight:700">'+fiyatStr+'</div>'+farkHtml
    +'</div>'
    +'<div style="background:'+skB+';color:'+skR+';font-size:12px;font-weight:700;padding:4px 8px;border-radius:6px;flex-shrink:0;min-width:34px;text-align:center">'+sk.skor+'</div>'
    +'<a href="'+il.url+'" target="_blank" style="font-size:16px;color:var(--blud);text-decoration:none;flex-shrink:0">↗</a>'
    +'</div>'
    +(nH?'<div style="padding:2px 12px 8px;display:flex;flex-wrap:wrap;gap:4px">'+nH+'</div>':'')
    +'</div>';
}

// ── Yardımcı: kriter hesapla ──────────────────────────────────────
function benzerKriterHesapla() {
  var kasaSel = document.getElementById('bz-kasa-nesil');
  var kasaVal = kasaSel ? kasaSel.value : '';
  var yilMin = 0, yilMax = 0;
  if (kasaVal) {
    var kp = kasaVal.split('-');
    yilMin = parseInt(kp[0]) || 0;
    yilMax = parseInt(kp[1]) || 0;
  } else {
    var yilMod = (document.querySelector('input[name="bz-yil-mod"]:checked')||{}).value || 'auto';
    if (yilMod === 'manuel') {
      yilMin = parseInt((document.getElementById('bz-yil-min')||{}).value) || 0;
      yilMax = parseInt((document.getElementById('bz-yil-max')||{}).value) || 0;
    } else {
      var bzYilGeri = document.getElementById('bz-yil-geri');
      var refYil = parseInt((bzYilGeri||{}).dataset && bzYilGeri.dataset.refYil) || 0;
      if (refYil) {
        yilMin = refYil - (parseInt((bzYilGeri||{}).value) || 3);
        yilMax = refYil + (parseInt((document.getElementById('bz-yil-ileri')||{}).value) || 0);
      }
    }
  }
  var kasaAdi = '';
  if (kasaVal && kasaSel) {
    var opt = kasaSel.options[kasaSel.selectedIndex];
    kasaAdi = opt ? opt.text : kasaVal;
  }
  return {
    marka:    (document.getElementById('bz-marka')||{}).value || '',
    model:    (document.getElementById('bz-model')||{}).value || '',
    yilMin:   yilMin,
    yilMax:   yilMax,
    kasaAdi:  kasaAdi,
    kmMin:    parseInt((document.getElementById('bz-km-min')||{}).value) || 0,
    kmMax:    parseInt((document.getElementById('bz-km-max')||{}).value) || 0,
    yakit:    (document.getElementById('bz-yakit')||{}).value || '',
    vites:    (document.getElementById('bz-vites')||{}).value || '',
    sehir:    (document.getElementById('bz-sehir')||{}).value || '',
    siteler:  ['sahibinden','arabam','letgo'].filter(function(s){
                return (document.getElementById('bz-site-'+s.substring(0,2))||{}).checked;
              }),
    refFiyat: parseInt((document.getElementById('bz-ref-fiyat')||{}).value) || 0
  };
}

// ── Sonuç göster ──────────────────────────────────────────────────
function benzerSonucGoster(ilanlar, refFiyat, kaynak) {
  var wrap = document.getElementById('bz-sonuc-wrap');
  if (!wrap) return;
  wrap.style.display = 'block';

  var refKm = (document.getElementById('bz-ref-km') || {}).value || 0;

  document.getElementById('bz-sonuc-toplam').textContent = ilanlar.length;
  document.getElementById('bz-sonuc-ref').textContent = refFiyat
    ? refFiyat.toLocaleString('tr-TR') + ' ₺' : '—';

  // SB linki
  var sbLinkWrap = document.getElementById('bz-site-link-wrap');
  var sbLinkEl   = document.getElementById('bz-sb-link');
  if (sbLinkWrap && sbLinkEl && _slugDB) {
    var bzM  = (document.getElementById('bz-marka')||{}).value||'';
    var bzMo = (document.getElementById('bz-model')||{}).value||'';
    var bzV  = (document.getElementById('bz-vites')||{}).value||'';
    var sbU  = sbUrlUret(bzM, bzMo, 0, 0, '', bzV);
    if (sbU && bzM) { sbLinkEl.href=sbU; sbLinkEl.textContent=sbU; sbLinkWrap.style.display='block'; }
  }

  var bysite = { sahibinden:[], arabam:[], letgo:[], tumU: ilanlar };
  ilanlar.forEach(function(il){
    var k = il.kaynak||'sahibinden';
    if (bysite[k]) bysite[k].push(il);
  });

  function goster(tab) {
    var liste = tab === 'tumU' ? ilanlar : (bysite[tab] || ilanlar);
    ['tumU','sahibinden','arabam','letgo'].forEach(function(t){
      var b = document.getElementById('bz-tab-'+t);
      if (b) b.classList.toggle('aktif', t === tab);
    });
    var ucuzListe   = document.getElementById('bz-ucuz-liste');
    var pahaliListe = document.getElementById('bz-pahali-liste');
    var refDiv      = document.getElementById('bz-ref-ilan');
    ucuzListe.innerHTML   = '';
    pahaliListe.innerHTML = '';

    if (refFiyat) {
      // Kasa kriterine göre filtrele — kasa eşleşenler önce
      var kasaVal = (document.getElementById('bz-kasa-nesil') || {}).value || '';
      var kasaYilMin = 0, kasaYilMax = 9999;
      if (kasaVal) {
        var kp = kasaVal.split('-');
        kasaYilMin = parseInt(kp[0]) || 0;
        kasaYilMax = parseInt(kp[1]) || 9999;
      }

      // Fiyata göre ucuz/pahalı ayır
      var ucuzlar   = liste.filter(function(i){ return i.fiyat && i.fiyat < refFiyat; });
      var pahalilar = liste.filter(function(i){ return i.fiyat && i.fiyat >= refFiyat; });

      // Her grubu skora göre sırala (kasa eşleşimi + kalite skoru)
      function skorla(il) {
        var sk = benzerIlanSkor(il, parseInt(refKm)||0).skor;
        // Kasa yılı eşleşirse +20 bonus
        if (kasaYilMin && il.yil && il.yil >= kasaYilMin && il.yil <= kasaYilMax) sk += 20;
        return sk;
      }

      ucuzlar.sort(function(a, b) {
        // Önce kasa eşleşimi, sonra skora göre (yüksek önce), sonra fiyata (yüksek önce = ref'e yakın)
        var skA = skorla(a), skB = skorla(b);
        if (skB !== skA) return skB - skA;
        return b.fiyat - a.fiyat; // ref'e yakın önce
      });

      pahalilar.sort(function(a, b) {
        var skA = skorla(a), skB = skorla(b);
        if (skB !== skA) return skB - skA;
        return a.fiyat - b.fiyat; // ref'e yakın önce
      });

      var ucuz10   = ucuzlar.slice(0, 10);
      var pahali10 = pahalilar.slice(0, 10);

      // Referans ilan kutusu
      var refLink = (document.getElementById('bz-link')||{}).value;
      if (refDiv && refLink) {
        refDiv.style.display = 'block';
        var refMarka = (document.getElementById('bz-marka')||{}).value||'';
        var refModel = (document.getElementById('bz-model')||{}).value||'';
        var refKasa  = kasaVal ? ' · Kasa '+kasaYilMin+'-'+kasaYilMax : '';
        document.getElementById('bz-ref-ilan-icerik').innerHTML =
          '<div style="display:flex;align-items:center;gap:10px">'
          +'<div style="flex:1;font-size:12px;font-weight:500">'+refMarka+' '+refModel+refKasa+'</div>'
          +'<div style="font-size:14px;font-weight:700;color:var(--blud)">'+refFiyat.toLocaleString('tr-TR')+' ₺</div>'
          +'<a href="'+refLink+'" target="_blank" style="font-size:11px;color:var(--blud);text-decoration:none">↗ Orijinal İlan</a>'
          +'</div>'
          +'<div style="font-size:10px;color:var(--mut);margin-top:4px">'
          +'Toplam '+liste.length+' eşleşme · '
          +ucuzlar.length+' daha ucuz · '
          +pahalilar.length+' daha pahalı'
          +'</div>';
      }

      // Skor legend
      var legendHtml = '<div style="font-size:10px;color:var(--mut);padding:6px 0;display:flex;gap:12px">'
        +'<span><span style="color:#4ade80;font-weight:700">85+</span> Çok iyi</span>'
        +'<span><span style="color:#fb923c;font-weight:700">65-84</span> Orta</span>'
        +'<span><span style="color:#f87171;font-weight:700">0-64</span> Dikkatli</span>'
        +'<span style="color:var(--mut)">Sağdaki sayı = kalite skoru</span>'
        +'</div>';

      ucuzListe.innerHTML = legendHtml + (ucuz10.length
        ? ucuz10.map(function(il){ return benzerIlanKart(il, refFiyat, refKm); }).join('')
        : '<div style="font-size:12px;color:var(--mut);padding:8px">Bu kriterde daha ucuz ilan yok.</div>');

      pahaliListe.innerHTML = pahali10.length
        ? pahali10.map(function(il){ return benzerIlanKart(il, refFiyat, refKm); }).join('')
        : '<div style="font-size:12px;color:var(--mut);padding:8px">Referans fiyattan pahalı ilan yok.</div>';
      document.getElementById('bz-pahali-wrap').style.display = 'block';

    } else {
      if (refDiv) refDiv.style.display = 'none';
      ucuzListe.innerHTML = liste.map(function(il){ return benzerIlanKart(il, 0, refKm); }).join('');
      document.getElementById('bz-pahali-wrap').style.display = 'none';
    }
  }

  ['tumU','sahibinden','arabam','letgo'].forEach(function(t){
    var btn = document.getElementById('bz-tab-'+t);
    if (btn) btn.onclick = function(){ goster(t); };
  });

  var refLink2 = (document.getElementById('bz-link')||{}).value||'';
  var ilkTab = kaynak || 'tumU';
  if (!kaynak) {
    if (refLink2.indexOf('sahibinden')!==-1) ilkTab='sahibinden';
    else if (refLink2.indexOf('arabam')!==-1) ilkTab='arabam';
    else if (refLink2.indexOf('letgo')!==-1) ilkTab='letgo';
  }
  goster(ilkTab);
}

// ── DB'den Ara ────────────────────────────────────────────────────
function benzerDbAra(k, cb) {
  var params = ['order=fiyat.asc', 'limit=500'];
  if (k.marka) params.push('marka=ilike.*'+encodeURIComponent(k.marka)+'*');
  if (k.model) params.push('or=(seri.ilike.*'+encodeURIComponent(k.model)+'*,model.ilike.*'+encodeURIComponent(k.model)+'*)');
  // KASA YILI — birinci kriter
  if (k.yilMin > 0) params.push('yil=gte.'+k.yilMin);
  if (k.yilMax > 0) params.push('yil=lte.'+k.yilMax);
  if (k.vites)  params.push('vites=ilike.*'+encodeURIComponent(k.vites)+'*');
  if (k.yakit)  params.push('yakit=ilike.*'+encodeURIComponent(k.yakit)+'*');
  if (k.kmMin > 0) params.push('km=gte.'+k.kmMin);
  if (k.kmMax > 0) params.push('km=lte.'+k.kmMax);
  if (k.sehir)  params.push('sehir=ilike.*'+encodeURIComponent(k.sehir)+'*');
  if (k.refFiyat > 0) {
    params.push('fiyat=gte.'+Math.floor(k.refFiyat*0.4));
    params.push('fiyat=lte.'+Math.floor(k.refFiyat*2.0));
  }
  if (k.siteler && k.siteler.length > 0 && k.siteler.length < 3) {
    params.push('kaynak=in.('+k.siteler.join(',')+')');
  }
  fetch(SB_URL+'/rest/v1/ilanlar?'+params.join('&'), {
    headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}
  })
  .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
  .then(function(data){
    if (!Array.isArray(data)) { cb([]); return; }
    var sonuc = data.map(function(il){
      var fiyat = il.fiyat || 0;
      if (!fiyat && il.gecmis) {
        var g = Array.isArray(il.gecmis) ? il.gecmis : [];
        try { if(typeof il.gecmis==='string') g=JSON.parse(il.gecmis); } catch(e){}
        if(g.length) fiyat = g[g.length-1].fiyat||0;
      }
      return {
        url:    il.url||'',
        ad:     il.ad||(il.marka+' '+(il.seri||il.model||'')),
        fiyat:  fiyat,
        yil:    il.yil||0,
        km:     il.km||'',
        kaynak: il.kaynak||'sahibinden',
        marka:  il.marka||'',
        model:  il.seri||il.model||'',
        kasa:   il.kasa||'',
        vites:  il.vites||'',
        yakit:  il.yakit||''
      };
    }).filter(function(il){ return il.fiyat>0 && il.url; });
    // Kasa eşleşenler önce
    if (k.kasaAdi) {
      sonuc.sort(function(a,b){
        var aK = a.kasa===k.kasaAdi?1:0;
        var bK = b.kasa===k.kasaAdi?1:0;
        if(bK!==aK) return bK-aK;
        return a.fiyat-b.fiyat;
      });
    }
    cb(sonuc);
  })
  .catch(function(e){ console.warn('benzerDbAra hata:',e); cb([]); });
}

// ── Link'ten bilgi getir ──────────────────────────────────────────
function benzerLinkCek(url) {
  if (!url) url = (document.getElementById('bz-link')||{}).value || '';
  url = url.trim();
  if (!url) return;
  var dur = document.getElementById('bz-link-durum');
  if (dur) dur.textContent = 'Bilgiler getiriliyor...';

  // Alanları temizle
  ['bz-marka','bz-model','bz-ref-fiyat','bz-yil-min','bz-yil-max','bz-km-min','bz-km-max','bz-sehir'].forEach(function(id){
    var el=document.getElementById(id); if(el) el.value='';
  });
  var yk=document.getElementById('bz-yakit'); if(yk) yk.value='';
  var vt=document.getElementById('bz-vites'); if(vt) vt.value='';
  var bzYg=document.getElementById('bz-yil-geri'); if(bzYg) delete bzYg.dataset.refYil;

  chrome.runtime.sendMessage({ action: 'ilanDetayCek', url: url }, function(resp) {
    if (chrome.runtime.lastError || !resp || !resp.ok) {
      if (dur) dur.textContent = 'Bilgiler alınamadı — lütfen manuel girin.';
      return;
    }
    var d = resp.detay || {};
    var set = function(id,val){ var el=document.getElementById(id); if(el&&val!==undefined&&val!==null&&val!==''&&val!==0) el.value=val; };
    if (d.marka) set('bz-marka', d.marka);
    set('bz-model', d.seri||d.model||'');
    if (d.fiyat>0) set('bz-ref-fiyat', d.fiyat);

    var _refYil = parseInt(d.yil)||0;
    if (_refYil > 1990) {
      var bzYilGeriEl = document.getElementById('bz-yil-geri');
      if (bzYilGeriEl) bzYilGeriEl.dataset.refYil = _refYil;
      set('bz-yil-min', _refYil);
      set('bz-yil-max', _refYil);
      benzerYilPreviewGuncelle(_refYil);
      kasaDBYukle(function(){ benzerKasaGuncelle(d.marka, d.seri||d.model, _refYil); });
    }

    var kmSayi = parseInt(String(d.km||'0').replace(/\D/g,''))||0;
    var kmMinEl=document.getElementById('bz-km-min'); if(kmMinEl) kmMinEl.value = kmSayi>0?kmSayi:0;
    var kmMaxEl=document.getElementById('bz-km-max'); if(kmMaxEl) kmMaxEl.value = kmSayi>0?kmSayi+50000:150000;

    var yakitRaw = String(d.yakit||'').toLowerCase();
    var yakitNorm = '';
    if (yakitRaw.indexOf('benzin')!==-1&&yakitRaw.indexOf('lpg')!==-1) yakitNorm='Benzin+LPG';
    else if (yakitRaw.indexOf('dizel')!==-1) yakitNorm='Dizel';
    else if (yakitRaw.indexOf('benzin')!==-1) yakitNorm='Benzin';
    else if (yakitRaw.indexOf('lpg')!==-1) yakitNorm='LPG';
    else if (yakitRaw.indexOf('hibrit')!==-1) yakitNorm='Hibrit';
    else if (yakitRaw.indexOf('elektrik')!==-1) yakitNorm='Elektrik';
    if (yakitNorm) { var yk2=document.getElementById('bz-yakit'); if(yk2) Array.from(yk2.options).forEach(function(o){ if(o.text===yakitNorm) yk2.value=o.value; }); }

    var vitesRaw = String(d.vites||'').toLowerCase();
    var vitesNorm = '';
    if (vitesRaw.indexOf('otomatik')!==-1) vitesNorm='Otomatik';
    else if (vitesRaw.indexOf('manuel')!==-1) vitesNorm='Manuel';
    else if (vitesRaw.indexOf('yar')!==-1) vitesNorm='Yarı Otomatik';
    if (vitesNorm) { var vt2=document.getElementById('bz-vites'); if(vt2) Array.from(vt2.options).forEach(function(o){ if(o.text===vitesNorm) vt2.value=o.value; }); }

    if (d.sehir) set('bz-sehir', d.sehir);

    var dolu = [d.marka,d.seri||d.model,d.fiyat,_refYil,d.yakit,d.vites].filter(Boolean).length;
    if (dur) dur.textContent = (dolu>=3?'✅':'⚠️') + ' ' + dolu + '/6 bilgi dolduruldu';
  });
}

// ── Benzer Bul sekme yönetimi ─────────────────────────────────────
function benzerSekmeAc(url, fiyat) {
  anaSekmeDegistir('benzer');
  if (url) {
    var linkEl=document.getElementById('bz-link'); if(linkEl) linkEl.value=url;
    var refEl=document.getElementById('bz-ref-fiyat'); if(refEl&&fiyat) refEl.value=fiyat;
    benzerLinkCek(url);
  }
}

// ── Canlı Tara (Sahibinden/Arabam/Letgo sekme açarak) ─────────────
function benzerCanliAra() {
  var k = benzerKriterHesapla();
  if (!k.marka && !k.model) {
    var dur=document.getElementById('bz-durum'); if(dur) dur.textContent='En az marka veya model girin.'; return;
  }
  var dur3=document.getElementById('bz-durum');
  var btn=document.getElementById('btn-bz-ara');
  if (dur3) dur3.textContent='Siteler taranıyor... (sekme açılacak)';
  if (btn) btn.disabled=true;
  document.getElementById('bz-sonuc-wrap').style.display='none';

  chrome.runtime.sendMessage({ action:'benzerAra', kriterler:k }, function(resp){
    if (btn) btn.disabled=false;
    if (chrome.runtime.lastError||!resp||!resp.ok) {
      if (dur3) dur3.textContent='Tarama sırasında hata oluştu.'; return;
    }
    var ilanlar = resp.ilanlar||[];
    if (dur3) dur3.textContent = ilanlar.length ? '✅ '+ilanlar.length+' ilan bulundu.' : 'Eşleşen ilan bulunamadı.';
    benzerSonucGoster(ilanlar, k.refFiyat);
  });
}

// ── DOMContentLoaded ──────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function() {
  // Kasa DB yükle
  kasaDBYukle(function(){
    console.log('[ARAÇRADAR] Kasa DB:', Object.keys(_kasaDB||{}).length, 'marka');
  });

  // Butonlar
  var btnLinkCek=document.getElementById('btn-bz-link-cek');
  if (btnLinkCek) btnLinkCek.addEventListener('click', function(){ benzerLinkCek(); });

  var bzLink=document.getElementById('bz-link');
  if (bzLink) bzLink.addEventListener('keydown', function(e){ if(e.key==='Enter') benzerLinkCek(); });

  // DB'den Ara
  var btnAraDb=document.getElementById('btn-bz-ara-db');
  if (btnAraDb) btnAraDb.addEventListener('click', function(){
    var k=benzerKriterHesapla();
    if (!k.marka&&!k.model) { var d=document.getElementById('bz-durum'); if(d) d.textContent='En az marka veya model girin.'; return; }
    var dur=document.getElementById('bz-durum'); if(dur) dur.textContent='DB\'den aranıyor...';
    btnAraDb.disabled=true;
    benzerDbAra(k, function(ilanlar){
      btnAraDb.disabled=false;
      if (!ilanlar.length) { if(dur) dur.textContent='DB\'de ilan bulunamadı. Canlı Tara\'yı deneyin.'; return; }
      if (dur) dur.textContent='✅ '+ilanlar.length+' ilan bulundu (DB)';
      benzerSonucGoster(ilanlar, k.refFiyat, null);
    });
  });

  // Canlı Tara
  var btnAra=document.getElementById('btn-bz-ara');
  if (btnAra) btnAra.addEventListener('click', benzerCanliAra);

  // Yıl mod toggle
  document.querySelectorAll('input[name="bz-yil-mod"]').forEach(function(radio){
    radio.addEventListener('change', function(){
      var isAuto=this.value==='auto';
      var aw=document.getElementById('bz-yil-auto-wrap');
      var mw=document.getElementById('bz-yil-manuel-wrap');
      if(aw) aw.style.display=isAuto?'flex':'none';
      if(mw) mw.style.display=isAuto?'none':'grid';
      benzerYilPreviewGuncelle();
    });
  });

  var bzYilGeriEl=document.getElementById('bz-yil-geri');
  var bzYilIleriEl=document.getElementById('bz-yil-ileri');
  if(bzYilGeriEl)  bzYilGeriEl.addEventListener('input',  function(){ benzerYilPreviewGuncelle(); });
  if(bzYilIleriEl) bzYilIleriEl.addEventListener('input', function(){ benzerYilPreviewGuncelle(); });

  // ── GitHub buton event listener'ları ─────────────────────────────────
  var _btnGhYukle = document.getElementById('btn-gh-yukle');
  if (_btnGhYukle) {
    _btnGhYukle.addEventListener('click', function() {
      if (!confirm("GitHub'a TÜM ilanlar yüklenecek. Birkaç dakika sürebilir. Devam?")) return;
      _btnGhYukle.disabled = true;
      _btnGhYukle.textContent = '⏳ Yükleniyor...';
      chrome.runtime.sendMessage({ action: 'tamSync' }, function(r) {
        _btnGhYukle.disabled = false;
        _btnGhYukle.textContent = "🐙 GitHub'a Yükle";
        if (chrome.runtime.lastError || !r || !r.ok) {
          flash('✗ GitHub yükleme hatası!');
        } else {
          flash('✓ GitHub\'a başarıyla yüklendi!');
        }
      });
    });
    console.log('[ARAÇRADAR] btn-gh-yukle bağlandı');
  } else {
    console.warn('[ARAÇRADAR] btn-gh-yukle BULUNAMADI');
  }

  var _btnFbCek = document.getElementById('btn-fb-cek');
  if (_btnFbCek) {
    _btnFbCek.addEventListener('click', function() {
      if (!confirm("GitHub'dan TÜM ilanlar çekilecek. Devam?")) return;
      _btnFbCek.disabled = true;
      _btnFbCek.textContent = '⏳ Çekiliyor...';
      chrome.runtime.sendMessage({ action: 'firebaseCek' }, function(r) {
        _btnFbCek.disabled = false;
        _btnFbCek.textContent = "🐙 GitHub'dan Al";
        if (chrome.runtime.lastError) {
          flash('✗ Bağlantı hatası');
        } else {
          var yeni = r && r.yeni ? r.yeni : 0;
          flash('✓ ' + yeni + ' ilan alındı');
          if (yeni > 0) setTimeout(yukle, 500);
        }
      });
    });
    console.log('[ARAÇRADAR] btn-fb-cek bağlandı');
  } else {
    console.warn('[ARAÇRADAR] btn-fb-cek BULUNAMADI');
  }

  // GitHub butonları
  var _bGhY = document.getElementById('btn-gh-yukle');
  if (_bGhY) _bGhY.addEventListener('click', function() {
    if (!confirm("GitHub'a TÜM ilanlar yüklenecek. Devam?")) return;
    _bGhY.disabled=true; _bGhY.textContent='⏳...';
    chrome.runtime.sendMessage({action:'tamSync'}, function(r) {
      _bGhY.disabled=false; _bGhY.textContent="🐙 GitHub'a Yükle";
      flash((!r||!r.ok) ? '✗ Yükleme hatası' : '✓ GitHub\'a yüklendi!');
    });
  });

  var _bFbC = document.getElementById('btn-fb-cek');
  if (_bFbC) _bFbC.addEventListener('click', function() {
    if (!confirm("GitHub'dan TÜM ilanlar çekilecek. Devam?")) return;
    _bFbC.disabled=true; _bFbC.textContent='⏳...';
    chrome.runtime.sendMessage({action:'firebaseCek'}, function(r) {
      _bFbC.disabled=false; _bFbC.textContent="🐙 GitHub'dan Al";
      var yeni=r&&r.yeni?r.yeni:0;
      flash('✓ GitHub\'dan ' + yeni + ' ilan alındı');
      if(yeni>0) setTimeout(yukle,500);
    });
  });

  // Link export/import butonları
  var _bLE = document.getElementById('btn-link-export');
  if (_bLE) _bLE.addEventListener('click', linkExportEt);
  var _bLIF = document.getElementById('btn-link-import-file');
  var _bLIB = document.getElementById('btn-link-import-btn');
  if (_bLIB && _bLIF) {
    _bLIB.addEventListener('click', function(){ _bLIF.click(); });
    _bLIF.addEventListener('change', function(e) {
      var f=e.target.files&&e.target.files[0]; if(!f) return;
      var r=new FileReader();
      r.onload=function(ev){ linkImportEt(ev.target.result); };
      r.readAsText(f,'UTF-8'); e.target.value='';
    });
  }

  // Hızlı kurulum butonu
  var btnHK = document.getElementById('btn-hizli-kur');
  if (btnHK) btnHK.addEventListener('click', hizliKurulumYukle);

  // Otomatik başlat
  setTimeout(otomatikBaslat, 1500);

  // ── Tarama durumu polling ────────────────────────────────────────────────────
  // onMessage yerine 2sn'de bir background'dan durum sorgula
  function taramaDurumuSorgula() {
    chrome.runtime.sendMessage({ action: 'durumAl' }, function(r) {
      if (chrome.runtime.lastError || !r) return;
      
      var aktif = r.aktif;
      var sayacDiv = document.getElementById('tarama-sayac');
      if (sayacDiv) sayacDiv.style.display = aktif ? 'block' : 'none';

      // Header durdur butonunu ve site butonlarını güncelle
      _headerDurGuncelle(aktif, r.siteSayac);

      if (!aktif) return;

      // Toplam sayaçlar
      var yeniEl = document.getElementById('sayac-toplam-yeni');
      var guncEl = document.getElementById('sayac-toplam-gunc');
      var dbEl   = document.getElementById('sayac-db-toplam');
      if (yeniEl) yeniEl.textContent = (r.eklenen||0).toLocaleString('tr-TR');
      if (guncEl) guncEl.textContent = (r.guncellenen||0) + ' güncellendi';

      // Stat kutucukları
      var stEl = document.getElementById('stat-toplam') || document.getElementById('st-toplam');
      if (stEl && r.dbToplam) stEl.textContent = r.dbToplam.toLocaleString('tr-TR');

      // Site sayaçları — siteKey 'url_0','url_1'... her birinde .site alanı var
      var siteSayac = r.siteSayac || {};
      var prefixMap = { sahibinden:'sayac-sb', arabam:'sayac-ar', letgo:'sayac-lg' };

      // Her url_N key'ini site adına göre grupla (en güncel olanı al)
      var siteVerisi = {}; // {sahibinden: sd, arabam: sd, letgo: sd}
      Object.keys(siteSayac).forEach(function(key) {
        var sd = siteSayac[key];
        if (!sd) return;
        var siteName = sd.site || key; // 'sahibinden'|'arabam'|'letgo'
        var mevcut = siteVerisi[siteName];
        if (!mevcut) {
          siteVerisi[siteName] = sd;
        } else {
          // Birden fazla URL aynı site için — sayıları topla
          siteVerisi[siteName] = {
            site: siteName,
            sayfa: (mevcut.sayfa||0) + (sd.sayfa||0),
            toplamSayfa: Math.max(mevcut.toplamSayfa||0, sd.toplamSayfa||0),
            eklenen: (mevcut.eklenen||0) + (sd.eklenen||0),
            guncellenen: (mevcut.guncellenen||0) + (sd.guncellenen||0),
            bitti: mevcut.bitti && sd.bitti,
            yeniden: Math.max(mevcut.yeniden||0, sd.yeniden||0),
            ilanYok: !!(mevcut.ilanYok && sd.ilanYok),
            aralik: mevcut.aralik || sd.aralik,
            url: mevcut.url || sd.url
          };
        }
      });

      function sv(id, v) { var el=document.getElementById(id); if(el) el.textContent=v; }

      Object.keys(prefixMap).forEach(function(site) {
        var prefix = prefixMap[site];
        var sd = siteVerisi[site] || {};
        var prefixKisa = prefix.replace('sayac-','');

        sv(prefix+'-yeni',  (sd.eklenen||0).toLocaleString('tr-TR'));
        sv(prefix+'-gunc',  (sd.guncellenen||0) > 0 ? '+'+(sd.guncellenen||0) : '0');
        sv(prefix+'-sayfa', (sd.sayfa||0)+'/'+(sd.toplamSayfa||'?'));

        if (sd.url) {
          try { sv(prefix+'-url-kisa', new URL(sd.url).hostname.replace('www.','')); } catch(e){}
        }

        var pct = sd.toplamSayfa ? Math.round((sd.sayfa||0)/sd.toplamSayfa*100) : 0;
        var progEl = document.getElementById('tup-'+prefixKisa+'-prog');
        if (progEl) progEl.style.width = pct+'%';

        var tupEl    = document.getElementById('tup-'+prefixKisa);
        var durumEl  = document.getElementById('tup-'+prefixKisa+'-durum');
        var durumTxt = document.getElementById(prefix+'-durum-txt');

        if (sd.bitti) {
          if (tupEl) tupEl.classList.remove('aktif');
          if (durumEl) { durumEl.className='tup-durum-badge bitti'; durumEl.textContent = sd.yeniden ? (sd.ilanYok ? '⚠ İlan gelmiyor' : '⏳ Bekliyor') : '✓ Bitti'; }
          if (durumTxt) durumTxt.textContent = sd.yeniden ? ('Yeniden başlayacak: '+new Date(sd.yeniden).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})) : ((sd.eklenen||0)+' yeni eklendi');
        } else if ((sd.eklenen||0) > 0 || (sd.sayfa||0) > 0) {
          if (tupEl) tupEl.classList.add('aktif');
          if (durumEl) { durumEl.className='tup-durum-badge aktif'; durumEl.textContent='⚡ Aktif'; }
          if (durumTxt) durumTxt.textContent = 'Taranıyor... sayfa '+(sd.sayfa||0);
        } else {
          if (tupEl) tupEl.classList.remove('aktif');
          if (durumEl) { durumEl.className='tup-durum-badge'; durumEl.textContent='Bekliyor'; }
          if (durumTxt) durumTxt.textContent = 'Başlıyor...';
        }

        if (sd.aralik && !sd.bitti) {
          geriSayimlariDongule(site, Math.round(sd.aralik/1000));
        }
      });
    });
  }

  // 2sn'de bir sorgula
  setInterval(taramaDurumuSorgula, 2000);
  taramaDurumuSorgula(); // İlk çağrı

  // Silme butonları
  document.querySelectorAll('.sil-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { ilanSilBasildi(this); });
  });

  var btnAK = document.getElementById('btn-aktif-kontrol');
  if (btnAK) btnAK.addEventListener('click', aktifKontrolBasildi);

  var btnTS = document.getElementById('btn-tumunu-sil-gh');
  if (btnTS) btnTS.addEventListener('click', tumunuSilBasildi);

  // Tema yükle
  var _kayitliTema = 0;
  try { _kayitliTema = parseInt(localStorage.getItem('ar_tema')) || 0; } catch(e) {}
  temaUygula(_kayitliTema);
  var btnTema = document.getElementById('btn-tema');
  if (btnTema) btnTema.addEventListener('click', temaSonraki);

  // Hızlı link yönetimi
  hizliListeRender();
  var btnHK = document.getElementById('btn-hizli-kur');
  if (btnHK) btnHK.addEventListener('click', hizliKurulumYukle);
  var btnHKay = document.getElementById('btn-hizli-kaydet');
  if (btnHKay) btnHKay.addEventListener('click', hizliKaydetBasildi);
  var btnHEkle = document.getElementById('btn-hizli-ekle');
  if (btnHEkle) btnHEkle.addEventListener('click', hizliEkleBasildi);

  // Header Durdur butonu — tümünü durdur
  var btnHdrDur = document.getElementById('btn-header-dur');
  if (btnHdrDur) {
    btnHdrDur.addEventListener('click', function() {
      chrome.runtime.sendMessage({ action: 'taramaDurdur' }, function() {
        if (chrome.runtime.lastError) {}
      });
      if (window._taramaIntervallar) {
        window._taramaIntervallar.forEach(function(id){ clearInterval(id); clearTimeout(id); });
        window._taramaIntervallar = [];
      }
      flash('⏹ Tarama durduruldu');
      _headerDurGuncelle(false);
      // Site butonlarını gizle
      document.querySelectorAll('.site-dur-btn').forEach(function(b){ b.style.display='none'; });
    });
  }

  // "Hepsini Durdur" butonu
  var btnDurHepsi = document.getElementById('btn-dur-hepsi');
  if (btnDurHepsi) {
    btnDurHepsi.addEventListener('click', function() {
      chrome.runtime.sendMessage({ action: 'taramaDurdur' }, function() {
        if (chrome.runtime.lastError) {}
      });
      flash('⏹ Tüm tarama durduruldu');
      _headerDurGuncelle(false);
      var durSatiri = document.getElementById('dur-satiri');
      if (durSatiri) durSatiri.style.display = 'none';
    });
  }

  // Site bazlı ⏹ butonları — event delegation
  document.addEventListener('click', function(e) {
    if (!e.target.classList.contains('site-dur-btn')) return;
    var site = e.target.getAttribute('data-site');
    if (!site) return;
    chrome.runtime.sendMessage({ action: 'siteDurdur', site: site }, function() {
      if (chrome.runtime.lastError) {}
    });
    e.target.style.display = 'none';
    // Site badge'ini "Durdu" yap
    var prefix = site === 'sahibinden' ? 'sb' : site === 'arabam' ? 'ar' : 'lg';
    var badge = document.getElementById('tup-' + prefix + '-durum');
    if (badge) { badge.className = 'tup-durum-badge bitti'; badge.textContent = '⏹ Durdu'; }
    flash('⏹ ' + site + ' durduruldu');
  });
});

// Header durdur butonunu tarama durumuna göre güncelle
function _headerDurGuncelle(aktif, siteSayac) {
  // Header'daki küçük durdur butonu (hep görünür, aktifken parlak)
  var btn = document.getElementById('btn-header-dur');
  if (btn) {
    btn.style.opacity = aktif ? '1' : '0.55';
    btn.style.boxShadow = aktif ? '0 0 8px rgba(239,68,68,0.4)' : '';
  }
  // Tüplerin altındaki durdur satırını göster/gizle
  var durSatiri = document.getElementById('dur-satiri');
  if (durSatiri) {
    durSatiri.style.display = aktif ? 'grid' : 'none';
  }
  // Her site butonunu bitti durumuna göre gizle
  if (aktif) {
    var sc = siteSayac || {};
    document.querySelectorAll('.site-dur-btn').forEach(function(sitBtn) {
      var site = sitBtn.getAttribute('data-site');
      var siteBitti = false;
      Object.keys(sc).forEach(function(k) {
        if ((sc[k].site || k) === site && sc[k].bitti) siteBitti = true;
      });
      sitBtn.style.display = siteBitti ? 'none' : '';
    });
  }
}

// Bildirimden gelen mesaj
chrome.runtime.onMessage.addListener(function(msg){
  if (msg.action==='benzerSekmeAc') benzerSekmeAc(msg.url, msg.fiyat);

  // Tarama durum güncellemesi — tüpleri güncelle
  if (msg.action === 'taramaDurumu' && msg.veri) {
    var v = msg.veri;
    var aktif = v.aktif;
    var sayacDiv = document.getElementById('tarama-sayac');
    if (sayacDiv) sayacDiv.style.display = aktif ? 'block' : 'none';

    // Toplam sayaçlar
    var tEl = document.getElementById('sayac-toplam-yeni');
    if (tEl) tEl.textContent = (v.toplam_eklenen||0).toLocaleString('tr-TR');
    var gEl = document.getElementById('sayac-toplam-gunc');
    if (gEl) gEl.textContent = (v.toplam_guncellenen||0)+' güncellendi';

    // Site sayaçları
    var siteler = [];
    try { siteler = typeof v.siteler === 'string' ? JSON.parse(v.siteler) : (v.siteler||[]); } catch(e){}
    var siteMap = {};
    siteler.forEach(function(s){ siteMap[s.site] = s; });

    var prefixMap = {sahibinden:'sayac-sb', arabam:'sayac-ar', letgo:'sayac-lg'};
    Object.keys(prefixMap).forEach(function(site) {
      var prefix = prefixMap[site];
      var sd = siteMap[site] || {};
      guncelleKutu(prefix, null, sd);
    });

    // extra URL'ler için (url_1, url_2 gibi keyler)
    Object.keys(siteMap).forEach(function(key) {
      if (key.indexOf('url_') === 0) {
        var sd = siteMap[key];
        var site = sd.site || 'sahibinden';
        var prefix = prefixMap[site] || 'sayac-sb';
        guncelleKutu(prefix, null, sd);
      }
    });

    // DB toplam
    var dbEl = document.getElementById('sayac-db-toplam');
    if (dbEl && v.db_toplam) dbEl.textContent = parseInt(v.db_toplam).toLocaleString('tr-TR');
  }
});

// ═══════════════════════════════════════════════════════
// URL → OTOMATİK ETİKET ÇIKARICI
// ═══════════════════════════════════════════════════════
window.urldenEtiketCikar = function(url) {
  if (!url) return '';
  var u = url.toLowerCase();

  // ── Araç TİPİ ───────────────────────────────────────
  var tip = '';
  // Sahibinden path tabanlı
  if (u.indexOf('arazi-suv-pickup') !== -1 || u.indexOf('arazi-suv-pick-up') !== -1) tip = 'Arazi SUV';
  else if (u.indexOf('/otomobil') !== -1 || u.indexOf('kategori/otomobil') !== -1) tip = 'Otomobil';
  else if (u.indexOf('motosiklet') !== -1) tip = 'Motosiklet';
  else if (u.indexOf('kamyonet') !== -1 || u.indexOf('panelvan') !== -1) tip = 'Kamyonet';
  else if (u.indexOf('ticari') !== -1) tip = 'Ticari';
  else if (u.indexOf('minivan') !== -1 || u.indexOf('minibus') !== -1) tip = 'Minivan';
  // Arabam path tabanlı
  else if (u.indexOf('ikinci-el/arazi') !== -1 || u.indexOf('ikinci-el/suv') !== -1) tip = 'Arazi SUV';
  else if (u.indexOf('ikinci-el/otomobil') !== -1) tip = 'Otomobil';
  else if (u.indexOf('ikinci-el/hafif-ticari') !== -1 || u.indexOf('ikinci-el/kamyonet') !== -1) tip = 'Hafif Ticari';
  // Letgo kategori
  else if (u.indexOf('/araba_c') !== -1 || u.indexOf('/arabalar_c') !== -1) tip = 'Otomobil';

  // ── VİTES ────────────────────────────────────────────
  var vites = '';
  // Sahibinden path'te vites sıralaması: /dizel,benzin-lpg/otomatik/
  if (/\/otomatik[\/\?]/.test(u) || u.indexOf('gear=otomatik') !== -1 || u.indexOf('vites-tipi:otomatik') !== -1) vites = 'Otomatik';
  else if (/\/manuel[\/\?]/.test(u) || u.indexOf('gear=manuel') !== -1 || u.indexOf('vites-tipi:manuel') !== -1) vites = 'Manuel';
  // Yarı otomatik — dahil et ama sadece otomatik seçilmemişse
  else if (u.indexOf('yar%c4%b1+otomatik') !== -1 || u.indexOf('yarı+otomatik') !== -1) vites = 'Otomatik';

  // ── HASAR DURUMU ─────────────────────────────────────
  var hasar = '';
  if (u.indexOf('severaldamaged=false') !== -1 || u.indexOf('agir-hasar-kayitli:hayir') !== -1) hasar = 'Hasarsız';
  else if (u.indexOf('severaldamaged=true') !== -1 || u.indexOf('agir-hasar-kayitli:evet') !== -1) hasar = 'Hasarlı';
  // Sahibinden: a116445=1263354 → hasarsız, a116445=1263352 → hasarlı
  else if (u.indexOf('a116445=1263354') !== -1 || u.indexOf('a116446=1263360') !== -1) hasar = 'Hasarsız';
  else if (u.indexOf('a116445=1263352') !== -1) hasar = 'Hasarlı';

  // ── YAKIT ────────────────────────────────────────────
  var yakit = '';
  var yakit_arr = [];
  if (u.indexOf('benzin') !== -1) yakit_arr.push('Benz');
  if (u.indexOf('dizel') !== -1 || u.indexOf('diesel') !== -1) yakit_arr.push('Diz');
  if (u.indexOf('lpg') !== -1) yakit_arr.push('LPG');
  if (u.indexOf('hibrit') !== -1 || u.indexOf('hybrid') !== -1) yakit_arr.push('Hib');
  if (u.indexOf('elektrik') !== -1 || u.indexOf('electric') !== -1) yakit_arr.push('Elk');
  if (yakit_arr.length && yakit_arr.length < 4) yakit = yakit_arr.join('+');

  // ── SONUÇ ETİKET ────────────────────────────────────
  var parcalar = [];
  if (tip) parcalar.push(tip);
  if (vites) parcalar.push(vites);
  if (hasar) parcalar.push(hasar);
  // Yakıtı sadece tek veya özel seçilmişse ekle
  if (yakit && yakit_arr.length === 1) parcalar.push(yakit_arr[0]);

  return parcalar.join(' ');
};

// ═══════════════════════════════════════════════════════
// ETİKET SİSTEMİ
// ═══════════════════════════════════════════════════════
(function(){
  var LS_KEY = 'ar_etiketler';
  var VARSAYILAN = ['Otomobil Otomatik','Otomobil Manuel','Arazi SUV Otomatik','Arazi SUV Manuel',
    'Otomobil Otomatik Hasarsız','Arazi SUV Otomatik Hasarsız','Hasarlı','Motosiklet','Hafif Ticari'];

  function listele() {
    try { var v = JSON.parse(localStorage.getItem(LS_KEY)); if(Array.isArray(v)&&v.length) return v; } catch(e) {}
    return VARSAYILAN.slice();
  }
  function kaydet(l) { try { localStorage.setItem(LS_KEY, JSON.stringify(l)); } catch(e) {} }

  // Dışarıdan erişilebilir etiket ekleme (URL otomatik etiketleme için)
  function etiketEkleVeKaydet(v) {
    if (!v) return;
    var l = listele();
    if (l.indexOf(v) === -1) { l.push(v); kaydet(l); }
    selectleriDoldur();
    return v;
  }
  window._etiketEkle = etiketEkleVeKaydet;

  function selectleriDoldur() {
    var liste = listele();
    window._etiketListesi = liste; // otExtraSatirOlustur için
    var seçler = Array.from(document.querySelectorAll(
      '#p-ot-etiket, #p-inp-etiket, #p-ot-etiket-sb, #p-ot-etiket-ar, #p-ot-etiket-lg, .ot-satir-etiket, .manuel-etiket-inp'
    ));
    seçler.forEach(function(s) {
      if (!s || s.tagName !== 'SELECT') return;
      var cur = s.value;
      while (s.options.length > 1) s.remove(1);
      liste.forEach(function(e) {
        var o = document.createElement('option');
        o.value = e; o.textContent = e; s.appendChild(o);
      });
      // "➕ Yeni Etiket..." seçeneği her zaman en sonda
      var oYeni = document.createElement('option');
      oYeni.value = '__yeni__'; oYeni.textContent = '➕ Yeni Etiket...'; s.appendChild(oYeni);
      if (cur && cur !== '__yeni__') s.value = cur;
    });
  }

  function modalGoster() {
    var liste = listele();
    var el = document.getElementById('et-liste');
    if (!el) return;
    el.innerHTML = liste.length
      ? liste.map(function(e,i){
          return '<div style="display:flex;align-items:center;justify-content:space-between;padding:7px 10px;background:var(--bg);border-radius:7px;margin-bottom:5px">'
            + '<span style="font-size:13px">'+e+'</span>'
            + '<button data-i="'+i+'" style="background:none;border:none;cursor:pointer;color:var(--red);font-size:18px;line-height:1;padding:0 4px">×</button>'
            + '</div>';
        }).join('')
      : '<p style="font-size:12px;color:var(--mut)">Henüz etiket yok.</p>';
    document.getElementById('et-modal').style.display = 'flex';
  }

  function etiketEkle() {
    var inp = document.getElementById('et-inp');
    var v = (inp && inp.value.trim()) || '';
    if (!v) return;
    var l = listele();
    if (l.indexOf(v) !== -1) { alert('Bu etiket zaten var.'); return; }
    l.push(v);
    kaydet(l);
    selectleriDoldur();
    if (inp) inp.value = '';
    modalGoster();
  }

  // "➕ Yeni Etiket..." seçilince prompt aç — tüm etiket selectleri için delegation
  document.addEventListener('change', function(e) {
    var s = e.target;
    if (!s || s.tagName !== 'SELECT') return;
    if (s.value !== '__yeni__') return;
    var v = (prompt('Yeni etiket adı girin:') || '').trim();
    if (!v) { s.value = ''; return; }
    etiketEkleVeKaydet(v);
    // Yeni eklenen etiketi bu select'te seç
    s.value = v;
  });

  window.addEventListener('DOMContentLoaded', function() {
    setTimeout(selectleriDoldur, 150);

    // Sabit URL input'larına otomatik etiket çıkarma listener'ı
    setTimeout(function() {
      var sabitMap2 = [
        {idUrl:'p-ot-url-sb', idEtiket:'p-ot-etiket-sb'},
        {idUrl:'p-ot-url-ar', idEtiket:'p-ot-etiket-ar'},
        {idUrl:'p-ot-url-lg', idEtiket:'p-ot-etiket-lg'},
      ];
      sabitMap2.forEach(function(a) {
        var urlEl = document.getElementById(a.idUrl);
        var etEl  = document.getElementById(a.idEtiket);
        if (!urlEl || !etEl) return;
        urlEl.addEventListener('input', function() {
          if (etEl.value && etEl.value !== '__yeni__') return; // zaten seçiliyse dokunma
          var oto = window.urldenEtiketCikar && window.urldenEtiketCikar(urlEl.value.trim());
          if (!oto) return;
          if (window._etiketEkle) window._etiketEkle(oto);
          etEl.value = oto;
        });
      });
    }, 300);

    // Yönet butonları
    ['p-ot-etiket-yonet','p-inp-etiket-yonet'].forEach(function(id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener('click', modalGoster);
    });

    // Modal ekle
    var btnEkle = document.getElementById('et-ekle');
    if (btnEkle) btnEkle.addEventListener('click', etiketEkle);

    var inp = document.getElementById('et-inp');
    if (inp) inp.addEventListener('keydown', function(e){ if(e.key==='Enter') etiketEkle(); });

    // Modal kapat + sil
    var modal = document.getElementById('et-modal');
    if (modal) {
      modal.addEventListener('click', function(e) {
        if (e.target === modal) { modal.style.display = 'none'; return; }
        var btn = e.target.closest('[data-i]');
        if (!btn) return;
        var l = listele();
        var i = parseInt(btn.getAttribute('data-i'));
        if (!confirm('"'+l[i]+'" silinsin?\nİlanlar etkilenmez.')) return;
        l.splice(i, 1);
        kaydet(l);
        selectleriDoldur();
        modalGoster();
      });
    }
  });

  // sv() uyumu — kayıtlı ayarları geri yüklerken etiket select'e de yazar
  var _origSv = window._etOrig_sv;
  window._etSelectDoldur = selectleriDoldur;
})();
// ═══════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════
// WIDGET — URL BAZLI TARAMA KUTULARI
// ═══════════════════════════════════════════════════════
(function(){
  var RENK = {sahibinden:'#FF6600', arabam:'#E31837', letgo:'#6B3FA0'};

  function urlLabel(url) {
    var u = (url||'').toLowerCase();
    var site = u.indexOf('arabam')!==-1?'ARB': u.indexOf('letgo')!==-1?'LTG':'SHB';
    var kat  = u.indexOf('arazi')!==-1||u.indexOf('suv')!==-1 ? '·SUV' :
               u.indexOf('otomobil')!==-1 ? '·OTO' : '';
    return site + kat;
  }

  function urlBg(url) {
    var u = (url||'').toLowerCase();
    return u.indexOf('arabam')!==-1 ? RENK.arabam :
           u.indexOf('letgo')!==-1  ? RENK.letgo  : RENK.sahibinden;
  }

  window._widgetGuncelle = function(td) {
    var sc   = (td && td.siteSayac) || {};
    var keys = Object.keys(sc);
    var grid = document.getElementById('sayac-grid');
    var dg   = document.getElementById('sayac-dinamik');
    if (!dg) return;

    // Her zaman eski statik grid gizle, dinamik kullan
    if (grid) grid.style.display = 'none';

    if (!td || !td.aktif || !keys.length) {
      dg.style.display = 'none';
      dg.innerHTML = '';
      return;
    }

    dg.style.display = 'grid';

    // siteSayac boşsa urlListesi'nden geçici doldur
    if (!sc[keys[0]] || !sc[keys[0]].url) {
      (td.urlListesi||[]).forEach(function(u,i){
        if (sc['url_'+i]) sc['url_'+i].url = u.url;
      });
    }

    keys.forEach(function(key) {
      var sd  = sc[key] || {};
      var url = sd.url  || '';
      var bg  = urlBg(url);
      var lbl = urlLabel(url);
      var short = url.replace(/https?:\/\/[^/]+/,'').substring(0,32) || '—';

      // Kutu yok ise oluştur
      var kutu = dg.querySelector('[data-sk="'+key+'"]');
      if (!kutu) {
        kutu = document.createElement('div');
        kutu.setAttribute('data-sk', key);
        kutu.style.cssText = 'background:var(--bg);border-radius:8px;padding:10px 12px;border-left:3px solid '+bg;
        kutu.innerHTML =
          '<div style="display:flex;align-items:center;gap:5px;margin-bottom:4px">'
            +'<span style="background:'+bg+';color:#fff;font-size:9px;font-weight:700;padding:2px 5px;border-radius:3px">'+lbl+'</span>'
            +'<span class="wk-dur" style="font-size:11px;color:var(--mut)">Başlıyor...</span>'
          +'</div>'
          +'<div style="font-size:10px;color:var(--mut);margin-bottom:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+url+'">'+short+'</div>'
          +'<div style="display:flex;align-items:baseline;gap:4px;margin-bottom:2px">'
            +'<span class="wk-yeni" style="font-size:22px;font-weight:600;color:var(--grn)">0</span>'
            +'<span style="font-size:11px;color:var(--mut)">yeni</span>'
          +'</div>'
          +'<div class="wk-gunc" style="font-size:11px;color:'+bg+';min-height:13px;margin-bottom:4px"></div>'
          +'<div style="font-size:11px;color:var(--mut);margin-bottom:3px">Sayfa: <span class="wk-sp">0</span>/<span class="wk-tp">?</span></div>'
          +'<div style="background:var(--brd);border-radius:3px;height:3px;overflow:hidden">'
            +'<div class="wk-bar" style="height:100%;background:'+bg+';width:0%;border-radius:3px;transition:width .5s"></div>'
          +'</div>';
        dg.appendChild(kutu);
      }

      // Değerleri güncelle
      var ek=sd.eklenen||0, gn=sd.guncellenen||0, sp=sd.sayfa||0, tp=sd.toplamSayfa||0;
      var pct = tp ? Math.min(100,Math.round(sp/tp*100)) : 0;
      kutu.querySelector('.wk-yeni').textContent = ek;
      kutu.querySelector('.wk-gunc').textContent = gn>0 ? '+'+gn+' fiyat güncellendi' : '';
      kutu.querySelector('.wk-sp').textContent   = sp;
      kutu.querySelector('.wk-tp').textContent   = tp||'?';
      kutu.querySelector('.wk-bar').style.width  = pct+'%';
      var dur = kutu.querySelector('.wk-dur');
      if (sd.bitti)           { dur.textContent='✓ Tamamlandı'; dur.style.color='var(--grn)'; }
      else if (sp>0||ek>0)    { dur.textContent='Taranıyor...'; dur.style.color='var(--blu)'; }
      else                    { dur.textContent='Başlıyor...';  dur.style.color='var(--mut)'; }
    });

    // Artık olmayan kutular temizle
    Array.from(dg.querySelectorAll('[data-sk]')).forEach(function(el){
      if (keys.indexOf(el.getAttribute('data-sk'))===-1) el.remove();
    });
  };
})();
// ═══════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════
// PİYASA ROBOTU — Kendi verimizden fiyat karşılaştırma
// ═══════════════════════════════════════════════════════
var _prCache = {};

function piyasaKarsilastir(btn) {
  var id     = btn.getAttribute('data-id');
  var marka  = btn.getAttribute('data-marka') || '';
  var seri   = btn.getAttribute('data-seri')  || '';
  var yil    = parseInt(btn.getAttribute('data-yil'))   || 0;
  var fiyat  = parseInt(btn.getAttribute('data-fiyat')) || 0;
  var kutu   = document.getElementById('pr-sonuc-' + id);
  if (!kutu) return;

  // Toggle
  if (kutu.style.display !== 'none') {
    kutu.style.display = 'none';
    btn.textContent = '📊 Piyasa';
    return;
  }

  // Cache
  if (_prCache[id]) {
    kutu.innerHTML = _prCache[id];
    kutu.style.display = 'block';
    btn.textContent = '📊 Kapat';
    return;
  }

  btn.textContent = '⏳...';
  btn.disabled = true;

  function hesapla(tumVeri) {
    btn.disabled = false;
    btn.textContent = '📊 Kapat';

    var markaLC = marka.toLowerCase();
    var seriLC  = seri.toLowerCase();
    var yilMin  = yil > 0 ? yil - 2 : 0;
    var yilMax  = yil > 0 ? yil + 2 : 9999;

    // Filtrele
    var ilanlar = [];
    (tumVeri || []).forEach(function(il) {
      if (!il.gecmis || !il.gecmis.length) return;
      // Marka eşleştir
      var ilMarka = (il.marka || '').toLowerCase();
      var ilAd    = (il.ad    || '').toLowerCase();
      var ilUrl   = (il.url   || '').toLowerCase();
      var markaEsles = markaLC && (ilMarka.indexOf(markaLC) !== -1 || ilAd.indexOf(markaLC) !== -1 || ilUrl.indexOf(markaLC) !== -1);
      if (!markaEsles) return;
      // Seri eşleştir (opsiyonel)
      if (seriLC) {
        var seriMetin = (ilAd + ' ' + (il.seri||'') + ' ' + (il.model||'')).toLowerCase();
        if (seriMetin.indexOf(seriLC) === -1) return;
      }
      // Yıl aralığı
      var y = parseInt(il.yil) || 0;
      if (y && yilMin && y < yilMin) return;
      if (y && yilMax < 9999 && y > yilMax) return;
      // Fiyat al
      var gec = il.gecmis;
      if (typeof gec === 'string') { try { gec = JSON.parse(gec); } catch(e) { return; } }
      var f = parseInt((gec[gec.length-1]||{}).fiyat) || 0;
      if (!f || f < 10000) return;
      var km = parseInt(((il.km||'')+'').replace(/[^\d]/g,'')) || 0;
      ilanlar.push({ ad:il.ad, url:il.url, yil:il.yil, km:km, fiyat:f });
    });

    // 3'ten az bulunduysa seri filtresi olmadan tekrar dene
    if (ilanlar.length < 3 && seriLC) {
      var genis = [];
      (tumVeri || []).forEach(function(il) {
        if (!il.gecmis || !il.gecmis.length) return;
        var ilMarka = (il.marka || '').toLowerCase();
        var ilAd    = (il.ad    || '').toLowerCase();
        if (!markaLC) return;
        if (ilMarka.indexOf(markaLC) === -1 && ilAd.indexOf(markaLC) === -1) return;
        var gec = il.gecmis;
        if (typeof gec === 'string') { try { gec = JSON.parse(gec); } catch(e) { return; } }
        var f = parseInt((gec[gec.length-1]||{}).fiyat) || 0;
        if (!f || f < 10000) return;
        var km = parseInt(((il.km||'')+'').replace(/[^\d]/g,'')) || 0;
        genis.push({ ad:il.ad, url:il.url, yil:il.yil, km:km, fiyat:f });
      });
      if (genis.length >= 3) ilanlar = genis;
    }

    if (!ilanlar.length) {
      var h0 = '<div class="pr-kutu"><span style="color:var(--mut);font-size:12px">📭 '
        + (marka||'Bu araç') + ' için veritabanında eşleşen ilan yok.<br>Önce bu marka/modeli taratın.</span></div>';
      _prCache[id] = h0;
      kutu.innerHTML = h0;
      kutu.style.display = 'block';
      return;
    }

    // IQR ile outlier temizle
    var fs = ilanlar.map(function(i){return i.fiyat;}).sort(function(a,b){return a-b;});
    var q1 = fs[Math.floor(fs.length*0.25)];
    var q3 = fs[Math.floor(fs.length*0.75)];
    var iqr = q3 - q1;
    var temiz = ilanlar.filter(function(i){return i.fiyat >= q1-1.5*iqr && i.fiyat <= q3+1.5*iqr;});
    if (!temiz.length) temiz = ilanlar;
    var tf = temiz.map(function(i){return i.fiyat;}).sort(function(a,b){return a-b;});

    var min    = tf[0];
    var max    = tf[tf.length-1];
    var ort    = Math.round(tf.reduce(function(s,v){return s+v;},0)/tf.length);
    var medyan = tf[Math.floor(tf.length/2)];

    // Konum ve yorum
    var konPct = max>min ? Math.min(97,Math.max(3,Math.round((fiyat-min)/(max-min)*100))) : 50;
    var farkM  = fiyat - medyan;
    var farkP  = medyan ? Math.round(Math.abs(farkM)/medyan*100) : 0;
    var yorum, yorumRenk;
    if      (farkM < -100000) { yorum='🟢 Çok uygun (%'+farkP+' altında)';    yorumRenk='var(--grn)'; }
    else if (farkM <  -30000) { yorum='🟡 Uygun (%'+farkP+' altında)';        yorumRenk='#ca8a04';    }
    else if (farkM >  100000) { yorum='🔴 Pahalı (%'+farkP+' üstünde)';       yorumRenk='var(--red)'; }
    else if (farkM >   30000) { yorum='🟠 Biraz pahalı (%'+farkP+' üstünde)'; yorumRenk='#ea580c';    }
    else                      { yorum='⚪ Piyasa ortası';                       yorumRenk='var(--mut)'; }

    // En yakın 4 ilan
    var benzers = temiz.slice().sort(function(a,b){
      return Math.abs(a.fiyat-medyan)-Math.abs(b.fiyat-medyan);
    }).slice(0,4);

    var metrikler = [
      {l:'Min',    v:min.toLocaleString('tr-TR')+' ₺'},
      {l:'Ort.',   v:ort.toLocaleString('tr-TR')+' ₺'},
      {l:'Medyan', v:medyan.toLocaleString('tr-TR')+' ₺'},
      {l:'Max',    v:max.toLocaleString('tr-TR')+' ₺'},
      {l:'İlan',   v:temiz.length+' adet'},
      {l:'Yıl',    v:(yilMin||'?')+'-'+(yilMax<9999?yilMax:'?')}
    ].map(function(m){
      return '<div style="background:var(--bg);border-radius:6px;padding:7px 10px;text-align:center">'
        +'<div style="font-size:10px;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;margin-bottom:3px">'+m.l+'</div>'
        +'<div style="font-size:13px;font-weight:500">'+m.v+'</div></div>';
    }).join('');

    var bar = '<div style="margin:8px 0 6px">'
      +'<div style="font-size:10px;color:var(--mut);margin-bottom:4px">Bu ilanın piyasadaki konumu</div>'
      +'<div style="position:relative;height:6px;background:rgba(255,255,255,0.07);border-radius:3px">'
        +'<div style="position:absolute;left:0;top:0;height:100%;width:'+konPct+'%;background:var(--blu);border-radius:3px;opacity:.7"></div>'
        +'<div style="position:absolute;top:-4px;left:'+konPct+'%;width:3px;height:14px;background:#fff;border-radius:2px;transform:translateX(-50%)"></div>'
      +'</div>'
      +'<div style="display:flex;justify-content:space-between;font-size:10px;color:var(--mut);margin-top:3px"><span>En ucuz</span><span>En pahalı</span></div>'
    +'</div>';

    var benzerHtml = benzers.map(function(il){
      var fark2 = il.fiyat - fiyat;
      var fs2 = fark2===0?'':fark2>0
        ? '<span style="color:var(--red);font-size:10px"> +'+Math.abs(fark2).toLocaleString('tr-TR')+'₺</span>'
        : '<span style="color:var(--grn);font-size:10px"> −'+Math.abs(fark2).toLocaleString('tr-TR')+'₺</span>';
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;background:var(--bg);border-radius:5px;margin-bottom:3px;font-size:12px">'
        +'<div style="flex:1;min-width:0">'
          +'<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(il.ad||'—')+'</div>'
          +'<div style="color:var(--mut);font-size:11px">'+(il.yil||'?')+' · '+(il.km?il.km.toLocaleString('tr-TR')+' km':'? km')+'</div>'
        +'</div>'
        +'<div style="text-align:right;margin-left:8px;white-space:nowrap">'
          +'<div style="font-weight:500">'+il.fiyat.toLocaleString('tr-TR')+'₺'+fs2+'</div>'
          +(il.url?'<a href="'+il.url+'" target="_blank" style="font-size:10px;color:var(--blu)">→ İlan</a>':'')
        +'</div>'
      +'</div>';
    }).join('');

    var html = '<div class="pr-kutu">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">'
        +'<span style="font-size:12px;font-weight:500;color:'+yorumRenk+'">'+yorum+'</span>'
        +'<span style="font-size:10px;color:var(--mut)">'+marka+(seri?' '+seri:'')+' · '+temiz.length+' ilan</span>'
      +'</div>'
      +'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:6px">'+metrikler+'</div>'
      +bar
      +(benzerHtml?'<div style="margin-top:8px"><div style="font-size:10px;color:var(--mut);text-transform:uppercase;letter-spacing:.06em;margin-bottom:5px">Benzer ilanlar</div>'+benzerHtml+'</div>':'')
    +'</div>';

    _prCache[id] = html;
    kutu.innerHTML = html;
    kutu.style.display = 'block';
  }

  // Bellekte veri varsa direkt kullan
  if (typeof veri !== 'undefined' && veri && veri.length) {
    hesapla(veri);
  } else {
    chrome.runtime.sendMessage({action:'listeyiGetir'}, function(r) {
      if (chrome.runtime.lastError || !r || !r.veri) {
        btn.disabled = false;
        btn.textContent = '📊 Piyasa';
        var kutu2 = document.getElementById('pr-sonuc-'+id);
        if (kutu2) { kutu2.innerHTML='<div class="pr-kutu" style="color:var(--red);font-size:12px">⚠ Veri alınamadı</div>'; kutu2.style.display='block'; }
        return;
      }
      hesapla(r.veri);
    });
  }
}
// ═══════════════════════════════════════════════════════
