// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Bot sürücüler. Sadece hostta çalışır ve yalnızca direksiyon ile gaz üretir;
// fizik, hız ve araç özellikleri oyuncularla aynıdır.
(function (K) {
  'use strict';
  const C = K.CFG, DT = C.TICK * 2, clamp = K.clamp;
  const hyp = Math.hypot, aim = (c, x, y) => K.angDiff(Math.atan2(y - c.y, x - c.x), c.a);

  // Her botun huyu farklı: şeridi, dikkati, tepki süresi
  function mind(game, p) {
    if (p.ai && p.ai.round === game.round) return p.ai;
    return p.ai = {
      round: game.round, late: 4 + Math.floor(Math.random() * 6), queue: [], lane: Math.random() * 2 - 1,
      nap: 4 + Math.random() * 8, napLeft: 0, slow: 0, back: 0, side: 1, seg: 0, path: null, node: null, next: null, lost: 0
    };
  }

  // ---------- Pist ----------
  // Uçtaki meydanda sağdan girip sola dönen yarım çember: karşı duvara dayanmadan geri dönülür
  const YAY = [[-400, 12], [-290, 45], [-190, 90], [-100, 110], [-20, 80], [10, 0], [-20, -80], [-100, -110], [-190, -90], [-290, -45], [-400, -12]];
  function donus(path, yol) {
    const e = yol[0], o = yol[1], n = hyp(e.x - o.x, e.y - o.y) || 1, x = (e.x - o.x) / n, y = (e.y - o.y) / n;
    path.pop(); YAY.forEach(([u, v], i) => path.push({ x: e.x + x * u - y * v, y: e.y + y * u + x * v, pay: 60, uc: !i }));
  }

  // Takımın baştan sona izleyeceği orta çizgi ve her kontrol noktasının çizgideki yeri
  function makePath(map, team) {
    const f2f = map.mode === 'yuzyuze', legs = f2f ? C.F2F_LEGS : 1, path = [], cizgi = sol => {
      // Her çatalda kolunu seçer: üçte biri hızlı ama dar olana girer. Yüz Yüze'de kendi sağına girer, arada şaşırır
      const line = map.line.slice();
      for (const f of (map.forks || []).slice().reverse()) if (f2f ? (Math.random() < 0.12) !== sol : Math.random() < 0.35) line.splice(f.from, f.n, ...f.quick);
      return line;
    };
    let line = cizgi(false);
    for (let l = 0, f = !team; l < legs; l++, f = !f) {
      if (f2f) line = cizgi(!f);
      const yol = f ? line : line.slice().reverse();
      if (l) donus(path, yol);   // yalnız Yüz Yüze'de birden çok geçiş var
      for (const q of l ? yol.slice(1) : yol) {
        const o = path[path.length - 1];
        if (!o || o.x !== q.x || o.y !== q.y) path.push(q);
      }
    }
    const a = path[path.length - 2], b = path[path.length - 1], n = hyp(b.x - a.x, b.y - a.y) || 1;
    path.push({ x: b.x + (b.x - a.x) / n * 300, y: b.y + (b.y - a.y) / n * 300 });
    let j = 0;
    path.at = map.routes[team].map((c, i, l) => {
      if (f2f && i && i < l.length - 1 && c.cizgi) return j = path.findIndex((q, k) => k > j && q.uc);
      for (; j < path.length - 1; j++) {
        const p = path[j], q = path[j + 1], u = hyp(c.x - p.x, c.y - p.y), w = hyp(c.x - q.x, c.y - q.y);
        if (u < 1 || (u + w - hyp(q.x - p.x, q.y - p.y) < 0.01 && w > 1)) return j;
      }
      return path.length - 2;
    });
    return path;
  }

  // Yüz Yüze: önündekileri yol boyunca yerleştirir, aralarından en rahat geçilen şeridi seçer.
  // Karşıdan gelenle kimin hangi yanda olduğuna bakılır: iki sürücü de aynı kararı verir, birbirine doğru kaçmaz
  function yanGec(game, p, ai, P, seg, tt, speed, q, istek, things) {
    const c = p.car, X = P[seg + 1].x - P[seg].x, Y = P[seg + 1].y - P[seg].y, L = hyp(X, Y) || 1, bakis = Math.max(420, speed * 1.9);
    // Noktanın yol boyunca uzaklığı (s) ve çizgiye göre yanı (t)
    const yeri = (x, y) => {
      let s0 = -tt * L, iyi = null, d = 170 * 170;
      for (let k = seg; k < P.length - 1 && s0 < bakis; k++) {
        const dx = P[k + 1].x - P[k].x, dy = P[k + 1].y - P[k].y, l = hyp(dx, dy) || 1, u = clamp(((x - P[k].x) * dx + (y - P[k].y) * dy) / (l * l), 0, 1), e = (P[k].x + dx * u - x) ** 2 + (P[k].y + dy * u - y) ** 2;
        if (e < d) { d = e; iyi = { s: s0 + l * u, t: ((x - P[k].x) * -dy + (y - P[k].y) * dx) / l, ux: dx / l, uy: dy / l }; }
        s0 += l;
      }
      return iyi;
    };
    const ben = ((c.x - P[seg].x) * -Y + (c.y - P[seg].y) * X) / L, cesur = ai.cesur === undefined ? ai.cesur = Math.random() : ai.cesur, tehlike = [], yan = ai.yan || (ai.yan = new Map());
    for (const o of things) { const e = yeri(o.x, o.y); if (e && e.s > -10) tehlike.push({ t: e.t, en: o.r + 26, g: clamp(1.3 - e.s / 500, 0.3, 1) * 3 }); }
    for (const e of game.players.values()) if (e !== p && e.car && !e.car.fall && !e.car.done && !e.car.ghost) {
      const o = e.car; if (hyp(o.x - c.x, o.y - c.y) > bakis) { yan.delete(e.id); continue; }
      const y = yeri(o.x, o.y); if (!y || y.s < 12) { yan.delete(e.id); continue; }
      const ileri = o.vx * y.ux + o.vy * y.uy, kapanma = speed - ileri, sure = y.s / Math.max(kapanma, 40);
      if (kapanma < 15 || sure > 2) continue;
      const kay = clamp((o.vy * y.ux - o.vx * y.uy) * Math.min(sure, 0.5), -40, 40), karsi = ileri < -40;
      // Yan bir kez seçilir ve geçene kadar değişmez; ancak karşıdaki iyice kapatırsa yeniden bakılır
      let k = 0;
      if (karsi) { k = yan.get(e.id) || (ben - y.t > -16 ? 1 : -1); if (k * (ben - y.t) < -34) k = -k; yan.set(e.id, k); }
      tehlike.push({ t: y.t + kay, en: karsi ? 26 + cesur * 14 : 26, g: karsi ? clamp(2.4 - sure, 0.4, 2) * 2 : 0.8, k });
    }
    let iyi = clamp(istek, -q.pay, q.pay), en = 1e9;
    if (!tehlike.length) return iyi;
    for (let o = -q.pay; o <= q.pay + 0.1; o += q.pay / 9) {
      let m = Math.abs(o - istek) * 0.008 + Math.abs(o - ben) * 0.006;
      for (const e of tehlike) { const d = e.k ? e.k * (o - e.t) : Math.abs(o - e.t); if (d < e.en) m += e.g * Math.min(2.2, (e.en - d) / e.en); }
      if (m < en) { en = m; iyi = o; }
    }
    return iyi;
  }

  function race(game, p, ai) {
    const c = p.car, map = game.map, P = ai.path || (ai.path = makePath(map, c.team));
    let from = P.at[c.cp], to = Math.max(from, P.at[Math.min(c.cp + 1, P.at.length - 1)]);
    // Meydandaki yayın gidişi ile dönüşü yan yana: kestirme sayılmasın diye çizgide yalnız ileriye bakılır
    if (map.mode === 'yuzyuze') { if (ai.seg >= P.at[Math.max(0, c.cp - 2)] && ai.seg <= to && c.ghost < (map.hayalet || C.GHOST_TIME) - 0.1) from = ai.seg; to = Math.min(to, from + 2); }
    let best = 1e18, seg = from, tt = 0;
    for (let k = from; k <= to; k++) {
      const dx = P[k + 1].x - P[k].x, dy = P[k + 1].y - P[k].y, t = clamp(((c.x - P[k].x) * dx + (c.y - P[k].y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const d = (c.x - P[k].x - dx * t) ** 2 + (c.y - P[k].y - dy * t) ** 2;
      if (d < best - 1) { best = d; seg = k; tt = t; }
    }
    ai.seg = seg;
    const ahead = m => {
      let k = seg, t = tt;
      for (; k <= P.length - 2; k++, t = 0) {
        const l = hyp(P[k + 1].x - P[k].x, P[k + 1].y - P[k].y);
        if (l * (1 - t) >= m || k === P.length - 2) { t = Math.min(1, t + m / l); break; }
        m -= l * (1 - t);
      }
      const dx = P[k + 1].x - P[k].x, dy = P[k + 1].y - P[k].y, l = hyp(dx, dy) || 1;
      return { x: P[k].x + dx * t, y: P[k].y + dy * t, ux: dx / l, uy: dy / l, b: P[k + 1].b || 0, pay: Math.min(P[k].pay || 90, P[k + 1].pay || 90) };
    };
    const speed = hyp(c.vx, c.vy), q = ahead(80 + speed * 0.2), spec = K.SPECS[K.cleanVeh(c.veh)];
    const f2f = map.mode === 'yuzyuze';
    // Yüz Yüze'de herkes kendi sağından gider, parkurda herkesin şeridi başka
    let off = f2f ? 21 + ai.lane * 12 : ai.lane * 24;
    const things = [], bolum = K.bolum(map, c);
    // Yolun kenarındaki hızlandırıcıya, kendi tarafındaysa yönelir
    for (const o of map.pads) if (Math.abs(o.k - bolum) <= 1) {
      const s = (o.x - c.x) * q.ux + (o.y - c.y) * q.uy, t = (o.x - q.x) * -q.uy + (o.y - q.y) * q.ux;
      if (s > 20 && s < 420 && Math.abs(t) > 40 && Math.abs(t) < 110 && t * ai.lane > 0) off = t * 0.85;
    }
    for (const o of map.circles) {
      const d = hyp(o.x - c.x, o.y - c.y);
      if (d < 560 && Math.abs(o.k - bolum) <= 1) things.push(K.circleAt(o, game.time + d / Math.max(speed, 120)));
    }
    if (f2f) off = yanGec(game, p, ai, P, seg, tt, speed, q, off, things);
    let close = 1e9;
    if (!f2f) for (const o of things) {
      const dx = o.x - c.x, dy = o.y - c.y, s = dx * q.ux + dy * q.uy;
      if (s < 5 || s > 360 || s > close) continue;
      const t = (o.x - q.x) * -q.uy + (o.y - q.y) * q.ux, need = o.r + 34;   // engelin çizgiye göre yanı
      if (Math.abs(t - off) < need) { close = s; off = t + (off >= t ? need : -need); if (Math.abs(off) > 78) off = t - Math.sign(off) * need; }
    }
    const a = aim(c, q.x - q.uy * off, q.y + q.ux * off);
    // İlerideki virajın kaldıracağı hıza, frene yetecek mesafeden başlayarak in
    let gas = Math.abs(a) > 1 && speed > 150 ? -0.6 : 1, once = q;
    for (let d = 170; d < 260 + speed * speed / (C.BRAKE * 1.5); d += 110) {
      const u = ahead(d), kivrim = Math.abs(K.angDiff(Math.atan2(u.uy, u.ux), Math.atan2(once.uy, once.ux))) / 110; once = u;
      if (kivrim < 2e-4) continue;
      const izin = Math.sqrt((C.GRIP * 0.95 * spec.corner + C.GRAVITY * 0.8 * u.b) / kivrim + 1.4 * C.BRAKE * spec.brake * Math.max(0, d - 130));
      if (speed > izin) gas = Math.min(gas, speed > izin * 1.06 ? -0.8 : 0);
    }
    // Yüz Yüze'de her botun temposu başkadır: sürü dağılır, yolda karşı karşıya gelinir
    if (f2f && gas > 0 && speed > C.V_RACE * (1 - 0.18 * (ai.tempo === undefined ? ai.tempo = Math.random() : ai.tempo))) gas = 0;
    // Çok öne geçen bot gazı kısar; geride kalan hızlanmaz, hile yok
    const people = [...game.players.values()].filter(o => !o.bot && o.online && o.car && !o.car.done);
    if (gas > 0 && people.length) {
      const lead = K.raceProgress(c, map) - Math.max(...people.map(o => K.raceProgress(o.car, map)));
      if (lead > 1) gas = clamp(1 - (lead - 1) * 0.2, 0.62, 1);
    }
    return [clamp(a * 3, -1, 1), gas];
  }

  // ---------- Sumo ----------
  function sumo(game, p, ai) {
    // Hesap güvenli alanın ortasına göre yapılır; Kayan'da biraz sonraki orta alınır
    const map = game.map, el = game.elapsed, orta = K.sumoMerkez(map, el + 1), X = orta.x, Y = orta.y, yerel = o => ({ x: o.x - X, y: o.y - Y, a: o.a, vx: o.vx, vy: o.vy });
    const c = yerel(p.car), R = K.sumoRadius(el), speed = hyp(c.vx, c.vy), hole = (map.hole || 0) * R, at = Math.atan2(c.y, c.x), r = hyp(c.x, c.y) || 1;
    const huy = ai.sumo || (ai.sumo = { sabir: Math.random() < 0.4, kurnaz: 0.3 + Math.random() * 0.5, hedef: 0, pusu: 2 + Math.random() * 3, kac: 0, kacYon: 1, gelen: 0 });
    // Halkada güvenli yer orta çizgi: oraya gidiş yönünde biraz ileriden katılır
    const ring = t => [Math.cos(t) * (R + hole) / 2, Math.sin(t) * (R + hole) / 2], saat = c.x * Math.sin(c.a) - c.y * Math.cos(c.a) < 0 ? -1 : 1;
    const home = hole ? ring(at + saat * 0.6) : [0, 0];

    let foe = null, kim = 0, d = 1e9, alive = 1;
    for (const o of game.players.values()) if (o !== p && o.car && !o.car.fall && !o.car.out) {
      alive++;
      // Kenara yakın olan çekici; başkasının peşinde olduğu rakip daha az, herkes aynı arabaya yığılmasın
      let q = yerel(o.car), m = hyp(q.x - c.x, q.y - c.y) - hyp(q.x, q.y) * 0.5 - (huy.hedef === o.id ? 50 : 0);
      for (const b of game.players.values()) if (b !== p && b !== o && b.ai && b.ai.sumo && b.ai.sumo.hedef === o.id && b.car && !b.car.fall && !b.car.out) m += 60;
      if (!K.sumoFloor(map, o.car.x, o.car.y, el + 1)) m += 400;
      if (m < d) { d = m; foe = q; kim = o.id; }
    }
    huy.hedef = kim;
    const fr = foe ? hyp(foe.x, foe.y) || 1 : 1, gap = foe ? hyp(foe.x - c.x, foe.y - c.y) : 1e9;

    // Hızlandıkça daha uzağa bakar: durma yolu hızın karesiyle uzar. Önünde itecek rakip varken ve son düelloda gözü karadır
    const on = gap < 95 && Math.abs(aim(c, foe.x, foe.y)) < 0.4, uz = on || R < 280 || alive < 3 ? 0.5 : Math.max(0.5, 0.3 + speed / 320), nx = c.x + c.vx * uz, ny = c.y + c.vy * uz, edge = hyp(nx, ny), out = c.x * c.vx + c.y * c.vy > 0;
    const inside = hole && edge < hole + 34, soon = !K.sumoFloor(map, c.x + X, c.y + Y, el + 1.8) || !K.sumoFloor(map, nx + X, ny + Y, el + 0.9);
    if (edge > R - 34 || inside || soon) {   // bu hızla düşecek: güvenli yere dön, boşluğa gidiyorsa frene bas
      const a = aim(c, home[0], home[1]);
      return [clamp(a * 3, -1, 1), (inside ? !out : out) && Math.abs(a) > 0.5 && speed > 70 ? -1 : 1];
    }
    if (!foe) return [clamp(aim(c, 0, 0) * 2, -1, 1), 0.4];

    // Pusu: üstüne hızla gelen varsa ve arkası kenarsa yana kaçar, gelen boşa düşer
    if (huy.kac > 0) { huy.kac -= DT; return [huy.kacYon, 1]; }
    let gelen = 0;
    if (R - r < 190 && !hole) for (const o of game.players.values()) if (o !== p && o.car && !o.car.fall && !o.car.out) {
      const q = yerel(o.car), dx = c.x - q.x, dy = c.y - q.y, m = hyp(dx, dy) || 1, hiz = ((q.vx - c.vx) * dx + (q.vy - c.vy) * dy) / m;
      if (m < 210 && hiz > 100 && m / hiz < 1 && hyp(q.x, q.y) < r) {
        gelen = o.id;
        if (huy.gelen !== o.id && Math.abs(aim(c, q.x, q.y)) > 0.5 && Math.random() < huy.kurnaz * (alive < 3 ? 0.4 : 1)) {
          const yan = Math.cos(c.a) * dy - Math.sin(c.a) * dx; huy.kac = 0.35 + Math.random() * 0.25; huy.kacYon = yan > 0 ? -1 : 1;
        }
      }
    }
    huy.gelen = gelen;

    // Sabırlı bot kalabalıkta içeride dolanır, açık veren olunca saldırır
    if (huy.sabir && alive > 3 && !hole && !map.segments.length) {
      if (huy.pusu > 0 && !(gap < 280 && fr > r + 25)) {
        huy.pusu -= DT; const q = at + saat * 0.8, w = aim(c, Math.cos(q) * R * 0.3, Math.sin(q) * R * 0.3);
        return [clamp(w * 3, -1, 1), speed > 110 ? 0 : 0.7];
      }
      if (huy.pusu <= 0) huy.pusu = -1; else huy.pusu = Math.max(huy.pusu, 0.8);
    }

    // Rakibin iç tarafından gelirse darbe onu dışarı atar
    const t = clamp(gap / 260, 0, 0.7);
    if (hole) {   // arada boşluk varsa halkanın çevresinden dolan
      const dx = foe.x - c.x, dy = foe.y - c.y, u = clamp(-(c.x * dx + c.y * dy) / (gap * gap || 1), 0, 1);
      if (hyp(c.x + dx * u, c.y + dy * u) < hole + 40) {
        const q = ring(at + clamp(K.angDiff(Math.atan2(foe.y, foe.x), at), -0.7, 0.7)), w = aim(c, q[0], q[1]);
        return [clamp(w * 3, -1, 1), Math.abs(w) > 1.3 && speed > 120 ? -0.4 : 0.8];
      }
    }
    const inner = gap > 110 && r > fr && fr - 60 > hole + 30 ? 60 : 0;
    const a = aim(c, foe.x + foe.vx * t - foe.x / fr * inner, foe.y + foe.vy * t - foe.y / fr * inner);
    // Kalabalık başlangıçta tam hızla dalmaz: ilk saniyelerde kimse ne olduğunu anlamadan elenmesin
    const yavas = el < 8 && alive > 5 && speed > 120;
    return [clamp(a * 3, -1, 1), Math.abs(a) > (alive < 3 ? 1 : 1.3) && speed > 110 ? -0.4 : yavas ? 0 : 1];
  }

  // ---------- Şehir ----------
  const open = (map, x1, y1, x2, y2) => {   // arada bina yoksa true
    const n = Math.ceil(hyp(x2 - x1, y2 - y1) / 22);
    for (let i = 1; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
      for (const b of map.rects) if (x > b.x - 21 && x < b.x + b.w + 21 && y > b.y - 21 && y < b.y + b.h + 21) return false;
    }
    return true;
  };

  // Her kavşağın komşuları: arası açık olan en yakın kavşaklar, dört yönde birer tane
  const roads = new WeakMap();
  function around(map, node) {
    if (!roads.has(map)) roads.set(map, map.crossings.map((a, i) => {
      const side = [null, null, null, null];
      map.crossings.forEach((b, j) => {
        const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy), k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : (dy > 0 ? 2 : 3);
        if (i !== j && d < map.pitch * 1.6 && (!side[k] || d < side[k].d) && open(map, a.x, a.y, b.x, b.y)) side[k] = { j, d };
      });
      return side.filter(Boolean).map(o => o.j);
    }));
    return roads.get(map)[node];
  }

  function nearest(map, x, y) {
    let best = 0, d = 1e18;
    map.crossings.forEach((q, i) => { const m = (q.x - x) ** 2 + (q.y - y) ** 2; if (m < d) { d = m; best = i; } });
    return best;
  }
  // Sokakta yürüme uzaklığı: ızgarada yatay + dikey
  const street = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  function pick(map, c, from, prev, score) {
    let best = from, top = -1e18;
    for (const n of around(map, from)) {
      const q = map.crossings[n], o = map.crossings[from];
      const dir = Math.atan2(q.y - o.y, q.x - o.x), was = prev === null ? c.a : Math.atan2(o.y - map.crossings[prev].y, o.x - map.crossings[prev].x);
      const v = score(q, n) - Math.abs(K.angDiff(dir, was)) * 180 - (n === prev ? 430 : 0);
      if (v > top) { top = v; best = n; }
    }
    return best;
  }

  // Gideceği yönde park etmiş araba varsa yanından geçecek kadar kırar
  function kacin(map, c, a) {
    const cos = Math.cos(c.a + a), sin = Math.sin(c.a + a), bak = 90 + hyp(c.vx, c.vy) * 0.45;
    let yakin = bak, ek = 0;
    K.parkYakin(map, c.x, c.y, bak, q => {
      const dx = q.x - c.x, dy = q.y - c.y, on = dx * cos + dy * sin, yan = dy * cos - dx * sin, en = 28 + 14 * Math.abs(Math.sin(q.a) * cos - Math.cos(q.a) * sin);
      if (on < 12 || on > yakin || Math.abs(yan) > en) return;
      yakin = on; ek = Math.atan2(en + 4 - Math.abs(yan), Math.max(on - 20, 24)) * (yan > 0 ? -1 : 1);
    });
    return a + clamp(ek, -0.7, 0.7);
  }

  // Hırsız, yolunu kapatan polisin boş kalan yanından sıyrılır
  function siyril(map, c, a, cops) {
    const cos = Math.cos(c.a + a), sin = Math.sin(c.a + a), bak = 110 + hyp(c.vx, c.vy) * 0.8;
    let yakin = bak, ek = 0;
    for (const o of cops) {
      const dx = o.x + o.vx * 0.25 - c.x, dy = o.y + o.vy * 0.25 - c.y, on = dx * cos + dy * sin, yan = dy * cos - dx * sin;
      if (on < 15 || on > yakin || Math.abs(yan) > 62) continue;
      let y = yan > 0 ? -1 : 1;
      if (!open(map, c.x, c.y, o.x - sin * y * 66, o.y + cos * y * 66)) y = -y;
      yakin = on; ek = y * Math.atan2(66 - yan * -y, Math.max(on - 20, 40));
    }
    return a + clamp(ek, -0.8, 0.8);
  }

  function city(game, p, ai) {
    const c = p.car, map = game.map, X = map.crossings, speed = hyp(c.vx, c.vy), thief = p.id === game.runnerId;
    const run = game.players.get(game.runnerId), cops = game.cops().map(o => o.car);
    let score;
    if (thief) {
      // Polislerin uzak kaldığı, haritanın ucuna sıkışmayan sokağı seç
      const m = map.size / 2;
      score = q => {
        const d = cops.map(o => street({ x: o.x + o.vx * 0.6, y: o.y + o.vy * 0.6 }, q)).sort((a, b) => a - b);
        return Math.min(d[0] === undefined ? 3300 : d[0], 2500) + 0.25 * Math.min(d[1] === undefined ? 2500 : d[1], 2500) - hyp(q.x - m, q.y - m) * 0.22
          - (cops.some(o => street(o, q) < street(c, q)) ? 1300 : 0);   // polis oraya önce varır
      };
    } else {
      if (!run || !run.car) return [0, 0];
      const t = run.car, gap = hyp(t.x - c.x, t.y - c.y), lead = clamp(gap / 560, 0, 1.1);
      const near = { x: t.x + t.vx * lead * 0.6, y: t.y + t.vy * lead * 0.6 };
      // En yakın bir iki bot kovalar, ötekiler uzakta bekler; hepsi birden sıkıştırınca kaçış kalmıyor
      const rank = [...game.players.values()].filter(o => o !== p && o.bot && o.car && o.id !== run.id && hyp(o.car.x - t.x, o.car.y - t.y) < gap).length, far = rank >= C.BOT_HUNT[Math.min(cops.length, C.BOT_HUNT.length) - 1];
      // İş bölümü: biri arkadan kovalar, sıradaki önünü keser ve öteki sokaktan sarar
      const hiz = hyp(t.vx, t.vy), ux = hiz > 60 ? t.vx / hiz : Math.cos(t.a), uy = hiz > 60 ? t.vy / hiz : Math.sin(t.a), onde = (c.x - t.x) * ux + (c.y - t.y) * uy;
      const kes = far ? rank < C.BOT_HUNT[Math.min(cops.length, C.BOT_HUNT.length) - 1] + (cops.length > 4 ? 1 : 0) : rank === 1;
      if (kes && onde > 260 && gap < 650 && open(map, c.x, c.y, t.x, t.y)) {   // yolunu kapatır: çizgisine girip ağırlaşır
        ai.node = null;
        const a = kacin(map, c, aim(c, t.x + ux * onde * 0.6, t.y + uy * onde * 0.6));
        return [clamp(a * 2.6, -1, 1), speed > 190 ? -0.7 : speed > 150 ? 0 : 1];
      }
      if (!far && !(kes && onde < -220 && hiz > 150) && gap < 1700 && open(map, c.x, c.y, near.x, near.y)) {   // görüyorsa doğrudan üstüne
        ai.node = null;
        const yan = rank && gap > 90 ? (rank % 2 ? 46 : -46) : 0;   // ikinci ve üçüncü bot hırsızın iki yanına gelir
        const a = kacin(map, c, aim(c, near.x - uy * yan, near.y + ux * yan));
        return [clamp(a * 2.6, -1, 1), Math.abs(a) > 1 && speed > 200 ? -0.6 : gap < 60 && speed > hyp(t.vx, t.vy) + 60 ? 0 : 1];
      }
      // Herkes aynı yerden gelmesin: bazıları hırsızın gideceği yeri keser
      const s = kes ? 2.6 : far ? 0 : (1 + ai.lane) * 1.1, cut = { x: clamp(t.x + t.vx * s, 0, map.size), y: clamp(t.y + t.vy * s, 0, map.size) };
      // Kesen bot hırsızın arkasındaki sokağa girmez, yan sokaktan öne geçer
      const iz = q => { const x = q.x - t.x, y = q.y - t.y; return Math.abs(y * ux - x * uy) < 150 && x * ux + y * uy < 300; };
      score = q => -street(q, cut) - (kes ? (iz(q) ? 700 : 0) : far && hyp(q.x - t.x, q.y - t.y) < C.BOT_KEEP ? 4000 : 0);
    }
    ai.lost += DT;
    if (ai.node === null || ai.lost > 5) {   // sokağa çık: en yakın, önü açık kavşak
      const near = nearest(map, c.x, c.y), all = [near, ...around(map, near)].filter(n => open(map, c.x, c.y, X[n].x, X[n].y));
      let top = -1e18; ai.node = near;
      for (const n of all) { const v = score(X[n]) - hyp(X[n].x - c.x, X[n].y - c.y) - Math.abs(aim(c, X[n].x, X[n].y)) * 260; if (v > top) { top = v; ai.node = n; } }
      ai.prev = null; ai.lost = 0;
      ai.next = pick(map, c, ai.node, null, score);
    }
    let q = X[ai.node], d = hyp(q.x - c.x, q.y - c.y);
    if (d < 100) {
      const old = ai.node;
      ai.node = ai.next; ai.prev = old; ai.lost = 0;
      ai.next = pick(map, c, ai.node, old, score);
      q = X[ai.node]; d = hyp(q.x - c.x, q.y - c.y);
    } else if (d > 170 && game.tickNo % 20 === p.id % 20) ai.next = pick(map, c, ai.node, ai.prev, score);
    const n = X[ai.next], turn = Math.abs(K.angDiff(Math.atan2(n.y - q.y, n.x - q.x), Math.atan2(q.y - c.y, q.x - c.x)));
    const a = kacin(map, c, thief ? siyril(map, c, aim(c, q.x, q.y), cops) : aim(c, q.x, q.y)), slow = turn > 0.6 ? (thief ? 145 : 165) : 520, need = Math.max(0, speed * speed - slow * slow) / (2 * C.BRAKE * 0.8);
    let gas = d - 100 < need ? -0.8 : 1;
    if (Math.abs(a) > 0.9 && speed > 170) gas = -0.7;
    return [clamp(a * 2.6, -1, 1), gas];
  }

  // [direksiyon, gaz]
  K.botInput = function (game, p) {
    const c = p.car;
    if (!c || c.done || c.out || c.fall > 0) return K.NEUTRAL;
    const ai = mind(game, p), speed = hyp(c.vx, c.vy);

    // Bir yere dayanıp kaldıysa geri çık
    if (ai.back > 0) {
      ai.back -= DT;
      return [-ai.side, -1];
    }
    ai.slow = speed < 28 && c.z <= 0 ? ai.slow + DT : 0;
    if (ai.slow > (game.mode === 'yuzyuze' ? 0.7 : 1.1)) { ai.slow = 0; ai.back = 0.8 + Math.random() * 0.4; ai.queue.length = 0; ai.node = null; return [0, -1]; }

    const want = game.mode === 'sumo' ? sumo(game, p, ai) : game.mode === 'kovalama' ? city(game, p, ai) : race(game, p, ai);
    if (Math.abs(want[0]) > 0.2) ai.side = Math.sign(want[0]);

    // İnsan gibi: gördüğüne biraz geç tepki verir, arada dalar
    ai.queue.push(want);
    let out = ai.queue.length > ai.late ? ai.queue.shift() : want;
    ai.nap -= DT;
    if (ai.nap <= 0) { ai.nap = 5 + Math.random() * 9; ai.napLeft = 0.2 + Math.random() * 0.3; ai.lane = clamp(ai.lane + Math.random() - 0.5, -1, 1); }
    if (ai.napLeft > 0) { ai.napLeft -= DT; out = [out[0] * 0.35, Math.max(0, out[1])]; }
    return out;
  };
})(window.K = window.K || {});
