// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Parkurda kişisel rekor: yalnız bu telefonda saklanır, ağa hiçbir şey gitmez.
(function (K) {
  'use strict';
  const AD = 'rekor', DILIM = 20, EN = 30; // her %5'te bir ara süre, en çok 30 pist
  const ANAHTAR = /^[^:]{1,20}:[0-9a-f]{1,8}$/;

  // Pistin adı ve şeklinin özeti: şekil değişirse eski rekor o piste sayılmaz
  K.pistAnahtar = map => {
    let h = 2166136261;
    const kat = (l, adlar) => { for (const q of l) for (const a of adlar) h = Math.imul(h ^ Math.round((q[a] || 0) * 10), 16777619); };
    kat(map.caps.concat(map.bosluk), ['x1', 'y1', 'x2', 'y2', 'w1', 'w2', 'h1', 'h2']);
    kat(map.ramps.concat(map.pads, map.circles), ['x', 'y', 'r', 'v', 'jump']);
    return map.ad + ':' + (h >>> 0).toString(16);
  };

  const sayi = (n, en) => typeof n === 'number' && n >= 0 && n <= en;
  const gecerli = q => !!q && typeof q === 'object' && q.t > 0 && sayi(q.t, K.CFG.RACE_TIME) && Array.isArray(q.a) && q.a.length === DILIM - 1 && q.a.every(n => sayi(n, q.t + 1));
  // { "Klasik:1a2b3c": { t: bitiş, a: [%5, %10 ... %95] } }. Bilinmeyen ara süre 0'dır, bozuk kayıt atılır
  K.rekorlar = store => {
    const m = new Map();
    try { for (const [k, q] of Object.entries(JSON.parse(store.get(AD)) || {})) if (ANAHTAR.test(k) && gecerli(q)) m.set(k, { t: q.t, a: q.a }); } catch (e) { /* bozuk kayıt yok sayılır */ }
    return m;
  };
  // Yalnız daha iyi süre yazılır. fark: eski rekora göre saniye, ilk derecede null
  K.rekorYaz = (store, anahtar, t, a) => {
    const m = K.rekorlar(store), eski = m.get(anahtar), yeni = !eski || t < eski.t, q = { t, a };
    if (yeni && ANAHTAR.test(anahtar) && gecerli(q)) {
      m.delete(anahtar); m.set(anahtar, q);
      while (m.size > EN) m.delete(m.keys().next().value);
      store.set(AD, JSON.stringify(Object.fromEntries(m)));
    }
    return { yeni, fark: eski ? t - eski.t : null };
  };

  // Bu telefondaki oyuncunun o turdaki koşusu
  K.Rekor = class {
    constructor(store) { this.store = store; this.kosu = null; }

    // Her karede çağrılır; yeni bir ara noktada rekora göre farkı döndürür
    izle(v, id) {
      if (v.mode !== 'parkur') { this.kosu = null; return; }
      let k = this.kosu;
      if (!k || k.map !== v.map || k.round !== v.round) {
        const anahtar = K.pistAnahtar(v.map);
        k = this.kosu = { map: v.map, round: v.round, anahtar, eski: K.rekorlar(this.store).get(anahtar) || null, a: [], gordu: false, son: 0, bitis: 0, sonuc: null };
      }
      const c = v.cars.find(o => o.id === id);
      if (v.phase !== 'oyun' || !c || v.stale) return; // bağlantı beklerken tahmine güvenilmez
      if (c.done) { if (!k.bitis) k.bitis = v.el; return; }
      k.bitis = 0; k.son = v.el;
      const n = Math.min(DILIM - 1, Math.floor(K.raceProgress(c, v.map) / (v.map.routes[c.team].length - 1) * DILIM)), once = k.a.length;
      while (k.a.length < n) k.a.push(k.gordu ? Math.round(v.el * 100) / 100 : 0); // sayfa yarış ortasında açıldıysa öncesi bilinmez
      k.gordu = true;
      if (n > once && k.eski && k.eski.a[n - 1] && k.a[n - 1]) return k.a[n - 1] - k.eski.a[n - 1];
    }

    // Tur sürerken bitirene gösterilen fark, ekrandaki saate göre. Kayıt için resmî sonuç beklenir
    onFark() { const k = this.kosu; return k && k.eski && k.bitis ? k.bitis - k.eski.t : null; }

    // Tur sonucu geldi. Süre bu koşuya uymuyorsa (önceki turun geç gelen listesi, izleyen, DNF) kayıt olmaz
    bitir(v, id, r) {
      const k = this.kosu;
      if (!k || k.map !== v.map || k.round !== v.round || !k.gordu) return null;
      if (k.sonuc) return k.sonuc;
      const s = r && r.type === 'yaris' && Array.isArray(r.order) && r.order.find(o => Array.isArray(o) && o[2] === id), t = s ? s[1] : 0;
      if (!(typeof t === 'number' && t > 0 && t >= k.son - 1 && t <= (k.bitis || v.el) + 1)) return null;
      const a = k.a.map(n => Math.min(n, t)); while (a.length < DILIM - 1) a.push(0);
      return k.sonuc = K.rekorYaz(this.store, k.anahtar, t, a);
    }
  };
})(window.K = window.K || {});
