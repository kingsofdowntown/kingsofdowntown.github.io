// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Giriş ekranı büyük dosyalar inmeden görünür ve yazılabilir. Bu sırada basılan düğmeler saklanır, main.js açılınca yeniden basılır.
(function (K) {
  'use strict';
  const C = K.CFG, $ = id => document.getElementById(id);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

  const store = K.store = {
    // alan adı metin olarak verilir: depolama kapalıysa window.sessionStorage'a dokunmak bile hata verir
    get(k, area) { try { return window[area || 'localStorage'].getItem('nab.' + k); } catch (e) { return null; } },
    set(k, v, area) { try { window[area || 'localStorage'].setItem('nab.' + k, v); } catch (e) { /* gizli sekmede kapalı olabilir */ } }
  };

  // Araba kartları ve özellik satırları bir kez kurulur; yerleri baştan belli olsun ki düğmeler sonradan kaymasın
  K.arabaKartlari = box => {
    if (!box.children.length) K.VEHICLES.forEach((name, i) => {
      const b = el('button'), c = el('canvas'), d = Math.min(window.devicePixelRatio || 1, 3);
      b.type = 'button'; b.dataset.v = i; c.width = 92 * d; c.height = 48 * d;
      b.append(c, el('span', name)); b.style.order = [3, 4, 5, 6, 7, 1, 2, 0][i]; box.append(b); // sporlar önde
    });
    return [...box.children];
  };
  K.ozellikSatirlari = (box, stats) => {
    if (box.children.length) return;
    box.replaceChildren(...stats.map(([, label]) => {
      const row = el('div', null, 'arabaOzellik'), track = el('span', null, 'ozellikYolu');
      track.setAttribute('role', 'img'); track.setAttribute('aria-label', label); track.append(el('span', null, 'ozellikDoluluk'));
      row.append(el('span', label), track); return row;
    }), el('div', '', 'cekis'));
  };
  K.OZELLIKLER = [['top', 'Hız'], ['guc', 'Hızlanma'], ['grip', 'Tutuş'], ['weight', 'Ağırlık']];

  K.davetKodu = () => { const k = K.cleanCode(new URLSearchParams(location.search).get('oda')); return k.length === C.CODE_LEN ? k : ''; };
  K.girisYaz = davet => {
    $('yeniOda').hidden = !!davet; $('davetli').hidden = $('davet').hidden = !davet;
    $('davet').replaceChildren(el('b', davet), document.createTextNode(' odasına davet edildin.'));
    $('anaEkran').hidden = !K.Telefon.ipucu(store);
    $('anaEkranKod').textContent = davet ? ' Açılınca kodu yaz: ' + davet : '';
  };

  // PeerJS açılırken tarayıcının bağlantı motorunu başlatır, yavaş telefonda bir saniye sürer. Düğmeye basılınca ya da sahne çizilince çalışır
  let peerSoz = null;
  K.peerYukle = () => peerSoz || (peerSoz = new Promise(bitti => {
    const q = $('peerjs'); if (window.Peer || !q) { bitti(); return; }
    const s = Object.assign(document.createElement('script'), { src: q.src, integrity: q.integrity, crossOrigin: 'anonymous' });
    s.onload = bitti; s.onerror = () => { peerSoz = null; bitti(); }; document.head.append(s);
  }));

  const form = $('girisForm');
  if (!form) return; // test sayfası
  let davet = K.davetKodu();
  const araba = parseInt(store.get('araba'), 10), basilan = [];
  const goster = id => { for (const s of ['giris', 'bekle']) $(s).hidden = s !== id; };
  const bekle = () => { $('bekleYazi').textContent = 'Oyun yükleniyor…'; goster('bekle'); K.peerYukle(); };
  const tik = e => {
    const b = e.target.closest && e.target.closest('button');
    if (!b || b.type === 'submit') return;
    if (b.id === 'vazgec') { basilan.length = 0; store.set('is', '', 'sessionStorage'); goster('giris'); return; }
    if (b.id === 'kendiOdam') { davet = ''; history.replaceState(null, '', location.pathname); K.girisYaz(''); return; }
    basilan.push(b); if (b.id === 'kur') bekle();
  };
  const gonder = e => {
    e.preventDefault();
    if (!davet && !$('kod').value.trim()) { document.activeElement.blur(); return; } // adını yazıp Git'e bastı
    basilan.push(form); bekle();
  };
  document.addEventListener('click', tik); form.addEventListener('submit', gonder);
  // main.js düğmeleri devralınca çağırır, sırayla basılanları döndürür
  K.devral = () => { document.removeEventListener('click', tik); form.removeEventListener('submit', gonder); return basilan; };

  for (const l of document.querySelectorAll('.logo')) l.textContent = C.NAME;
  document.querySelector('.slogan').textContent = C.TAGLINE;
  $('ad').value = store.get('ad') || '';
  K.arabaKartlari($('girisAraba')).forEach((b, i) => b.setAttribute('aria-pressed', String(i === (K.VEHICLES[araba] ? araba : 0))));
  K.ozellikSatirlari($('arabaOzellikleri'), K.OZELLIKLER); $('arabaOzellikleri').lastChild.textContent = K.CEKIS[araba] || K.CEKIS[0];
  K.Telefon.yerles(); K.girisYaz(davet);
  if (store.get('is', 'sessionStorage')) bekle(); else goster('giris'); // sayfa yenilendiyse yarım kalan iş sürecek
})(window.K = window.K || {});
