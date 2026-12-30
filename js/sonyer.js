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
})(window.K = window.K || {});
