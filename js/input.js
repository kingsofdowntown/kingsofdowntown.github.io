// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Dokunmatik düğmeler, klavye ve oyun kolu. Gaz ile fren ya basılıdır ya değil, ara güç yok.
(function (K) {
  'use strict';
  const C = K.CFG;
  const MAP = { ArrowDown: 'fren', KeyS: 'fren', ArrowLeft: 'sol', KeyA: 'sol', ArrowRight: 'sag', KeyD: 'sag', ArrowUp: 'gaz', KeyW: 'gaz', Space: 'el' };
  const capture = (el, id) => { try { el.setPointerCapture(id); } catch (e) { /* Dokunma desteği sınırlı olabilir. */ } };
  // Takılı oyun kolu (standart dizilim). Çubuğun ortasındaki küçük oynama yok sayılır
  const olu = v => { const a = Math.abs(v || 0); return a < 0.16 ? 0 : Math.sign(v) * (a - 0.16) / 0.84; };
  K.kol = function () {
    let l; try { l = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return null; }
    for (const g of l) {
      if (!g || !g.connected || g.mapping !== 'standard') continue;
      const b = i => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.3);
      return { yon: K.clamp(olu(g.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), -1, 1), gaz: b(7), fren: b(6), el: b(0) || b(5), menu: b(9), liste: b(8), don: b(3), x: olu(g.axes[2]), y: olu(g.axes[3]), g };
    }
    return null;
  };

  K.Input = class {
    constructor(yon, fren, gas, el) {
      this.keys = new Set(); this.touch = new Map(); this.pedals = new Map(); this.settings = K.Ayarlar.defaults;
      this.btns = { fren, gaz: gas, el }; this.yon = yon; this.enabled = false; this.steer = 0; this.at = performance.now();
      const side = e => { const r = yon.getBoundingClientRect(); this.touch.set(e.pointerId, e.clientX < r.left + r.width / 2 ? -1 : 1); this.paint(); };
      yon.addEventListener('pointerdown', e => { if (!this.enabled) return; e.preventDefault(); capture(yon, e.pointerId); side(e); });
      yon.addEventListener('pointermove', e => { if (this.touch.has(e.pointerId)) side(e); });
      const releaseTurn = e => { if (this.touch.delete(e.pointerId)) this.paint(); };
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) yon.addEventListener(n, releaseTurn);
      // Parmak kalkmadan gazdan frene kayınca pedal değişir; araya ya da dışarı kayan son pedalda kalır
      const under = e => Object.keys(this.btns).find(k => {
        const r = this.btns[k].getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
      for (const k in this.btns) {
        const b = this.btns[k];
        b.addEventListener('pointerdown', e => { if (!this.enabled) return; e.preventDefault(); capture(b, e.pointerId); this.pedals.set(e.pointerId, k); this.paint(); });
        b.addEventListener('pointermove', e => {
          const old = this.pedals.get(e.pointerId), now = old && under(e);
          if (now && now !== old) { this.pedals.set(e.pointerId, now); this.paint(); }
        });
        const up = e => { if (this.pedals.delete(e.pointerId)) this.paint(); };
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up);
      }
      window.addEventListener('keydown', e => { if (!this.enabled || !MAP[e.code] || e.target.tagName === 'INPUT') return; this.keys.add(MAP[e.code]); this.tuslu(true); e.preventDefault(); });
      window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.tuslu(false); }, true);
      this.tuslu(matchMedia('(hover: hover) and (pointer: fine)').matches);
      // R basılı tutulunca yola döner; yanlışlıkla dokunmak yetmez
      window.addEventListener('keydown', e => { if (e.code === 'KeyR' && this.enabled && !e.repeat && e.target.tagName !== 'INPUT') this.rAt = performance.now(); });
      window.addEventListener('keyup', e => { if (e.code === 'KeyR') this.rAt = 0; });
      window.addEventListener('keyup', e => { if (MAP[e.code] && this.keys.delete(MAP[e.code])) e.preventDefault(); });
      window.addEventListener('blur', () => this.clear());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    }
    // Dokunmadan oynanıyorsa ekran düğmeleri gizlenir
    tuslu(v) { if (this.tus === v) return; this.tus = v; this.yon.parentNode.classList.toggle('tuslu', v); }
    dir() { const t = [...this.touch.values()]; return t.length ? t[t.length - 1] : (this.keys.has('sag') ? 1 : 0) - (this.keys.has('sol') ? 1 : 0); }
    paint() {
      const d = this.touch.size ? this.dir() : 0;
      this.yon.children[0].classList.toggle('on', d < 0); this.yon.children[1].classList.toggle('on', d > 0);
      const down = new Set(this.pedals.values());
      for (const k in this.btns) this.btns[k].classList.toggle('on', down.has(k));
    }
    don() { this.donAt = performance.now() + 150; }
    clear() { this.rAt = this.yAt = 0; this.keys.clear(); this.touch.clear(); this.pedals.clear(); this.steer = 0; this.paint(); }
    enable(v) { if (this.enabled === v) return; this.enabled = v; if (!v) this.clear(); }
    configure(settings) { this.settings = settings; }
    read() {
      const t = performance.now(), dt = Math.min((t - this.at) / 1000, 0.1); this.at = t;
      if (!this.enabled) return K.NEUTRAL;
      const kol = this.kol = K.kol(); if (kol && (kol.yon || kol.gaz || kol.fren)) this.tuslu(true);
      if (!(kol && kol.don)) this.yAt = 0; else if (!this.yAt) this.yAt = t;
      if (this.rAt && t - this.rAt > 500) { this.rAt = 0; this.don(); } if (this.yAt && t - this.yAt > 500) { this.yAt = t + 1e9; this.don(); }
      const want = this.dir() || (kol ? kol.yon : 0), step = C.STEER_RATE * K.Ayarlar.steerRate(this.settings) * (want ? 1 : 2) * dt;
      this.steer = K.clamp(want, this.steer - step, this.steer + step);
      const down = key => this.keys.has(key) || [...this.pedals.values()].includes(key);
      return [Math.round(this.steer * 100) / 100, down('fren') || kol && kol.fren ? -1 : down('gaz') || kol && kol.gaz ? 1 : 0, t < (this.donAt || 0) ? 2 : down('el') || kol && kol.el ? 1 : 0];
    }
  };

  // Kamera: fare tıklamadan, parmak ekranın boş yerinde çevirir. Bırakınca araba giderken arkasına döner
  K.Bakis = class {
    constructor(hud, birakti) {
      this.x = this.y = 0; this.son = -1e9; this.acik = false; this.parmak = null; this.istek = false; this.cikis = -1e9; this.hiz = 1;
      const oynat = this.oynat = (dx, dy, k) => { k *= this.hiz; this.x = K.angDiff(this.x + K.clamp(dx, -200, 200) * k, 0); this.y = K.clamp(this.y + K.clamp(dy, -200, 200) * k * 0.7, -0.32, 0.85); this.son = performance.now(); };
      hud.addEventListener('pointerdown', e => {
        if (!this.acik || e.target !== hud) return;
        if (e.pointerType === 'mouse') this.kilitle();
        else if (!this.parmak) { this.parmak = { id: e.pointerId, x: e.clientX, y: e.clientY }; capture(hud, e.pointerId); }
      });
      window.addEventListener('pointermove', e => {
        const p = this.parmak;
        if (!this.acik) return;
        if (e.pointerType === 'mouse') { if (e.movementX || e.movementY) oynat(e.movementX, e.movementY, 0.0028); }
        else if (p && p.id === e.pointerId) { oynat(e.clientX - p.x, e.clientY - p.y, 0.0075); p.x = e.clientX; p.y = e.clientY; }
      });
      const birak = e => { if (this.parmak && this.parmak.id === e.pointerId) { this.parmak = null; this.son = performance.now(); } };
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(n, birak, true);
      // Esc fareyi serbest bırakır: menü açılır
      document.addEventListener('pointerlockchange', () => {
        if (document.pointerLockElement) return;
        if (this.acik && this.istek) { this.istek = false; this.cikis = performance.now(); birakti(); }
      });
    }
    // Fare ekran kenarında takılmasın diye oyuna kilitlenir; tarayıcı bunun için bir tıklama ister
    kilitle() {
      if (document.pointerLockElement || !document.body.requestPointerLock || !matchMedia('(pointer: fine)').matches) return;
      this.istek = true;
      try { const s = document.body.requestPointerLock(); if (s && s.catch) s.catch(() => { this.istek = false; }); } catch (e) { this.istek = false; }
    }
    enable(v) {
      if (this.acik === v) return;
      this.acik = v; this.parmak = null; this.x = this.y = 0;
      if (v) { if (this.istek) this.kilitle(); } else if (document.pointerLockElement) document.exitPointerLock();
    }
    oku(dt, hiz, kol) {
      if (kol && (kol.x || kol.y)) this.oynat(kol.x * 700 * dt, kol.y * 700 * dt, 0.0045);
      if (!this.parmak && hiz > 40 && performance.now() - this.son > 1300) { const k = Math.exp(-3 * dt); this.x *= k; this.y *= k; }
      return this;
    }
  };
})(window.K = window.K || {});
