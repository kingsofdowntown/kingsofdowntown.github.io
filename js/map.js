// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Haritalar. Aynı mod + tohum (seed) her telefonda aynı haritayı üretir,
// bu yüzden ağdan harita değil sadece tek bir sayı gönderilir.
(function (K) {
  'use strict';
  const C = K.CFG;

  const clamp01 = K.clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Şehir (Hırsız Polis) ----------
  function makeCity(seed) {
    const r = rng(seed), duzen = ['Çarşı', 'Meydan', 'Sahil'][(seed >>> 3) % 3];
    const pitch = C.BLOCK + C.ROAD;
    const size = C.BLOCKS * pitch + C.ROAD;
    const map = {
      kind: 'sehir', mode: 'kovalama', seed, size, pitch, bounds: { x: 0, y: 0, w: size, h: size },
      blocks: [], rects: [], circles: [], crossings: [], ad: duzen, sahil: duzen === 'Sahil'
    };
    const agac = (x, y) => map.circles.push({ tip: 'agac', x, y, r: 16, amp: 0 });

    let merkez = 0;
    const building = (x, y, w, h) => {
      map.rects.push({ x, y, w, h, tall: K.clamp01(0.08 + r() * 0.5 + (r() < 0.3 ? merkez * 0.55 : 0)), color: Math.floor(r() * 6), deco: Math.floor(r() * 4) });
    };

    for (let j = 0; j < C.BLOCKS; j++) for (let i = 0; i < C.BLOCKS; i++) {
      const x = C.ROAD + i * pitch, y = C.ROAD + j * pitch;
      if (duzen === 'Meydan' && (i === 2 || i === 3) && (j === 2 || j === 3)) {
        // Ortadaki dört ada bina yerine tek büyük meydan
        const a = i === 2 ? -1 : 1, b = j === 2 ? -1 : 1;
        for (const [u, v] of [[720, 720], [720, 520], [520, 720], [720, 320], [320, 720]]) agac(size / 2 + a * u, size / 2 + b * v);
        map.blocks.push({ x, y, type: 'meydan' });
        continue;
      }
      if (map.sahil && !i) {
        // Deniz kıyısı boyunca kumsal
        for (const v of [90, 240, 390, 540, 690]) agac(x + 560 + (v % 300 === 240 ? 80 : 0), y + v);
        map.blocks.push({ x, y, type: 'kum' });
        continue;
      }
      // Merkeze yakın adalarda binalar yüksek
      merkez = 1 - Math.hypot(x + C.BLOCK / 2 - size / 2, y + C.BLOCK / 2 - size / 2) / size * 1.3;
      const ix = x + C.WALK, iy = y + C.WALK, s = C.BLOCK - 2 * C.WALK, p = r();
      let type = 'bina';
      if (p < 0.74) {
        // Ada, aralarından araba geçen parsellere bölünür
        const [n, k] = p < 0.12 ? [2, 1] : p < 0.24 ? [1, 2] : p < 0.52 ? [2, 2] : p < 0.63 ? [3, 2] : [2, 3];
        const w = (s - C.ALLEY * (n - 1)) / n, h = (s - C.ALLEY * (k - 1)) / k;
        for (let u = 0; u < n; u++) for (let v = 0; v < k; v++) building(ix + u * (w + C.ALLEY), iy + v * (h + C.ALLEY), w, h);
      } else if (p < 0.89) {
        type = 'park';
        const own = [];
        for (let k = 0; k < 90 && own.length < 14; k++) {
          const t = { tip: 'agac', x: ix + 24 + r() * (s - 48), y: iy + 24 + r() * (s - 48), r: 12 + r() * 6, amp: 0 };
          // Ağaçların arasından araba geçebilsin
          if (own.every(o => Math.hypot(o.x - t.x, o.y - t.y) > 110)) own.push(t);
        }
        map.circles.push(...own);
      } else {
        type = 'otopark';
        building(ix + s / 2 - 90, iy + s / 2 - 60, 180, 120);
      }
      map.blocks.push({ x, y, type });
    }

    for (let j = 0; j <= C.BLOCKS; j++) for (let i = 0; i <= C.BLOCKS; i++) {
      map.crossings.push({ x: i * pitch + C.ROAD / 2, y: j * pitch + C.ROAD / 2 });
    }
    parkEt(map, rng(seed ^ 0x2f6e2b1));
    return map;
  }

  // Park etmiş arabalar, duraklar ve yol onarımı. Kavşağın ağzı hep boştur
  function parkEt(map, r) {
    const P = map.pitch, Y = C.ROAD, N = C.BLOCKS, tip = () => { const t = r(); return t < 0.36 ? 0 : t < 0.62 ? 1 : t < 0.86 ? 2 : 3; };
    map.arac = []; map.durak = []; map.onarim = []; map.kova = Array.from({ length: (N + 1) * (N + 1) }, () => []);
    const koy = (x, y, a, z) => map.arac.push({ x, y, a, tip: tip(), renk: Math.floor(r() * 12), z });
    const bos = [];
    for (let dik = 0; dik < 2; dik++) for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const s of [-1, 1]) {
      if (i === 0 && s < 0 || i === N && s > 0) continue; // sınır duvarının dibi boş kalır
      const orta = i * P + Y / 2, bas = Y + j * P;
      // u: yolun ortasından uzaklık, v: sokak boyunca. Araba kendi şeridinin yönüne bakar
      const yer = (u, v) => dik ? { x: orta + s * u, y: bas + v, a: -s * Math.PI / 2 } : { x: bas + v, y: orta + s * u, a: s > 0 ? 0 : Math.PI };
      if (map.ad === 'Meydan' && i === N / 2 && (j === N / 2 - 1 || j === N / 2)) continue; // meydanın içinden geçen yol
      const p = r();
      if (p < 0.1) { map.durak.push(yer(Y / 2 + 18, C.BLOCK / 2 - 80)); continue; }
      if (p < 0.26) { bos.push(yer(Y / 4 + 6, C.BLOCK / 2 + (r() - 0.5) * 240)); continue; }
      const dolu = 0.2 + r() * 0.5;
      for (let v = 124; v < C.BLOCK - 118; v += 59) if (r() < dolu) { const q = yer(82 + (r() - 0.5) * 3, v + (r() - 0.5) * 6); koy(q.x, q.y, q.a + (r() - 0.5) * 0.05, 0); }
    }
    for (let k = 0; k < 7 && bos.length; k++) map.onarim.push(bos.splice(Math.floor(r() * bos.length), 1)[0]);
    // Otopark: ortası giriş için açık
    for (const b of map.blocks) if (b.type === 'otopark') for (const v of [-300, -190, 190, 300]) for (let k = 0; k < 22; k++) {
      if (k > 7 && k < 14 || r() > 0.42) continue;
      koy(b.x + C.BLOCK / 2 - 294 + k * 28, b.y + C.BLOCK / 2 + v, (r() < 0.5 ? 1 : -1) * Math.PI / 2, 2);
    }
    map.arac.forEach((q, i) => { const k = Math.floor(q.y / P) * (N + 1) + Math.floor(q.x / P); map.kova[k].push(i); });
  }

  // (x, y) çevresindeki park etmiş arabalar: yalnız yakındaki kareler gezilir
  K.parkYakin = function (map, x, y, uzak, is) {
    if (!map.arac) return;
    const P = map.pitch, N = C.BLOCKS, bul = v => Math.max(0, Math.min(N, Math.floor(v / P)));
    const x1 = bul(x + uzak), y1 = bul(y + uzak);
    for (let j = bul(y - uzak); j <= y1; j++) for (let i = bul(x - uzak); i <= x1; i++) for (const n of map.kova[j * (N + 1) + i]) {
      const q = map.arac[n], u = q.x - x, w = q.y - y; if (u < uzak && u > -uzak && w < uzak && w > -uzak) is(q);
    }
  };

  // Yumuşak zemin: park çimi ve kumsal
  K.yumusak = function (map, x, y) {
    if (map.kind !== 'sehir') return false;
    const u = x - C.ROAD, v = y - C.ROAD, i = Math.floor(u / map.pitch), j = Math.floor(v / map.pitch), k = C.WALK * 0.7;
    if (i < 0 || j < 0 || i >= C.BLOCKS || j >= C.BLOCKS) return false;
    const bx = u - i * map.pitch, by = v - j * map.pitch, t = map.blocks[j * C.BLOCKS + i].type;
    return (t === 'park' || t === 'kum') && bx > k && by > k && bx < C.BLOCK - k && by < C.BLOCK - k;
  };

  // ---------- Pist (Parkur ve Yüz Yüze) ----------
  // Ölçü: 10 birim 1 metre. Pist, havada kıvrılan bir şerittir; yükselir, alçalır, virajda içe yatar.
  // Parkurun altı karakteri: her biri kendi parçalarını karıştırıp uç uca ekler, hep kendi finaliyle (son) biter
  const PISTLER = [
    { ad: 'Klasik', torba: ['slalom', 'atla', 'tunel', 'kivrim', 'toplar', 'tepe', 'dar'], son: 'ikili' },
    { ad: 'Büyük Atlayış', torba: ['buyuk', 'tunel', 'ucurum', 'spiral', 'buyuk', 'atla'], son: 'dev' },
    { ad: 'Kıvrım', torba: ['kivrim', 'spiral', 'zikzak', 'duvar', 'dar'], son: 'savur' },
    { ad: 'Çatal', torba: ['catal', 'atla', 'tunel', 'catal', 'kivrim', 'toplar', 'tepe'], son: 'yolayrimi' },
    { ad: 'Boru Hattı', torba: ['boru', 'atla', 'duvar', 'boru', 'zikzak', 'bantlar'], son: 'namlu' },
    { ad: 'Kule', torba: ['kule', 'atla', 'duvar', 'toplar'], son: 'dalis' }
  ];

  // Kendine değen düzen atılır, aynı tohumun bir sonraki denemesi kurulur: her telefonda aynı sonuç
  function makeTrack(mode, seed) {
    let map;
    for (let i = 0; i < 60; i++) { map = kurPist(mode, seed, i); map.deneme = i; if (!cakisma(map)) break; }
    return bitir(map);
  }

  // Farklı bölümlerin üst üste geldiği yerde en az 13 m boşluk olmalı. Yüz Yüze'de hiç kesişme olmaz
  function cakisma(map) {
    const l = map.caps.concat(map.bosluk), boy = l.map(p => Math.sqrt((p.x2 - p.x1) ** 2 + (p.y2 - p.y1) ** 2)), X = l.map(p => (p.x1 + p.x2) / 2), Y = l.map(p => (p.y1 + p.y2) / 2);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const p = l[i], q = l[j], pay = (p.w + q.w) / 2 + 50, lp = boy[i], en = pay + (lp + boy[j]) / 2, ax = X[i] - X[j], ay = Y[i] - Y[j];
      if (ax * ax + ay * ay > en * en || Math.abs(p.s - q.s) - (lp + boy[j]) / 2 < 750) continue; // s: yol boyunca konum
      const n = Math.ceil(lp / 60) || 1, dx = q.x2 - q.x1, dy = q.y2 - q.y1, l2 = dx * dx + dy * dy;
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = p.x1 + (p.x2 - p.x1) * t, y = p.y1 + (p.y2 - p.y1) * t, u = l2 ? clamp01(((x - q.x1) * dx + (y - q.y1) * dy) / l2) : 0;
        if ((q.x1 + dx * u - x) ** 2 + (q.y1 + dy * u - y) ** 2 > pay * pay) continue;
        if (map.mode === 'yuzyuze' || i >= map.caps.length || j >= map.caps.length || Math.abs(p.h1 + (p.h2 - p.h1) * t - q.h1 - (q.h2 - q.h1) * u) < (p.c1 || p.c2 || q.c1 || q.c2 ? 230 : 130)) return true;
      }
    }
    return false;
  }

  // Merkezi hiçbir parçanın üstünde olmayan araba denize düşer; kenarlardaki bariyer buna izin vermez.
  function kurPist(mode, seed, deneme) {
    const r = rng(seed + deneme * 7919), f2f = mode === 'yuzyuze', tip = PISTLER[(seed >>> 3) % PISTLER.length], GEN = f2f ? 250 : 200;
    const map = { kind: 'pist', mode, seed, caps: [], bosluk: [], ramps: [], pads: [], circles: [], rects: [], cps: [], routes: [], line: [], forks: [], kemer: [], kuleler: [], ad: f2f ? '' : tip.ad, renk: (seed >>> 5) % 4 };
    const ayna = r() < 0.5 ? -1 : 1, g = { x: 0, y: 0, a: 0, h: 60 + r() * 60, w: GEN, k: 0, s: 0 };
    const yumusat = t => t * t * (3 - 2 * t);
    map.line.push({ x: 0, y: 0 });
    // Görünmeyen rota noktası. bas/son: düşenin gidişte ya da dönüşte buraya dönmesi
    const nokta = (kayit, genis) => { map.cps.push({ x: g.x, y: g.y, ileri: g.a, geri: g.a + Math.PI, bas: !!kayit, son: !!kayit, genis: genis || 0 }); g.k = map.cps.length - 1; };
    // Şeridi uzatır. don: dönüş (radyan), dh: yükselme, w: bitişteki genişlik, yat: viraj eğimi, bos: atlanan boşluk
    // cukur: yarım boru, kenarlar yukarı kıvrılır (cb, cs önceki ya da sonraki parçadan sürer); halka: üstüne ışıklı halka
    // e0, e1: baştaki ve sondaki yokuş; yb, ys: yatıklık önceki parçadan sürüyor ya da sonrakine sürecek
    function uzat(L, don, o) {
      o = o || {}; don = don || 0;
      const w0 = g.w, w1 = o.w || g.w, h0 = g.h, dh = o.dh || 0, a0 = g.a, bas = { x: g.x, y: g.y, a: g.a }, e0 = (o.e0 || 0) * L, e1 = (o.e1 || 0) * L;
      const n = o.bos ? 1 : Math.max(1, Math.ceil(Math.max(Math.abs(don) / 0.2, dh || w1 !== w0 || o.cukur ? L / 110 : L / 420)));
      const d = don / n, l = L / n, R = d ? l / Math.abs(d) : 0, yan = Math.sign(d), kiris = d ? 2 * R * Math.sin(Math.abs(d) / 2) : l;
      const yuk = t => h0 + dh * yumusat(t) + e0 * t * (1 - t) * (1 - t) - e1 * t * t * (1 - t);
      const yokus = t => (dh * 6 * t * (1 - t) + e0 * (1 - t) * (1 - 3 * t) - e1 * t * (2 - 3 * t)) / L;
      const yat = t => (o.yat || 0) * Math.min(o.yb ? 1 : yumusat(clamp01(t * 2.5)), o.ys ? 1 : yumusat(clamp01((1 - t) * 2.5))) * -yan;
      const yatis = t => t <= 0 || t >= 1 ? 0 : (yat(t + 1e-4) - yat(t - 1e-4)) / 2e-4 / L;
      const cuk = t => (o.cukur || 0) * Math.min(o.cb ? 1 : yumusat(clamp01(t * L / 420)), o.cs ? 1 : yumusat(clamp01((1 - t) * L / 420)));
      const cukis = t => t <= 0 || t >= 1 ? 0 : (cuk(t + 1e-4) - cuk(t - 1e-4)) / 2e-4 / L;
      let w = w0;
      for (let i = 1; i <= n; i++) {
        const a1 = a0 + d * (i - 1), a = a1 + d / 2, x = g.x + Math.cos(a) * kiris, y = g.y + Math.sin(a) * kiris, s = (i - 1) / n, t = i / n, nw = w0 + (w1 - w0) * yumusat(t);
        const q = { x1: g.x, y1: g.y, x2: x, y2: y, w: (w + nw) / 2, w1: w, w2: nw, h1: yuk(s), h2: yuk(t), m1: yokus(s), m2: yokus(t), b1: yat(s), b2: yat(t), n1: yatis(s), n2: yatis(t), k: g.k, s: g.s + L * (i - 0.5) / n };
        if (d) Object.assign(q, { mx: g.x - Math.sin(a1) * R * yan, my: g.y + Math.cos(a1) * R * yan, R, d }); // gerçek yay: yükseklik kirişe göre dalgalanmaz
        if (o.cukur) Object.assign(q, { c1: cuk(s), c2: cuk(t), v1: cukis(s), v2: cukis(t) });
        (o.bos ? map.bosluk : map.caps).push(q);
        g.x = x; g.y = y; w = nw;
        if (o.halka && i % 2 === 0 && cuk(t) > o.cukur * 0.98) map.kemer.push({ x, y, a: a0 + d * i, k: g.k, boru: true });
        map.line.push(q.b2 ? { x, y, b: Math.abs(q.b2) } : { x, y }); // b: yatıklık, bot hızını buna göre seçer
        if (f2f) map.line[map.line.length - 1].pay = w / 2 - 28; // botun çizgiden açılabileceği en çok yan
      }
      g.a = a0 + don; g.w = w1; g.h = h0 + dh; g.s += L;
      // Bu parçanın başından s ileride, o yanda bir yer (düz parçalar için)
      return (s, yan) => ({ x: bas.x + Math.cos(bas.a) * s - Math.sin(bas.a) * yan, y: bas.y + Math.sin(bas.a) * s + Math.cos(bas.a) * yan, a: bas.a, k: g.k });
    }
    const duz = (L, o) => uzat(L, 0, o);
    const viraj = (derece, R, o) => uzat(Math.abs(derece) * Math.PI / 180 * R, derece * Math.PI / 180, Object.assign({ yat: 0.24 }, o));
    const turbo = q => map.pads.push(q);
    // Yükseklik sınırda kalsın
    const inis = (az, cok) => { const d = (az + r() * (cok - az)) * (r() < 0.5 ? -1 : 1); return g.h + d < 40 || g.h + d > 460 ? -d : d; };
    const yon = () => r() < 0.5 ? -1 : 1;
    // Rampa her arabaya boşluğu geçirecek hızı verir; konma yeri geniştir. dus: inişin ne kadar aşağıda olduğu, bit: inişten sonraki genişlik
    function atla(v, vz, konma, en, dus, bit) {
      const d = Math.min(g.h - 30, dus || 10 + r() * 30), T = (vz + Math.sqrt(vz * vz + 2 * C.GRAVITY * d)) / C.GRAVITY, L = v * T * 0.84, vv = (v + 545) / 2;
      map.ramps.push({ x: g.x - Math.cos(g.a) * 34, y: g.y - Math.sin(g.a) * 34, a: g.a, hl: 34, hw: g.w / 2 + 30, en: g.w, v, jump: vz, k: g.k });
      // Uzun uçuşta havada asılı halkalar: arabanın çizeceği yayın üstünde
      if (L > 950) for (const s of [0.2, 0.5, 0.8]) { const u = L * s, t = (u + 34) / vv; map.kemer.push({ x: g.x + Math.cos(g.a) * u, y: g.y + Math.sin(g.a) * u, a: g.a, k: g.k, yuk: g.h + vz * t - C.GRAVITY * t * t / 2 + 14 }); }
      uzat(L, 0, { bos: true, dh: -d });
      g.w = en; nokta(false, en / 2 + 130);
      const at = duz(konma * 0.45); duz(konma * 0.55, { w: bit || GEN });
      return at; // indiği yer geniş kalır, sonra daralır
    }
    // Kendi üstünden geçen çeyrek turlar; yokuş aralarda kesilmez
    function helezon(s, d, n) {
      const e = d / n / (Math.PI / 2 * 620);
      if (n > 3) map.kuleler.push({ x: g.x - Math.sin(g.a) * 620 * s, y: g.y + Math.cos(g.a) * 620 * s, h: Math.max(g.h, g.h + d) + 150 });
      for (let i = 0; i < n; i++) { nokta(); viraj(90 * s, 620, { dh: d / n, yat: 0.28, e0: i ? e : 0, e1: i < n - 1 ? e : 0, yb: i > 0, ys: i < n - 1 }); }
      nokta();
    }
    // İnişten sonra yatık son viraj: sıra burada bir kez daha değişir
    const sonviraj = () => { nokta(); viraj(80 * yon(), 740, { yat: 0.42 }); };
    const PARCA = {
      slalom() { const L = 1300, at = duz(L, { w: 230 }); for (let i = 0; i < 4; i++) map.circles.push({ tip: 'direk', ...at(230 + i * 280, i % 2 ? 52 : -52), r: 20, amp: 0 }); duz(160, { w: GEN }); },
      toplar() { duz(150, { w: 250 }); const at = duz(1000); for (const [i, s] of [250, 720].entries()) { const q = at(s, 0); map.circles.push({ tip: 'top', ...q, r: 30, amp: 72, ax: -Math.sin(q.a), ay: Math.cos(q.a), hiz: 1 + r() * 0.4, faz: i * 2.1 + r() }); } duz(150, { w: GEN }); },
      tunel() { const at = duz(1500, { dh: inis(20, 70) }); turbo(at(260, 0)); turbo(at(900, 0)); for (let s = 130; s < 1480; s += 150) map.kemer.push(at(s, 0)); },
      dar() { duz(260, { w: 120 }); duz(650); duz(260, { w: GEN }); },
      tepe() { const d = 85 + r() * 50, s = g.h + d > 480 ? -1 : 1; duz(1200, { dh: d * s }); nokta(); duz(200); nokta(); duz(1200, { dh: -d * s }); },
      kivrim() { const s = yon(), yat = 0.36; viraj(52 * s, 760, { yat, dh: inis(8, 30) }); nokta(); viraj(-104 * s, 760, { yat }); nokta(); viraj(52 * s, 760, { yat, dh: inis(8, 30) }); },
      zikzak() { const s = yon(); viraj(38 * s, 560, { yat: 0.1 }); viraj(-76 * s, 560, { yat: 0.1 }); nokta(); viraj(76 * s, 560, { yat: 0.1 }); viraj(-38 * s, 560, { yat: 0.1 }); },
      // Kendi üstünden geçen tam tur: yükselir ya da alçalır
      spiral() { const s = yon(), d = g.h > 230 ? -200 : 200; duz(200); helezon(s, d, 4); duz(300); },
      // Yarım boru: düz girilir, içinde kıvrılır; hızlı giren araba duvara tırmanır
      boru() {
        const s = yon(), c = { cukur: 0.004, halka: true, yat: 0, cb: true, cs: true }, at = duz(900, { cukur: 0.004, halka: true, cs: true, w: 250, dh: inis(10, 50) }); turbo(at(300, 0));
        nokta(); viraj(30 * s, 950, c); nokta(); viraj(-60 * s, 950, c); nokta(); viraj(30 * s, 950, c); nokta();
        duz(800, { cukur: 0.004, halka: true, cb: true, w: GEN });
      },
      // Duvar viraj: çok yatık olduğu için hız kesmeden dönülür
      duvar() { const s = yon(), o = { yat: 0.54 }; viraj(58 * s, 820, o); nokta(); viraj(-116 * s, 820, o); nokta(); viraj(58 * s, 820, o); },
      // Kule: dönerek göğe çıkar, tepedeki uçurumdan aşağıdaki yola atlar
      kule() { duz(200); helezon(yon(), g.h < 150 ? 300 : 200, 4); nokta(); PARCA.ucurum(); },
      atla() { duz(700); atla(C.V_RAMP, C.JUMP, 800, 540); },
      buyuk() { const at = duz(1000, { dh: Math.max(0, 150 - g.h), w: 180 }); turbo(at(480, 0)); turbo(atla(C.V_BIG, C.JUMP_BIG, 1050, 860)(640, 90 * yon())); },
      ucurum() { const d = Math.max(0, 210 - g.h), at = duz(Math.max(650, Math.sqrt(4500 * d)), { dh: d }); turbo(at(330, 0)); turbo(atla(C.V_RAMP, C.JUMP, 1050, 760, Math.min(210, g.h - 70))(640, 90 * yon())); },
      // Hızlandırıcılar bir sağda bir solda: hepsini toplayan öne geçer
      bantlar() { const s = yon(), at = duz(1500, { w: 250 }); [260, 700, 1140].forEach((u, i) => turbo(at(u, i % 2 ? 78 * s : -78 * s))); duz(150, { w: GEN }); },
      // Finaller: art arda iki rampa, dev uçuş, yatık S ve rampa, son yol ayrımı, borudan fırlama, kuleden dalış
      ikili() { const at = duz(700); turbo(at(330, 0)); atla(C.V_RAMP, C.JUMP, 1600, 640, 0, 240); atla(520, 150, 1100, 860); sonviraj(); },
      dev() { const at = duz(1250, { dh: Math.max(0, 260 - g.h), w: 180 }); turbo(at(500, 0)); turbo(at(850, 0)); atla(570, 225, 1250, 1000, 90); },
      savur() { const s = yon(); viraj(80 * s, 880, { yat: 0.55, dh: inis(10, 40) }); nokta(); viraj(-80 * s, 880, { yat: 0.55, dh: inis(10, 40) }); nokta(); turbo(duz(600)(250, 0)); atla(520, 150, 1050, 800); },
      yolayrimi() { PARCA.catal(); nokta(); turbo(duz(600)(250, 0)); atla(500, 140, 1050, 800); },
      namlu() { const at = duz(1350, { cukur: 0.004, halka: true, dh: Math.max(0, 130 - g.h) }); turbo(at(420, 0)); turbo(at(850, 0)); atla(550, 175, 1150, 860); },
      dalis() {
        duz(200); helezon(yon(), g.h < 190 ? 300 : g.h < 290 ? 200 : 120, 4); nokta(true);
        const at = duz(1700, { dh: 130 - g.h }); turbo(at(1350, 0)); nokta(); turbo(duz(350)(120, 0)); atla(570, 205, 1200, 960, 70); sonviraj();
      },
      // Bir kol dar, kısa ve direkli; öteki geniş ve güvenli. Ortası boşluk
      catal() {
        const L = 1800, s = yon(), b = { x: g.x, y: g.y, a: g.a }, h = g.h, cik = r() < 0.5 ? 26 : -26;
        const at = (u, o) => ({ x: b.x + Math.cos(b.a) * u - Math.sin(b.a) * o, y: b.y + Math.sin(b.a) * u + Math.cos(b.a) * o });
        const kol = (o, w, dh) => {
          const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16, e = yumusat(clamp01(Math.min(t, 1 - t) * 2.6)), y = yumusat(clamp01((Math.min(t, 1 - t) - 0.2) / 0.3)); pts.push(Object.assign(at(L * t, o * e), { w: GEN + (w - GEN) * e, h: h + dh * y })); }
          const e = i => i && i < 16 ? (pts[i + 1].h - pts[i - 1].h) / Math.hypot(pts[i + 1].x - pts[i - 1].x, pts[i + 1].y - pts[i - 1].y) : 0;
          for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; map.caps.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, w: (p.w + q.w) / 2, w1: p.w, w2: q.w, h1: p.h, h2: q.h, m1: e(i - 1), m2: e(i), b1: 0, b2: 0, n1: 0, n2: 0, k: g.k, kol: w, s: g.s + L * (i - 0.5) / 16 }); }
          return pts.slice(1, -1).map(p => ({ x: p.x, y: p.y }));
        };
        const guvenli = kol(320 * s, 190, 0), hizli = kol(-120 * s, 126, cik);
        turbo({ ...at(L * 0.42, -120 * s), a: b.a, k: g.k }); turbo({ ...at(L * 0.66, -108 * s), a: b.a, k: g.k }); // dar kolun ödülü
        map.circles.push({ tip: 'direk', ...at(L / 2, (-120 - 38) * s), a: b.a, k: g.k, r: 14, amp: 0, hizli: true });
        map.forks.push({ cp: g.k, from: map.line.length, n: guvenli.length, quick: hizli, w: 126 });
        map.line.push(...guvenli, at(L, 0)); Object.assign(g, at(L, 0)); g.s += L;
      }
    };
    if (f2f) { kisaPist(); return map; }

    // Yüz Yüze pisti kısadır: iki takım her geçişte ortadaki özel parçada karşılaşır.
    // Uçlar ve virajlar iki yanda eş uzunlukta, böylece karşılaşma hep ortaya düşer
    function kisaPist() {
      const engel = (q, tip, r0, ek) => map.circles.push({ tip, ...q, r: r0, amp: 0, ...ek });
      const top = (q, amp) => engel(q, 'top', 28, { amp, ax: -Math.sin(q.a), ay: Math.cos(q.a), hiz: 0.9 + r() * 0.4, faz: r() * 6 });
      // Yolun iki yanı: gidişte sag kolu sağda kalır, dönüşte sol
      const ayrim = (sag, sol, pay) => { for (const q of sag.concat(sol)) q.pay = pay; map.forks.push({ cp: g.k, from: map.line.length, n: sag.length, quick: sol }); map.line.push(...sag); };
      const YAN = {
        direkler() { const at = duz(760), s = yon(); for (let i = 0; i < 2; i++) engel(at(230 + i * 300, i % 2 ? 56 * s : -56 * s), 'direk', 18); },
        top() { top(duz(760)(380, 0), 70); },
        bogaz() { duz(230, { w: 180 }); duz(300); duz(230, { w: GEN }); },
        tunel() { const at = duz(780, { dh: inis(15, 35) }); for (let s = 40; s < 760; s += 140) map.kemer.push(at(s, 0)); },
        kivrim() { const s = yon(); viraj(24 * s, 480, { yat: 0 }); viraj(-48 * s, 480, { yat: 0 }); viraj(24 * s, 480, { yat: 0 }); },
        tepe() { const d = g.h > 380 ? -34 : 34; duz(360, { dh: d }); duz(80); duz(360, { dh: -d }); }
      };
      const ORTA = {
        kapi() { duz(300, { w: 156 }); const at = duz(360); for (const s of [30, 180, 330]) map.kemer.push({ ...at(s, 0), dar: 0.66 }); duz(300, { w: GEN }); },
        sarkac() { const at = duz(920); for (const s of [20, 900]) map.kemer.push(at(s, 0)); top(at(460, 0), 74); },
        sutunlar() {
          const bas = map.line.length, at = duz(1040), son = map.line.pop(), yan = s => [180, 520, 860].map(u => { const q = at(u, s * 62); return { x: q.x, y: q.y }; });
          map.line.length = bas; ayrim(yan(1), yan(-1), 26); map.line.push(son); for (const s of [280, 520, 760]) engel(at(s, 0), 'direk', 16); for (const s of [30, 1010]) map.kemer.push(at(s, 0));
        }
      };
      const yanlar = Object.keys(YAN), a = yanlar.splice(Math.floor(r() * yanlar.length), 1)[0], b = yanlar[Math.floor(r() * yanlar.length)], ortalar = Object.keys(ORTA), orta = ortalar[(seed + deneme) % ortalar.length];
      const R = 500 + r() * 90, donus = s => { nokta(); duz(40); viraj(90 * s, R, { yat: 0.24, dh: inis(0, 25) }); duz(40); nokta(); };
      map.ad = { kapi: 'Dar Kapı', sarkac: 'Sarkaç', sutunlar: 'Sütunlar' }[orta];
      nokta(true); duz(500, { w: GEN }); nokta(); YAN[a](); donus(ayna); ORTA[orta](); donus(yon()); YAN[b](); nokta(); duz(500); nokta(true);
    }

    // Parçalar karıştırılır; aralarındaki virajlar pisti hep ileri taşır, böylece yol kendine çarpmaz
    const torba = tip.torba.slice();
    for (let i = torba.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [torba[i], torba[j]] = [torba[j], torba[i]]; }
    // Düşme yalnız atlayışta olur: iki ara kayıt, atlayışların hemen önüne gelecek biçimde seçilir. Üçüncüsü finaldedir
    const RISK = ['atla', 'buyuk', 'ucurum', 'kule'], kayitlar = []; let enAz = 1e9;
    for (let i = 1; i < torba.length; i++) for (let j = i + 1; j < torba.length; j++) {
      const geri = torba.reduce((t, ad, k) => { const u = k - (k >= j ? j : k >= i ? i : 0); return t + (RISK.includes(ad) ? u * u : 0); }, 0) + Math.abs(i - torba.length / 3) * 0.1 + Math.abs(j - torba.length * 2 / 3) * 0.1;
      if (geri < enAz) { enAz = geri; kayitlar[0] = i; kayitlar[1] = j; }
    }
    nokta(true); duz(620, { w: GEN });
    let bakis = 0; // -1, 0, 1: gidiş yönü (90 derecelik adım)
    torba.forEach((ad, i) => {
      nokta(kayitlar.includes(i));
      PARCA[ad]();
      nokta(); duz(90);
      const once = bakis;
      bakis = once === 0 ? (i === 0 ? ayna : yon()) : r() < 0.45 ? 0 : -once;
      const don = (bakis - once) * 90, ters = Math.abs(don) === 180, hizli = ters || r() < 0.5; // hizli: geniş ve yatık, gaz kesmeden dönülür
      nokta(); viraj(don, ters ? 760 : hizli ? 860 : 640 + r() * 100, { yat: hizli ? 0.5 : 0.32, dh: inis(0, 35) });
      nokta(); duz(130);
    });
    nokta(tip.son !== 'dalis'); PARCA[tip.son](); nokta(); turbo(duz(900, { w: 240 })(230, 76 * yon())); // son hızlandırıcı tek yanda: kapan geçer
    nokta(true);

    return map;
  }

  // Uçtaki meydanlar, yükseklikler ve takım rotaları
  function bitir(map) {
    const f2f = map.mode === 'yuzyuze';
    const n = map.cps.length, a = map.cps[0], b = map.cps[n - 1], ucR = f2f ? 640 : 480, son = map.caps[map.caps.length - 1], ilk = map.caps[0];
    // İki uçta geniş meydan
    map.caps.push({ x1: a.x, y1: a.y, x2: a.x, y2: a.y, w: ucR, w1: ucR, w2: ucR, h1: ilk.h1, h2: ilk.h1, b1: 0, b2: 0, k: 0, uc: true }, { x1: b.x, y1: b.y, x2: b.x, y2: b.y, w: ucR, w1: ucR, w2: ucR, h1: son.h2, h2: son.h2, b1: 0, b2: 0, k: n - 2, uc: true });
    // Araba yalnız kendi bölümünü ve komşularını görür: üstten geçen yol alttakini etkilemez
    // Bölümün yolu: komşu bölümler ve yol boyunca 40 metreden yakın parçalar (kısa bölümde yol erken unutulmasın)
    const dilim = l => map.cps.map((_, k) => {
      const s = map.caps.filter(q => q.k === k && !q.uc).map(q => q.s), az = Math.min(...s) - 400, cok = Math.max(...s) + 400;
      return l.filter(q => Math.abs(q.k - k) <= 1 || q.s > az && q.s < cok);
    });
    map.dilim = dilim(map.caps); map.zemin = dilim(map.caps.concat(map.bosluk));
    for (const q of [...map.circles, ...map.ramps, ...map.pads, ...map.kemer]) q.h = K.yer(map, q.x, q.y, q.k).h;
    // Helezonun ortasındaki kule, içinden yol geçiyorsa kurulmaz
    map.kuleler = map.kuleler.filter(q => map.caps.concat(map.bosluk).every(c => { const dx = c.x2 - c.x1, dy = c.y2 - c.y1, t = clamp01(((q.x - c.x1) * dx + (q.y - c.y1) * dy) / (dx * dx + dy * dy || 1)); return Math.sqrt((c.x1 + dx * t - q.x) ** 2 + (c.y1 + dy * t - q.y) ** 2) > c.w / 2 + 160; }));
    for (const q of map.cps) q.h = K.yer(map, q.x, q.y, Math.min(map.cps.indexOf(q), n - 2)).h;

    // Takım rotaları: hangi noktadan hangi yöne bakarak geçilecek
    const legs = f2f ? C.F2F_LEGS : 1;
    const route = startAtEnd => {
      const out = [];
      let fwd = !startAtEnd;
      const push = (i, f) => out.push({ i, x: map.cps[i].x, y: map.cps[i].y, h: map.cps[i].h, a: f ? map.cps[i].ileri : map.cps[i].geri, kayit: i === 0 || i === n - 1 || (f ? map.cps[i].bas : map.cps[i].son), r: i === 0 || i === n - 1 ? C.CP_END : map.cps[i].genis || C.CP_R });
      push(fwd ? 0 : n - 1, fwd);
      for (let l = 0; l < legs; l++) {
        for (let k = 1; k < n; k++) {
          const i = fwd ? k : n - 1 - k;
          // Son noktada bir sonraki geçişin yönüne bak
          push(i, k === n - 1 && l < legs - 1 ? !fwd : fwd);
        }
        fwd = !fwd;
      }
      // Başlangıç ve bitiş çizgisi meydanın ağzındadır: çizilen yer ile sayılan yer aynı
      for (const q of out) if (q.i === 0 || q.i === n - 1) {
        const c = map.cps[q.i], a = q.i ? c.ileri : c.geri, u = ucR / 2 + 40;
        q.cizgi = { x: c.x - Math.cos(a) * u, y: c.y - Math.sin(a) * u, a }; q.r = Math.max(C.CP_END, ucR / 2 + 110);
      }
      out.forEach((q, j) => { q.k = j < out.length - 1 ? Math.min(q.i, out[j + 1].i) : Math.min(q.i, n - 2); });
      return out;
    };
    map.routes = f2f ? [route(false), route(true)] : [route(false)];

    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const c of map.caps) {
      x0 = Math.min(x0, c.x1 - c.w / 2, c.x2 - c.w / 2); x1 = Math.max(x1, c.x1 + c.w / 2, c.x2 + c.w / 2);
      y0 = Math.min(y0, c.y1 - c.w / 2, c.y2 - c.w / 2); y1 = Math.max(y1, c.y1 + c.w / 2, c.y2 + c.w / 2);
    }
    map.bounds = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    return map;
  }
  // Arabanın bulunduğu bölüm: rotadaki yerinden
  K.bolum = (map, c) => { const o = map.routes && map.routes[c.team || 0]; return o ? o[Math.min(c.cp || 0, o.length - 1)].k : 0; };

  // Zeminin yüksekliği ve eğimi (gx, gy). Pist dışındaki haritalar düzdür
  const DUZ = { h: 0, gx: 0, gy: 0 }, GECIS = 26, SECIM = [];
  K.yer = function (map, x, y, k) {
    const l = map.zemin && map.zemin[k];
    if (!l) return DUZ;
    let best = 1e9, n = 0;
    for (const q of l) {
      const dx = q.x2 - q.x1, dy = q.y2 - q.y1, l2 = dx * dx + dy * dy, t = l2 ? clamp01(((x - q.x1) * dx + (y - q.y1) * dy) / l2) : 0;
      const d = Math.sqrt((q.x1 + dx * t - x) ** 2 + (q.y1 + dy * t - y) ** 2) * (q.uc ? 2 : 1);
      if (d > best + GECIS) continue;
      if (d < best) best = d;
      const s = SECIM[n] || (SECIM[n] = {}); n++; s.q = q; s.d = d; s.t = t;
    }
    // Komşu parçalar birleşimde yumuşakça karışır. Her parça ucundan ileriye kendi eğimiyle uzar: yolda basamak ve kırık olmaz
    let top = 0, h = 0, gx = 0, gy = 0;
    for (let i = 0; i < n; i++) {
      const s = SECIM[i], c = s.q; if (s.d >= best + GECIS) continue;
      const w = (1 - (s.d - best) / GECIS) ** 2, dx = c.x2 - c.x1, dy = c.y2 - c.y1; let L = Math.sqrt(dx * dx + dy * dy); top += w;
      if (!L) { h += w * c.h1; continue; }
      let ux = dx / L, uy = dy / L, t, yan, oran = 1;
      if (c.R) {
        const X = x - c.mx, Y = y - c.my, ro = Math.sqrt(X * X + Y * Y) || 1, yon = Math.sign(c.d), A = c.x1 - c.mx, B = c.y1 - c.my;
        L = c.R * Math.abs(c.d); t = Math.atan2(A * Y - B * X, A * X + B * Y) / c.d; yan = (c.R - ro) * yon; ux = -Y / ro * yon; uy = X / ro * yon; oran = c.R / Math.max(ro, c.R / 2);
      } else { t = ((x - c.x1) * ux + (y - c.y1) * uy) / L; yan = (x - c.x1) * -uy + (y - c.y1) * ux; }
      const T = clamp01(t), dis = Math.max(-60, Math.min(60, (t - T) * L)), T2 = T * T, T3 = T2 * T, yari = (c.w1 + (c.w2 - c.w1) * T) / 2;
      const p2 = 3 * T2 - 2 * T3, p1 = 1 - p2, q1 = (T3 - 2 * T2 + T) * L, q2 = (T3 - T2) * L, f = 6 * (T - T2) / L, r1 = 3 * T2 - 4 * T + 1, r2 = 3 * T2 - 2 * T;
      yan = Math.max(-yari, Math.min(yari, yan));
      const e = (c.h2 - c.h1) * f + c.m1 * r1 + c.m2 * r2, be = (c.b2 - c.b1) * f + c.n1 * r1 + c.n2 * r2, b = c.b1 * p1 + c.b2 * p2 + c.n1 * q1 + c.n2 * q2 + be * dis, ileri = (e + be * yan) * oran;
      let yana = b, ek = 0, boy = ileri;
      if (c.c1 || c.c2) { const ue = (c.c2 - c.c1) * f + c.v1 * r1 + c.v2 * r2, u = c.c1 * p1 + c.c2 * p2 + c.v1 * q1 + c.v2 * q2 + ue * dis; ek = u * yan * yan; yana += 2 * u * yan; boy += ue * yan * yan * oran; }
      h += w * (c.h1 * p1 + c.h2 * p2 + c.m1 * q1 + c.m2 * q2 + e * dis + b * yan + ek); gx += w * (ux * boy - uy * yana); gy += w * (uy * boy + ux * yana);
    }
    return { h: h / top, gx: gx / top, gy: gy / top };
  };

  // Pist kenarına göre konum. d <= 0: güvenli alanın içinde.
  // d > 0: en yakın güvenli noktaya d kadar uzakta, (nx, ny) içeriyi gösterir. k verilirse yalnız o bölüme bakar
  K.trackEdge = function (map, x, y, margin, k) {
    let en = Infinity, nx = 1, ny = 0;
    for (const c of k === undefined ? map.caps : map.dilim[k]) {
      const dx = c.x2 - c.x1, dy = c.y2 - c.y1, l2 = dx * dx + dy * dy;
      let t = l2 ? ((x - c.x1) * dx + (y - c.y1) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = c.x1 + dx * t - x, ey = c.y1 + dy * t - y, dist = Math.sqrt(ex * ex + ey * ey);
      const d = dist - ((c.w1 + (c.w2 - c.w1) * t) / 2 - margin);
      if (d < en) { en = d; nx = dist ? ex / dist : 1; ny = dist ? ey / dist : 0; }
      if (d <= 0) break;
    }
    return { d: en, nx, ny };
  };
  K.onTrack = (map, x, y, k) => K.trackEdge(map, x, y, 0, k).d <= 0;

  // Hareketli engelin o andaki yeri
  K.circleAt = function (o, time) {
    if (!o.amp) return o;
    const s = Math.sin(time * o.hiz + o.faz) * o.amp;
    return { x: o.x + o.ax * s, y: o.y + o.ay * s, r: o.r };
  };

  // ---------- Sumo ----------
  // Merkezi (0, 0) olan platform. Halkanın ortası boş; Parçalının kenarı sekiz parça, sırayla düşer.
  function makeSumo(seed) {
    const r = rng(seed), R = C.SUMO_R;
    const map = { kind: 'sumo', mode: 'sumo', seed, rects: [], circles: [], bounds: { x: -R, y: -R, w: 2 * R, h: 2 * R } };
    map.ad = K.HARITALAR.sumo[(seed >>> 3) % K.HARITALAR.sumo.length];
    map.hole = map.ad === 'Halka' ? C.SUMO_HOLE : 0;
    map.segments = [];
    if (map.ad === 'Parçalı') {
      const sira = [0, 1, 2, 3, 4, 5, 6, 7];
      for (let i = 7; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sira[i], sira[j]] = [sira[j], sira[i]]; }
      map.segments = sira.map((n, i) => ({ a0: i * Math.PI / 4, a1: (i + 1) * Math.PI / 4, dropAt: C.SUMO_DROP + n * C.SUMO_DROP_STEP }));
    }
    if (map.ad === 'Kayan') { // üç evre: her birinde alan başka yöne kayar
      let a = r() * Math.PI * 2;
      map.kay = [0, 1, 2].map(() => { a += 1.4 + r() * 1.6; return { x: Math.cos(a) * C.SUMO_KAY, y: Math.sin(a) * C.SUMO_KAY }; });
    }
    // Yarısında ortadan geçen iki top var
    if (!map.hole && !map.kay && r() < 0.5) for (let i = 0; i < 2; i++) {
      map.circles.push({ tip: 'top', x: 0, y: i ? R * 0.18 : -R * 0.18, r: 30, amp: R * 0.44, ax: 1, ay: 0, hiz: 0.8 + r() * 0.3, faz: i * Math.PI });
    }
    return map;
  }

  K.makeMap = (mode, seed) => mode === 'kovalama' ? makeCity(seed) : mode === 'sumo' ? makeSumo(seed) : makeTrack(mode, seed);
})(window.K = window.K || {});
