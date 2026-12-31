// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Fizik ve oyun kuralları. Ekran ve ağdan habersizdir; asıl oyun host telefonda işler.
// Oyuncularda sadece stepCar çalışır: kendi arabalarını beklemeden önceden tahmin ederler.
(function (K) {
  'use strict';
  const C = K.CFG;

  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const angDiff = (a, b) => {
    let d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
  K.clamp = clamp;
  K.angDiff = angDiff;

  // Hıza göre sınırlı gövde ve kamera tepkisi.
  K.landingResponse = speed => {
    const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    const t = v < C.LAND_SOFT_MAX
      ? clamp((v - C.LAND_SOFT_MIN) / (C.LAND_SOFT_MAX - C.LAND_SOFT_MIN), 0, 1)
      : clamp((v - C.LAND_HARD_MIN) / (C.LAND_HARD_MAX - C.LAND_HARD_MIN), 0, 1);
    const hard = v >= C.LAND_HARD_MIN;
    const body = hard ? C.LAND_BODY_MID + t * (C.LAND_BODY_MAX - C.LAND_BODY_MID)
      : C.LAND_BODY_SOFT + t * (C.LAND_BODY_MID - C.LAND_BODY_SOFT);
    const camera = hard ? C.LAND_CAM_MID + t * (C.LAND_CAM_MAX - C.LAND_CAM_MID)
      : C.LAND_CAM_SOFT + t * (C.LAND_CAM_MID - C.LAND_CAM_SOFT);
    return { body: clamp(body, C.LAND_BODY_SOFT, C.LAND_BODY_MAX), camera: clamp(camera, C.LAND_CAM_SOFT, C.LAND_CAM_MAX) };
  };

  // Kontrol: [direksiyon -1..1, gaz -1..1, el freni 0/1, 2 ise yarışta yola dön]
  K.NEUTRAL = Object.freeze([0, 0, 0]);
  K.cleanInput = function (raw) {
    if (!Array.isArray(raw)) return K.NEUTRAL;
    const num = v => (typeof v === 'number' && isFinite(v)) ? clamp(v, -1, 1) : 0;
    return [num(raw[0]), num(raw[1]), raw[2] === 1 || raw[2] === 2 ? raw[2] : 0];
  };

  // w: dönüş hızı. sav: el freniyle savrulma, bırakınca söner. done: yarışı bitirdi. out: sumoda elendi.
  K.newCar = (x, y, a, team, veh) => ({
    x, y, a, w: 0, vx: 0, vy: 0, z: 0, vz: 0, veh: K.cleanVeh(veh), vit: 1, kesik: 0, kor: 0, sav: 0,
    fall: 0, ghost: 0, hit: 0, cp: 0, offRoute: 0, team: team || 0, done: false, out: false
  });

  // Sumo platformunun o andaki yarıçapı (el: turun kaçıncı saniyesi)
  K.sumoRadius = el => {
    const t = clamp((el - C.SUMO_CALM) / (C.SUMO_TIME - C.SUMO_CALM - 2), 0, 1);
    return C.SUMO_R * (1 - t);
  };
  // Güvenli alanın o andaki ortası. Kayan'da yarıçap azaldıkça kayar, eski alanın dışına taşmaz
  const ORTA = { x: 0, y: 0 };
  K.sumoMerkez = (map, el) => {
    ORTA.x = ORTA.y = 0;
    if (map.kay) { const n = map.kay.length, u = (1 - K.sumoRadius(el) / C.SUMO_R) * n; map.kay.forEach((q, i) => { const f = clamp(u - i, 0, 1) * C.SUMO_R / n; ORTA.x += q.x * f; ORTA.y += q.y * f; }); }
    return ORTA;
  };
  // O noktada zemin var mı: dış kenar, ortadaki boşluk ve düşen parçalar
  K.sumoFloor = (map, x, y, el) => {
    const o = K.sumoMerkez(map, el), d = Math.hypot(x - o.x, y - o.y), R = K.sumoRadius(el);
    if (d > R || map.hole && d < R * map.hole) return false;
    if (!map.segments || !map.segments.length || d <= R * C.SUMO_CORE) return true;
    const i = Math.floor((Math.atan2(y, x) + Math.PI * 2) / (Math.PI / 4)) % 8;
    return el < map.segments[i].dropAt;
  };
  K.modeTime = mode => mode === 'kovalama' ? C.CHASE_TIME : mode === 'sumo' ? C.SUMO_TIME : C.RACE_TIME;

  // Duvar arabayı durdurur ama burnunu çevirmez: direksiyon hep oyuncuda
  function bounce(c, nx, ny, depth) {
    c.x += nx * depth;
    c.y += ny * depth;
    const vn = c.vx * nx + c.vy * ny;
    if (vn < 0) {
      c.vx = (c.vx - nx * vn * 1.25) * C.RAIL_SURT;
      c.vy = (c.vy - ny * vn * 1.25) * C.RAIL_SURT;
    }
    c.hit = Math.max(c.hit, C.RUB_TIME);
  }

  function collideMap(c, map, time, yol) {
    const R = C.CAR_R;
    for (const b of map.rects) {
      if (c.x < b.x - R || c.x > b.x + b.w + R || c.y < b.y - R || c.y > b.y + b.h + R) continue;
      const px = clamp(c.x, b.x, b.x + b.w), py = clamp(c.y, b.y, b.y + b.h);
      const dx = c.x - px, dy = c.y - py, d = Math.hypot(dx, dy);
      if (d >= R) continue;
      if (d > 1e-6) {
        bounce(c, dx / d, dy / d, R - d);
      } else {
        // Merkez binanın içine girmişse en yakın kenardan çıkar
        const l = c.x - b.x, r = b.x + b.w - c.x, t = c.y - b.y, o = b.y + b.h - c.y;
        const m = Math.min(l, r, t, o);
        if (m === l) bounce(c, -1, 0, l + R);
        else if (m === r) bounce(c, 1, 0, r + R);
        else if (m === t) bounce(c, 0, -1, t + R);
        else bounce(c, 0, 1, o + R);
      }
    }
    if (c.z < 35) for (const o of map.circles) {
      if (yol >= 0 && Math.abs(o.k - yol) > 1) continue; // üstteki ya da alttaki yolun engeli
      const p = K.circleAt(o, time);
      const dx = c.x - p.x, dy = c.y - p.y, min = R + o.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d > 1e-5) bounce(c, dx / d, dy / d, min - d);
      else bounce(c, 1, 0, min);
    }
    if (map.kind === 'sehir') {
      // Park etmiş araba yerinden oynamaz; ölçüsü yoldaki arabayla aynıdır
      K.parkYakin(map, c.x, c.y, 58, q => {
        const { d, dx, dy } = enYakin(c, q), min = C.CAR_EN * 2;
        if (d < min && d > 1e-6) bounce(c, -dx / d, -dy / d, min - d);
      });
      if (c.x < R) bounce(c, 1, 0, R - c.x);
      if (c.x > map.size - R) bounce(c, -1, 0, c.x - (map.size - R));
      if (c.y < R) bounce(c, 0, 1, R - c.y);
      if (c.y > map.size - R) bounce(c, 0, -1, c.y - (map.size - R));
    }
  }

  function respawn(c, map) {
    const p = map.routes[c.team][c.cp];
    c.x = p.x; c.y = p.y; c.a = angDiff(p.a, 0);
    c.w = c.vx = c.vy = c.z = c.vz = c.fall = c.kor = c.sav = 0;
    c.ghost = map.hayalet || C.GHOST_TIME;
    c.offRoute = 0;
  }

  // Düşen araba geçtiği son kontrol noktasına döner
  function geriDon(c, map) {
    const route = map.routes[c.team];
    while (c.cp > 0 && !route[c.cp].kayit) c.cp--;
    respawn(c, map);
  }

  // Rampa, turbo ve bariyer. Araba başka bir bölümün yoluna inmişse true döner
  function trackRules(c, map, dt) {
    const k = K.bolum(map, c), yakin = q => Math.abs(q.k - k) <= 1;
    if (c.z > 0 || c.vz > 0) return false;
    const cos = Math.cos(c.a), sin = Math.sin(c.a);
    for (const p of map.pads) {
      if (!yakin(p) || Math.abs(c.x - p.x) > 60 || Math.abs(c.y - p.y) > 60) continue;
      const f = cos * c.vx + sin * c.vy;
      if (f > 60 && f < C.V_PAD) { const it = Math.min(C.V_PAD - f, C.PAD_ITIS * dt); c.vx += cos * it; c.vy += sin * it; }
    }
    for (const p of map.ramps) {
      if (!yakin(p)) continue;
      const rc = Math.cos(p.a), rs = Math.sin(p.a), dx = c.x - p.x, dy = c.y - p.y;
      if (Math.abs(rc * dx + rs * dy) > p.hl || Math.abs(-rs * dx + rc * dy) > p.hw) continue;
      if (rc * c.vx + rs * c.vy < 12) continue;
      // Rampa kendi yönünde hız verir, arabanın burnunu çevirmez
      const ek = Math.max(0, p.v - rc * c.vx - rs * c.vy);
      c.vx += rc * ek; c.vy += rs * ek;
      c.vz = p.jump;
      return false;
    }
    const e = K.trackEdge(map, c.x, c.y, C.RAIL, k);
    const q = e.kim, acik = e.d > 0 && K.acikYan(q, (q.y2 - q.y1) * e.nx - (q.x2 - q.x1) * e.ny);
    if (acik) { if (e.d - C.RAIL > C.F2F_DUS) c.fall = C.FALL_TIME; }
    else if (e.d > 70) { // yolun dışına inmiş
      if (K.onTrack(map, c.x, c.y)) return true;
      c.fall = C.FALL_TIME;
    } else if (e.d > 0) {
      // Bariyer dışarı çıkarmaz, araba boyunca sürtünerek kayar
      const it = Math.min(e.d, 5); // kenara konan araba içeri kayar, ışınlanmaz
      c.x += e.nx * it; c.y += e.ny * it;
      const out = c.vx * e.nx + c.vy * e.ny;
      if (out < 0) { c.vx = (c.vx - e.nx * out) * C.RAIL_SURT; c.vy = (c.vy - e.ny * out) * C.RAIL_SURT; }
      c.hit = Math.max(c.hit, C.RUB_TIME);
    }
    return false;
  }

  function kontrolNoktasi(c, map) {
    const route = map.routes[c.team];
    // Görünmeyen ara nokta kaçırılırsa bir sonraki de sayılır
    for (let i = c.cp + 1; i <= c.cp + 2 && i < route.length; i++) {
      const q = route[i], z = q.cizgi;
      // Uçta arabanın burnu çizgiyi geçince sayılır
      if (Math.hypot(c.x - q.x, c.y - q.y) < q.r && (!z || (c.x + Math.cos(c.a) * 22 - z.x) * Math.cos(z.a) + (c.y + Math.sin(c.a) * 22 - z.y) * Math.sin(z.a) >= 0)) {
        c.cp = i;
        c.offRoute = 0;
        if (i === route.length - 1) c.done = true;
        break;
      }
      if (route[i].kayit) break;
    }
  }

  // Lastik eğrisi: kayma açısı büyüdükçe tutunma artar, 1'de en yüksek, sonra lastik kayar ve tutunma düşer
  function tyre(x) {
    const s = Math.abs(x);
    return s < 1 ? x * (1.5 - 0.5 * x * x) : Math.sign(x) * Math.max(0.84, 1 - 0.14 * (s - 1));
  }

  // oran: hız / arabanın yarıştaki son hızı. Vites hızları her modda aynıdır
  K.oran = c => Math.hypot(c.vx, c.vy) / (C.V_RACE * K.SPECS[K.cleanVeh(c.veh)].top);
  K.vites = oran => { let g = 1; while (g < 5 && oran >= C.GEARS[g]) g++; return g; };
  K.devir = (oran, g) => clamp(oran / C.GEARS[g || K.vites(oran)], 0, 1);
  // Vites yükselirken çekiş kısa süre azalır, kesilmez. Düşerken biraz bekler, sınırda gidip gelmez
  function vitesDegis(c, oran, gas, dt) {
    if (c.kesik > 0) c.kesik = Math.max(0, c.kesik - dt);
    const g = K.vites(oran);
    if (g > c.vit) { c.vit = g; if (gas > 0.05) c.kesik = C.SHIFT; }
    else if (g < c.vit && oran < C.GEARS[c.vit - 1] - 0.035) c.vit = g;
  }
  // Devir sonuna doğru çekiş azalır, yeni viteste geri gelir
  const motor = (c, oran) => (1.04 - 0.1 * clamp((K.devir(oran, c.vit) - 0.62) / 0.38, 0, 1)) * (c.kesik > 0 ? C.SHIFT_CEKIS : 1);
  // Çekiş: yavaşken lastiğin sınırı, hızlanınca güç / hız; hava direnci hızın küpüyle yer. Son hızda sınırlayıcı yumuşak tutar
  const cekis = (c, spec, f, top) => Math.min(C.ACC * spec.accel, C.GUC * spec.guc / Math.max(f, 1)) * (1 - (1 - C.KORIDOR_HAVA * c.kor) * (Math.max(f, 0) / C.V_HAVA) ** 3) * motor(c, Math.max(0, f) / (C.V_RACE * spec.top)) * clamp((top - f) / 10, 0, 1);

  // Yerdeki araba: ön ve arka lastik ayrı hesaplanır, dönüş hızı (c.w) ataletle değişir.
  // Yöntem: Marco Monster'ın araba fiziği, carphysics2d uyarlaması (MIT, lisanslar.txt)
  function drive(c, spec, steer, gas, el, top, sumo, kay, dt) {
    const cos = Math.cos(c.a), sin = Math.sin(c.a);
    let f = cos * c.vx + sin * c.vy, l = -sin * c.vx + cos * c.vy;
    const L = C.AXLE, V = Math.max(Math.abs(f), 90); // çok yavaşken hesap titremesin

    // Boyuna: motor, fren, yuvarlanma
    vitesDegis(c, Math.max(0, f) / (C.V_RACE * spec.top), gas, dt);
    if (el && gas > 0) gas *= spec.on; // kilitli arka tekerlek çekmez
    if (f > top) f += (top - f) * (1 - Math.exp(-1.6 * dt)); // turbo ve rampa hızı kendiliğinden söner
    const f0 = f;                             // havanın yavaşlatması yükü öne taşımaz
    if (gas > 0.05) {
      if (f < top) f = Math.min(top, f + cekis(c, spec, f, top) * gas * dt);
    } else if (gas < -0.05) {
      if (f > 0) f = Math.max(0, f + C.BRAKE * spec.brake * gas * dt);
      else f = Math.max(-C.V_REVERSE, f + C.ACC * gas * dt);
    } else {
      f *= Math.exp(-C.ROLL * dt);
      f = Math.sign(f) * Math.max(0, Math.abs(f) - (c.done ? C.BITIS_FREN : C.MOTOR_FREN) * dt);
    }
    if (el) f = Math.sign(f) * Math.max(0, Math.abs(f) - C.EL_BRAKE * dt);

    // Yük: gazda arkaya, frende öne kayar. Ayak freninde ABS var: tekerlek kilitlenmez, araba dönerken de kaymaz
    // Gaz kesilince motor freni yükü öne taşır: ön lastik güçlenir, arka hafifler, araba içe döner
    const kes = !el && Math.abs(gas) <= 0.05 && !c.done ? clamp(f / C.KES_HIZ, 0, 1) : 0;
    const load = clamp((f - f0) / dt * (C.LOAD + (C.LOAD_KES - C.LOAD) * kes), -0.13, 0.13) * (gas < 0 && f > 0 && !el ? C.ABS_LOAD : 1);
    const G = (sumo ? C.GRIP_SUMO : C.GRIP) * spec.corner * (c.hit > 0 ? C.GRIP_HIT : 1) * kay;
    // Çeken tekerlek yana daha az tutunur: arkadan itişli kuyruğunu atar, önden çekişli dışa açılır
    const guc = Math.max(0, gas), itis = C.POWER_SLIDE * guc * (spec.guc / spec.grip - 0.9);
    const front = (0.5 - load) * (1 - (itis + C.FRONT_PULL * guc) * spec.on);
    const rear = (0.5 + load) * C.REAR * spec.grip * (el ? C.EL_GRIP : 1 - (itis + C.KES_ARKA * kes) * (1 - spec.on));

    // El freni bırakılınca araba burnunun baktığı yöne çekilir. Burnu yalnız direksiyon çevirir:
    // tutunan arka lastik onu eski gidiş yönüne geri döndürmez
    const aci = Math.atan2(l, f), h = Math.hypot(f, l), kayar = h > 60 && Math.abs(aci) > C.EL_ACI && Math.abs(aci) < C.EL_ACI_EN;
    c.sav = !kayar ? 0 : el ? 1 : Math.max(0, c.sav - dt / C.EL_SURE);
    if (c.sav > 0 && !el && !(c.hit > 0)) {
      const d = Math.min(Math.abs(l), C.EL_TUT * G * (1 + C.REAR * spec.grip) / 2 * dt), y = l - Math.sign(l) * d;
      if (gas > 0.05) f = Math.max(f, Math.min(f0 + C.EL_ITIS * C.ACC * spec.accel * dt, Math.sqrt(Math.max(0, (h - C.EL_KAYIP * d) ** 2 - y * y))));
      // Kaymayı büyüten yöne kırmak bir şey katmaz, ön lastik zaten sınırdadır; ters direksiyon hep işler
      const don = steer * Math.min(C.EL_DUMEN, G / h) * (steer * aci < 0 ? clamp(1 - (Math.abs(aci) - C.EL_ACI) / 0.35, 0, 1) : 1);
      c.w += (don - c.w) * (1 - Math.exp(-10 * dt));
      if (!steer && Math.abs(c.w) < 0.03) c.w = 0;
      c.vx = cos * f - sin * y; c.vy = sin * f + cos * y;
      c.a = angDiff(c.a + c.w * dt, 0);
      return;
    }
    // Direksiyon açısı hızla küçülür: tekerlek, lastiğin tutabileceğinden fazla kırılmaz
    const lock = Math.min(C.LOCK, 2 * L * G / (V * V) + C.SLIP);
    // Duvara dayanınca tekerlekler gazla dönmeyi sürdürür: direksiyon arabayı duvardan çevirebilir
    const roll = c.hit > 0 && gas > 0 ? Math.max(f, C.WALL_ROLL * gas) : f;
    const ff = tyre((Math.atan((l + L * c.w) / V) - steer * lock * roll / V) / C.SLIP) * front * G;
    const fr = tyre(Math.atan((l - L * c.w) / V) / C.SLIP) * rear * G;

    // Direksiyon düzse ve araba dönmüyorsa hiçbir şey burnunu çeviremez (sürüş desteği yok)
    if (steer || c.w) {
      const w = c.w - (ff - fr) * L / C.INERTIA * dt, son = el ? Math.max(C.EL_SPIN, Math.min(Math.abs(c.w), C.SPIN)) : C.SPIN;
      c.w = clamp(w, -son, son);
      if (!steer && Math.abs(c.w) < 0.03) c.w = 0;
    }
    l -= (ff + fr) * dt;
    // Yana sürtünen lastik hızı yer, sınıra yaklaştıkça daha çok: viraja hızlı giren araba gaza bassa da yavaşlar
    f = Math.sign(f) * Math.max(0, Math.abs(f) - (ff * ff / front + fr * fr / rear) / G * (gas > 0.05 ? C.SURT_GAZ : C.SURT) * clamp(Math.abs(f) / 120, 0, 1) * dt);
    if (Math.abs(l) < 1e-6) l = 0;
    c.vx = cos * f - sin * l;
    c.vy = sin * f + cos * l;
    c.a = angDiff(c.a + c.w * dt, 0);
  }

  // time: dünyanın saati (hareketli engeller), el: turun geçen süresi (sumo platformu)
  K.stepCar = function (c, inp, vmax, map, dt, time, el) {
    if (c.out) return;
    if (c.fall > 0) {
      const pist = map.kind === 'pist', k = pist ? K.bolum(map, c) : -1, h = K.yer(map, c.x, c.y, k).h;
      if (c.offRoute >= 1) { const s = Math.exp(-2.5 * dt); c.vx *= s; c.vy *= s; } // yoldadır, düşmez; yalnız yerine döner
      else {
        // Düşüş hiç kesilmez: yer çekimi sürer, yolun yanına çarpan geri seker
        c.z += c.vz * dt; c.vz -= C.GRAVITY * dt;
        if (pist && c.z < 0 && c.z > -26 && K.onTrack(map, c.x + c.vx * dt, c.y + c.vy * dt, k)) { c.vx *= -0.15; c.vy *= -0.15; }
      }
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.offRoute < 1) c.z -= K.yer(map, c.x, c.y, k).h - h;
      c.fall -= dt;
      if (c.fall <= 0) {
        if (map.kind === 'sumo') { c.fall = 0; c.out = true; } else if (c.offRoute === 2) respawn(c, map); else geriDon(c, map);
      }
      return;
    }
    if (c.ghost > 0) c.ghost = Math.max(0, c.ghost - dt);
    if (c.hit > 0) c.hit = Math.max(0, c.hit - dt);
    if (c.done) inp = K.NEUTRAL;

    const sumo = map.kind === 'sumo', yol = map.kind === 'pist' ? K.bolum(map, c) : -1;
    const air = c.z > 0 || c.vz > 0, yer = K.yer(map, c.x, c.y, yol);
    // Oyuncu isterse son geçtiği bölümün başına döner; zaman kaybettirir, üst üste kullanılamaz
    if (inp[2] === 2 && map.kind === 'pist' && !c.ghost) { c.fall = C.FALL_TIME; c.offRoute = 2; return; }
    const gas = inp[1], fren = !!inp[2];
    const spec = K.SPECS[K.cleanVeh(c.veh)], steer = inp[0], top = vmax * (1 + (spec.top - 1) * (map.kind === 'sehir' ? C.TOP_SEHIR : map.kind === 'sumo' ? C.TOP_SUMO : 1)) * (1 + C.KORIDOR_HIZ * c.kor);
    if (air) {
      // Havada gaz ve fren işlemez, direksiyon arabayı çok az döndürür
      c.sav = 0;
      c.w += (steer * C.AIR_TURN - c.w) * (1 - Math.exp(-2 * dt));
      if (!steer && Math.abs(c.w) < 0.02) c.w = 0;
      c.a = angDiff(c.a + c.w * dt, 0);
      c.z += c.vz * dt;
      c.vz -= C.GRAVITY * dt;
    } else {
      const kay = K.yumusak(map, c.x, c.y);
      drive(c, spec, steer, gas, fren, kay ? top * C.SOFT_TOP : top, sumo, kay ? C.SOFT_GRIP : 1, dt);
      if (kay) { const k = 1 - C.SOFT_SURT * dt; c.vx *= k; c.vy *= k; }
      // Yokuşta ve yatık virajda yerçekimi; duran araba kaymaz
      if ((yer.gx || yer.gy) && (gas || Math.hypot(c.vx, c.vy) > 8)) { c.vx -= C.GRAVITY * yer.gx * dt; c.vy -= C.GRAVITY * yer.gy * dt; }
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (air) { // z zeminden yüksekliktir, yol altında alçalıp yükselir
      c.z -= K.yer(map, c.x, c.y, yol).h - yer.h;
      // Altında yol yoksa yere basamaz, düşmeyi sürdürür
      if (c.z <= 0) { if (map.kind === 'pist' && !c.done && K.trackEdge(map, c.x, c.y, 0, yol).d > 12) c.fall = C.FALL_TIME; else { c.z = 0; c.vz = 0; } }
    }
    collideMap(c, map, time, yol);
    if (map.kind === 'pist' && !c.done && !c.fall) {
      const disari = trackRules(c, map, dt);
      if (!c.fall) kontrolNoktasi(c, map);
      if (disari && !c.fall) {
        c.offRoute = (c.offRoute || 0) + dt;
        if (c.offRoute >= 1) c.fall = C.FALL_TIME;
      } else if (gas > 0.5 && !fren && c.z <= 0 && c.vz <= 0 && !c.fall && Math.hypot(c.vx, c.vy) < 15) {
        // Gaza bastığı halde duvara dayanıp kalan geriye atılmaz, bulunduğu bölümün yoluna döner (offRoute 2)
        c.offRoute = (c.offRoute || 0) + dt / C.STUCK_TIME;
        if (c.offRoute >= 1) { c.fall = C.FALL_TIME; c.offRoute = 2; }
      } else c.offRoute = 0;
    }
    else if (sumo && !K.sumoFloor(map, c.x, c.y, el)) c.fall = C.FALL_TIME;
  };

  // Hava koridoru: hızlı giden arabanın tam arkasında hava direnci azalır. Host hesaplar, oyunculara durumla gider
  K.koridor = function (cars, map, dt) {
    for (const c of cars) {
      const v = Math.hypot(c.vx, c.vy), cos = Math.cos(c.a), sin = Math.sin(c.a);
      let k = 0;
      if (v > 240 && !c.fall && !c.done) for (const o of cars) {
        if (o === c || o.fall || o.out || o.done) continue;
        const dx = o.x - c.x, dy = o.y - c.y, on = dx * cos + dy * sin, yan = Math.abs(dy * cos - dx * sin);
        if (on < 30 || on > C.KORIDOR || yan > 26 + on * 0.05 || o.vx * cos + o.vy * sin < 220) continue;
        const yk = q => q.z + K.yer(map, q.x, q.y, map.kind === 'pist' ? K.bolum(map, q) : -1).h;
        if (Math.abs(yk(o) - yk(c)) > 40) continue;
        k = Math.max(k, clamp((C.KORIDOR - on) / 140, 0, 1) * clamp((26 + on * 0.05 - yan) / 12, 0, 1));
      }
      c.kor = clamp((c.kor || 0) + clamp(k - (c.kor || 0), -1.4 * dt, 1.4 * dt), 0, 1);
    }
  };

  // Köşeden yenen darbe arabayı savurur; burun, kuyruk ya da yan ortadan gelen savurmaz
  function spin(c, nx, ny, dv) {
    const cos = Math.cos(c.a), sin = Math.sin(c.a);
    c.w = clamp(c.w + clamp((cos * nx + sin * ny) * (cos * ny - sin * nx) * dv * C.HIT_SPIN, -2.2, 2.2), -C.SPIN, C.SPIN);
  }

  // Araba burun, orta ve kuyruk dairesidir: 44 birim boy, 21 birim en. İki arabanın en yakın daireleri çarpışır
  const UCLAR = [1, 0, -1], YAKIN = { d: 0, dx: 0, dy: 0 };
  function enYakin(a, b) {
    const X = b.x - a.x, Y = b.y - a.y; YAKIN.d = 1e9;
    const ax = Math.cos(a.a) * C.CAR_BOY, ay = Math.sin(a.a) * C.CAR_BOY, bx = Math.cos(b.a) * C.CAR_BOY, by = Math.sin(b.a) * C.CAR_BOY;
    for (const s of UCLAR) for (const t of UCLAR) {
      const u = X + bx * t - ax * s, v = Y + by * t - ay * s, k = Math.hypot(u, v);
      if (k < YAKIN.d - 1e-9) { YAKIN.d = k; YAKIN.dx = u; YAKIN.dy = v; }
    }
    return YAKIN;
  }
  // vur(a, b, aHiz, hiz): yaklaşma hızı ve a'nın bundaki payı
  function collideCars(cars, push, map, vur) {
    const min = C.CAR_EN * 2, uzak = min + C.CAR_BOY * 2;
    const solid = cars.filter(c => !c.fall && !c.ghost && !c.done && !c.out);
    const yuk = c => c.z + (map.kind === 'pist' ? K.yer(map, c.x, c.y, K.bolum(map, c)).h : 0);
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i], b = solid[j], X = b.x - a.x, Y = b.y - a.y;
      if (X * X + Y * Y >= uzak * uzak) continue;
      const { d, dx, dy } = enYakin(a, b);
      if (d >= min || Math.abs(yuk(a) - yuk(b)) > C.CAR_YUK) continue; // üstteki yoldan ya da havadan geçen değmez
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
      const ma = K.SPECS[K.cleanVeh(a.veh)].weight, mb = K.SPECS[K.cleanVeh(b.veh)].weight, sum = ma + mb;
      const pushA = mb / sum, pushB = ma / sum, depth = min - d;
      a.x -= nx * depth * pushA; a.y -= ny * depth * pushA;
      b.x += nx * depth * pushB; b.y += ny * depth * pushB;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        if (vur) vur(a, b, a.vx * nx + a.vy * ny, -rel);
        const imp = rel * push * ma * mb / sum;
        if (rel < -60) a.hit = b.hit = C.HIT_TIME;
        a.vx += nx * imp / ma; a.vy += ny * imp / ma;
        b.vx -= nx * imp / mb; b.vy -= ny * imp / mb;
        spin(a, nx, ny, imp / ma);
        spin(b, nx, ny, imp / mb);
      }
    }
  }
  K.collideCars = collideCars;

  K.copSpeed = n => C.V_COP[clamp(n, 1, C.V_COP.length) - 1];
  K.carSpeed = (mode, thief, cops) => mode === 'sumo' ? C.V_SUMO : mode !== 'kovalama' ? C.V_RACE : thief ? C.V_RUNNER : K.copSpeed(cops);

  K.cleanName = function (s) {
    // Kontrol ve yön değiştirme karakterlerini at, boşlukları topla
    const t = (typeof s === 'string' ? s : typeof s === 'number' ? String(s) : '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
      .replace(/\s+/g, ' ').trim();
    return Array.from(t).slice(0, 14).join('') || 'Oyuncu';
  };
  K.cleanVeh = v => Number.isInteger(v) && v >= 0 && v < K.VEHICLES.length ? v : 0;

  // harita verilirse o haritayı üreten bir tohum bulur
  const newSeed = (mod, harita, son) => {
    let s;
    if (mod === 'parkur') { // aynı düzen art arda gelmez
      const l = (harita >= 0 ? [K.PIST_TOHUM[harita]] : K.PIST_TOHUM).flat().filter(t => t !== son);
      return l[Math.floor(Math.random() * l.length)];
    }
    do s = 1 + Math.floor(Math.random() * 2147483646); while (harita >= 0 && (s >>> 3) % K.HARITALAR[mod].length !== harita);
    return s;
  };

  // Yarıştaki sıra: önce bitirenler, sonra en çok yol alanlar
  K.raceProgress = function (car, map) {
    const route = map.routes[car.team], next = route[car.cp + 1];
    if (!next) return car.cp + 1;
    const p = route[car.cp], len = Math.hypot(next.x - p.x, next.y - p.y) || 1;
    return car.cp + clamp(1 - Math.hypot(next.x - car.x, next.y - car.y) / len, 0, 0.99);
  };

  // Yüz Yüze: önümde kalan ve bana doğru gelen rakipler. Kuş uçuşu uzaklık; arkada kalan ve uzaklaşan sayılmaz
  K.karsiGelen = function (cars, ben, map) {
    let n = 0, d = Infinity;
    const yol = c => map.routes[c.team].slice(c.cp, c.cp + 2).map(q => q.i), b = yol(ben), yon = b[1] - b[0];
    for (const o of cars) {
      if (o.id === ben.id || o.fall || o.done || o.out) continue;
      const x = o.x - ben.x, y = o.y - ben.y, u = Math.hypot(x, y);
      if (u > C.KARSI_UZAK || x * Math.cos(ben.a) + y * Math.sin(ben.a) < 0 || x * (o.vx - ben.vx) + y * (o.vy - ben.vy) >= 0) continue;
      const r = yol(o); if (!((r[1] - r[0]) * yon < 0 && (r[0] - b[0]) * yon > 0)) continue; // yolda önümde ve ters yönde mi
      n++; d = Math.min(d, u);
    }
    return { n, d };
  };
  // Yüz Yüze: sıradaki nokta, 1'den F2F_LEGS'e
  K.gecisNo = (car, map) => Math.min(C.F2F_LEGS, 1 + Math.floor(car.cp / (map.cps.length - 1)));

  // Evreler: lobi -> geri (geri sayım) -> oyun -> sonuc -> geri ... -> podyum -> lobi ya da baştan
  K.Game = class {
    constructor() {
      this.players = new Map();
      this.nextId = 1;
      this.phase = 'lobi';
      this.pick = 'turnuva';     // hostun lobide seçtiği mod
      this.sinir = C.MAX_PLAYERS; // hostun lobide seçtiği oyuncu sınırı
      this.mode = 'kovalama';    // şu an oynanan mod
      this.turn = 0;             // listede oynanan tur sayısı
      this.ozel = K.LISTS.ozel.liste.slice(); // hostun kendi listesi
      this.seed = this.citySeed = newSeed();
      this.map = K.makeMap(this.mode, this.seed);
      this.left = 0;
      this.time = 0;
      this.tickNo = 0;
      this.round = 0;
      this.runnerId = 0;
      this.cap = 0;
      this.solo = false;
      this.elapsed = 0;
      this.finishers = [];       // yarışta bitirenler, sumoda elenenler (sırayla)
      this.vuran = new Map();    // sumo: araba -> ona en son vuran araba ve zamanı
      this.yakin = new Map();    // yüz yüze: yan yana gelen çift -> en az boşluk, değdiler mi
      this.kilPay = new Map();   // oyuncu -> kaç kıl payı geçti, en son kimi
      this.kilAn = new Map();    // çift -> son kıl payının zamanı
      this.result = null;
      this.dnf = 0;
      this.rev = 1;              // oyuncu listesi her değiştiğinde artar
    }

    get running() { return this.phase === 'geri' || this.phase === 'oyun'; }
    get liste() { return this.pick === 'ozel' ? this.ozel : K.LISTS[this.pick] ? K.LISTS[this.pick].liste : null; }
    get tour() { return !!this.liste && !this.solo; }
    get finale() { return this.tour && this.turn >= this.liste.length; }
    get bekler() { return this.tour && !this.finale && this.online().length < 2 && [...this.players.values()].some(p => !p.online && !p.cikti); }
    online() { return [...this.players.values()].filter(p => p.online); }
    cops() { return this.online().filter(p => p.id !== this.runnerId && p.car); }

    setPick(m) {
      if (!K.PICKS[m] || m === this.pick || this.phase !== 'lobi') return;
      this.pick = m;
      this.rev++;
    }

    // Sınır gerçek oyuncu sayısının altına inmez; sığmayan botlar çıkar
    setSinir(n) {
      if (this.phase !== 'lobi') return false;
      const real = [...this.players.values()].filter(p => !p.bot).length;
      this.sinir = clamp(Math.trunc(Number(n) || 0), Math.max(2, real), C.MAX_PLAYERS);
      const bots = [...this.players.values()].filter(p => p.bot);
      while (this.players.size > this.sinir && bots.length) this.remove(bots.pop().id);
      this.rev++;
      return true;
    }

    setListe(raw) {
      const l = K.cleanListe(raw);
      if (this.phase !== 'lobi' || !l.length) return false;
      this.ozel = l;
      this.rev++;
      return true;
    }

    addPlayer(name, veh) {
      // Geç gelen, hırsızlık sırasında öne geçmesin
      const runs = this.online().map(o => o.runs);
      const p = {
        id: this.nextId++, name: K.cleanName(name), veh: K.cleanVeh(veh), score: 0,
        runs: runs.length ? Math.min(...runs) : 0, online: true,
        car: null, slot: 0, saved: null, input: K.NEUTRAL, inputTick: 0, since: 0, bot: false
      };
      this.players.set(p.id, p);
      this.rev++;
      this.enter(p);
      return p;
    }

    setBotCount(count) {
      if (this.phase !== 'lobi') return false;
      const real = [...this.players.values()].filter(p => !p.bot).length;
      const want = K.clamp(Math.trunc(Number(count) || 0), 0, Math.max(0, this.sinir - real));
      const bots = [...this.players.values()].filter(p => p.bot);
      while (bots.length > want) this.remove(bots.pop().id);
      const names = ['Efe', 'Duru', 'Mert', 'Ada', 'Can', 'Ece', 'Bora', 'Naz', 'Kaan', 'Lale', 'Tuna'];
      while (bots.length < want) {
        const name = names.find(n => ![...this.players.values()].some(p => p.bot && p.name === n)) || 'Bot ' + (bots.length + 1);
        const p = this.addPlayer(name, bots.length % K.VEHICLES.length);
        p.bot = true;
        bots.push(p);
      }
      this.rev++;
      return true;
    }

    // Gerçek oyuncu girince bir bot çıkar. Tur sürüyorsa bot turu bitirir, sonra gider
    makeRoomForHuman() {
      const kalan = [...this.players.values()].filter(p => !p.gidecek), bot = kalan.filter(p => p.bot).pop();
      if (!bot) return kalan.length < this.sinir;
      if (this.running && !this.solo || this.finale && this.phase !== 'lobi') bot.gidecek = true; else this.remove(bot.id);
      return true;
    }
    get dolu() { return [...this.players.values()].filter(p => !p.gidecek).length >= this.sinir; }

    setName(id, name) {
      const p = this.players.get(id), n = K.cleanName(name);
      if (p && p.name !== n) { p.name = n; this.rev++; }
    }

    setVeh(id, veh) {
      const p = this.players.get(id);
      if (p && p.veh !== K.cleanVeh(veh)) { p.veh = K.cleanVeh(veh); if (p.car && this.phase === 'geri') p.car.veh = p.veh; this.rev++; } // yarış sürerken seçilen araba sonraki turda gelir
    }

    enter(p) {
      if (!this.running) return;
      if (this.solo) {
        // Tek kalan sürücüye biri geldi. Puan varsa bu turu yinele, yoksa oyunu baştan başlat
        if ([...this.players.values()].some(o => o.score)) { this.turn--; this.startRound(); } else this.begin();
      }
      else if (!p.saved || p.saved.round !== this.round) return; // yeni gelen izler, sonraki turda oynar
      else if (this.mode === 'kovalama') this.spawnCop(p);
      else if (this.mode === 'sumo') { if (this.phase === 'geri') this.spawnSumo(p); }
      else this.spawnRacer(p);
    }

    setOnline(id, on) {
      const p = this.players.get(id);
      if (!p || p.online === on) return;
      p.online = on; p.kopuk = false;
      // Yarışta kısa süre kopan, dönünce kaldığı kontrol noktasından devam etsin
      if (!on && p.car) p.saved = { round: this.round, cp: p.car.cp, team: p.car.team, done: p.car.done, veh: p.car.veh };
      p.car = null;
      p.input = K.NEUTRAL;
      p.inputTick = 0;
      this.rev++;
      if (on) this.enter(p);
      else if (![...this.players.values()].some(o => o.online && !o.bot)) this.toLobby();
      else if (this.running && this.mode === 'kovalama') {
        if (id === this.runnerId) this.finishChase('iptal', []);
        else if (!this.cops().length) { if (this.online().length > 1) this.finishChase('iptal', []); else { this.solo = true; this.cap = 0; } } // izleyen varsa yeni tura geçilir
      }
    }

    remove(id) {
      this.setOnline(id, false);
      if (this.players.delete(id)) this.rev++;
    }

    setInput(id, tick, raw) {
      const p = this.players.get(id);
      if (!p || !Number.isSafeInteger(tick) || tick <= p.inputTick) return;
      p.input = K.cleanInput(raw);
      p.inputTick = tick;
      p.since = 0;
    }

    // Hostun şu ana kadar işlediği son oyuncu adımı
    ack(p) { return p.inputTick + Math.max(0, p.since - 1); }

    // ----- Yerleştirme -----
    placeCity(p, pt) {
      // Yol boyunca, haritanın ortasına bak
      const m = this.map.size / 2, dx = m - pt.x, dy = m - pt.y;
      const a = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : Math.PI) : (dy > 0 ? Math.PI / 2 : -Math.PI / 2);
      p.car = K.newCar(pt.x, pt.y, a, 0, p.veh);
    }

    spawnCop(p) {
      const run = this.players.get(this.runnerId);
      const from = run && run.car ? run.car : { x: this.map.size / 2, y: this.map.size / 2 };
      const taken = this.online().filter(o => o.car && o !== p).map(o => o.car);
      const free = this.map.crossings.filter(c => taken.every(t => Math.hypot(t.x - c.x, t.y - c.y) > 150));
      const want = c => Math.abs(Math.hypot(c.x - from.x, c.y - from.y) - (p.bot ? C.BOT_START : C.COP_START));
      free.sort((a, b) => want(a) - want(b));
      this.placeCity(p, free[Math.floor(Math.random() * Math.min(5, free.length))]);
      if (!p.bot) { // yüzü hırsızın olduğu tarafa dönük başlar
        const dx = from.x - p.car.x, dy = from.y - p.car.y;
        p.car.a = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : Math.PI) : (dy > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
    }

    spawnRacer(p) {
      p.sonTus = this.elapsed; // en son ne zaman düğmeye bastı
      const old = p.saved;
      if (old && old.round === this.round && (old.cp > 0 || old.done)) {
        p.car = Object.assign(K.newCar(0, 0, 0, old.team, old.veh), { cp: old.cp });
        respawn(p.car, this.map);
        p.car.done = old.done;
        return;
      }
      const others = this.online().filter(o => o.car && o !== p);
      const count = this.map.routes.map((_, t) => others.filter(o => o.car.team === t).length);
      const team = count.indexOf(Math.min(...count));
      const used = new Set(others.filter(o => o.car.team === team).map(o => o.slot));
      let slot = 0;
      while (used.has(slot)) slot++;
      p.slot = slot;
      const s = this.map.routes[team][0];
      const back = 130 - 64 * Math.floor(slot / 3), side = [0, -54, 54][slot % 3];
      p.car = K.newCar(
        s.x + Math.cos(s.a) * back - Math.sin(s.a) * side,
        s.y + Math.sin(s.a) * back + Math.cos(s.a) * side,
        angDiff(s.a, 0), team, p.veh);
    }

    // Yüz Yüze: uçta yeni araba. Deste bitmeden aynı araba gelmez, herkes sonunda aynı arabaları sürer
    arabaDegis(p) {
      if (!p.deste || !p.deste.length) {
        p.deste = K.VEHICLES.map((_, i) => i).filter(i => i !== p.car.veh);
        for (let i = p.deste.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p.deste[i], p.deste[j]] = [p.deste[j], p.deste[i]]; }
      }
      p.car.veh = p.deste.pop();
    }

    // Sumo: herkes çember üstünde eşit aralıklı, ortaya bakar
    spawnSumo(donen) { // donen: geri sayımda yeniden bağlanan. O sırada izleyenlere araba verilmez
      const on = this.online().filter(p => !donen || p.car || p === donen);
      on.forEach((p, i) => {
        const a = Math.PI * 2 * i / on.length;
        // Halkada boşluğa değil, yol boyuna bakarak başlar
        p.car = K.newCar(Math.cos(a) * C.SUMO_R * 0.68, Math.sin(a) * C.SUMO_R * 0.68, angDiff(a + (this.map.hole ? Math.PI / 2 : Math.PI), 0), 0, p.veh);
      });
    }

    // ----- Tur akışı -----
    // Oyunu baştan başlatır: puanlar sıfırlanır
    begin() {
      this.turn = 0;
      for (const p of this.players.values()) { p.score = 0; p.runs = 0; }
      this.startRound();
    }
    // Ödül sahnesinden aynı listeye baştan: gidecek bot ve hattı kopan sayılmaz, tek kişiyle açılmaz
    get tekrar() { return this.phase === 'podyum' && this.online().filter(p => !p.gidecek && !p.kopuk).length > 1; }
    yeniden() { if (!this.tekrar) return false; this.begin(); return true; }

    startRound() {
      for (const p of [...this.players.values()]) if (p.gidecek) this.remove(p.id);
      const on = this.online();
      if (!on.length) return;
      this.solo = on.length === 1;
      let harita = -1;
      if (this.liste) {
        // Tek başına denerken bitmeyen serbest sürüşü atla
        let plan = this.solo ? this.liste.filter(m => !m.startsWith('kovalama')) : this.liste;
        if (!plan.length) plan = ['parkur'];
        const [m, h] = plan[this.turn % plan.length].split(':');
        this.mode = m;
        if (h !== undefined) harita = +h;
      } else this.mode = this.pick;
      this.turn++;
      // Herkes birer kez hırsız olunca yeni şehre geçilir
      if (this.mode === 'kovalama' && (on.every(p => p.runs === on[0].runs) || harita >= 0 && (this.citySeed >>> 3) % 3 !== harita)) this.citySeed = newSeed('kovalama', harita);
      this.seed = this.mode === 'kovalama' ? this.citySeed : newSeed(this.mode, harita, this.sonPist); if (this.mode === 'parkur') this.sonPist = this.seed;
      if (this.map.seed !== this.seed || this.map.mode !== this.mode) this.map = K.makeMap(this.mode, this.seed);
      this.round++;
      this.result = null;
      this.cap = 0;
      this.elapsed = 0;
      this.finishers = [];
      this.vuran.clear();
      this.yakin.clear(); this.kilPay.clear(); this.kilAn.clear();
      this.bosta = 0;
      this.dnf = 0;              // yarış: kalanların süresi, 0 ise sayaç başlamadı
      this.runnerId = 0;
      for (const p of this.players.values()) { p.car = null; p.saved = null; p.deste = null; }

      if (this.mode === 'kovalama') {
        // Sıra: en az hırsız olmuş, eşitse puanı en düşük oyuncuda
        const runner = on.slice().sort((a, b) => a.runs - b.runs || a.score - b.score || a.id - b.id)[0];
        if (!this.solo) runner.runs++;
        this.runnerId = runner.id;
        const lo = this.map.pitch, hi = this.map.size - this.map.pitch;
        const inner = this.map.crossings.filter(c => c.x > lo && c.x < hi && c.y > lo && c.y < hi);
        this.placeCity(runner, inner[Math.floor(Math.random() * inner.length)]);
        for (const p of on) if (p !== runner) this.spawnCop(p);
      } else if (this.mode === 'sumo') {
        this.spawnSumo();
      } else {
        // Kalkış: puanı az olan önde, eşitler kurayla dizilir
        const kura = new Map(on.map(p => [p, Math.random()]));
        for (const p of on.slice().sort((a, b) => a.score - b.score || kura.get(a) - kura.get(b))) this.spawnRacer(p);
      }
      this.phase = 'geri';
      this.left = C.COUNTDOWN;
      this.rev++;
    }

    toLobby() {
      this.phase = 'lobi';
      for (const p of [...this.players.values()]) if (p.gidecek) this.players.delete(p.id);
      this.turn = 0;
      this.result = null;
      this.solo = false;
      this.runnerId = 0;
      this.cap = 0;
      for (const p of this.players.values()) p.car = null;
      this.rev++;
    }

    close(result) {
      this.result = result;
      this.phase = 'sonuc';
      this.left = C.RESULT;
      this.rev++;
    }

    give(gained, p, n) {
      if (this.solo) return;
      n = Math.round(n) * (this.finale ? 2 : 1);
      p.score += n;
      gained[p.id] = (gained[p.id] || 0) + n;
    }

    finishChase(type, catchers) {
      const runner = this.players.get(this.runnerId), gained = {};
      if (runner && type !== 'iptal') {
        this.give(gained, runner, this.elapsed / C.CHASE_TIME * C.PTS_SURVIVE + (type === 'kacti' ? C.PTS_ESCAPE : 0));
      }
      if (type === 'yakalandi') {
        for (const p of this.cops()) this.give(gained, p, catchers.includes(p.id) ? C.PTS_CATCH : C.PTS_ASSIST);
      }
      this.close({ type, runner: runner ? runner.name + (runner.bot ? ' · bot' : '') : '', secs: Math.floor(this.elapsed), gained });
    }

    // order: [{ id, secs }] en iyiden en kötüye; secs 0 ise bitiremedi
    finishRanked(type, order) {
      const gained = {}, rows = [];
      order.forEach(f => {
        const p = this.players.get(f.id);
        if (!p) return;
        this.give(gained, p, type === 'yaris' && !f.secs ? C.RACE_DNF : C.RANK_PTS[Math.min(rows.length, C.RANK_PTS.length - 1)]);
        const n = type === 'sumo' ? this.finishers.filter(q => q.kim === f.id).length : 0;
        if (n) this.give(gained, p, Math.min(n, C.SUMO_DUSUR_EN) * C.SUMO_DUSUR);
        const kil = this.kilPay.get(f.id);
        if (kil) this.give(gained, p, Math.min(kil.n, C.KIL_EN) * C.KIL_PUAN);
        rows.push([p.name + (p.bot ? ' · bot' : ''), Math.round(f.secs * 100) / 100, p.id]);
      });
      this.close({ type, order: rows, gained });
    }

    tick(dt) {
      this.time += dt;
      this.tickNo++;
      for (const p of this.players.values()) p.since++;

      if (this.phase === 'geri') {
        this.left -= dt;
        if (this.left <= 0) { this.phase = 'oyun'; this.left = K.modeTime(this.mode); }
      } else if (this.phase === 'oyun') {
        this.play(dt);
      } else if (this.phase === 'sonuc') {
        this.left = Math.max(0, this.left - dt);
        // Son düşen araba havada donmasın, düşüşünü bitirsin
        for (const p of this.players.values()) if (p.car && p.car.fall > 0) K.stepCar(p.car, K.NEUTRAL, 0, this.map, dt, this.time, this.elapsed);
        if (this.left > 0 || [...this.players.values()].some(p => p.kopuk)) return; // hattı yeni kopan belli olmadan tur başlamaz
        if (!this.finale) for (const p of [...this.players.values()]) if (p.gidecek) this.remove(p.id);
        const hepsi = [...this.players.values()];
        if (this.finale) { this.phase = 'podyum'; this.left = C.PODIUM; this.rev++; }
        else if (this.online().length < 2) {
          if (this.bekler) this.left = 1; // kopan arkadaşın yeri saklı: dönerse turnuva sürer
          else this.toLobby();
        } else if (this.solo && !hepsi.some(p => p.score)) this.begin(); // tek başına denerken arkadaş geldi: liste baştan
        else this.startRound();
      } else if (this.phase === 'podyum') {
        this.left -= dt;
        if (this.left <= 0) this.toLobby();
      }
    }

    play(dt) {
      const act = this.online().filter(p => p.car);
      const cops = this.mode === 'kovalama' ? this.cops() : [];
      if (this.map.kind === 'pist') K.koridor(act.map(p => p.car), this.map, dt);
      for (const p of act) {
        const inp = p.bot ? p.botGiris = !p.botGiris || this.tickNo % 2 ? K.botInput(this, p) : p.botGiris : p.since > C.INPUT_TIMEOUT ? K.NEUTRAL : p.input;
        if (inp[0] || inp[1] || inp[2]) p.sonTus = this.elapsed;
        const once = p.car.cp;
        K.stepCar(p.car, inp, K.carSpeed(this.mode, p.id === this.runnerId, cops.length), this.map, dt, this.time, this.elapsed);
        if (this.mode === 'yuzyuze' && p.car.cp > once && !p.car.done && p.car.cp % (this.map.cps.length - 1) === 0) this.arabaDegis(p);
      }
      if (this.mode === 'yuzyuze') this.kilPayi(act);
      collideCars(act.map(p => p.car), this.mode === 'sumo' ? C.PUSH_SUMO : C.PUSH, this.map,
        this.mode === 'sumo' ? (a, b, aHiz, hiz) => { this.vurus(a, b, aHiz, hiz); this.vurus(b, a, hiz - aHiz, hiz); } : null);
      for (const p of act) if (!p.car.fall && !p.car.out) collideMap(p.car, this.map, this.time, this.map.kind === 'pist' ? K.bolum(this.map, p.car) : -1);
      this.elapsed += dt;
      if (this.mode === 'kovalama') {
        if (!this.solo) this.playChase(dt, cops);
      } else {
        this.left -= dt;
        if (this.mode === 'sumo') this.playSumo(act); else this.playRace(act, dt);
      }
    }

    playChase(dt, cops) {
      this.left -= dt;
      const run = this.players.get(this.runnerId).car;
      const near = cops.filter(p => Math.hypot(p.car.x - run.x, p.car.y - run.y) < C.CAP_RADIUS);
      if (near.length) this.cap += dt / C.CAP_TIME * (1 + C.CAP_EXTRA * (near.length - 1));
      else this.cap = Math.max(0, this.cap - C.CAP_DECAY * dt);
      if (this.cap >= 1) { this.cap = 1; this.finishChase('yakalandi', near.map(p => p.id)); }
      else if (this.left <= 0) { this.left = 0; this.finishChase('kacti', []); }
    }

    playRace(act, dt) {
      for (const p of act) {
        if (p.car.done && !this.finishers.some(f => f.id === p.id)) this.finishers.push({ id: p.id, secs: this.elapsed });
      }
      // Yarış herkes bitiş çizgisini geçince biter. Oynamayan biri ya da geride kalan bot sonsuza dek bekletmez
      const kosan = act.filter(p => !p.car.done);
      if (kosan.some(p => !p.bot && this.elapsed - p.sonTus < (this.finishers.length ? C.RACE_LAST : C.RACE_IDLE))) this.bosta = this.elapsed;
      // Yarısı bitirince geri sayım başlar, yetişemeyen DNF olur
      if (!this.dnf && act.length > 1 && kosan.length && this.finishers.length * 2 >= act.length) this.dnf = this.mode === 'yuzyuze' ? C.F2F_DNF_SURE : C.RACE_DNF_SURE;
      else if (this.dnf) this.dnf = Math.max(1e-6, this.dnf - dt);
      const doldu = this.dnf && this.dnf <= 1e-6;
      if (!doldu && this.left > 0 && kosan.length && (this.bosta === this.elapsed || kosan.some(p => p.bot) && this.elapsed - this.bosta < C.RACE_LAST)) return;
      this.left = Math.max(0, this.left);
      const rest = act.filter(p => !this.finishers.some(f => f.id === p.id))
        .sort((a, b) => K.raceProgress(b.car, this.map) - K.raceProgress(a.car, this.map))
        .map(p => ({ id: p.id, secs: 0 }));
      this.finishRanked('yaris', this.finishers.concat(rest));
    }

    // Kıl payı: iki hızlı araba ters yönde, değmeden ve çok yakından geçti. Çift birbirinden uzaklaşınca karar verilir
    kilPayi(act) {
      const yok = c => c.fall || c.ghost || c.done || c.out;
      for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
        const p = act[i], o = act[j], a = p.car, b = o.car, key = p.id < o.id ? p.id + ':' + o.id : o.id + ':' + p.id, X = b.x - a.x, Y = b.y - a.y;
        if (yok(a) || yok(b)) { this.yakin.delete(key); continue; }
        let q = this.yakin.get(key);
        if (X * X + Y * Y > 120 * 120) {
          if (!q) continue;
          this.yakin.delete(key);
          if (q.bosluk <= 0 || q.bosluk > C.KIL_BOSLUK || !q.hizli || this.elapsed - this.kilAn.get(key) < C.KIL_ARA) continue;
          this.kilAn.set(key, this.elapsed);
          for (const [id, kim] of [[p.id, o.id], [o.id, p.id]]) this.kilPay.set(id, { n: Math.min(99, (this.kilPay.get(id) || { n: 0 }).n + 1), kim });
          continue;
        }
        if (!q) this.yakin.set(key, q = { bosluk: 1e9, hizli: false });
        const bosluk = enYakin(a, b).d - 2 * C.CAR_EN;
        if (bosluk >= q.bosluk) continue;
        const va = Math.hypot(a.vx, a.vy), vb = Math.hypot(b.vx, b.vy);
        q.bosluk = bosluk;
        q.hizli = Math.min(va, vb) >= C.KIL_HIZ && a.vx * b.vx + a.vy * b.vy < -0.7 * va * vb;
      }
    }
    // [oyuncu, kaç kıl payı, en son kimi]
    get kilPaylari() { return [...this.kilPay].map(([id, q]) => [id, q.n, q.kim]); }

    // Vuran, yaklaşma hızının en az üçte birini getirendir. Aynı rakibi itmeyi sürdürdükçe süre tazelenir
    vurus(kim, kime, pay, hiz) {
      if (pay * 3 < hiz) return;
      const son = this.vuran.get(kime);
      if (hiz > C.SUMO_VURUS || pay > 20 && son && son.kim === kim && this.elapsed - son.an <= C.SUMO_VURAN) this.vuran.set(kime, { kim, an: this.elapsed });
    }

    // Sumoda düşenler sırayla: [düşen, düşüren], kendi düşende 0
    get dusenler() { return this.mode === 'sumo' ? this.finishers.map(f => [f.id, f.kim]) : []; }

    playSumo(act) {
      // Düşmeye başlayan elenmiştir; platformdan son düşen kazanır
      for (const p of act) {
        if (!p.car.fall && !p.car.out || this.finishers.some(f => f.id === p.id)) continue;
        const son = this.vuran.get(p.car), kim = son && this.elapsed - son.an <= C.SUMO_VURAN && act.find(o => o.car === son.kim);
        this.finishers.push({ id: p.id, secs: this.elapsed, kim: kim ? kim.id : 0 });
      }
      const alive = act.filter(p => !p.car.fall && !p.car.out);
      if (alive.length > (this.solo ? 0 : 1) && this.left > 0) return;
      const o = K.sumoMerkez(this.map, this.elapsed);
      const top = alive.sort((a, b) => Math.hypot(a.car.x - o.x, a.car.y - o.y) - Math.hypot(b.car.x - o.x, b.car.y - o.y)).map(p => ({ id: p.id, secs: this.elapsed }));
      this.left = Math.max(0, this.left);
      this.finishRanked('sumo', top.concat(this.finishers.slice().reverse()));
    }

    // Ağa gönderilecek durum. Sayılar yuvarlanır ki paket küçük kalsın.
    snapshot() {
      const q = (v, m) => Math.round(v * m) / m;
      const cars = [];
      for (const p of this.players.values()) {
        const c = p.car;
        if (c) cars.push([p.id, q(c.x, 10), q(c.y, 10), q(c.a, 1000), q(c.vx, 10), q(c.vy, 10),
          (c.done ? 1 : 0) | (c.out ? 2 : 0),
          q(c.z, 10), q(c.vz, 10), q(c.fall, 1000), q(c.ghost, 100), c.cp, c.team, q(c.hit, 100), q(c.offRoute || 0, 1000), K.cleanVeh(c.veh), q(c.vit + c.kesik, 100), q(c.kor || 0, 100), q(c.sav || 0, 1000), q(c.w, 100)]);
      }
      return {
        t: 's', n: this.tickNo, T: Math.round(this.time * 1000), rd: this.round, ph: this.phase,
        md: this.mode, sd: this.seed, tl: q(Math.max(0, this.left), 100), el: q(this.elapsed, 1000), ru: this.runnerId,
        cap: q(this.cap, 100), dn: Math.ceil(this.dnf), solo: this.solo ? 1 : 0, c: cars,
        du: this.mode === 'sumo' ? this.dusenler : undefined,
        kp: this.mode === 'yuzyuze' ? this.kilPaylari : undefined
      };
    }

    roster() {
      return {
        t: 'r', rev: this.rev, pick: this.pick, sinir: this.sinir, res: this.result,
        tur: this.tour && this.turn ? [this.turn, this.liste.length] : null,
        liste: this.liste,
        list: [...this.players.values()].map(p => [p.id, p.name, p.score, p.online ? 1 : 0, p.veh, p.bot ? 1 : 0])
      };
    }
  };

  K.cleanDusen = l => !Array.isArray(l) ? [] : l.filter(q => Array.isArray(q) && Number.isInteger(q[0]) && q[0] > 0).slice(0, C.MAX_PLAYERS)
    .map(q => [q[0], Number.isInteger(q[1]) && q[1] > 0 && q[1] !== q[0] ? q[1] : 0]);

  K.cleanKil = l => !Array.isArray(l) ? [] : l.filter(q => Array.isArray(q) && Number.isInteger(q[0]) && q[0] > 0 && Number.isInteger(q[1]) && q[1] > 0 && q[1] < 100).slice(0, C.MAX_PLAYERS)
    .map(q => [q[0], q[1], Number.isInteger(q[2]) && q[2] > 0 && q[2] !== q[0] ? q[2] : 0]);

  // Paketteki dizi -> araba nesnesi
  K.unpackCar = a => ({
    id: a[0], x: a[1], y: a[2], a: a[3], vx: a[4], vy: a[5],
    done: !!(a[6] & 1), out: !!(a[6] & 2),
    z: a[7], vz: a[8], fall: a[9], ghost: a[10], cp: a[11], team: a[12], hit: a[13], offRoute: a[14] || 0, veh: K.cleanVeh(a[15]),
    vit: Number.isFinite(a[16]) ? clamp(Math.floor(a[16]), 1, 5) : 1, kesik: Number.isFinite(a[16]) ? Math.min(C.SHIFT, a[16] - Math.floor(a[16])) : 0,
    kor: Number.isFinite(a[17]) ? clamp(a[17], 0, 1) : 0, sav: Number.isFinite(a[18]) ? clamp(a[18], 0, 1) : 0, w: Number.isFinite(a[19]) ? clamp(a[19], -C.SPIN, C.SPIN) : 0
  });
})(window.K = window.K || {});
