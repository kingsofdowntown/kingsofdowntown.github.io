// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Araba modelleri. Hepsi kodla üretilir ve özgündür: ölçüler gerçek araba sınıflarından,
// biçim hiçbir markanın modelinden değil. Burun +X yönünde, zemin y = 0.
// Gövde, boy boyunca dizilen kesitlerden oluşan kıvrımlı tek yüzeydir.
(function (K) {
  'use strict';
  const T = window.THREE;
  if (!T) return;

  // w yarım en, wr tekerlek yarıçapı, on/arka aks yeri, alt gövdenin yerden yüksekliği
  // omuz: yan yüzeyin üst çizgisi, ust: ortadan geçen üst çizgi [x, y]
  // ky, kz: gövdenin boy ve en katsayısı, gerçek araba sınıfının ölçüsüne getirir. wr ve lastik gerçek ölçüdür
  // cam: arka cam altı, tavan arkası, tavan önü, ön cam altı (x). direk: kapı direkleri (x)
  const CARS = K.CARS = [
    { // Hafif Spor
      ky: 0.89, kz: 0.88, w: 11, wr: 3.4, lastik: 1.35, on: 14.8, arka: -14.4, alt: 1.6, bas: -23.6, son: 23.2, sis: 1.5,
      omuz: [[-23.6, 9.7], [-14.4, 10.7], [-4, 9.7], [6, 9.1], [14.8, 9.7], [20, 8.1], [23.2, 6.6]],
      ust: [[-23.6, 10.5], [-19.5, 11.2], [-9, 13.4], [-2.5, 14.2], [2.5, 13.9], [12, 10], [17, 9.6], [23.2, 7]],
      cam: [-18.5, -6, 2, 11.6], direk: [-4.6], kapi: [8.2, -5.6]
    },
    { // Kas
      ky: 0.875, kz: 0.87, w: 11.2, wr: 3.55, lastik: 1.35, on: 16, arka: -14.8, alt: 1.8, bas: -25, son: 24.6, sis: 0.9,
      omuz: [[-25, 10.7], [-15, 11.8], [-7, 10.9], [4, 10.6], [16, 11], [24.6, 10.1]],
      ust: [[-25, 11.3], [-20, 12.2], [-10.5, 15.7], [-5, 16.4], [-0.5, 16.2], [7.4, 12.1], [16, 12.1], [22.5, 11.5], [24.6, 10.6]],
      cam: [-19, -9.5, -0.8, 7.3], direk: [-6.8], kapi: [5.4, -7.6]
    },
    { // Sedan
      ky: 0.845, kz: 0.88, w: 10.7, wr: 3.35, lastik: 1.15, on: 15.8, arka: -15.2, alt: 1.9, bas: -24.4, son: 23.8, sis: 1.3,
      omuz: [[-24.4, 11], [-15, 11.5], [0, 10.9], [14, 10.5], [20, 9.8], [23.8, 8.7]],
      ust: [[-24.4, 11.6], [-19.5, 12.4], [-10, 16.5], [-3.5, 17.4], [3, 17.1], [11.4, 11.8], [18, 11.1], [23.8, 9.1]],
      cam: [-19, -10, 2.6, 11.2], direk: [-3.2, -12.6], kapi: [7.6, -3.2, -12.4]
    },
    { // SUV
      ky: 0.79, kz: 0.86, w: 11.4, wr: 3.75, lastik: 1.25, on: 15.8, arka: -15.4, alt: 2.9, arazi: true, bas: -24.6, son: 24, sis: 1,
      omuz: [[-24.6, 13.2], [0, 12.8], [15.8, 12.8], [24, 11.9]],
      ust: [[-24.6, 13.9], [-24.1, 15.6], [-22, 21], [-12, 22], [1, 21.7], [11.3, 14.2], [18, 13.8], [24, 12.4]],
      cam: [-24.3, -22, 1.6, 11], direk: [-3.4, -13.6], kapi: [7.4, -3.4, -13]
    },
    { // Pikap
      ky: 0.86, kz: 0.86, w: 11.5, wr: 4, lastik: 1.3, on: 17, arka: -16.6, alt: 3.2, arazi: true, bas: -26.6, son: 25.8, sis: 0.7, kasa: [-25.4, -6.4],
      omuz: [[-26.6, 13.8], [-6, 13.8], [17, 13.4], [25.8, 12.7]],
      ust: [[-26.6, 14.2], [-5.8, 14.2], [-5.2, 14.7], [-4.1, 21], [0, 22.2], [5.4, 21.9], [13.6, 14.8], [20, 14.5], [25.8, 13.3]],
      cam: [-5.3, -3.9, 5.8, 13.4], direk: [2.2], kapi: [9.8, 2.2, -4.6]
    },
    { // Spor GT: uzun kaput, geride duran kabin
      ky: 0.88, kz: 0.87, w: 11.2, wr: 3.55, lastik: 1.4, on: 15.8, arka: -13.8, alt: 1.6, bas: -23.8, son: 24.2, sis: 1.5,
      omuz: [[-23.8, 10.2], [-13.8, 11.4], [-5, 10.2], [5, 9.7], [15.8, 10.3], [21, 8.8], [24.2, 7.2]],
      ust: [[-23.8, 10.9], [-20.5, 11.6], [-11, 14.1], [-5.5, 14.9], [-1, 14.6], [7.6, 10.8], [16, 10.6], [21, 9.4], [24.2, 7.6]],
      cam: [-19.5, -8.5, -1.4, 7.2], direk: [-7], kapi: [5, -7.8]
    },
    { // Ralli Spor: kısa, dik arkalı
      ky: 0.86, kz: 0.88, w: 11, wr: 3.45, lastik: 1.3, on: 14, arka: -13, alt: 2.2, bas: -21.2, son: 21.2, sis: 1.2,
      omuz: [[-21.2, 11.4], [-13, 12], [0, 11], [12, 10.7], [17.5, 9.9], [21.2, 8.5]],
      ust: [[-21.2, 12.2], [-20.4, 13.4], [-15.6, 16.2], [-8, 17], [0.5, 16.7], [9.6, 11.8], [15.5, 11.1], [21.2, 8.9]],
      cam: [-20.6, -15.4, 0.4, 9.2], direk: [-4.2, -13], kapi: [6.6, -4.2]
    },
    { // Süper Spor: burnu yere yakın, motor kabinin arkasında
      ky: 0.86, kz: 0.86, w: 11.7, wr: 3.5, lastik: 1.5, on: 15.4, arka: -13.8, alt: 1.4, bas: -22.4, son: 23.4, sis: 1.8,
      omuz: [[-22.4, 10], [-13.8, 11.1], [-4, 9.6], [6, 8.6], [15.4, 9.3], [20, 7.2], [23.4, 5.3]],
      ust: [[-22.4, 10.5], [-18, 11.3], [-7.5, 13.1], [-0.5, 13.7], [3.6, 13.3], [13.6, 9.1], [18, 8], [23.4, 5.7]],
      cam: [-14, -4.6, 4, 13.6], direk: [-3.2], kapi: [9.6, -4.4]
    }
  ];
  const KOYU = '#14161a', PLASTIK = '#23262b', CAM = '#0a0e13', KROM = '#c9ced4', BEYAZ = '#e9ebee', ON = '#fff4dc', STOP = '#8f0b0b';

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const yumusak = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));

  // Noktalardan taşmadan geçen yumuşak eğri
  function egri(p) {
    const n = p.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return x => {
      let i = 0;
      while (i < n - 2 && x > p[i + 1][0]) i++;
      const h = p[i + 1][0] - p[i][0], t = clamp((x - p[i][0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
    };
  }

  // Parçaları tek geometride toplar, her parçanın rengi köşelerde durur
  function merge(list) {
    const pos = [], nor = [], col = [], c = new T.Color();
    for (const [geo, color] of list) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      c.set(color);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return out;
  }
  const box = (x, y, z, l, h, w) => new T.BoxGeometry(l, h, w).translate(x, y, z);
  const boru = (r, l, n) => new T.CylinderGeometry(r, r, l, n || 8);
  const top = (x, y, z, l, h, w) => new T.SphereGeometry(1, 8, 5).scale(l, h, w).translate(x, y, z);

  // Yan yüzeyin yükseklik adımları ve o yükseklikteki en
  const U = [0, 0.1, 0.27, 0.45, 0.62, 0.67, 0.85, 1];
  const yanEn = egri([[0, 0.9], [0.1, 0.955], [0.45, 1], [0.62, 0.995], [0.67, 0.972], [0.85, 0.955], [1, 0.925]]);
  const onEgim = egri([[0, -1.1], [0.27, 0], [0.62, -0.15], [0.85, -0.7], [1, -1.6]]);
  const arkaEgim = egri([[0, -1.8], [0.27, 0], [0.67, -0.1], [0.85, -0.5], [1, -1.1]]);

  function yuzey(s) {
    const omuz = egri(s.omuz), ust = egri(s.ust), ky = s.ky, R = s.wr + 0.42, aks = s.wr / ky, tavan = Math.max(...s.ust.map(p => p[1])), boy = tavan - omuz(0);
    const en = egri([[s.bas, 0.86], [s.bas + 2.4, 0.95], [s.bas + 9, 1], [s.son - 11, 1], [s.son - 3, 0.93], [s.son, 0.82]]);
    const W = x => s.w * en(x);
    // Uçlar düz kesilmez: ortası öne taşar, altı ve üstü içeri çekilir
    const bur = (x, y, z, u) => {
      const f = yumusak((x - s.son + 6) / 6), r = yumusak((s.bas + 6 - x) / 6), k = 1 - (z / W(x)) ** 2;
      return [x + f * (s.sis * k + onEgim(u)) - r * (s.sis * 0.8 * k + arkaEgim(u)), y, z];
    };
    const zYan = (x, y, u) => {
      let z = W(x) * yanEn(u);
      for (const a of [s.on, s.arka]) { const d = Math.hypot(x - a, (y - aks) * ky) - R; z += 0.5 * Math.exp(-(d * d) / 2.2); } // çamurluk şişkinliği
      return z;
    };
    const kemer = x => { for (const a of [s.on, s.arka]) { const d = Math.abs(x - a); if (d < R) return aks + Math.sqrt(R * R - d * d) / ky; } return 0; };
    const yan = (x, u) => { const y = lerp(s.alt, omuz(x), u); return bur(x, y, zYan(x, y, u), u); };
    const uc = (on, f, u) => { const x = on ? s.son : s.bas, y = lerp(s.alt, omuz(x), u); return bur(x, y, zYan(x, y, u) * f, u); };
    const kasada = x => s.kasa && x > s.kasa[0] && x < s.kasa[1];
    // Üst kesit: omuzdan ortaya 7 nokta. k: 0 kaput, 1 kabin
    const kesit = x => {
      const w = W(x), y0 = omuz(x), yc = ust(x), h = Math.max(0.2, yc - y0), k = yumusak((h - 1.4) / (boy * 0.3));
      if (kasada(x)) return [[0.9, 0.25], [0.88, 0.4], [0.85, 0.4], [0.84, -5.6], [0.6, -5.6], [0.3, -5.6], [0, -5.6]].map(([a, b]) => [a * w, y0 + b]);
      const z2 = 0.875 * w - 0.27 * h, z3 = z2 - 0.7;
      const kaput = [[0.9, 0.22], [0.87, 0.4], [0.84, 0.55], [0.79, 0.7], [0.55, 0.9], [0.28, 0.98], [0, 1]].map(([a, b]) => [a * w, y0 + b * h]);
      const kabin = [[0.905 * w, y0 + 0.25], [0.88 * w, y0 + 0.6], [z2, yc - 1.25], [z3, yc - 0.55], [z3 * 0.66, yc - 0.2], [z3 * 0.33, yc - 0.05], [0, yc]];
      return kaput.map((p, i) => [lerp(p[0], kabin[i][0], k), lerp(p[1], kabin[i][1], k)]);
    };
    const ustY = (x, z) => { const q = kesit(x); for (let i = 1; i < q.length; i++) if (z >= q[i][0]) return lerp(q[i][1], q[i - 1][1], (z - q[i][0]) / (q[i - 1][0] - q[i][0] || 1)); return q[6][1]; };
    return { s, R, aks, omuz, W, yan, uc, kesit, bur, kemer, zYan, kasada, ustY, tavan };
  }

  // Yarım yüzeyi kurar, normalleri birlikte hesaplar, sonra aynalayıp malzemelere ayırır
  function govde(f, listeler) {
    const s = f.s, xs = [], onemli = [s.bas, s.son];
    for (const a of [s.on, s.arka]) for (const k of [-1, 1]) { onemli.push(a + k * (f.R + 0.03)); for (const c of [0.9998, 0.95, 0.82, 0.62, 0.34]) onemli.push(a + k * f.R * c); onemli.push(a); }
    onemli.push(...s.cam); for (const d of s.direk) onemli.push(d - 0.55, d + 0.55);
    if (s.kasa) for (const k of s.kasa) onemli.push(k - 0.03, k + 0.03);
    onemli.sort((a, b) => a - b);
    for (const x of onemli) {
      const o = xs[xs.length - 1];
      if (o !== undefined && x - o < 0.04) continue;
      if (o !== undefined && x - o > 2.6) { const n = Math.ceil((x - o) / 2.6); for (let i = 1; i < n; i++) xs.push(o + (x - o) * i / n); }
      xs.push(x);
    }
    f.xs = xs;
    const V = [], yuz = [], ekle = p => V.push(p) - 1, ring = [];
    for (const x of xs) {
      const alt = Math.max(s.alt, f.kemer(x)), y1 = f.omuz(x), row = [];
      for (const u of U) { const y = Math.max(alt, lerp(s.alt, y1, u)), v = (y - s.alt) / (y1 - s.alt); row.push(ekle(f.bur(x, y, f.zYan(x, y, v), v))); }
      for (const [z, y] of f.kesit(x)) row.push(ekle(f.bur(x, y, z, 1)));
      ring.push(row);
    }
    const quad = (a, b, c, d, m, ters) => { if (ters) yuz.push([a, c, b, m], [a, d, c, m]); else yuz.push([a, b, c, m], [a, c, d, m]); };
    const [c0, c1, c2, c3] = s.cam, yuk = x => f.kesit(x)[6][1] - f.omuz(x);
    for (let i = 0; i < xs.length - 1; i++) {
      const x = (xs[i] + xs[i + 1]) / 2, kabin = x > c0 && x < c3;
      for (let j = 0; j < 14; j++) {
        let m = 'boya';
        if (j === 0) m = 'plastik';
        else if (f.kasada(x) && j >= 9) m = 'plastik';
        else if (kabin && j === 8 && yuk(x) > 1.6) m = 'plastik';           // cam altı fitili
        else if (kabin && j === 9 && yuk(x) > 1.9) m = s.direk.some(d => Math.abs(x - d) < 0.55) ? 'plastik' : 'cam';
        else if (j >= 11 && (x > c2 && x < c3 || x > c0 && x < c1)) m = 'cam';
        quad(ring[i][j], ring[i + 1][j], ring[i + 1][j + 1], ring[i][j + 1], m);
      }
    }
    // Ön ve arka yüz
    for (const on of [false, true]) {
      const r = ring[on ? xs.length - 1 : 0], x = on ? s.son : s.bas, q = f.kesit(x), z1 = f.zYan(x, f.omuz(x), 1), kol = [r.slice(0, 8)];
      for (let c = 0; c < 7; c++) kol.push(U.map(u => ekle(f.uc(on, Math.min(0.998, q[c][0] / z1), u))));
      for (let c = 0; c < 7; c++) for (let j = 0; j < 7; j++) quad(kol[c][j], kol[c + 1][j], kol[c + 1][j + 1], kol[c][j + 1], j === 0 ? 'plastik' : 'boya', !on);
      quad(kol[0][7], kol[1][7], r[8], r[8], 'boya', !on);
      for (let c = 1; c < 7; c++) quad(kol[c][7], kol[c + 1][7], r[8 + c], r[7 + c], 'boya', !on);
    }
    // Komşu yüzlerin normali ortalanır; aralarındaki açı büyükse kenar keskin kalır
    const komsu = V.map(() => []), KES = Math.cos(34 * Math.PI / 180);
    for (const y of yuz) {
      const [a, b, c] = y;
      const [p, q, r] = [V[a], V[b], V[c]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n); y.n = n; y.b = n.map(q => q / (l || 1)); if (l > 1e-9) for (const i of [a, b, c]) komsu[i].push(y);
    }
    const normal = (y, i) => {
      const n = [0, 0, 0]; for (const o of komsu[i]) if (o.b[0] * y.b[0] + o.b[1] * y.b[1] + o.b[2] * y.b[2] > KES) for (let k = 0; k < 3; k++) n[k] += o.n[k];
      if (Math.abs(V[i][2]) < 1e-4) n[2] = 0; const l = Math.hypot(...n); return l ? n.map(q => q / l) : [0, 1, 0];
    };
    const cik = {};
    for (const y of yuz) {
      const [a, b, c, m] = y, o = cik[m] || (cik[m] = { p: [], n: [] }), N = { [a]: normal(y, a), [b]: normal(y, b), [c]: normal(y, c) };
      for (const i of [a, b, c]) { o.p.push(...V[i]); o.n.push(...N[i]); }
      for (const i of [a, c, b]) { o.p.push(V[i][0], V[i][1], -V[i][2]); o.n.push(N[i][0], N[i][1], -N[i][2]); }
    }
    for (const m in cik) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(cik[m].p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(cik[m].n, 3));
      listeler[m === 'boya' ? 'paint' : m === 'cam' ? 'gloss' : 'detail'].push([g, m === 'boya' ? '#ffffff' : m === 'cam' ? CAM : PLASTIK]);
    }
  }

  // Yüzeye oturan ince parça (far, ızgara, kapı çizgisi). yon dışarıyı gösterir; iki yana da konur
  function yama(liste, renk, nu, nv, fn, yon, pay, tek) {
    const p = [], ix = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = fn(i / nu, j / nv); p.push(q[0] + yon[0] * pay, q[1] + yon[1] * pay, q[2] + yon[2] * pay); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + nv + 1, a + nv + 2, a, a + nv + 2, a + 1); }
    let g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    const n = g.attributes.normal, k = nv + 2 < n.count ? nv + 2 : 0;
    if (n.getX(k) * yon[0] + n.getY(k) * yon[1] + n.getZ(k) * yon[2] < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); }
    g = g.toNonIndexed();
    liste.push([g, renk]);
    if (tek) return;
    const a = g.clone(), ap = a.attributes.position, an = a.attributes.normal;
    for (const t of [ap, an]) for (let i = 0; i < t.count; i += 3) {
      const o = [0, 2, 1].map(q => [t.getX(i + q), t.getY(i + q), -t.getZ(i + q)]);
      o.forEach((v, q) => t.setXYZ(i + q, ...v));
    }
    liste.push([a, renk]);
  }

  // Biçimi bozmadan gerçek ene ve boya getirir; normal ters oranla düzeltilir
  function olcekle(g, ky, kz) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i), p.getY(i) * ky, p.getZ(i) * kz);
      const x = n.getX(i), y = n.getY(i) / ky, z = n.getZ(i) / kz, l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l);
    }
    return g;
  }

  const cache = new Map();
  K.carModel = function (veh, police) {
    const key = veh + (police ? 'p' : '');
    if (cache.has(key)) return cache.get(key);
    const s = CARS[veh], f = yuzey(s), L = { paint: [], detail: [], gloss: [], glow: [], stop: [] };
    const { paint, detail, gloss, glow, stop } = L;
    govde(f, L);
    const uc = (on, liste, renk, f0, f1, u0, u1, pay) => yama(liste, renk, f1 === 0 || f0 - f1 > 0.3 ? 5 : 3, 2, (a, b) => f.uc(on, lerp(f0, f1, a), lerp(u0, u1, b)), [on ? 1 : -1, 0, 0], pay || 0.1);
    const adim = (a, b, ara) => [a, ...ara.filter(v => v > a + 1e-3 && v < b - 1e-3), b];
    const yan = (liste, renk, x0, x1, u0, u1, pay) => {
      const xs = adim(x0, x1, f.xs), us = adim(u0, u1, U);
      yama(liste, renk, xs.length - 1, us.length - 1, (a, b) => f.yan(xs[Math.round(a * (xs.length - 1))], us[Math.round(b * (us.length - 1))]), [0, 0, 1], pay || 0.08);
    };
    const ust = (liste, renk, x0, x1, z0, z1, pay) => yama(liste, renk, Math.ceil(Math.abs(x1 - x0) / 1.6), 2, (a, b) => { const x = lerp(x0, x1, a), z = lerp(z0, z1, b); return f.bur(x, f.ustY(x, z), z, 1); }, [0, 1, 0], pay || 0.07);
    const cift = (liste, renk, x, y, z, l, h, w) => { for (const k of [-1, 1]) liste.push([box(x, y, z * k, l, h, w), renk]); };

    // Alt taban ve tekerlek yuvaları
    detail.push([box(0, s.alt + 0.5, 0, s.son - s.bas - 6, 1, s.w * 1.5), KOYU]);
    detail.push([box((s.on + s.arka) / 2, s.alt + 3, 0, s.on - s.arka - f.R * 2 - 0.4, 5, s.w * 1.7), KOYU]);
    for (const a of [s.on, s.arka]) {
      yama(detail, KOYU, 12, 1, (t, b) => { const q = Math.PI * t, x = a - Math.cos(q) * f.R, y = f.aks + Math.sin(q) * f.R / s.ky, u = (y - s.alt) / (f.omuz(x) - s.alt); return [x, y, lerp(f.zYan(x, y, u), 3, b)]; }, [0, -1, 0], 0);
      if (s.arazi) yama(detail, PLASTIK, 14, 1, (t, b) => {   // arazi araçlarında plastik çamurluk
        const q = Math.PI * (t * 1.16 - 0.08), r = f.R + b * 0.95, x = a - Math.cos(q) * r, y = f.aks + Math.sin(q) * r / s.ky, u = clamp((y - s.alt) / (f.omuz(x) - s.alt), 0, 1);
        return [x, y, f.zYan(x, y, u)];
      }, [0, 0, 1], 0.14);
    }

    // Kapı çizgileri, kollar, aynalar
    for (const x of s.kapi) yan(detail, KOYU, x - 0.05, x + 0.05, 0.12, 1, 0.04, 1);
    for (let i = 1; i < s.kapi.length; i++) {
      yan(detail, KOYU, s.kapi[i], s.kapi[i - 1], 0.118, 0.13, 0.04, 6);
      const x = s.kapi[i] + 1.8, p = f.yan(x, 0.79);
      cift(gloss, veh === 2 ? KROM : KOYU, x, p[1], p[2] + 0.15, 2.2, 0.42, 0.5);
    }
    const ax = s.cam[3] - 3.4, ay = f.omuz(ax) + 1.5, az = f.W(ax) + 1;
    for (const k of [-1, 1]) {
      paint.push([top(ax, ay, az * k, 0.95, 0.95, 1.55), '#ffffff']);
      gloss.push([box(ax - 0.75, ay, az * k, 0.5, 1.2, 2.2), '#5b6875']);
      detail.push([box(ax + 0.1, ay - 0.75, (az - 1.2) * k, 0.7, 0.5, 2), KOYU]);
    }
    // Kaput kenarı, bagaj çizgisi, cam silecekleri
    ust(detail, KOYU, s.cam[3] + 0.7, s.son - 3.2, s.w * 0.735, s.w * 0.75, 0.04);
    for (const z of [1.4, -4.6]) detail.push([new T.BoxGeometry(0.2, 0.18, 6.2).rotateX(0.05).translate(s.cam[3] - 0.5, f.ustY(s.cam[3] - 0.5, 3) + 0.2, z + 1.5), KOYU]);

    const plaka = (on, u) => { const p = f.uc(on, 0, u); detail.push([box(p[0] + (on ? 0.12 : -0.12), p[1], 0, 0.25, 1.35, 5.8), BEYAZ]); detail.push([box(p[0] + (on ? 0.26 : -0.26), p[1], 0, 0.04, 0.55, 4.2), KOYU]); };
    const izgara = (f0, u0, u1, n, renk) => {
      uc(true, detail, KOYU, f0, 0, u0, u1, 0.1);
      for (let i = 1; i < n; i++) { const u = lerp(u0, u1, i / n); uc(true, gloss, renk, f0 * 0.98, 0, u - 0.012, u + 0.012, 0.2); }
    };
    const egzoz = (z, r) => { for (const k of [-1, 1]) { const x = f.uc(false, 0.5, 0.05)[0]; gloss.push([boru(r, 1.8).rotateZ(Math.PI / 2).translate(x + 0.2, s.alt + 0.75, z * k), KROM]); detail.push([boru(r * 0.75, 0.1).rotateZ(Math.PI / 2).translate(x - 0.75, s.alt + 0.75, z * k), '#050505']); } };
    const far = (f0, f1, u0, u1, geri) => { uc(true, gloss, '#39424b', f0, f1, u0, u1, 0.1); yan(gloss, '#39424b', s.son - geri, s.son - 0.05, u0 + (u1 - u0) * 0.25, u1, 0.1); };
    const mercek = (kesir, u, r) => { const p = f.uc(true, kesir, u); for (const k of [-1, 1]) { gloss.push([boru(r * 1.25, 0.35, 16).rotateZ(Math.PI / 2).translate(p[0] + 0.12, p[1], p[2] * k), KROM]); glow.push([boru(r, 0.4, 16).rotateZ(Math.PI / 2).translate(p[0] + 0.2, p[1], p[2] * k), ON]); } };

    if (veh === 0) {
      far(0.985, 0.6, 0.72, 0.93, 3.4);
      uc(true, glow, ON, 0.96, 0.62, 0.74, 0.79, 0.2);
      mercek(0.78, 0.855, 0.42);
      uc(true, detail, KOYU, 0.93, 0.58, 0.14, 0.5); uc(true, detail, KOYU, 0.5, 0, 0.12, 0.42);
      uc(true, detail, PLASTIK, 1, 0, -0.03, 0.07, 0.7);
      uc(false, gloss, '#1a0506', 0.985, 0, 0.72, 0.9);
      uc(false, stop, STOP, 0.96, 0, 0.77, 0.83, 0.2); yan(stop, STOP, s.bas + 0.1, s.bas + 2.6, 0.78, 0.83, 0.12);
      uc(false, detail, KOYU, 0.93, 0, 0.02, 0.34);
      for (const z of [1.6, 4, 6.4]) cift(detail, PLASTIK, s.bas - 0.4, s.alt + 1.1, z, 2.2, 1.9, 0.22);
      egzoz(3, 0.75);
      yama(detail, KOYU, 3, 2, (a, b) => f.yan(lerp(-9.3, -6, a), lerp(0.2 + 0.2 * a, 0.61, b)), [0, 0, 1], 0.14);   // yan hava girişi
      yan(detail, KOYU, -9, 9.5, -0.04, 0.05, 0.45, 5);
      for (const x of [-10, -12, -14]) detail.push([new T.BoxGeometry(1.1, 0.16, 9.5).rotateZ(0.42).translate(x, f.ustY(x, 1) + 0.25, 0), KOYU]);
      for (const z of [-6.6, 6.6]) detail.push([box(-21.4, 12.2, z, 1.5, 2.6, 0.4), KOYU]);
      detail.push([new T.BoxGeometry(3.6, 0.35, 19).rotateZ(-0.12).translate(-21.8, 13.6, 0), KOYU]);
      cift(detail, KOYU, -21.8, 13.3, 9.5, 3.8, 1.5, 0.25);
      plaka(false, 0.55);
    } else if (veh === 1) {
      izgara(0.97, 0.5, 0.92, 5, '#33383e');
      mercek(0.8, 0.71, 1.15); mercek(0.57, 0.71, 0.75);
      uc(true, detail, KOYU, 0.85, 0, 0.12, 0.34); uc(true, detail, PLASTIK, 1, 0, -0.03, 0.06, 0.6);
      uc(false, detail, KOYU, 0.97, 0, 0.58, 0.9);
      for (const k of [0.9, 0.69, 0.48]) uc(false, stop, STOP, k, k - 0.15, 0.62, 0.86, 0.2);
      uc(false, detail, KOYU, 0.8, 0, 0.02, 0.24); egzoz(6.4, 0.85); plaka(false, 0.42);
      for (const [a, b] of [[7.9, s.son - 1.2], [s.cam[1] + 0.4, s.cam[2] - 0.4], [s.bas + 1, s.cam[0] - 0.4]]) ust(detail, BEYAZ, a, b, 1.1, 3.6, 0.06);
      paint.push([top(13, 12.1, 0, 5.4, 1.15, 3.4), '#ffffff']); detail.push([box(17.4, 12.55, 0, 0.8, 0.75, 4.6), KOYU]);
      detail.push([new T.BoxGeometry(2.4, 0.5, 19).rotateZ(-0.25).translate(s.bas + 1.2, 12.1, 0), KOYU]);
      yan(detail, KOYU, -9, 9.5, -0.04, 0.04, 0.35, 5);
    } else if (veh === 2) {
      izgara(0.42, 0.42, 0.86, 7, KROM);
      far(0.985, 0.52, 0.64, 0.9, 4.2); uc(true, glow, ON, 0.96, 0.54, 0.66, 0.7, 0.2); mercek(0.8, 0.8, 0.5); mercek(0.65, 0.8, 0.5);
      uc(true, detail, KOYU, 0.92, 0.62, 0.12, 0.32); uc(true, detail, KOYU, 0.55, 0, 0.1, 0.3);
      uc(false, gloss, '#250607', 0.985, 0.46, 0.64, 0.9); yan(gloss, '#250607', s.bas + 0.05, s.bas + 3.4, 0.7, 0.9, 0.1);
      uc(false, stop, STOP, 0.96, 0.48, 0.68, 0.76, 0.2); yan(stop, STOP, s.bas + 0.1, s.bas + 3, 0.72, 0.77, 0.16);
      uc(false, gloss, KROM, 0.46, 0, 0.84, 0.88, 0.15);
      uc(false, detail, KOYU, 0.9, 0, 0.02, 0.2); egzoz(6, 0.62); plaka(false, 0.55); plaka(true, 0.2);
      yama(gloss, KROM, 14, 1, (a, b) => { const x = lerp(s.cam[0] + 4, s.cam[3] - 3, a), q = f.kesit(x)[1]; return [x, q[1] - 0.05 + b * 0.22, q[0] + 0.05]; }, [0, 0, 1], 0.12);
    } else if (veh === 3) {
      izgara(0.5, 0.45, 0.84, 5, KROM);
      far(0.985, 0.58, 0.62, 0.84, 3.4); uc(true, glow, ON, 0.96, 0.6, 0.78, 0.82, 0.2); mercek(0.78, 0.7, 0.55);
      uc(true, detail, PLASTIK, 1, 0, 0, 0.3, 0.25); uc(true, gloss, '#8d949c', 0.5, 0, 0.03, 0.13, 0.5);
      uc(false, detail, PLASTIK, 1, 0, 0, 0.28, 0.3); uc(false, gloss, '#8d949c', 0.5, 0, 0.03, 0.12, 0.5);
      uc(false, gloss, '#250607', 0.99, 0.72, 0.5, 0.99); yan(gloss, '#250607', s.bas + 0.05, s.bas + 2.4, 0.6, 0.98, 0.1);
      uc(false, stop, STOP, 0.96, 0.75, 0.68, 0.94, 0.2); egzoz(6.6, 0.6); plaka(false, 0.55); plaka(true, 0.24);
      yan(detail, PLASTIK, s.arka + f.R, s.on - f.R, 0, 0.17, 0.16, 6);
      const y = f.tavan + 0.75, z = f.kesit(-10)[3][0] - 0.3;
      for (const k of [-1, 1]) { gloss.push([box(-10.5, y, z * k, 20, 0.4, 0.55), '#7f868d']); for (const x of [-20, -10.5, -1]) detail.push([box(x, y - 0.6, z * k, 1.2, 1.2, 0.5), KOYU]); }
      paint.push([new T.BoxGeometry(2.2, 0.4, 13).rotateZ(0.1).translate(-22.2, 21.15, 0), '#ffffff']);
    } else if (veh === 5) {
      izgara(0.56, 0.2, 0.62, 4, '#2b2f35');
      far(0.985, 0.66, 0.66, 0.86, 5.2); uc(true, glow, ON, 0.96, 0.68, 0.68, 0.72, 0.2); mercek(0.84, 0.78, 0.4); mercek(0.74, 0.78, 0.4);
      uc(true, detail, KOYU, 0.94, 0.66, 0.12, 0.4); uc(true, detail, PLASTIK, 1, 0, -0.03, 0.06, 0.6);
      uc(false, gloss, '#1a0506', 0.985, 0, 0.7, 0.86); uc(false, stop, STOP, 0.97, 0, 0.75, 0.8, 0.2); yan(stop, STOP, s.bas + 0.1, s.bas + 3, 0.76, 0.81, 0.12);
      uc(false, detail, KOYU, 0.9, 0, 0.02, 0.3); for (const z of [2, 4.6]) cift(detail, PLASTIK, s.bas - 0.3, s.alt + 1, z, 1.8, 1.7, 0.22);
      egzoz(6.6, 0.8); plaka(false, 0.5);
      yama(detail, KOYU, 3, 2, (a, b) => f.yan(lerp(8.4, 10.2, a), lerp(0.42, 0.68, b)), [0, 0, 1], 0.12);   // ön çamurluk arkasındaki hava çıkışı
      for (const k of [-1, 1]) for (const x of [10.5, 12]) detail.push([box(x, f.ustY(x, 3.6) + 0.12, 3.6 * k, 0.9, 0.16, 2.6), KOYU]);
      paint.push([new T.BoxGeometry(2.6, 0.4, 17.4).rotateZ(-0.3).translate(s.bas + 1.6, 11.9, 0), '#ffffff']);
      yan(detail, KOYU, -8.6, 10.2, -0.04, 0.05, 0.42, 5);
    } else if (veh === 6) {
      izgara(0.5, 0.18, 0.66, 4, '#2b2f35');
      far(0.985, 0.58, 0.6, 0.86, 3.6); uc(true, glow, ON, 0.96, 0.6, 0.79, 0.83, 0.2); mercek(0.8, 0.71, 0.55);
      uc(true, detail, KOYU, 0.92, 0.62, 0.12, 0.42); mercek(0.77, 0.27, 0.5); uc(true, detail, PLASTIK, 1, 0, -0.03, 0.08, 0.7);
      uc(false, gloss, '#250607', 0.985, 0.62, 0.62, 0.94); uc(false, stop, STOP, 0.96, 0.66, 0.68, 0.84, 0.2); yan(stop, STOP, s.bas + 0.1, s.bas + 2, 0.7, 0.86, 0.14);
      uc(false, detail, KOYU, 0.94, 0, 0.02, 0.32); egzoz(5.6, 0.8); plaka(false, 0.55);
      paint.push([top(11.6, 11.7, 0, 3.4, 1, 3.6), '#ffffff']); detail.push([box(14.4, 12, 0, 0.7, 0.8, 5), KOYU]); // kaput hava girişi
      for (const z of [-6.4, 6.4]) detail.push([box(-19.6, 15.9, z, 1.6, 3, 0.4), KOYU]);
      paint.push([new T.BoxGeometry(4.4, 0.4, 17.6).rotateZ(-0.1).translate(-20.4, 17.4, 0), '#ffffff']); cift(detail, KOYU, -20.4, 17.2, 8.8, 4.6, 1.8, 0.25);
      for (const a of [s.on, s.arka]) cift(detail, PLASTIK, a - f.R - 0.4, 2.6, s.w * 0.86, 0.3, 3, 3); // paçalık
      yan(detail, KOYU, s.arka + f.R, s.on - f.R, -0.04, 0.06, 0.45, 5);
    } else if (veh === 7) {
      far(0.985, 0.52, 0.8, 0.94, 4.6); uc(true, glow, ON, 0.96, 0.54, 0.89, 0.93, 0.2);
      uc(true, detail, KOYU, 0.95, 0.5, 0.12, 0.6); uc(true, detail, KOYU, 0.4, 0, 0.1, 0.4); uc(true, detail, PLASTIK, 1, 0, -0.05, 0.08, 0.9);
      uc(false, detail, KOYU, 0.97, 0, 0.44, 0.92); uc(false, stop, STOP, 0.97, 0, 0.82, 0.87, 0.2); yan(stop, STOP, s.bas + 0.1, s.bas + 2, 0.83, 0.88, 0.12);
      uc(false, detail, KOYU, 0.95, 0, -0.02, 0.34); for (const z of [1.4, 3.6, 5.8, 8]) cift(detail, PLASTIK, s.bas - 0.6, s.alt + 1.3, z, 2.6, 2.4, 0.22);
      gloss.push([boru(0.95, 1.8).rotateZ(Math.PI / 2).translate(s.bas - 0.4, 6.4, 1.3), KROM], [boru(0.95, 1.8).rotateZ(Math.PI / 2).translate(s.bas - 0.4, 6.4, -1.3), KROM]);
      yama(detail, KOYU, 4, 2, (a, b) => f.yan(lerp(-9.4, -4.8, a), lerp(0.16 + 0.34 * a, 0.8, b)), [0, 0, 1], 0.14); // motorun yan hava girişi
      yan(detail, KOYU, -8.8, 10, -0.05, 0.07, 0.5, 5);
      for (const x of [-7.6, -9.4, -11.2, -13]) detail.push([new T.BoxGeometry(1, 0.16, 8.6).rotateZ(0.34).translate(x, f.ustY(x, 1) + 0.22, 0), KOYU]);
      detail.push([new T.BoxGeometry(3, 0.35, 18.4).rotateZ(-0.1).translate(s.bas + 1.2, 12.3, 0), KOYU]); for (const z of [-5, 5]) detail.push([box(s.bas + 1.6, 11.4, z, 1.6, 1.8, 0.4), KOYU]);
    } else {
      izgara(0.62, 0.42, 0.9, 5, '#8d949c');
      far(0.985, 0.66, 0.5, 0.88, 2.6); uc(true, glow, ON, 0.95, 0.68, 0.52, 0.57, 0.2); mercek(0.82, 0.72, 0.75);
      uc(true, gloss, '#a9afb6', 1, 0, 0.08, 0.32, 0.6); uc(true, detail, KOYU, 0.5, 0, 0.13, 0.25, 0.72);
      uc(false, gloss, '#a9afb6', 1, 0, 0.04, 0.26, 0.9);
      uc(false, stop, STOP, 0.985, 0.84, 0.42, 0.9, 0.15); yan(stop, STOP, s.bas + 0.1, s.bas + 1.2, 0.45, 0.9, 0.12);
      uc(false, detail, KOYU, 0.8, 0, 0.36, 0.372, 0.08); cift(detail, KOYU, s.bas - 0.35, 12, 0, 0.5, 0.7, 3);
      plaka(false, 0.14); egzoz(7, 0.6);
      yan(detail, PLASTIK, s.arka + f.R, s.on - f.R, -0.12, -0.02, 0.7, 6);
      yan(detail, KOYU, -5.4, -5.1, 0.05, 1, 0.05, 1);
    }

    let isik = null;
    if (police) {
      // Beyaz kapılar, tepe lambası ayağı, ön koruma demiri
      if (s.kapi.length > 2) yan(detail, BEYAZ, s.kapi[2] + 0.15, s.kapi[1] - 0.12, 0.14, 0.99, 0.06, 6); yan(detail, BEYAZ, s.kapi[1] + 0.12, s.kapi[0] - 0.15, 0.14, 0.99, 0.06, 6);
      ust(detail, BEYAZ, s.cam[1] + 0.3, s.cam[2] - 0.3, 0, f.kesit(-3)[3][0], 0.05);
      isik = { x: -3, y: f.tavan + 1.1 / s.ky };
      detail.push([box(isik.x, isik.y - 0.75, 0, 3.2, 0.6, 13.5), KOYU]);
      const p = f.uc(true, 0, 0.3)[0] + 0.7;
      cift(detail, KOYU, p, 6, 3.6, 0.8, 7, 0.8); for (const y of [4.4, 8.4]) detail.push([boru(0.4, 15).rotateX(Math.PI / 2).translate(p + 0.2, y, 0), KOYU]);
    }

    const m = { axF: s.on, axR: s.arka, wz: s.w * s.kz * 0.985 - s.lastik, wr: s.wr, roof: f.tavan * s.ky, isik: isik && { x: isik.x, y: isik.y * s.ky }, l: s.son - s.bas + s.sis, w: s.w * s.kz * 2, stil: veh };
    for (const k in L) m[k] = olcekle(merge(L[k]), s.ky, s.kz);
    cache.set(key, m);
    return m;
  };

  // Park etmiş araba: aynı ölçü ve biçim dili, çok az üçgen. Saf beyaz köşeler boyadır, rengini kopyadan alır
  const PARK = [CARS[2], CARS[3],
    { ky: 0.84, kz: 0.88, w: 10.2, wr: 3.3, on: 13.4, arka: -12.8, alt: 2.2, bas: -20.4, son: 20, omuz: [[-20.4, 10.8], [0, 10.6], [13, 10.1], [20, 8.6]], ust: [[-20.4, 11.4], [-19.6, 13], [-15.5, 17.4], [-8, 18.2], [2, 17.6], [10.4, 11.9], [16, 11], [20, 9]], cam: [-20, -15.5, 1.6, 10.2], yanCam: [-15.5, 6] },
    { ky: 0.8, kz: 0.86, w: 11.6, wr: 3.5, on: 17.3, arka: -15.4, alt: 2.6, bas: -26, son: 25, omuz: [[-26, 13.6], [10, 13.6], [18, 12.8], [25, 11]], ust: [[-26, 14.6], [-25.4, 24.6], [-23, 26], [6, 25.8], [9, 24.8], [17.4, 14.8], [21, 13.6], [25, 11.6]], cam: [-25.9, -25.8, 8.6, 17.2], yanCam: [4.5, 13.5] }];
  const parkCache = new Map();
  K.parkAraba = function (tip, uzak) {
    const key = tip + (uzak ? 'u' : 'y'); if (parkCache.has(key)) return parkCache.get(key);
    const s = PARK[tip], omuz = egri(s.omuz), ust = egri(s.ust), [c0, c1, c2, c3] = s.cam, yc = s.yanCam || [c1 + 0.5, c3 - 3.2], L = [], pos = [], nor = [], col = [], renk = new T.Color();
    const xs = (uzak ? [s.bas, c0, c1, c2, c3, s.son] : [s.bas, s.bas + 1.2, c0, c1, yc[0], (c1 + c2) / 2 - 0.5, (c1 + c2) / 2 + 0.5, c2, yc[1], c3, (c3 + s.son) / 2, s.son - 2.5, s.son]).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.15);
    const en = egri([[s.bas, 0.86], [s.bas + 3, 0.96], [s.bas + 9, 1], [s.son - 9, 1], [s.son - 2.5, 0.94], [s.son, 0.82]]);
    const kes = x => { // alt kenar, bel, omuz, üst köşe, orta
      const W = s.w * en(x), o = omuz(x), u = ust(x), h = Math.max(0.2, u - o), k = clamp((h - 1.4) / 3, 0, 1);
      const l = [[W * 0.93, s.alt], [W, lerp(s.alt, o, 0.5)], [W * 0.94, o], [lerp(W * 0.8, W * 0.86 - h * 0.27, k), lerp(u - 0.15, u - 0.5, k)], [0, u]];
      return uzak ? [l[0], l[2], l[3], l[4]] : l;
    };
    const uc = (P, c, n) => { renk.set(c); P.forEach((p, i) => { pos.push(...p); nor.push(...n[i] || n[0]); col.push(renk.r, renk.g, renk.b); }); };
    const dort = (a, b, c, e, r) => { // dışa bakan düz dörtgen
      const u = b.map((v, i) => v - a[i]), v = e.map((q, i) => q - a[i]), w = c.map((q, i) => q - a[i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (Math.hypot(...n) < 1e-6) n = [w[1] * v[2] - w[2] * v[1], w[2] * v[0] - w[0] * v[2], w[0] * v[1] - w[1] * v[0]];
      const l = Math.hypot(...n) || 1; n = n.map(q => q / l); const o = a.map((q, i) => (q + c[i]) / 2);
      const dis = (n[0] * o[0] * 0.3 + n[1] * (o[1] - 7) + n[2] * o[2]) >= 0, N = [dis ? n : n.map(q => -q)];
      if (dis) { uc([a, b, c], r, N); uc([a, c, e], r, N); } else { uc([a, c, b], r, N); uc([a, e, c], r, N); }
    };
    const K0 = xs.map(kes), yon = (i, j) => { const A = K0[i], B = K0[i + 1]; if (!A || !B || !A[j] || !A[j + 1]) return null; const u = [xs[i + 1] - xs[i], (B[j][1] - A[j][1] + B[j + 1][1] - A[j + 1][1]) / 2, (B[j][0] - A[j][0] + B[j + 1][0] - A[j + 1][0]) / 2], w = [0, A[j + 1][1] - A[j][1], A[j + 1][0] - A[j][0]], n = [u[1] * w[2] - u[2] * w[1], u[0] * -w[2], u[0] * w[1]], l = Math.hypot(...n) || 1; return n.map(q => q / l); };
    // Köşe normali: açısı yakın komşu yüzlerle ortalanır, gövde kıvrımlı görünür, keskin kenar keskin kalır
    const kose = (i, j, n, k) => { const t = [0, 0, 0]; for (const a of [i - 1, i]) for (const b of [j - 1, j]) { const m = a >= 0 && b >= 0 ? yon(a, b) : null; if (m && m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.72) m.forEach((q, e) => { t[e] += q; }); } const l = Math.hypot(...t) || 1; return [t[0] / l, t[1] / l, t[2] / l * k]; };
    for (let i = 0; i < xs.length - 1; i++) {
      const A = K0[i], B = K0[i + 1], x = (xs[i] + xs[i + 1]) / 2, son = A.length - 1;
      for (let j = 0; j < son; j++) for (const k of [1, -1]) {
        const yanCam = j === son - 2 && x > yc[0] && x < yc[1] && (uzak || xs[i + 1] - xs[i] > 1.05), onCam = j === son - 1 && (x > c2 && x < c3 || x > c0 && x < c1);
        const p = (q, X) => [X, q[1], q[0] * k];
        const n = yon(i, j), V = [p(A[j], xs[i]), p(B[j], xs[i + 1]), p(B[j + 1], xs[i + 1]), p(A[j + 1], xs[i])], N = [kose(i, j, n, k), kose(i + 1, j, n, k), kose(i + 1, j + 1, n, k), kose(i, j + 1, n, k)];
        for (const t of k > 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) uc(t.map(q => V[q]), yanCam || onCam ? CAM : '#ffffff', t.map(q => N[q]));
      }
    }
    for (const [x, d] of [[s.bas, -1], [s.son, 1]]) { // ön ve arka yüz, lambalar, plaka
      const q = kes(x), X = x + d * 0.08, o = omuz(x), W = q[0][0], yuz = (y0, y1, z0, z1, r) => dort([X, y0, z0], [X, y1, z0], [X, y1, z1], [X, y0, z1], r);
      for (let j = 0; j < q.length - 1; j++) dort([x, q[j][1], q[j][0]], [x, q[j + 1][1], q[j + 1][0]], [x, q[j + 1][1], -q[j + 1][0]], [x, q[j][1], -q[j][0]], '#ffffff');
      for (const k of [1, -1]) yuz(lerp(s.alt, o, 0.62), lerp(s.alt, o, 0.9), k * W * 0.55, k * W * 0.95, d > 0 ? '#dfe3e2' : '#8f0b0b');
      if (uzak) continue;
      yuz(s.alt + 0.1, lerp(s.alt, o, 0.3), -W * 0.95, W * 0.95, '#1d1e21');
      if (d > 0) yuz(lerp(s.alt, o, 0.5), lerp(s.alt, o, 0.82), -W * 0.45, W * 0.45, '#1d1e21');
      const X2 = X + d * 0.1, y = lerp(s.alt, o, d > 0 ? 0.36 : 0.5); dort([X2, y, -2.9], [X2, y + 1.4, -2.9], [X2, y + 1.4, 2.9], [X2, y, 2.9], '#dcdcd6');
    }
    for (const a of [s.on, s.arka]) for (const k of [1, -1]) {
      const z = s.w * en(a) + 0.1, daire = (r, n, dz, c, y0) => { const P = i => { const t = i / n * Math.PI * 2; return [a + Math.cos(t) * r, Math.max(y0 || 0.05, (s.wr + Math.sin(t) * r) / s.ky), k * (z + dz)]; }; for (let i = 1; i < n - 1; i++) uc(k > 0 ? [P(0), P(i), P(i + 1)] : [P(0), P(i + 1), P(i)], c, [[0, 0, k]]); };
      if (uzak) { daire(s.wr, 5, 0, '#1d1e21'); continue; }
      daire(s.wr + 0.8, 9, 0, '#17181b', s.alt); daire(s.wr, 10, 0.12, '#1f2023'); daire(s.wr * 0.62, 7, 0.24, tip === 3 ? '#3b3f45' : '#9aa0a7');
      L.push([box(a, s.wr * 0.55 / s.ky, k * (z - 2.6), s.wr * 1.3, s.wr * 1.05 / s.ky, 4), '#1d1e21']);
    }
    if (!uzak) for (const k of [1, -1]) L.push([box(c3 - 3.2, omuz(c3 - 3.2) + 1.6, k * (s.w + 0.7), 0.9, 1.6, 2.2), '#1d1e21']);
    const g = merge(L); // merge renk ve normalleri köşelerde tutar
    const kat = (ad, l) => g.setAttribute(ad, new T.Float32BufferAttribute([...g.attributes[ad].array, ...l], 3)); kat('position', pos); kat('normal', nor); kat('color', col); olcekle(g, s.ky, s.kz);
    g.l = s.son - s.bas; g.w = s.w * s.kz * 2; g.h = Math.max(...s.ust.map(p => p[1])) * s.ky; parkCache.set(key, g); return g;
  };
  // Trafik konisi: turuncu, beyaz bantlı, kare tabanlı
  K.koni = function () {
    const k = (r0, r1, y0, y1, c) => [new T.CylinderGeometry(r1, r0, y1 - y0, 8, 1, true).translate(0, (y0 + y1) / 2, 0), c];
    return merge([[box(0, 0.4, 0, 5.4, 0.8, 5.4), '#c9410f'], k(2, 1.4, 0.8, 3.4, '#f2590f'), k(1.4, 1, 3.4, 5.2, '#f3f0e8'), k(1, 0.45, 5.2, 7.8, '#f2590f')]);
  };

  // Tekerlek: yanağı yuvarlak lastik, içe gömülü jant, fren diski. Dış yüz +Z
  const JANT = [{ n: 10, c: '#3a3f46', e: 0.42 }, { n: 5, c: '#aab0b7', e: 1.15 }, { n: 7, c: '#c3c8ce', e: 0.7 }, { n: 6, c: '#8f959c', e: 0.95 }, { n: 6, c: '#4a4f56', e: 1.2 }, { n: 5, c: '#8a9098', e: 0.8 }, { n: 8, c: '#e6e7e4', e: 0.6 }, { n: 5, c: '#24272c', e: 0.95 }];
  const teker = new Map();
  K.carWheel = function (veh) {
    if (teker.has(veh)) return teker.get(veh);
    const r = CARS[veh].wr, j = r * (CARS[veh].arazi ? 0.68 : 0.78), q = JANT[veh], list = [];
    const don = (p, n) => new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), n).rotateX(Math.PI / 2);
    const lastik = don([[r * 0.8, -1.65], [r * 0.95, -1.6], [r, -1], [r, 1], [r * 0.96, 1.55], [r * 0.9, 1.7], [j, 1.55]], 18);
    list.push([lastik, '#101114']);
    list.push([don([[j, 1.58], [j * 0.92, 1.45], [j * 0.9, 0.4]], 18), q.c], [new T.CircleGeometry(j * 0.92, 12).translate(0, 0, 0.4), '#090a0c'], [new T.CircleGeometry(r * 0.82, 10).rotateY(Math.PI).translate(0, 0, -1.6), '#0c0d0f']);
    list.push([new T.CircleGeometry(j * 0.66, 14).translate(0, 0, 0.6), '#7b7f84']);
    list.push([boru(j * 0.24, 0.7, 8).rotateX(Math.PI / 2).translate(0, 0, 1.05), q.c], [new T.CircleGeometry(j * 0.12, 6).translate(0, 0, 1.45), KOYU]);
    for (let i = 0; i < q.n; i++) {
      const g = box(0, j * 0.55, 1.12, q.e, j * 0.82, 0.45), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) > j * 0.5) p.setZ(k, p.getZ(k) + 0.2); else p.setX(k, p.getX(k) * 0.75);
      list.push([g.rotateZ(i * Math.PI * 2 / q.n), q.c]);
    }
    const g = olcekle(merge(list), 1, CARS[veh].lastik / 1.7); teker.set(veh, g);
    return g;
  };
})(window.K = window.K || {});
