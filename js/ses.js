// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Web Audio sürüş sesleri. Motor, yol, rüzgâr ve darbe sesleri burada üretilir; hatalar oyunu etkilemez.
(function (K) {
  'use strict';
  const clamp = (n, a, b) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const files = { lastik: 'lastik.wav', carpma: 'carpma.wav' };
  const HIZ = 24000, EN_COK = 22, KOMSU = 3; // KOMSU: aynı anda duyulan en çok rakip

  // sil: silindir, duz: ateşleme aralığının düzensizliği, hz: egzozun tınıları, pur: hışırtı, alt/ust: rölanti ve son devir
  const MOTOR = [
    { sil: 6, duz: 0.01, hz: [165, 350, 720, 1600], pur: 0.26, alt: 900, ust: 7800, pat: true },  // Hafif Spor: düz 6
    { sil: 8, duz: 0.17, hz: [82, 168, 310, 760], pur: 0.32, alt: 750, ust: 6200, pat: true },    // Kas: V8, düzensiz homurtu
    { sil: 4, duz: 0.02, hz: [125, 255, 520, 1250], pur: 0.3, alt: 850, ust: 6600 },              // Sedan: 4 silindir
    { sil: 6, duz: 0.05, hz: [100, 210, 400, 900], pur: 0.34, alt: 750, ust: 5900 },              // SUV: V6
    { sil: 8, duz: 0.09, hz: [66, 140, 285, 1900], pur: 0.6, alt: 650, ust: 4400 },               // Pikap: dizel
    { sil: 8, duz: 0.03, hz: [130, 275, 560, 1300], pur: 0.27, alt: 800, ust: 7200, pat: true },  // Spor GT: V8
    { sil: 4, duz: 0.13, hz: [105, 215, 440, 1500], pur: 0.42, alt: 900, ust: 7000, pat: true },  // Ralli Spor: turbo 4
    { sil: 10, duz: 0, hz: [195, 420, 850, 1800], pur: 0.21, alt: 1000, ust: 8600, pat: true }    // Süper Spor: V10
  ];
  const KATMAN = [0.24, 0.5, 0.92]; // üç kayıt: düşük, orta, yüksek devir (son devrin oranı)

  const zar = t => () => { t = t + 0x6D2B79F5 | 0; let r = Math.imul(t ^ t >>> 15, 1 | t); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
  function esitle(d, guc) { // ortalamayı sıfırlar, ses gücünü eşitler, tepeleri yumuşatır
    let o = 0, k = 0;
    for (const v of d) o += v; o /= d.length;
    for (const v of d) k += (v - o) ** 2;
    k = guc / (Math.sqrt(k / d.length) || 1);
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh((d[i] - o) * k * 1.1) / 1.1;
    return d;
  }
  // Bir devirdeki motor sesi: her silindirin ateşlemesi, egzoz borusunda sönen bir vuruş bırakır
  K.motorSesi = function (veh, katman) {
    const m = MOTOR[K.cleanVeh(veh)], devir = m.ust * KATMAN[katman], rnd = zar(veh * 10 + katman + 1), tur = 120 / devir;
    const n = Math.max(6, Math.round(1.2 / tur)), L = Math.round(n * tur * HIZ), d = new Float32Array(L);
    const boy = Math.round(HIZ * 0.075), vurus = [0, 1, 2, 3, 4, 5].map(() => {
      const v = new Float32Array(boy), kay = m.hz.map(f => f * (0.97 + rnd() * 0.06));
      let pus = 0;
      for (let i = 0; i < boy; i++) {
        const t = i / HIZ; let s = 0;
        for (let k = 0; k < kay.length; k++) s += Math.sin(6.2832 * kay[k] * t) * Math.exp(-t * (55 + kay[k] * 0.4)) / (1 + k * 0.55);
        pus += (rnd() * 2 - 1 - pus) * 0.45;
        v[i] = (s + pus * m.pur * 2.4 * Math.exp(-t * 170)) * Math.min(1, i / 8);
      }
      return v;
    });
    const kayma = Array.from({ length: m.sil }, () => (rnd() - 0.5) * 2 * m.duz), kuvvet = kayma.map(q => 1 - Math.abs(q) * 1.6);
    for (let c = 0; c < n; c++) for (let s = 0; s < m.sil; s++) {
      const at = Math.round((c + (s + kayma[s]) / m.sil + 1) * tur * HIZ), v = vurus[Math.floor(rnd() * 6)], g = kuvvet[s] * (0.88 + rnd() * 0.24);
      for (let i = 0; i < boy; i++) d[(at + i) % L] += v[i] * g;
    }
    return esitle(d, 0.24);
  };
  function gurultu() { // dikişsiz dönen hışırtı: yol, rüzgâr, sürtme
    const L = HIZ * 2, U = 2400, rnd = zar(7), h = new Float32Array(L + U); let a = 0, b = 0;
    for (let i = 0; i < h.length; i++) { const w = rnd() * 2 - 1; a += (w - a) * 0.12; b += (w - b) * 0.02; h[i] = w * 0.25 + a + b * 2; }
    for (let i = 0; i < U; i++) h[i] = h[i] * Math.sqrt(i / U) + h[L + i] * Math.sqrt(1 - i / U);
    return esitle(h.slice(0, L), 0.24);
  }
  function vurma(sn, hz, inis, his, sert) { // iniş, vites, egzoz patlaması
    const d = new Float32Array(Math.round(HIZ * sn)), rnd = zar(hz); let f = 0, a = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / HIZ; f += 6.2832 * hz * (1 - inis * t / sn) / HIZ; a += (rnd() * 2 - 1 - a) * his;
      d[i] = (Math.sin(f) + a * sert) * Math.exp(-t * 5.5 / sn) * Math.min(1, i / 20);
    }
    return esitle(d, 0.2);
  }

  // Sac, bariyer ve vites tıkırtısı: telefon hoparlörünün duyurabildiği 300 Hz üstü tınılar
  function metal(sn, tinilar, his) {
    const d = new Float32Array(Math.round(HIZ * sn)), rnd = zar(tinilar[0]); let a = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / HIZ; let s = 0; a += (rnd() * 2 - 1 - a) * 0.5;
      for (let k = 0; k < tinilar.length; k++) s += Math.sin(6.2832 * tinilar[k] * t + k) * Math.exp(-t * (5 + k * 2) / sn) / (1 + k * 0.4);
      d[i] = (s + a * his * Math.exp(-t * 9 / sn)) * Math.min(1, i / 24);
    }
    return esitle(d, 0.2);
  }
  function esinti() { // yandan geçen arabanın havası: kabarır, geçerken kalınlaşıp söner
    const L = Math.round(HIZ * 0.55), d = new Float32Array(L), rnd = zar(31); let a = 0, b = 0;
    for (let i = 0; i < L; i++) { const u = i / L, k = u < 0.4 ? 0.34 : 0.34 - 0.24 * (u - 0.4) / 0.6; a += (rnd() * 2 - 1 - a) * k; b += (a - b) * 0.03; d[i] = (a - b) * Math.sin(Math.PI * u ** 0.75) ** 2; }
    return esitle(d, 0.2);
  }
  // Kısa sesler, ilk kullanımda bir kez üretilir
  const KISA = {
    gum: () => vurma(0.32, 62, 0.45, 0.12, 0.9), pat: () => vurma(0.09, 120, 0.5, 0.7, 2.4), vites: () => metal(0.08, [390, 640, 1080], 0.9),
    govde: () => metal(0.2, [270, 430, 650, 940], 1.3), sac: () => metal(0.3, [330, 610, 970, 1530], 2.6), bariyer: () => metal(0.5, [430, 1020, 1730, 2610], 1.2), esinti
  };
  // Şiddet hesapları: ölçü birim/sn, sonuç ses düzeyi
  K.sesInis = v => v > 45 ? 0.4 * clamp((v - 45) / 275, 0, 1) ** 0.7 : 0;
  K.sesDarbe = dv => dv > 25 ? clamp((dv - 25) / 425, 0, 1) ** 0.6 : 0;
  // Rakip 0,2 saniye içinde yanımdan hızla geçecekse esintinin düzeyi (dx, dy: bana göre yeri; dvx, dvy: bana göre hızı)
  K.sesGecis = (dx, dy, dvx, dvy) => {
    const v = Math.hypot(dvx, dvy), t = v > 140 ? -(dx * dvx + dy * dvy) / (v * v) : 0;
    return t > 0 && t < 0.2 ? 0.34 * clamp(v / 800, 0.2, 1) * clamp(1.15 - Math.abs(dx * dvy - dy * dvx) / v / 170, 0, 1) : 0;
  };
  // İşaret sesleri: [Hz, süre, düzey, gecikme, biçim, son Hz]
  const ISARET = {
    say: [[600, 0.14, 0.12]], basla: [[1200, 0.38, 0.11]], nokta: [[880, 0.1, 0.075], [1320, 0.16, 0.075, 0.08]],
    bitis: [[784, 0.16, 0.09], [988, 0.16, 0.09, 0.12], [1319, 0.42, 0.1, 0.24]], dusur: [[520, 0.12, 0.1, 0, 'triangle', 900], [1040, 0.22, 0.09, 0.11]],
    dustu: [[520, 0.45, 0.1, 0, 'triangle', 170]], sira: [[720, 0.09, 0.045, 0, 'sine', 960]]
  };
  // Tepe yumuşatma: 0,7'ye kadar olduğu gibi, üstü 0,97'yi geçmez. Anlık çalışır, sesi kısıp açmaz
  K.sesTepe = x => { const a = Math.abs(x); return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); };

  // Değer zaten aynı yere, aynı hızla gidiyorsa yeniden söylemek sesi değiştirmez. On binde üç fark (yarım sent) duyulmaz
  // Karşılaştırma hep son gönderilenle yapılır, küçük farklar birikemez
  function ayni(p, v, s) {
    if (p.sonSure === s && Math.abs(v - p.sonHedef) <= Math.abs(p.sonHedef) * 0.0003 + 0.0001) return true;
    p.sonHedef = v; p.sonSure = s; return false;
  }

  K.Ses = class {
    constructor(store) {
      this.store = store;
      this.on = store.get('ses') !== 'kapali';
      this.ctx = null; this.buffers = {}; this.uretilen = new Map(); this.loading = false;
      this.loops = []; this.tire = null; this.siren = null; this.yol = null; this.ruzgar = null; this.surtme = null;
      this.sources = 0; this.lastPhase = ''; this.lastRound = -1;
      this.lastCount = -1; this.lastFall = false; this.lastTurbo = false; this.lastSpeed = 0; this.lastVz = 0; this.lastZ = 0; this.lastV = null; this.idle = false; this.lastHit = 0; this.enCp = 0; this.darbeAn = 0;
      this.duzey = { genel: 1, motor: 1, efekt: 1 };
      this.vites = 1; this.yuk = 0; this.an = 0;
      this.unlocked = false;
      this.unlock = () => this.start();
      // iPhone sesi ancak dokunuş bitince açar, arama gelince de keser: her dokunuşta yeniden denenir
      for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(e, this.unlock, { passive: true });
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {});
        else if (this.unlocked && this.on) this.ctx.resume().catch(() => {});
      });
    }
    setEnabled(value) {
      this.on = !!value;
      this.store.set('ses', this.on ? 'acik' : 'kapali');
      if (!this.on) this.quiet();
      else this.start();
    }
    start() {
      this.unlocked = true;
      if (!this.on) return;
      if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.ctx.resume().catch(() => {});
        this.load();
      } catch (e) { this.ctx = null; }
    }
    load() {
      if (!this.ctx || this.loading) return;
      this.loading = true;
      // Motor sesleri menüdeyken azar azar hazırlanır, tur başında takılma olmaz
      for (let i = 0; i < 15; i++) setTimeout(() => { try { this.motor(Math.floor(i / 3), i % 3); } catch (e) { /* o ses olmadan sürer */ } }, 120 * (i + 1));
      const base = new URL('ses/', location.href);
      Promise.all(Object.entries(files).map(async ([key, name]) => {
        try {
          const res = await fetch(new URL(name, base));
          if (!res.ok) return;
          const data = await res.arrayBuffer();
          this.buffers[key] = await this.ctx.decodeAudioData(data);
        } catch (e) { /* Ses dosyası yoksa sessiz kal. */ }
      })).then(() => { this.loading = false; }).catch(() => { this.loading = false; });
    }
    // Koddan üretilen sesler bir kez hazırlanır
    doku(ad, uret) {
      if (!this.ctx.createBuffer) return this.buffers.motor;
      if (!this.uretilen.has(ad)) {
        const d = uret(), b = this.ctx.createBuffer(1, d.length, HIZ);
        b.getChannelData(0).set(d); this.uretilen.set(ad, b);
      }
      return this.uretilen.get(ad);
    }
    motor(veh, k) { return this.doku('motor' + veh + k, () => K.motorSesi(veh, k)); }
    // Motor ve efektler ayrı kollardan geçer, oyuncu her birini ayrı kısar
    cikis(tur) {
      if (!this.ana) {
        const c = this.ctx.createWaveShaper && this.ctx.createWaveShaper(); // üst üste binen sesler çatlamasın
        this.ana = this.ctx.createGain();
        if (c) { const on = this.ctx.createGain(); on.gain.value = 1 / 4; c.curve = Float32Array.from({ length: 4097 }, (_, i) => K.sesTepe(i / 512 - 4)); this.ana.connect(on); on.connect(c); c.connect(this.ctx.destination); } else this.ana.connect(this.ctx.destination);
        this.kol = { motor: this.ctx.createGain(), efekt: this.ctx.createGain() };
        this.kol.motor.connect(this.ana); this.kol.efekt.connect(this.ana);
        this.setDuzey(this.duzey);
      }
      return tur === 'motor' ? this.kol.motor : this.kol.efekt;
    }
    setDuzey(d) {
      this.duzey = d;
      if (!this.ana) return;
      this.ana.gain.value = d.genel * (this.kisik ? 0.35 : 1); this.kol.motor.gain.value = d.motor; this.kol.efekt.gain.value = d.efekt;
    }
    // Biri konuşurken oyun sesi kısılır, susunca yavaşça geri gelir
    kis(v) {
      if (this.kisik === v) return;
      this.kisik = v;
      if (this.ana) this.ana.gain.setTargetAtTime(this.duzey.genel * (v ? 0.35 : 1), this.ctx.currentTime, v ? 0.06 : 0.5);
    }
    gain(value, target, time) {
      if (!value) return;
      const t = this.ctx.currentTime, v = clamp(target, 0, 0.6), s = time || 0.09;
      if (ayni(value.gain, v, s)) return;
      value.gain.cancelScheduledValues(t);
      value.gain.setTargetAtTime(v, t, s);
    }
    ayar(param, v, time) { if (param && !ayni(param, v, time || 0.05)) param.setTargetAtTime(v, this.ctx.currentTime, time || 0.05); }
    // Süzgeç -> ses düzeyi -> yön -> çıkış
    kanal(tur, kol) {
      const gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null, filtre = this.ctx.createBiquadFilter ? this.ctx.createBiquadFilter() : null;
      gain.gain.value = 0;
      if (filtre) { filtre.type = tur || 'lowpass'; filtre.connect(gain); }
      if (pan) { gain.connect(pan); pan.connect(this.cikis(kol)); } else gain.connect(this.cikis(kol));
      return { gain, pan, filtre, giris: filtre || gain };
    }
    dongu(buffer, hedef) {
      const src = this.ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.connect(hedef); src.start(); this.sources++; return src;
    }
    durdur(src) { try { src.stop(); } catch (e) { /* zaten durmuş */ } this.sources--; }
    makeLoops() {
      if (!this.ctx || !this.on) return;
      try {
        if (!this.loops.length) {
          for (let i = 0; i <= KOMSU; i++) this.loops.push(Object.assign(this.kanal('', 'motor'), { veh: -1, src: [], rpm: 0, id: 0, bos: 0, gecti: 0 }));
          if (this.ctx.createBuffer) {
            const g = this.doku('gurultu', gurultu);
            this.yol = this.kanal(); this.dongu(g, this.yol.giris);
            this.ruzgar = this.kanal('bandpass'); this.dongu(g, this.ruzgar.giris);
            this.surtme = this.kanal('bandpass'); this.dongu(g, this.surtme.giris); this.ayar(this.surtme.filtre && this.surtme.filtre.frequency, 2300);
          }
        }
        if (!this.tire && this.buffers.lastik) { this.tire = this.kanal(); this.tire.src = this.dongu(this.buffers.lastik, this.tire.giris); this.ayar(this.tire.filtre && this.tire.filtre.frequency, 5200); }
      } catch (e) { /* ses kurulamadı, oyun sürer */ }
    }
    // Kendi arabanda üç devir katmanı, rakipte tek katman
    motorTak(l, veh, katmanlar) {
      if (l.veh === veh) return;
      for (const q of l.src) { this.durdur(q.src); q.src.disconnect(); q.g.disconnect(); }
      l.veh = veh;
      l.src = katmanlar.map(k => { const g = this.ctx.createGain(); g.gain.value = katmanlar.length > 1 ? 0 : 1; g.connect(l.giris); return { k, g, src: this.dongu(this.motor(veh, k), g) }; });
    }
    quiet() {
      for (const l of [...this.loops, this.tire, this.siren, this.yol, this.ruzgar, this.surtme]) if (l) this.gain(l.gain, 0, 0.03);
    }
    oneShot(buffer, volume, rate, kol, yon) {
      if (!this.ctx || !this.on || !buffer || this.sources >= EN_COK || document.hidden) return;
      try {
        const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), pan = yon && this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
        src.buffer = buffer; src.playbackRate.value = clamp(rate || 1, 0.5, 1.8); gain.gain.value = clamp(volume, 0, 0.5);
        src.connect(gain); if (pan) { pan.pan.value = yon; gain.connect(pan); } (pan || gain).connect(this.cikis(kol));
        src.onended = () => { this.sources = Math.max(0, this.sources - 1); for (const q of [src, gain, pan]) if (q) q.disconnect(); };
        src.start(); this.sources++;
      } catch (e) { }
    }
    vur(ad, volume, rate, yon) {
      if (this.ctx && this.ctx.createBuffer) this.oneShot(this.doku(ad, KISA[ad]), volume, rate, ad === 'vites' || ad === 'pat' ? 'motor' : '', yon);
    }
    isaret(ad) { for (const [hz, sn, duzey, gec, tur, son] of ISARET[ad]) this.tone(hz, sn, duzey, tur, son, gec); }
    tone(freq, length, volume, type, to, gec) {
      if (!this.ctx || !this.on || this.sources >= EN_COK || document.hidden) return;
      try {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + (gec || 0);
        o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
        g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(Math.min(volume, 0.12), t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + length);
        o.connect(g); g.connect(this.cikis()); o.onended = () => { this.sources = Math.max(0, this.sources - 1); o.disconnect(); g.disconnect(); };
        o.start(t); o.stop(t + length); this.sources++;
      } catch (e) { }
    }
    update(v, meId, gas, cameraAngle, el, izler) {
      if (!this.on || !this.ctx || document.hidden || !v || !Array.isArray(v.cars)) { if (!this.idle) this.quiet(); this.idle = true; return; }
      this.idle = false;
      this.makeLoops();
      const me = v.cars.find(c => c.id === meId), speedOf = c => Math.hypot(c.vx, c.vy);
      if (!me) { this.quiet(); return; }
      const simdi = this.ctx.currentTime, dt = clamp(simdi - this.an, 0, 0.1); this.an = simdi;
      const chase = v.mode === 'kovalama' && v.phase === 'oyun' && !v.solo, polis = chase && v.runnerId !== meId;
      const yon = c => { const r = K.angDiff(Math.atan2(c.y - me.y, c.x - me.x), Number.isFinite(cameraAngle) ? cameraAngle : me.a); return clamp(Math.sin(r), -1, 1) * 0.85; };
      // Polis hırsızı haritada görmez; motorunu uzaktan ve geldiği yönden duyar
      const menzil = c => polis && c.id === v.runnerId ? 1000 : 1250;
      const yuk = c => (c.yh || 0) + (c.z || 0); // alttaki ya da üstteki yoldan geçen yakın sayılmaz
      const rivals = v.cars.filter(c => c.id !== meId && !c.out && !c.fall && !(izler && v.mode === 'kovalama' && !v.solo && c.id === v.runnerId)) // izleyen hırsızı duymaz
        .map(c => ({ c, d: Math.hypot(dist(me, c), yuk(c) - yuk(me)), m: menzil(c) })).filter(q => q.d < q.m).sort((a, b) => a.d / a.m - b.d / b.m).slice(0, KOMSU);
      const speed = speedOf(me), yerde = !(me.z > 1 || me.vz > 1 || me.fall);
      // Başka arabaya geçince iki arabanın farkı olay sanılmaz
      if (meId !== this.dinle) { this.dinle = meId; this.lastSpeed = speed; this.lastVz = me.vz; this.lastZ = me.z; this.lastV = null; this.lastHit = me.hit || 0; this.lastFall = !!me.fall; this.lastDone = !!me.done; this.enCp = me.cp || 0; this.vites = me.vit || 1; }

      const benim = this.loops[0];
      if (benim) {
        if (me.out || me.fall || me.done) this.gain(benim.gain, 0);
        else {
          const veh = K.cleanVeh(me.veh), m = MOTOR[veh], oran = K.oran(me), g = me.vit || 1, kesik = me.kesik > 0;
          this.motorTak(benim, veh, [0, 1, 2]);
          const bas = Math.max(0, gas || 0), devir = Math.max(K.devir(oran, g), !yerde && bas ? 0.85 : speed < 60 && bas ? 0.45 : 0);
          benim.rpm += (m.alt + (m.ust - m.alt) * devir - benim.rpm) * (benim.rpm ? Math.min(1, dt * (kesik ? 20 : 11)) : 1);
          const once = this.yuk; this.yuk += ((kesik ? bas * 0.45 : bas) - this.yuk) * Math.min(1, dt * (kesik ? 26 : 12));
          const x = benim.rpm / m.ust, yuk = this.yuk;
          for (const q of benim.src) {
            const r = KATMAN[q.k], o = KATMAN[q.k - 1], s = KATMAN[q.k + 1];
            const pay = x < r ? (o ? clamp((x - o) / (r - o), 0, 1) : 1) : s ? clamp((s - x) / (s - r), 0, 1) : 1;
            this.gain(q.g, Math.sin(pay * Math.PI / 2) * 0.6, 0.03);
            this.ayar(q.src.playbackRate, clamp(x / r, 0.35, 2.4), 0.03);
          }
          if (benim.filtre) this.ayar(benim.filtre.frequency, 360 + 700 * x + yuk * (900 + 2100 * x));
          this.gain(benim.gain, 0.12 + 0.2 * yuk + 0.04 * x, 0.04);
          // Vites geçişi ve gaz kesilince egzozdan patlama
          if (v.phase === 'oyun') {
            if (g > this.vites && bas) this.vur('vites', 0.13, 1.1 - g * 0.04);
            if (m.pat && x > 0.55 && once > 0.55 && yuk <= 0.55 && !bas) for (let i = 0; i < 3; i++) setTimeout(() => this.vur('pat', 0.05 + Math.random() * 0.07, 0.8 + Math.random() * 0.5), 60 + i * 90 * (0.7 + Math.random()));
          }
          this.vites = g;
        }
      }
      for (let i = 1; i < this.loops.length; i++) {
        const l = this.loops[i]; let q = rivals.find(o => o.c.id === l.id);
        if (!q) { // boşalan ses önce susar, sonra sıradaki arabaya geçer: araba değişirken çıtlamaz
          if (l.id) { l.id = 0; l.bos = simdi + 0.12; this.gain(l.gain, 0, 0.02); }
          q = simdi >= l.bos && rivals.find(o => !this.loops.some(k => k.id === o.c.id));
          if (!q) continue;
          l.id = q.c.id;
        }
        const c = q.c, s = speedOf(c), oran = K.oran(c), m = MOTOR[K.cleanVeh(c.veh)], yakin = 1 - q.d / q.m;
        this.motorTak(l, K.cleanVeh(c.veh), [1]);
        const uzaklasma = ((c.vx - me.vx) * (c.x - me.x) + (c.vy - me.vy) * (c.y - me.y)) / (q.d || 1); // geçerken ses kalınlaşır
        this.ayar(l.src[0].src.playbackRate, clamp((m.alt + (m.ust - m.alt) * K.devir(oran, c.vit)) / m.ust / KATMAN[1] * (1 - uzaklasma / 3430), 0.4, 2.2), 0.06);
        if (l.filtre) this.ayar(l.filtre.frequency, 350 + 5200 * yakin * yakin);
        this.gain(l.gain, 0.2 * yakin ** 1.6, 0.12);
        if (l.pan) this.ayar(l.pan.pan, yon(c), 0.1);
        const es = simdi > l.gecti && v.phase === 'oyun' && Math.abs(yuk(c) - yuk(me)) < 60 ? K.sesGecis(c.x - me.x, c.y - me.y, c.vx - me.vx, c.vy - me.vy) : 0;
        if (es) { l.gecti = simdi + 1; this.vur('esinti', es, 0.8 + Math.hypot(c.vx - me.vx, c.vy - me.vy) / 2500, yon({ x: c.x + (c.vx - me.vx) * 0.2, y: c.y + (c.vy - me.vy) * 0.2 })); }
      }

      // Lastik, yol, rüzgâr
      const yumusak = yerde && v.map && K.yumusak(v.map, me.x, me.y), side = Math.abs(me.vy * Math.cos(me.a) - me.vx * Math.sin(me.a));
      const kayma = yerde ? clamp((side - 34) / 110, 0, 1) : 0, slide = yumusak ? 0 : kayma;
      const hardBrake = !yerde || yumusak ? 0 : el && speed > 60 ? 0.6 : gas < -0.55 && speed > 140 ? 0.12 : 0; // ABS'te lastik bağırmaz
      if (this.tire) {
        const active = Math.max(slide, hardBrake);
        this.gain(this.tire.gain, active * 0.17, 0.06);
        this.ayar(this.tire.src.playbackRate, 0.78 + active * 0.3 + clamp(speed / K.CFG.V_RACE, 0, 1) * 0.14, 0.1);
      }
      if (this.yol) {
        const h = clamp(speed / K.CFG.V_RACE, 0, 1.4);
        // Çimde ve kumda lastik bağırmaz, toprak hışırdar. Havada yol susar, rüzgâr kalır
        const kaz = yumusak ? Math.max(kayma, el && speed > 60 ? 0.6 : 0) : 0, yok = me.fall || me.out;
        this.gain(this.yol.gain, yok || !yerde ? 0 : yumusak ? 0.04 + 0.16 * h + 0.14 * kaz : 0.13 * h * h, yerde ? 0.1 : 0.04);
        if (this.yol.filtre) this.ayar(this.yol.filtre.frequency, yumusak ? 700 + 900 * h + 900 * kaz : 220 + 1500 * h * h, 0.1);
        this.gain(this.ruzgar.gain, yok ? 0 : (yerde ? 0.07 : 0.11) * h * h, 0.15);
        this.ayar(this.ruzgar.filtre && this.ruzgar.filtre.frequency, 450 + 750 * h, 0.15);
      }
      // Darbe: hızın bir anda ne kadar değiştiğine göre
      const darbe = this.lastV ? Math.hypot(me.vx - this.lastV[0], me.vy - this.lastV[1]) : 0; this.lastV = [me.vx, me.vy];
      const son = this.lastHit, S = K.sesDarbe(darbe);
      // Arabaya çarpınca hit uzun başlar, bariyerde ve duvarda RUB_TIME kadar
      const arabaya = me.hit > K.CFG.RUB_TIME && me.hit > son + 0.1, vurdu = S && darbe < 900 && simdi > this.darbeAn && (arabaya || me.hit > 0 && (son <= 0.04 || darbe > 90));
      if (vurdu) {
        const ray = !arabaya && v.map && v.map.kind === 'pist';
        this.darbeAn = simdi + 0.12;
        this.vur(ray ? 'bariyer' : 'sac', (ray ? 0.22 : arabaya ? 0.32 : 0.23) * S, 1.2 - 0.35 * S + Math.random() * 0.1);
        if (!ray) this.oneShot(this.buffers.carpma, 0.36 * S, (arabaya ? 1.05 : 0.9) - 0.2 * S + Math.random() * 0.1);
        if (S > 0.3) this.vur('gum', 0.42 * (S - 0.3), ray ? 1.1 : 0.9);
      }
      if (this.surtme) this.gain(this.surtme.gain, me.hit > 0 && me.hit <= K.CFG.RUB_TIME && speed > 60 && yerde ? clamp(speed / K.CFG.V_RACE, 0.2, 1) * 0.12 : 0, 0.03);
      this.lastHit = me.hit || 0;
      const inis = this.lastZ > 0 && me.z <= 0 && !me.fall ? K.sesInis(-this.lastVz) : 0;
      if (inis) { this.vur('gum', inis); this.vur('govde', inis, 1.2 - inis * 0.6); }

      const phase = v.phase || '', round = v.round || 0;
      if (phase === 'geri' && (this.lastPhase !== phase || round !== this.lastRound || Math.ceil(v.left) !== this.lastCount)) {
        const n = Math.ceil(v.left); if (n > 0 && n <= 3) this.isaret('say');
        this.lastCount = n;
      }
      if (phase === 'oyun' && this.lastPhase === 'geri') this.isaret('basla');
      // Yalnız ekranda kapısı görünen ara noktalar; düşüp dönen aynı kapıyı yeniden duymaz
      if (round !== this.lastRound || phase !== 'oyun') this.enCp = me.cp || 0;
      else if (me.cp > this.enCp) { this.enCp = me.cp; const q = v.map && v.map.routes && v.map.routes[me.team]; if (!me.done && q && q[me.cp] && q[me.cp].kayit) this.isaret('nokta'); }
      if (me.done && !this.lastDone) this.isaret('bitis');
      this.lastDone = !!me.done;
      if (me.fall && !this.lastFall) this.isaret('dustu');
      this.lastFall = !!me.fall;
      // Turbo bandı ve rampa: hız ya da yükseliş bir anda artar
      const boost = phase === 'oyun' && (speed - this.lastSpeed > 45 || me.vz > 60 && !(this.lastVz > 0));
      if (boost && !this.lastTurbo) this.tone(240, 0.32, 0.05, 'triangle', 720);
      this.lastTurbo = boost; this.lastSpeed = speed; this.lastVz = me.vz; this.lastZ = me.z;
      if ((phase === 'sonuc' || phase === 'podyum') && this.lastPhase !== phase) this.tone(980, 0.3, 0.055);
      // Siren en yakın polisten gelir: hırsız yaklaştığını ve yönünü duyar, polis kendininkini kısık duyar
      if (chase) {
        if (!this.siren && this.sources < EN_COK - 4) this.makeSiren();
        const cops = v.cars.filter(c => c.id !== meId && c.id !== v.runnerId).map(c => ({ c, d: dist(me, c) })).sort((a, b) => a.d - b.d), q = cops[0], close = q ? clamp(1 - q.d / 1800, 0, 1) : 0;
        this.sirenTone(polis ? 0.022 + 0.02 * close : 0.13 * close ** 1.5, close, polis || !q ? 0 : yon(q.c));
      } else if (this.siren) this.gain(this.siren.gain, 0, 0.16);
      if (phase !== 'oyun' && phase !== 'geri') this.quiet();
      this.lastPhase = phase; this.lastRound = round;
    }
    makeSiren() {
      if (!this.ctx || this.siren) return;
      try {
        const k = this.kanal(), o = this.ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.value = 610; o.connect(k.giris); o.start();
        this.ayar(k.filtre && k.filtre.frequency, 1500);
        this.sources++; this.siren = Object.assign(k, { o });
      } catch (e) { }
    }
    // Uzakta ağır ağır inip çıkar, dibine gelince hızlanır
    sirenTone(level, close, pan) {
      if (!this.siren) return;
      const t = this.ctx.currentTime, sure = close > 0.72 ? 0.36 : 3.2, f = (t % sure) / sure, tepe = f < 0.55 ? f / 0.55 : (1 - f) / 0.45;
      this.ayar(this.siren.o.frequency, 620 + 640 * tepe, 0.03);
      if (this.siren.filtre) this.ayar(this.siren.filtre.frequency, 900 + 1900 * close);
      if (this.siren.pan) this.ayar(this.siren.pan.pan, pan || 0, 0.1);
      this.gain(this.siren.gain, level, 0.15);
    }
  };
})(window.K = window.K || {});
