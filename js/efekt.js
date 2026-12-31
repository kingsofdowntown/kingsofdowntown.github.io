// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Sürüş efektleri: lastik dumanı, lastik izi, kıvılcım, su sıçraması, konfeti, kamera sarsıntısı.
// Sadece çizim; arabaların durumunu okur, değiştirmez. Toplam 3 çizim çağrısı.
(function (K) {
  'use strict';
  const T = window.THREE, C = K.CFG;
  const SMOKE = 160, BITS = 200, TRAILS = 200, FAR = 1700;
  const BEYAZ = [0.78, 0.77, 0.76], TOZ = [0.36, 0.28, 0.17];
  const rnd = (a, b) => a + Math.random() * (b - a);

  // n dörtgenlik tek mesh; rengin dördüncü bileşeni saydamlık
  function quads(n, opt) {
    const geo = new T.BufferGeometry(), index = [], uv = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    }
    geo.setIndex(index);
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 12), 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 16), 4).setUsage(T.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    const m = new T.Mesh(geo, new T.MeshBasicMaterial(Object.assign({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }, opt)));
    m.frustumCulled = false;
    m.visible = false;
    return m;
  }

  // Duman bulutu: üst üste binen yumuşak lekeler, kenara doğru tamamen kaybolur
  function dumanDoku() {
    const N = 128, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N;
    let t = 7; const r = () => (t = t * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 38, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, b = 7 + r() * 17, f = g.createRadialGradient(x, y, 0, x, y, b);
      f.addColorStop(0, 'rgba(255,255,255,' + (0.1 + r() * 0.22) + ')'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, N, N);
    }
    g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(64, 64, 6, 64, 64, 62); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.45, 'rgba(0,0,0,.6)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, N, N);
    const k = g.getImageData(0, 0, N, N).data; for (let i = 0; i < k.length; i += 4) k[i] = k[i + 1] = k[i + 2] = 255; // kenarda koyu halka kalmasın
    const doku = new T.DataTexture(new Uint8Array(k), N, N); doku.magFilter = T.LinearFilter; doku.minFilter = T.LinearMipmapLinearFilter; doku.generateMipmaps = true; doku.needsUpdate = true;
    return doku;
  }

  // p: 12 sayı (dört köşe), c: renk. Her karede yüzlerce kez çağrılır, yeni dizi üretmez
  function put(m, i, p, c, a) {
    const P = m.geometry.attributes.position.array, R = m.geometry.attributes.color.array;
    for (let k = 0, j = i * 12; k < 12; k++) P[j + k] = p[k];
    for (let k = i * 16, son = k + 16; k < son; k += 4) { R[k] = c[0]; R[k + 1] = c[1]; R[k + 2] = c[2]; R[k + 3] = a; }
  }
  const KOSE = [[-1, -1], [1, -1], [1, 1], [-1, 1]], YUZ = new Float64Array(12), IZ = [0.06, 0.06, 0.08];

  function flush(m, n) {
    m.visible = n > 0;
    m.geometry.setDrawRange(0, n * 6);
    if (n) m.geometry.attributes.position.needsUpdate = m.geometry.attributes.color.needsUpdate = true;
  }

  // Arabanın altındaki zeminin o noktadaki yüksekliği
  const yer = (c, x, y) => (c.yh || 0) + (c.gx || 0) * (x - c.x) + (c.gy || 0) * (y - c.y);

  K.Effects = class {
    constructor(scene, hale) {
      const q = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
      this.calm = !!(q && q.matches);
      this.trailMesh = quads(TRAILS);
      this.bitMesh = quads(BITS);
      this.smokeMesh = quads(SMOKE, { map: dumanDoku() });
      this.haleMesh = quads(48, { map: hale, blending: T.AdditiveBlending, fog: false });
      scene.add(this.trailMesh, this.bitMesh, this.smokeMesh, this.haleMesh);
      this.clear();
    }

    clear() {
      this.cars = new Map();
      this.smoke = []; this.bits = []; this.trails = [];
      this.shake = this.zoom = this.t = 0;
      this.party = false;
      for (const m of [this.trailMesh, this.bitMesh, this.smokeMesh, this.haleMesh]) if (m) m.visible = false;
    }

    puff(x, y, c, power, toz) {
      if (this.smoke.length >= SMOKE) this.smoke.shift();
      this.smoke.push({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), z: 3 + yer(c, x, y), vx: c.vx * 0.18 + rnd(-14, 14), vy: c.vy * 0.18 + rnd(-14, 14), age: 0, life: rnd(0.7, 1.3), boy: rnd(0.8, 1.35), c: toz || BEYAZ, a: 0.62 * power, turn: rnd(0, 6.3) });
    }

    burst(kind, x, y, z, n, vx, vy, h, buyuk) {
      h = h || 0;
      const [spread, up, life, size] = { spark: [150, 150, 0.45, 2.3], water: [90, 230, 0.8, 6], party: [150, 260, 2.2, 5] }[kind];
      const colors = { spark: [[1, 0.85, 0.45], [1, 0.6, 0.2]], water: [[0.75, 0.93, 0.95], [0.55, 0.82, 0.88]], party: [[1, 0.76, 0.1], [0.36, 0.76, 1], [1, 0.3, 0.24], [0.5, 0.85, 0.4]] }[kind];
      for (let i = 0; i < n; i++) {
        if (this.bits.length >= BITS) this.bits.shift();
        this.bits.push({ x, y, z: z + h, vx: vx + rnd(-spread, spread), vy: vy + rnd(-spread, spread), vz: rnd(up * 0.3, up), g: kind === 'party' ? 170 : 520, floor: kind === 'spark' ? h + 1 : h - 75, age: 0, life: life * rnd(0.6, 1), size: size * (buyuk || 1) * rnd(0.7, 1.2), c: colors[i % colors.length] });
      }
    }

    // Arabaların bu karedeki hareketinden ne çıkacağını bulur
    watch(c, meId, cam, dt) {
      const speed = Math.hypot(c.vx, c.vy), o = this.cars.get(c.id);
      const now = { x: c.x, y: c.y, vx: c.vx, vy: c.vy, z: c.z, vz: c.vz, fall: c.fall, done: c.done, brake: 0, smokeAt: 0, sparkAt: 0, wheels: null, splash: false };
      this.cars.set(c.id, now);
      if (!o || Math.hypot(c.x - o.x, c.y - o.y) > 150) return;   // yeni gelen ya da yeniden doğan
      const mine = c.id === meId, near = Math.hypot(c.x - cam.x, c.y - cam.z) < FAR, cos = Math.cos(c.a), sin = Math.sin(c.a);
      now.smokeAt = o.smokeAt; now.sparkAt = o.sparkAt; now.splash = c.fall > 0 && o.splash;

      if (c.fall > 0) {
        if (!now.splash && (c.yh || 0) + c.z < -60) {   // suya değdiği an
          now.splash = true;
          if (near) this.burst('water', c.x, c.y, -66, 26, 0, 0);
          if (mine) this.shake = Math.max(this.shake, 0.5);
        }
        return;
      }
      if (c.out || c.ghost > 0) return;

      // Ani hız değişimi: çarpma
      const hx = c.vx - o.vx, hy = c.vy - o.vy, blow = Math.hypot(hx, hy);
      if (c.hit > 0 && blow > 45 && this.t - now.sparkAt > 0.12) {
        now.sparkAt = this.t;
        // Sumoda oyun çarpışmadır, kamera da uzaktır: darbe büyüdükçe kıvılcım, toz ve sarsıntı belirgin artar
        const sumo = !!this.map && this.map.kind === 'sumo', x = c.x - hx / blow * 16, y = c.y - hy / blow * 16;
        if (near) this.burst('spark', x, y, c.z + 7, sumo ? K.clamp(Math.round(blow / 7), 5, 26) : K.clamp(Math.round(blow / 16), 4, 14), c.vx * 0.4, c.vy * 0.4, c.yh, sumo ? 1.7 : 1);
        if (sumo && near && blow > 75 && this.smokeMesh) for (let i = 0; i < Math.min(6, blow / 28); i++) this.puff(x + rnd(-8, 8), y + rnd(-8, 8), c, K.clamp(blow / 170, 0.4, 1));
        if (mine) this.shake = Math.max(this.shake, sumo ? K.clamp(blow / 105, 0.25, 1.7) : K.clamp(blow / 320, 0.15, 1));
      }
      if (mine && o.vz < -60 && c.z <= 0 && o.z > 0) this.shake = Math.max(this.shake, K.clamp(-o.vz / 380, 0.2, 0.7));
      if (c.done && !o.done && !this.party) { this.party = true; this.burst('party', c.x, c.y, 30, 70, c.vx * 0.5, c.vy * 0.5, c.yh); }

      if (c.z > 0 || c.vz > 0 || !near) return;
      // Lastik: yana kayma, sert fren ve kalkışta patinaj
      const side = Math.abs(c.vy * cos - c.vx * sin), pull = (hx * cos + hy * sin) / dt * (c.vx * cos + c.vy * sin >= 0 ? 1 : -1);
      now.brake = o.brake + (pull - o.brake) * Math.min(1, dt * 12);
      const slide = K.clamp((side - 34) / 110, 0, 1), lock = mine && this.el && speed > 60 ? 0.45 : 0; // el freni arka tekeri kilitler
      const spin = speed > 8 && speed < 110 && now.brake > 78 ? 0.4 : 0, power = Math.max(slide, lock, spin);
      const toz = this.map && K.yumusak(this.map, c.x, c.y) && speed > 70;
      if (toz && power <= 0.05 && this.smokeMesh && this.t - now.smokeAt > 0.07) {   // çimde ve kumda toz kalkar
        now.smokeAt = this.t;
        for (const s of [-1, 1]) this.puff(c.x - cos * 14 - sin * s * 9, c.y - sin * 14 + cos * s * 9, c, K.clamp(speed / 330, 0.3, 0.9), TOZ);
      }
      if (power <= 0.05) return;
      const wheels = [-1, 1].map(s => [c.x - cos * 13 - sin * s * 9, c.y - sin * 13 + cos * s * 9]);
      if (this.t - now.smokeAt > 0.045) {
        now.smokeAt = this.t;
        if (this.smokeMesh) for (const [x, y] of wheels) this.puff(x, y, c, 0.35 + power * 0.65, toz && TOZ);
      }
      // İz, en az 9 birimde bir yeni parça alır; böylece çizgi kesilmez
      now.wheels = o.wheels || wheels;
      if (Math.hypot(wheels[0][0] - now.wheels[0][0], wheels[0][1] - now.wheels[0][1]) > 9) {
        wheels.forEach(([x, y], i) => {
          const [px, py] = now.wheels[i], len = Math.hypot(x - px, y - py) || 1, nx = -(y - py) / len * 2.4, ny = (x - px) / len * 2.4;
          if (this.trails.length >= TRAILS) this.trails.shift();
          const h0 = yer(c, px, py) + 1.2, h1 = yer(c, x, y) + 1.2;
          this.trails.push({ p: [px + nx, h0, py + ny, px - nx, h0, py - ny, x - nx, h1, y - ny, x + nx, h1, y + ny], a: 0.2 + 0.35 * power, age: 0, life: 7 });
        });
        now.wheels = wheels;
      }
    }

    update(v, meId, cam, dt) {
      dt = K.clamp(dt || 0, 0.001, 0.1);
      this.t += dt; this.map = v.map; this.v = v;
      if (this.round !== v.round) { this.round = v.round; this.party = false; }
      for (const c of v.cars) this.watch(c, meId, cam.position, dt);
      for (const id of [...this.cars.keys()]) if (!v.cars.some(c => c.id === id)) this.cars.delete(id);
      const live = p => (p.age += dt) < p.life;
      this.smoke = this.smoke.filter(live); this.bits = this.bits.filter(live); this.trails = this.trails.filter(live);
      this.view(v.cars.find(c => c.id === meId), cam, dt);
      this.paint(cam, dt);
    }

    // Hızlandıkça görüş açısı açılır; çarpınca kamera sarsılır
    view(me, cam, dt) {
      if (this.calm) return;
      const speed = me && !me.out && !me.fall ? Math.hypot(me.vx, me.vy) : 0;
      const aim = K.clamp((speed - 250) / 280, 0, 1) * 8 + K.clamp((speed - 560) / 110, 0, 1) * 6;
      this.zoom += (aim - this.zoom) * Math.min(1, dt * (aim > this.zoom ? 5 : 2.5));
      cam.fov = (cam.aspect < 1 ? 74 : 60) + this.zoom;
      cam.updateProjectionMatrix();
      this.shake *= Math.exp(-7 * dt);
      if (me && !me.out && this.shake > 0.01) {
        cam.position.y += Math.sin(this.t * 83) * this.shake * 5;
        cam.rotateZ(Math.sin(this.t * 61) * this.shake * 0.025);
      }
    }

    // Tepe lambası ve fren lambası parıltısı. Hırsızın hiçbir ışığı parlamaz: yeri belli olmasın
    haleler(cam, face) {
      const v = this.v; let n = 0;
      if (!v || v.mode !== 'kovalama' && v.mode !== 'yuzyuze') return 0;
      const koy = (x, y, z, b, c, a) => { if (a > 0.02 && n < 48) put(this.haleMesh, n++, face(x, z, y, b, b, 0), c, a); };
      if (v.mode === 'yuzyuze') { // karşıdan gelenin farı uzaktan görünür, yanından geçerken söner
        for (const c of v.cars) {
          if (c.out || c.fall || c.done) continue;
          const X = cam.position.x - c.x, Y = cam.position.z - c.y, d = Math.hypot(X, Y) || 1, cos = Math.cos(c.a), sin = Math.sin(c.a), on = (X * cos + Y * sin) / d;
          if (on < 0.35 || d > C.KARSI_UZAK * 1.6 || d < 90) continue;
          const guc = K.clamp((on - 0.35) / 0.35, 0, 1) * K.clamp((d - 90) / 140, 0, 1);
          for (const s of [-1, 1]) koy(c.x + cos * 23 - sin * s * 7.5, c.y + sin * 23 + cos * s * 7.5, c.z + (c.yh || 0) + 8, K.clamp(9 + d * 0.017, 11, 46), [1, 0.95, 0.78], 0.85 * guc);
        }
        return n;
      }
      for (const c of v.cars) {
        if (c.id === v.runnerId || c.out || v.tek && c.id !== v.tek) continue;
        const d = Math.hypot(c.x - cam.position.x, c.y - cam.position.z), cos = Math.cos(c.a), sin = Math.sin(c.a), t = v.siren || 0, h = c.z + (c.yh || 0);
        if (d > 4500) continue;
        const b = K.clamp(d * 0.026, 11, 62), guc = d < 200 ? 0.55 : 0.95;
        koy(c.x - cos * 3 + sin * 4, c.y - sin * 3 - cos * 4, h + 21, b, [1, 0.16, 0.1], guc * Math.max(0, t)); koy(c.x - cos * 3 - sin * 4, c.y - sin * 3 + cos * 4, h + 21, b, [0.2, 0.42, 1], guc * Math.max(0, -t));
        if (c.frenli && d < 1600) for (const s of [-1, 1]) koy(c.x - cos * 26 - sin * s * 7.5, c.y - sin * 26 + cos * s * 7.5, h + 9.5, 8 + d * 0.004, [1, 0.1, 0.05], 0.6);
      }
      return n;
    }

    paint(cam, dt) {
      cam.updateMatrixWorld();
      const e = cam.matrixWorld.elements, rx = e[0], ry = e[1], rz = e[2], ux = e[4], uy = e[5], uz = e[6];
      const face = (x, y, z, w, h, turn) => {   // kameraya dönük dörtgen
        const co = Math.cos(turn), si = Math.sin(turn);
        for (let k = 0; k < 4; k++) {
          const i = KOSE[k][0], j = KOSE[k][1], a = (i * co - j * si) * w, b = (i * si + j * co) * h;
          YUZ[k * 3] = x + rx * a + ux * b; YUZ[k * 3 + 1] = y + ry * a + uy * b; YUZ[k * 3 + 2] = z + rz * a + uz * b;
        }
        return YUZ;
      };
      this.trails.forEach((p, i) => put(this.trailMesh, i, p.p, IZ, p.a * Math.min(1, (p.life - p.age) / 2.5)));
      flush(this.trailMesh, this.trails.length);
      this.bits.forEach((p, i) => {
        p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.z < p.floor) { p.z = p.floor; p.vz *= -0.35; }
        put(this.bitMesh, i, face(p.x, p.z, p.y, p.size, p.size * 0.6, p.age * 9 + i), p.c, Math.min(1, (p.life - p.age) / p.life * 2));
      });
      flush(this.bitMesh, this.bits.length);
      flush(this.haleMesh, this.haleler(cam, face));
      if (!this.smokeMesh) return;
      this.smoke.forEach((p, i) => {
        const f = p.age / p.life, s = (5 + 21 * Math.sqrt(f)) * p.boy;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += 16 * dt;
        put(this.smokeMesh, i, face(p.x, p.z + s * 0.5, p.y, s, s, p.turn + p.age * 0.5), p.c, p.a * (1 - f) * Math.min(1, p.age * 9));
      });
      flush(this.smokeMesh, this.smoke.length);
    }
  };
})(window.K = window.K || {});
