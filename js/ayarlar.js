// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Telefona ait ayarlar ve kayıt biçimi.
(function (K) {
  'use strict';
  const DEFAULTS = Object.freeze({ steer: 'normal', gas: 'button', side: 'left', size: 'normal', view: 'balanced', hz: '60', kam: 'normal', bakis: 'normal', fps: 'off', titre: 'on', genel: 'high', motor: 'mid', efekt: 'mid' });
  const DUZEY = { off: 0, low: 0.4, mid: 0.7, high: 1 };
  const choices = { genel: Object.keys(DUZEY), motor: Object.keys(DUZEY), efekt: Object.keys(DUZEY), steer: ['soft', 'normal', 'fast'], gas: ['button'], side: ['left', 'right'], size: ['small', 'normal', 'large'], view: ['smooth', 'balanced', 'sharp'], hz: ['60', '90', '120'], kam: ['near', 'normal', 'far'], bakis: ['soft', 'normal', 'fast'], fps: ['off', 'on'], titre: ['off', 'on'] };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const valid = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(DEFAULTS).every(k => choices[k].includes(v[k])) && Object.keys(v).every(k => own(DEFAULTS, k));
  const copy = v => Object.assign({}, v);
  K.Ayarlar = {
    defaults: copy(DEFAULTS),
    read(store) {
      try { const raw = store && store.get('ayarlar'); if (typeof raw !== 'string' || !raw) return copy(DEFAULTS); const old = JSON.parse(raw), value = old && typeof old === 'object' && !Array.isArray(old) ? Object.assign(copy(DEFAULTS), old) : old; if (value && value.gas === 'auto') value.gas = 'button'; return valid(value) ? copy(value) : copy(DEFAULTS); }
      catch (e) { return copy(DEFAULTS); }
    },
    write(store, value) {
      const next = valid(value) ? copy(value) : copy(DEFAULTS);
      try { if (store && typeof store.set === 'function') store.set('ayarlar', JSON.stringify(next)); } catch (e) { /* kayıt kullanılamayabilir */ }
      return next;
    },
    select(value, key, choice) {
      if (!own(choices, key) || !choices[key].includes(choice)) return copy(DEFAULTS);
      const next = valid(value) ? copy(value) : copy(DEFAULTS); next[key] = choice; return next;
    },
    // Ekran daha hızlı yenilense de saniyede en çok hz kare çizilir
    kareSiniri() {
      let sira = 0;
      return (now, hz) => { if (now < sira - 1) return false; sira = Math.max(sira + 1000 / hz, now); return true; };
    },
    // Ekranın gerçekte saniyede kaç kez yenilendiğini kare aralıklarından bulur (0: henüz belli değil)
    ekranOlcer() {
      let once = 0, hz = 0; const l = [];
      return now => {
        const ara = now - once; once = now;
        if (ara > 2 && ara < 60) l.push(ara);
        if (l.length >= 45) { l.sort((a, b) => a - b); hz = Math.max(hz, Math.round(1000 / l[22])); l.length = 0; }
        return hz;
      };
    },
    duzey(value) { return { genel: DUZEY[value.genel], motor: DUZEY[value.motor], efekt: DUZEY[value.efekt] }; },
    steerRate(value) { return ({ soft: 0.7, normal: 1, fast: 1.4 })[value && value.steer] || 1; },
    kamera(value) { return ({ near: 0.84, normal: 1, far: 1.28 })[value && value.kam] || 1; },
    bakisHizi(value) { return ({ soft: 0.6, normal: 1, fast: 1.6 })[value && value.bakis] || 1; },
    pixelRatio(value) { return ({ smooth: 1, balanced: 1.75, sharp: 2.5 })[value && value.view] || 1.75; }
  };
})(window.K = window.K || {});
