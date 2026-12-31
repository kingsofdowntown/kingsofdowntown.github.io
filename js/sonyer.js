// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Hırsızın son görüldüğü yer. Her telefon arabaların yerinden kendi hesaplar, ağdan bir şey gelmez.
(function (K) {
  'use strict';
  const C = K.CFG;

  // İki nokta arasında bina yoksa true
  K.gorusAcik = function (map, x1, y1, x2, y2) {
    const X = 1 / (x2 - x1 || 1e-9), Y = 1 / (y2 - y1 || 1e-9);
    for (const b of map.rects) {
      const u = (b.x - x1) * X, w = (b.x + b.w - x1) * X, p = (b.y - y1) * Y, q = (b.y + b.h - y1) * Y;
      if (Math.max(Math.min(u, w), Math.min(p, q), 0) < Math.min(Math.max(u, w), Math.max(p, q), 1)) return false;
    }
    return true;
  };

  // Bir yerin arabaya göre yönü ve uzaklığı: "320 m solunda"
  K.neresi = function (c, x, y) {
    const r = K.angDiff(Math.atan2(y - c.y, x - c.x), c.a), a = Math.abs(r);
    return Math.max(1, Math.round(Math.hypot(x - c.x, y - c.y) / 100)) * 10 + ' m ' + (a < 0.8 ? 'önünde' : a > 2.35 ? 'arkanda' : r > 0 ? 'sağında' : 'solunda');
  };

  // Hırsıza en yakın polis; uzaktaysa yok. Yalnız hırsızın kendi ekranı sorar
  K.yakinPolis = function (v, meId) {
    if (v.mode !== 'kovalama' || v.solo || v.phase !== 'oyun' || meId !== v.runnerId) return null;
    const h = v.cars.find(c => c.id === meId); let en = null, d = C.GERILIM;
    if (h) for (const c of v.cars) if (c !== h && Math.hypot(c.x - h.x, c.y - h.y) < d) { en = c; d = Math.hypot(c.x - h.x, c.y - h.y); }
    return en;
  };

  // Yakalanmaya ramak kalan hırsız kurtulunca göstergenin gördüğü en yüksek değeri bir kez verir, yoksa 0
  K.Ramak = class {
    constructor() { this.round = -1; this.en = 0; }
    bak(v) {
      if (v.round !== this.round || v.phase !== 'oyun' || v.mode !== 'kovalama' || v.solo) { this.round = v.round; this.en = 0; return 0; }
      this.en = Math.max(this.en, v.cap);
      if (this.en < C.RAMAK || v.cap > 0.12) return 0;
      const en = this.en; this.en = 0; return en;
    }
  };

  // guc: işaretin parlaklığı, 0 ise işaret yok. goruldu: hırsız şu an bir polisin gözünde.
  // x, y yalnız hırsız görülürken yazılır; işaret o yüzden saklanan hırsızı izleyemez
  K.SonYer = class {
    constructor() { this.round = -1; this.kim = 0; this.sil(); }
    sil() { this.x = this.y = this.guc = 0; this.goruldu = false; this.an = this.bakis = -1e9; }

    bak(v) {
      if (v.mode !== 'kovalama' || v.solo || v.phase !== 'oyun') { this.sil(); return this; }
      if (v.round !== this.round || v.runnerId !== this.kim || v.el < this.an - 1) { this.sil(); this.round = v.round; this.kim = v.runnerId; }
      if (Math.abs(v.el - this.bakis) >= C.IZ_ARA) {
        this.bakis = v.el;
        let h = null;
        for (const c of v.cars) if (c.id === v.runnerId) h = c;
        if (!h) { this.sil(); return this; }
        for (const c of v.cars) if (c !== h && Math.hypot(c.x - h.x, c.y - h.y) < C.GORUS && K.gorusAcik(v.map, c.x, c.y, h.x, h.y)) {
          this.x = h.x; this.y = h.y; this.an = v.el;
          break;
        }
      }
      const gecen = v.el - this.an;
      this.goruldu = gecen < C.IZ_GEC;
      this.guc = this.goruldu ? 0 : K.clamp((C.IZ_GEC + C.IZ_SURE - gecen) / C.IZ_SURE * 1.6, 0, 1);
      return this;
    }
  };

  // Bekleyen oyuncu kimi izler. Elle seçtiği araba oyunda kaldıkça karışılmaz, seçmediyse en çekişmeli yere geçilir.
  // 0: sumoda arenanın tamamı. Hırsız hiç seçilmez, yeri seçimi de etkilemez: izleyen, polise bir şey söyleyemesin
  const KAL = 6000, SON_AN = 1200, ELLE_BEKLE = 800;
  K.Izleyici = class {
    constructor() { this.round = -1; this.birak(); }
    birak() { this.kim = 0; this.elle = this.acik = false; this.an = -1e9; this.bitis = 0; }
    otomatik() { this.kim = 0; this.elle = false; }
    liste(v) {
      const sumo = v.mode === 'sumo';
      const l = v.cars.filter(c => v.mode === 'kovalama' ? v.solo || c.id !== v.runnerId : sumo ? !c.out && !c.fall : !c.done).map(c => c.id).sort((a, b) => a - b);
      return sumo ? [0].concat(l) : l;
    }
    // Küçük olan daha heyecanlı: yarışta öndekine yakınlık, kovalamada polislerin de gördüğü son yere yakınlık
    puan(v, l, iz) {
      const m = new Map(l.map(id => [id, 0]));
      if (v.mode === 'kovalama') { if (iz && iz.guc > 0) for (const c of v.cars) if (m.has(c.id)) m.set(c.id, Math.hypot(c.x - iz.x, c.y - iz.y) / 1000); return m; }
      const s = v.cars.filter(c => m.has(c.id)).map(c => ({ id: c.id, p: K.raceProgress(c, v.map), f: c.fall > 0 ? 1 : 0 })).sort((a, b) => b.p - a.p);
      s.forEach((q, i) => m.set(q.id, (i ? s[i - 1].p - q.p + 0.05 * i : s[1] ? q.p - s[1].p + 0.1 : 0) + q.f));
      return m;
    }
    // now: ms, yon: -1 önceki, 1 sonraki, 0 dokunulmadı
    sec(v, now, yon, iz) {
      if (this.round !== v.round) { this.round = v.round; this.birak(); }
      if (!this.acik) { this.acik = true; this.bas = now; }
      const l = this.liste(v), i = l.indexOf(this.kim), n = l.length, sumo = v.mode === 'sumo';
      if (yon && n > 1 && now - this.bas > ELLE_BEKLE) { // elenirken basılan düğme seçim sayılmaz
        this.kim = l[i < 0 ? (yon > 0 ? 0 : n - 1) : (i + yon + n) % n]; this.elle = this.kim > 0; this.bitis = 0; this.an = now;
        return this.kim;
      }
      if (i >= 0) {
        this.bitis = 0;
        if (this.elle || sumo || now - this.an < KAL) return this.kim;
      } else if (this.kim) { // bitişi ya da düşüşü görülsün
        const c = v.cars.find(o => o.id === this.kim);
        if (c && !c.out) { if (!this.bitis) this.bitis = now; if (!n || now - this.bitis < SON_AN) return this.kim; }
      }
      this.elle = false; this.bitis = 0;
      if (sumo || !n) { this.kim = 0; return 0; }
      const p = this.puan(v, l, iz), en = l.reduce((a, b) => p.get(b) < p.get(a) ? b : a);
      if (i < 0 || p.get(en) + 0.15 < p.get(this.kim)) { this.kim = en; this.an = now; }
      return this.kim;
    }
  };
})(window.K = window.K || {});
