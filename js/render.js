// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// 3D görünüm (Three.js). Sadece çizer; oyunun durumunu değiştirmez.
// Oyundaki x -> 3D X, oyundaki y -> 3D Z, yükseklik -> 3D Y.
// Araba modelleri modeller.js içinde.
(function (K) {
  'use strict';
  const C = K.CFG, T = window.THREE;

  const UFUK = '#b3b6be';
  const HOUSE = ['#a9694f', '#cdbfa4', '#8f979d', '#b98a63', '#d6cfc0', '#83604f'];
  const GUNES = new T.Vector3(0.555, 0.743, 0.374); // gökyüzü fotoğrafındaki güneşin yönü
  const GOLGE = 460; // gölgenin çizildiği alanın yarısı

  const ease = (k, dt) => 1 - Math.exp(-k * dt);
  const carById = (cars, id) => {
    for (let i = 0; i < cars.length; i++) if (cars[i].id === id) return cars[i];
    return null;
  };

  // Görünen kopyaları A ve R dizilerinin başına toplar, sayısını döndürür. Binlerce parça gezilir: nesne üretmez
  function secKopya(k, A, R, X, Y, ux, uy, co, dar) {
    const { olcu, mat, renk, az, cok } = k, n = olcu.length / 4; let j = 0;
    for (let i = 0; i < n; i++) {
      const dx = olcu[i * 4] - X, dy = olcu[i * 4 + 1] - Y, d2 = dx * dx + dy * dy;
      if (d2 < az || d2 >= cok) continue;
      if (d2 > 1210000) {
        const d = Math.sqrt(d2), en = olcu[i * 4 + 2];
        if (en < d * 0.012 || olcu[i * 4 + 3] < d * 0.004 || dar && dx * ux + dy * uy < d * co - en) continue;
      }
      for (let t = 0, a = j * 16, b = i * 16; t < 16; t++) A[a + t] = mat[b + t];
      R[j * 3] = renk[i * 3]; R[j * 3 + 1] = renk[i * 3 + 1]; R[j * 3 + 2] = renk[i * 3 + 2]; j++;
    }
    return j;
  }

  K.Renderer = class {
    constructor(canvas) {
      if (!T) throw new Error('three yok');
      this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.gl.outputEncoding = T.sRGBEncoding;
      this.gl.shadowMap.enabled = true;
      this.gl.shadowMap.type = T.PCFShadowMap;
      this.canvas = canvas;
      this.contextLost = false;
      this.pixelCap = 1.75;
      this.frameTimes = new Float32Array(512);
      this.frameStamps = new Float64Array(512);
      this.frameCount = 0;
      this.frameIndex = 0;
      this.qualityWait = 0;
      this.seenCars = new Set();
      this.camTarget = new T.Vector3();
      this.camLook = new T.Vector3();
      this.camOrigin = new T.Vector3();
      canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        this.contextLost = true;
        this.lastFrameStamp = 0;
        this.frameCount = 0;
        this.qualityWait = 0;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.lastFrameStamp = 0;
        this.frameCount = 0;
        this.nextQualityCheck = 0;
        const qualityDpr = this.dpr;
        const map = this.map;
        if (map) this.setMap(map, true);
        this.gokYenile();
        this.resize(this.pixelCap);
        if (qualityDpr && qualityDpr < this.dpr) this.applyDpr(qualityDpr);
      });
      this.textures = new Set();
      this.scene = new T.Scene();
      this.scene.background = new T.Color(UFUK);
      this.scene.fog = new T.Fog(UFUK, 1100, 9500);
      this.doku = new K.Doku(this.gl, () => this.gokYenile());
      this.kubbe = new T.Mesh(new T.SphereGeometry(15000, 48, 24), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false }));
      this.kubbe.renderOrder = -1; this.kubbe.frustumCulled = false;
      this.scene.add(this.kubbe);
      // Ufuk şehri: kamerayla birlikte gider, tek çizim. Altına sis renginde etek iner, denizin kesildiği uzak kenar görünmez
      const ug = new T.CylinderGeometry(9000, 9000, 3100, 64, 1, true), uv = ug.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * 3100 - 1200) / 1900);
      this.ufuk = new T.Mesh(ug, new T.MeshBasicMaterial({ side: T.BackSide, transparent: true, depthWrite: false, fog: false }));
      this.ufuk.renderOrder = -0.5; this.ufuk.frustumCulled = false; this.scene.add(this.ufuk);
      this.zaman = { value: 0 };
      this.cam = new T.PerspectiveCamera(64, 1, 6, 16000);
      this.scene.add(new T.HemisphereLight('#c3d3ee', '#7d766a', 0.62));
      const sun = this.sun = new T.DirectionalLight('#fff0d8', 1);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1536, 1536);
      Object.assign(sun.shadow.camera, { left: -GOLGE, right: GOLGE, top: GOLGE, bottom: -GOLGE, near: 10, far: 2200 });
      sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.7; // büyük pay gölgeyi tekerlekten ayırır, araba uçuyor görünür
      this.scene.add(sun, sun.target);

      this.box = new T.BoxGeometry(1, 1, 1);
      // Gölge kalıbı: gövde ve kabin iki kutu, ekranda görünmez
      const kalip = [[-0.01, 0.35, 0.94, 0.42, 0.9], [-0.07, 0.75, 0.42, 0.4, 0.78]].map(([x, y, l, h, w]) => new T.BoxGeometry(l, h, w).translate(x, y, 0).toNonIndexed().attributes.position.array);
      this.kalip = new T.BufferGeometry(); this.kalip.setAttribute('position', new T.Float32BufferAttribute([...kalip[0], ...kalip[1]], 3));
      this.kalipMat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      this.box5 = new T.BoxGeometry(1, 1, 1); this.box5.setIndex([...this.box5.index.array].filter((_, i) => i < 18 || i > 23)); this.box5.clearGroups(); // alt yüzü yok, görünmez
      this.cyl = new T.CylinderGeometry(1, 1, 1, 56);
      this.ince = new T.CylinderGeometry(1, 1, 1, 8); // direk, gövde, köprü ayağı
      this.direk = new T.CylinderGeometry(1, 1, 1, 5, 1, true);
      this.duba = new T.CylinderGeometry(1, 1, 1, 14);
      // Alt yüzü hiç görünmeyenler: pist ucu ve bariyer
      this.uc = new T.CylinderGeometry(1, 1, 1, 28); this.uc.setIndex([...this.uc.index.array].slice(0, this.uc.groups[2].start));
      this.kutu = new T.BoxGeometry(1, 1, 1); this.kutu.setIndex([...this.kutu.index.array].filter((_, i) => i < 18 || i > 23));
      this.uc.clearGroups(); this.kutu.clearGroups();
      this.glow = new T.MeshBasicMaterial({ vertexColors: true });
      this.frenAcik = new T.MeshBasicMaterial({ color: '#ff2417' });
      this.temas = new T.MeshBasicMaterial({ map: this.doku.golge(), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
      this.yer = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      this.mats = new Map();
      this.cars = new Map();
      this.world = null;
      this.map = null;
      this.camA = 0;
      this.camBack = 1;
      this.look = null;       // kameranın baktığı nokta
      this.safe = { t: 0, r: 0, l: 0 };
      this.fx = new K.Effects(this.scene, this.doku.hale());
      this.sira = []; this.sayKare = 0; this.hazir = false; // sira: boş karelerde yapılacak hazırlıklar
      canvas.style.visibility = 'hidden'; // ilk sahne hazır olunca açılır

      // Mini harita ve yön okları için üst katman
      this.over = document.createElement('canvas');
      this.over.id = 'ust';
      canvas.after(this.over);
      this.g = this.over.getContext('2d');
      this.resize();
    }

    ufukCiz() { this.ufuk.material.map = this.doku.ufuk(); this.ufuk.material.needsUpdate = true; }

    // Gökyüzü fotoğrafı gelince ya da ekran kartı sıfırlanınca kubbe ve yansımalar yenilenir
    gokYenile(zorla) {
      if (!this.kubbe || !this.fx || this.contextLost || !this.cevre && !zorla) return;
      this.kubbe.material.map = this.doku.gok; this.kubbe.material.needsUpdate = true;
      if (this.cevre) this.cevre.dispose();
      this.cevre = this.doku.cevre();
      this.scene.environment = this.cevre.texture;
      this.gokNo = (this.gokNo || 0) + 1; if (this.onGok) this.onGok(); // kart resimleri yeni gökle çizilir
    }

    // Gölge kamerası arabayı izler; adım adım kayar ki gölge kenarı titremesin
    gunes(x, z, h) {
      const s = this.sun, adim = GOLGE * 2 / 1536 * 4;
      s.target.position.set(Math.round(x / adim) * adim, h || 0, Math.round(z / adim) * adim);
      s.position.copy(s.target.position).addScaledVector(GUNES, 1100);
      this.kubbe.position.set(this.cam.position.x, 0, this.cam.position.z); this.ufuk.position.set(this.cam.position.x, this.cam.position.y + 338, this.cam.position.z); // çok uzaktaki kıyı hep ufuk çizgisinde durur
      this.zaman.value = performance.now() / 1000 % 3600;
    }

    // Fotoğraf dokulu zemin ve duvar malzemesi
    yuzey(ad, opt, sat) {
      const key = 'yuzey' + ad + JSON.stringify(opt && !opt.map ? opt : opt && opt.map.id || '');
      if (!this.mats.has(key)) this.mats.set(key, this.doku.yuzey(ad, opt, sat));
      return this.mats.get(key);
    }

    // Araba boyası, parlak ve mat parçaları: çevreyi yansıtır
    parlak(key, opt) {
      key = 'oto' + key;
      if (!this.mats.has(key)) this.mats.set(key, new T.MeshStandardMaterial(opt));
      return this.mats.get(key);
    }

    mat(color, opt) {
      const key = color + JSON.stringify(opt || '');
      if (!this.mats.has(key)) this.mats.set(key, new T.MeshLambertMaterial(Object.assign({ color }, opt)));
      return this.mats.get(key);
    }

    resize(cap) {
      if (cap !== undefined) this.pixelCap = Math.max(0.75, Math.min(cap, 1.75));
      const w = innerWidth, h = this.yuk || innerHeight, tam = Math.max(0.75, Math.min(devicePixelRatio || 1, this.pixelCap));
      const d = this.tam === tam && this.dpr ? this.dpr : tam; this.tam = tam; // düşürülmüş kalite, ekran boyu değişince geri zıplamaz
      this.w = w; this.h = h; this.dpr = d;
      this.gl.setPixelRatio(d);
      this.gl.setSize(w, h, false);
      this.over.width = Math.round(w * d); this.over.height = Math.round(h * d);
      this.cam.aspect = w / h;
      this.cam.fov = w < h ? 74 : 60;
      this.cam.updateProjectionMatrix();
    }

    // ---------- Dünya ----------
    // list: { x, y, z (taban yüksekliği), sx, sy (yükseklik), sz, a, color }
    // menzil: yalnız bu uzaklıklar arasında çizilir
    many(geo, list, mat, golge, menzil) {
      if (!list.length) return null;
      const m = new T.InstancedMesh(geo, mat || this.mat('#ffffff'), list.length);
      const o = new T.Object3D(), c = new T.Color();
      list.forEach((b, i) => {
        o.position.set(b.x, (b.z || 0) + b.sy / 2, b.y);
        o.rotation.set(0, -(b.a || 0), 0);
        o.scale.set(b.sx, b.sy, b.sz);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, c.set(b.color));
      });
      m.frustumCulled = false;
      m.receiveShadow = true; m.castShadow = !!golge;
      this.world.add(m);
      if (this.map.kind === 'sehir' && (list.length > 100 || menzil)) {
        m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage);
        const olcu = new Float64Array(list.length * 4); // x, y, en uzun ve ortanca kenar
        list.forEach((b, i) => { const en = b.en || Math.max(b.sx, b.sy, b.sz); olcu.set([b.x, b.y, en, golge || b.en ? 9 : b.sx + b.sy + b.sz - en - Math.min(b.sx, b.sy, b.sz)], i * 4); });
        const k = { m, olcu, mat: m.instanceMatrix.array.slice(), renk: m.instanceColor.array.slice(), x: 1e9, y: 0, a: 0, f: 0, az: menzil ? menzil[0] ** 2 : 0, cok: menzil ? menzil[1] ** 2 : Infinity };
        m.kopya = k; this.kalabalik.push(k); list.forEach((b, i) => { if (b.dev) b.dev.parca.push({ k, i, ilk: k.mat.slice(i * 16, i * 16 + 16) }); });
      }
      return m;
    }

    // Kalabalık parçalardan (lamba, ağaç, çatı) yalnız kameranın gördükleri ve gölgesi yakına düşenler çizilir
    suz() {
      const c = this.cam, e = c.matrixWorld.elements; c.updateMatrixWorld();
      const bx = -e[8], by = -e[10], n = Math.hypot(bx, by), yon = Math.atan2(by, bx), X = c.position.x, Y = c.position.z;
      // Kamera çok aşağı ya da yukarı bakıyorsa her yön görülebilir
      const yari = n < 0.75 ? 4 : Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) + 0.42, co = Math.cos(yari), ux = Math.cos(yon), uy = Math.sin(yon);
      for (const k of this.kalabalik) {
        if (Math.abs(k.x - X) + Math.abs(k.y - Y) < 90 && Math.abs(K.angDiff(yon, k.a)) < 0.14 && k.f === yari) continue;
        k.x = X; k.y = Y; k.a = yon; k.f = yari;
        const M = k.m.instanceMatrix, R = k.m.instanceColor, j = secKopya(k, M.array, R.array, X, Y, ux, uy, co, yari < 3);
        M.updateRange.count = j * 16; R.updateRange.count = j * 3; // yalnız dolu kısım gönderilir
        k.m.count = j; M.needsUpdate = R.needsUpdate = true;
      }
    }

    // Çarpınca devrilen sokak eşyası. Yalnız görüntüdür, arabayı durdurmaz; tur değişince yerine döner
    // kalin verilirse hafif eşyadır: havaya savrulup yana yatar
    devir(x, y, r, kalin) { const q = { x, y, r, kalin: kalin || 0, t: -1, a: 0, v: 0, kay: 0, parca: [] }; this.devrilen.push(q); return q; }
    devirCiz(v, meId, dt) {
      if (!this.devrilen.length) return;
      if (this.devirTur !== v.round) { this.devirTur = v.round; for (const q of this.devrilen) if (q.t >= 0) { q.t = -1; for (const p of q.parca) { p.k.mat.set(p.ilk, p.i * 16); p.k.x = 1e9; } } }
      // Bu polisin kendi görmediği hırsız onun ekranında hiçbir şey devirmez: ses ve görüntü yerini belli etmesin
      let gizli = 0;
      if (v.mode === 'kovalama' && !v.solo && meId !== v.runnerId) {
        const h = carById(v.cars, v.runnerId), ben = carById(v.cars, meId) || carById(v.cars, this.izle);
        if (h && h !== ben && !(ben && Math.hypot(h.x - ben.x, h.y - ben.y) < C.GORUS && K.gorusAcik(v.map, ben.x, ben.y, h.x, h.y))) gizli = h.id;
      }
      for (const c of v.cars) {
        const hiz = Math.hypot(c.vx, c.vy); if (hiz < 45 || c.out || c.fall > 0 || c.ghost > 0 || c.id === gizli) continue;
        const cos = Math.cos(c.a), sin = Math.sin(c.a);
        for (const q of this.devrilen) {
          const dx = q.x - c.x, dy = q.y - c.y; if (q.t >= 0 || dx * dx + dy * dy > 1600) continue;
          if (Math.abs(dx * cos + dy * sin) > 14 + q.r / 2 || Math.abs(dy * cos - dx * sin) > 8 + q.r / 3) continue;
          q.t = 0; q.a = Math.atan2(c.vy, c.vx) + (q.kalin ? K.clamp((dy * cos - dx * sin) / 14, -1, 1) * 0.5 : 0); q.v = hiz;
          q.kay = q.kalin ? Math.min(hiz * 0.75, 270) : Math.min(hiz * 0.16, 60);
          if (q.kalin) { const X = q.x + Math.cos(q.a) * q.kay, Y = q.y + Math.sin(q.a) * q.kay; if (!K.gorusAcik(this.map, q.x, q.y, X, Y)) q.kay = 24; } // duvarın içinden geçmez
          else this.fx.burst('spark', q.x, q.y, 6, 7, c.vx * 0.5, c.vy * 0.5);
          const me = carById(v.cars, meId), ara = me ? Math.hypot(q.x - me.x, q.y - me.y) : 1e9;
          if (c.id === meId) this.fx.shake = Math.max(this.fx.shake, q.kalin ? 0.08 : K.clamp(hiz / 900, 0.15, 0.5));
          if (ara < 900) this.devrildi = Math.max(this.devrildi || 0, (q.kalin ? 0.12 : 0.34) * (1 - ara / 900));
        }
      }
      const M = this.dM || (this.dM = new T.Matrix4()), P = this.dP || (this.dP = new T.Matrix4()), e = this.dE || (this.dE = new T.Vector3());
      for (const q of this.devrilen) {
        const sure = q.kalin ? 1.2 : 0.6; if (q.t < 0 || q.t > sure + 0.2) continue;
        q.t += dt; const u = Math.min(1, q.t / sure), x = Math.cos(q.a), y = Math.sin(q.a), kay = q.kay * (1 - (1 - u) ** 2);
        const b = u < 0.7 ? u / 0.7 : (u - 0.7) / 0.3, zip = q.kalin ? (u < 0.7 ? 1 : 0.16) * Math.min(38, q.v * 0.11) * 4 * b * (1 - b) + q.kalin * u : 1, aci = q.kalin ? -(1.57 + (q.v > 170 ? 6.283 : 0)) * u : 1.54 * u * u;
        M.makeRotationAxis(e.set(y, 0, -x), aci).setPosition(q.x + x * kay, zip, q.y + y * kay); M.multiply(P.makeTranslation(-q.x, 0, -q.y));
        for (const p of q.parca) { P.fromArray(p.ilk).premultiply(M).toArray(p.k.mat, p.i * 16); p.k.x = 1e9; }
      }
    }
    // Kameraya çok yaklaşan viraj levhası görüntüyü kapatmasın diye gizlenir
    okGizle() {
      const L = this.oklar, c = this.cam.position; if (!L) return;
      L.list.forEach((q, i) => {
        const g = Math.hypot(q.x - c.x, q.h + 27 - c.y, q.y - c.z) < 120; if (g === !!q.g) return; q.g = g;
        for (let t = 0; t < 12; t++) L.m.instanceMatrix.array[i * 16 + t] = g ? 0 : L.mat[i * 16 + t]; L.m.instanceMatrix.needsUpdate = true;
      });
    }

    // Yola boyanmış işaretler: tek mesh, düz dörtgenler. list: { x, y, z, sx, sz, a, color }
    boya(list) {
      const pos = [], col = [], c = new T.Color();
      for (const b of list) {
        const cos = Math.cos(b.a || 0), sin = Math.sin(b.a || 0), p = [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]];
        c.set(b.color);
        for (const [i, j] of p) { const u = i * b.sx / 2, v = j * b.sz / 2; pos.push(b.x + cos * u - sin * v, b.z || 0.5, b.y + sin * u + cos * v); col.push(c.r, c.g, c.b); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new T.Mesh(g, this.yuzey('asfalt', { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.receiveShadow = true; this.world.add(m);
      return m;
    }

    flat(w, h, mat, y) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);
      m.position.y = y; m.receiveShadow = true;
      return m;
    }

    // ---------- Hazırlık ----------
    // Derlenmemiş malzemelerle dolu bir sahneyi tek karede çizmek telefonu dondurur. Parçalar arkada, tek tek çizilir:
    // gölgelendirici derlenir, resim ekran kartına gider. Aynı karede gerçek sahne üstüne çizildiği için ekranda görünmez
    tekCiz(o) {
      if (this.contextLost) return;
      const s = this.scene, eski = s.children, g = o.visible, k = o.frustumCulled;
      s.children = eski.filter(q => q.isLight || q === this.sun.target).concat(o); o.visible = true; o.frustumCulled = false;
      try { this.gl.render(s, this.cam); } finally { s.children = eski; o.visible = g; o.frustumCulled = k; }
    }
    // Malzemesi, biçimi ve gölgesi daha önce sıraya girmemiş parçalar
    parcala(kok, gorulen) {
      const l = [];
      kok.traverse(o => { if (!o.material) return; const k = o.material.uuid + !!o.isInstancedMesh + !!o.castShadow; if (!gorulen.has(k)) { gorulen.add(k); l.push(() => this.tekCiz(o)); } });
      return l;
    }
    // ms: bu karede harcanacak en çok süre. En az bir iş yapılır
    sirala(ms) { const b = performance.now(); do { const is = this.sira.shift(); if (!is) return; try { is(); } catch (e) { console.warn(e); } } while (performance.now() - b < ms); }

    // Oyunda ilk kez görülecek her malzeme lobide hazırlanır: küçük bir pist, deniz, polis arabası, adlar, efektler
    oyunHazirla() {
      const gor = new Set(), S = this.sira;
      S.push(() => this.doku.dalga(), () => this.doku.kopuk());
      K.VEHICLES.forEach((_, i) => S.push(() => K.carModel(i, true)));
      S.push(() => {
        const parca = { x1: 0, y1: 0, x2: 40, y2: 0, w: 60, w1: 60, w2: 60, h1: 0, h2: 0, m1: 0, m2: 0, b1: 0.3, b2: 0.3, n1: 0, n2: 0, k: 0, s: 20 }, uc = { x1: 900, y1: 0, x2: 900, y2: 0, w: 60, w1: 60, w2: 60, h1: 0, h2: 0, b1: 0, b2: 0, k: 0, uc: true }, bas = { x: 0, y: 0, h: 0, a: 0, k: 0, i: 0, cizgi: { x: 0, y: 0, a: 0 } };
        const pist = { kind: 'pist', mode: 'parkur', seed: 0, renk: 0, caps: [parca, uc], bosluk: [], zemin: [[parca]], kemer: [bas], ramps: [], pads: [], circles: [], kuleler: [{ x: 0, y: 0, h: 9 }], routes: [[bas, bas]], cps: [bas], bounds: { x: 0, y: 0, w: 40, h: 60 } };
        const { map, world, oklar, gate, seaMat, kalabalik, plate, parts, sumoU, mats } = this, w = new T.Group(), gecici = new Map();
        const { siren } = this.doku; // siren ışığı yalnız şehir malzemesindedir
        try { this.map = pist; this.world = w; this.mats = gecici; this.doku.siren = false; this.deniz(pist); this.buildTrack(pist); this.buildSumo({ hole: 0.3, segments: [{ a0: 0, a1: 1 }] }); } catch (e) { console.warn(e); } finally { Object.assign(this, { map, world, oklar, gate, seaMat, kalabalik, plate, parts, sumoU, mats }); this.doku.siren = siren; } // hazırlanamayan parça ilk görüldüğünde derlenir
        const o = this.makeCar(0, '#ffffff', true, 'KOD', '#ffffff'); this.scene.remove(o.g);
        this.drawRing({ mode: '', cars: [] }, 0);
        for (const k of [w, o.g, this.fx.trailMesh, this.fx.bitMesh, this.fx.smokeMesh, this.fx.haleMesh, this.ring, this.izHalka]) S.push(...this.parcala(k, gor));
        const ortak = this.ortak();
        S.push(() => { this.derlenenSakla(); for (const q of gecici.values()) q.dispose(); w.traverse(q => { if (q.isInstancedMesh) q.dispose(); if (q.geometry && !ortak.includes(q.geometry)) q.geometry.dispose(); }); o.label.material.map.dispose(); this.textures.delete(o.label.material.map); o.label.material.dispose(); this.oyunHazir = true; });
      });
    }
    derlenenSakla() { for (const p of this.gl.info.programs) if (!p.kalici) { p.kalici = true; p.usedTimes++; } }
    ortak() { return [this.box, this.box5, this.cyl, this.ince, this.direk, this.duba, this.uc, this.kutu, this.yer]; }

    deniz(map) {
      const dalga = this.doku.dalga(); dalga.repeat.set(200, 200); this.textures.add(dalga);
      const su = this.parlak('su', { color: '#1d5566', roughness: 0.22, metalness: 0.1, normalMap: dalga, normalScale: new T.Vector2(0.55, 0.55), envMapIntensity: 0.9 });
      // Denizin sisi gerçek uzaklığa göredir ve ufuk silindirinden (9000) önce tamamlanır: birleşim çizgisi görünmez
      su.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, 8800.0, length(vViewPosition)));'); };
      const sea = this.flat(40000, 40000, su, -70); this.seaMat = su;
      sea.position.x = map.bounds.x + map.bounds.w / 2;
      sea.position.z = map.bounds.y + map.bounds.h / 2;
      this.world.add(sea);
    }

    setMap(map, force) {
      if (this.map === map && !force) return;
      K.Podyum.bitir(this, GOLGE);
      if (!this.ufuk.material.map) this.ufukCiz();
      if (!this.cevre) this.gokYenile(true);
      this.map = map;
      this.lastFrameStamp = this.frameCount = this.frameIndex = 0; this.nextQualityCheck = performance.now() + 2000; // harita kurulurken geçen süre telefonu yavaş göstermesin
      this.fx.clear();
      if (this.world) {
        const ortak = this.ortak();
        this.scene.remove(this.world);
        this.world.traverse(o => {
          if (o.isInstancedMesh) o.dispose();
          if (o.geometry && !ortak.includes(o.geometry)) o.geometry.dispose();
        });
      }
      if (this.map) {
        for (const id of [...this.cars.keys()]) this.dropCar(id);
        // Malzeme silinse de derlenmiş gölgelendirici kalsın: sayısı sınırlı, yeni turda yeniden derlemek oyunu dondurur
        this.derlenenSakla();
        for (const m of this.mats.values()) m.dispose(); this.mats.clear();
        for (const tex of this.textures) tex.dispose(); this.textures.clear();
      }
      this.world = new T.Group(); this.kalabalik = []; this.devrilen = []; this.oklar = null;
      this.scene.add(this.world);
      this.seaMat = null;
      this.movers = [];
      this.plate = null;
      this.mini = null;
      this.look = null;
      this.ufuk.rotation.y = map.seed % 628 / 100;
      this.doku.siren = map.kind === 'sehir'; this.trafikHal = -1; this.isiklar = null;
      if (map.kind === 'sehir') this.buildCity(map);
      if (map.kind !== 'sehir' || map.sahil) {
        this.deniz(map);
        if (map.kind === 'pist') this.buildTrack(map); else if (map.kind === 'sumo') this.buildSumo(map);
      }
      this.buildCircles(map);
    }

    buildCity(map) {
      const S = map.size, mid = S / 2, P = map.pitch, Y = C.ROAD, son = v => v > 0 && v < S;
      const land = this.flat(30000, 30000, this.yuzey('cim', { color: '#5d7040' }), -2);
      land.position.set(map.sahil ? 14984 : mid, -2, mid); // sahilde batı yanı deniz
      const road = this.flat(S, S, this.yuzey('asfalt', { color: '#5b5d61' }), 0);
      road.position.set(mid, 0, mid);
      this.world.add(land, road);

      const kaldirim = [], cim = [], kum = [], boyalar = [], bordur = [], esya = [], lambalar = [], depo = [], cali = [];
      for (const b of map.blocks) {
        const x = b.x + C.BLOCK / 2, y = b.y + C.BLOCK / 2, ic = C.BLOCK - C.WALK * 1.4, u = { x, y, sx: ic, sy: 2, sz: ic };
        bordur.push({ x, y, sx: C.BLOCK, sy: 1.5, sz: C.BLOCK, color: '#a9a69e' });
        if (b.type === 'park') { kaldirim.push({ x, y, sx: C.BLOCK - 5, sy: 1.8, sz: C.BLOCK - 5, color: '#b3aea4' }); cim.push(Object.assign(u, { color: '#5f7a3c' })); }
        else if (b.type === 'kum') kum.push(Object.assign(u, { sx: C.BLOCK - 5, sz: C.BLOCK - 5, color: '#d8c79c' }));
        else if (b.type === 'otopark') {
          kaldirim.push({ x, y, sx: C.BLOCK - 5, sy: 1.8, sz: C.BLOCK - 5, color: '#b3aea4' });
          esya.push(Object.assign(u, { color: '#55575b' }));
          for (const v of [-300, -190, 190, 300]) for (let k = 0; k <= 22; k++) boyalar.push({ x: x - 308 + k * 28, y: y + v, z: 2.4, sx: 1.4, sz: 52, color: '#d9d6cc' });
        } else kaldirim.push(Object.assign(u, { sx: C.BLOCK - 5, sz: C.BLOCK - 5, color: b.type === 'meydan' ? '#c2b59e' : '#b3aea4' }));
      }
      // Kesik orta çizgi, kenar çizgisi, dur çizgisi ve yaya geçidi
      const cizgi = '#ddd9cf';
      this.yolIzleri(map, boyalar);
      for (let i = 0; i <= C.BLOCKS; i++) for (let j = 0; j < C.BLOCKS; j++) {
        const u = i * P + Y / 2, a = Y + j * P;
        for (let k = 0; k < 12; k++) for (const s of [-1, 0, 1]) { const v = a + 78 + k * 57, e = s * Y / 4, sari = s ? cizgi : '#d8a938'; boyalar.push({ x: u + e, y: v, sx: 1.6, sz: s ? 26 : 57.2, color: sari }, { x: v, y: u + e, sx: s ? 26 : 57.2, sz: 1.6, color: sari }); }
        for (const s of [-1, 1]) boyalar.push({ x: u + s * (Y / 2 - 9), y: a + C.BLOCK / 2, sx: 2, sz: C.BLOCK - 76, color: cizgi }, { x: a + C.BLOCK / 2, y: u + s * (Y / 2 - 9), sx: C.BLOCK - 76, sz: 2, color: cizgi });
      }
      for (const q of map.crossings) for (const s of [-1, 1]) {
        const d = s * (Y / 2 + 17), dur = s * (Y / 2 + 38);
        for (let k = -4; k <= 4; k++) { if (son(q.x + d)) boyalar.push({ x: q.x + d, y: q.y + k * 17.6, sx: 24, sz: 8.5, color: cizgi }); if (son(q.y + d)) boyalar.push({ x: q.x + k * 17.6, y: q.y + d, sx: 8.5, sz: 24, color: cizgi }); }
        if (son(q.x + dur)) boyalar.push({ x: q.x + dur, y: q.y - s * Y / 4, sx: 5, sz: Y / 2 - 14, color: cizgi });
        if (son(q.y + dur)) boyalar.push({ x: q.x + s * Y / 4, y: q.y + dur, sx: Y / 2 - 14, sz: 5, color: cizgi });
      }
      // Harita sınırı: beton bariyer
      for (const [x, y, sx, sz] of [[mid, -8, S + 32, 16], [mid, S + 8, S + 32, 16], [-8, mid, 16, S + 32], [S + 8, mid, 16, S + 32]]) {
        const alcak = map.sahil && x === -8;
        esya.push({ x, y, sx, sy: alcak ? 6 : 11, sz, color: '#b7b3aa' }, { x, y, z: alcak ? 6 : 11, sx: sx - 8, sy: 3, sz: sz - 8, color: '#a29e95' });
      }
      if (map.ad === 'Meydan') this.many(this.cyl, [[640, '#c4b8a2'], [624, '#a3947c'], [400, '#c4b8a2'], [388, '#b1a288'], [110, '#8f8069'], [96, '#c9bda7']].map(([q, color], i) => ({ x: mid, y: mid, z: i * 0.3, sx: q, sy: 2.4, sz: q, color })), this.yuzey('kaldirim', undefined, 0.35));

      // Binalar: her cephe gerçek kat ve pencere sayısına göre döşenir. 0-2 cephe türü, 3 dükkânlar
      const TENTE = ['#b5482a', '#b3202a', '', '#2f6b3a', '#2d5a96', '#7a2b48', '', '#d39a24'], cephe = [0, 1, 2, 3].map(() => ({ p: [], n: [], u: [], c: [] })), renk = new T.Color(), KAT = 33, DUK = 42;
      const duvar = (o, x, y, nx, ny, w, z0, z1, u1, v0, v1, u0 = 0) => {
        const tx = -ny, ty = nx, k = [[-1, z0, u0, v0], [1, z0, u0 + u1, v0], [1, z1, u0 + u1, v1], [-1, z0, u0, v0], [1, z1, u0 + u1, v1], [-1, z1, u0, v1]];
        for (const [s, z, u, v] of k) { o.p.push(x - tx * s * w / 2, z, y - ty * s * w / 2); o.n.push(nx, 0, ny); o.u.push(u, v); o.c.push(renk.r, renk.g, renk.b); }
      };
      const dis = this.mahalle(map, kaldirim, cali);
      for (const b of map.rects.concat(dis)) {
        const h = 110 + b.tall * b.tall * 780 + b.tall * 120, x = b.x + b.w / 2, y = b.y + b.h / 2, tur = h > 420 ? 2 : b.color % 2, kat = Math.max(1, Math.round((h - DUK) / KAT)), ton = HOUSE[b.color];
        // Yüksek kuleler yukarıda daralır
        const kule = tur === 2 && b.w > 120 && b.h > 120, bel = DUK + Math.round(kat * 0.62) * KAT, dar = 0.74, kay2 = (b.deco + b.color) % 4;
        if (kule) for (const [nx, ny, w] of [[1, 0, b.h * dar], [-1, 0, b.h * dar], [0, 1, b.w * dar], [0, -1, b.w * dar]]) {
          const cx = x + nx * b.w * dar / 2, cy = y + ny * b.h * dar / 2; renk.set('#9aa1a6');
          duvar(cephe[2], cx, cy, nx, ny, w, bel, h, Math.max(1, Math.round(w / 34)) / 4, kay2 / 4, (kay2 + kat - Math.round(kat * 0.62)) / 4);
          esya.push({ x: cx - nx * 2, y: cy - ny * 2, z: h - 1, sx: nx ? 7 : w + 3, sy: 8, sz: nx ? w + 3 : 7, color: '#7f858a' });
        }
        if (kule) esya.push({ x, y, z: h - 3, sx: b.w * dar - 4, sy: 4, sz: b.h * dar - 4, color: '#6b6a68' });
        const ust = kule ? bel : h;
        for (const [nx, ny, w] of [[1, 0, b.h], [-1, 0, b.h], [0, 1, b.w], [0, -1, b.w]]) {
          const cx = x + nx * b.w / 2, cy = y + ny * b.h / 2, kay = (b.deco + b.color) % 4;
          const say = Math.max(1, Math.round(w / 74)), ilk = ((b.x * 0.37 + b.y * 0.83 | 0) + (nx ? 5 : 0) + (nx + ny > 0 ? 3 : 0) + b.color) % 8;
          renk.set('#ffffff'); duvar(cephe[3], cx, cy, nx, ny, w, 0, DUK, say / 8, 0, 1, ilk / 8);
          for (let q = 0; q < say; q++) {
            const no = (ilk + q) % 8, h = (b.x * 3 + b.y * 5 + q * 7 + nx * 11 + ny * 13 | 0) % 7, m = (q + 0.5) / say - 0.5, X = cx + ny * w * m, Y = cy - nx * w * m, r = TENTE[no]; // u sola göre artar
            if (r && h % 7 > 2) for (const [u, z, d, y] of [[5.5, 30.5, 11, 1.4], [11.4, 27.6, 0.9, 3.6]]) esya.push({ x: X + nx * u, y: Y + ny * u, z, sx: nx ? d : w / say - 7, sy: y, sz: nx ? w / say - 7 : d, color: r });
            if (h === 0 || h === 4) esya.push({ x: X + nx * 6, y: Y + ny * 6, z: 43, sx: nx ? 10 : 1.4, sy: 11, sz: nx ? 1.4 : 10, color: TENTE[(no + 3) % 8] || '#e8e2d4' });
          }
          renk.set(tur === 2 ? '#9aa1a6' : ton); duvar(cephe[tur], cx, cy, nx, ny, w, DUK, ust, Math.max(1, Math.round(w / 34)) / 4, kay / 4, (kay + (kule ? Math.round(kat * 0.62) : kat)) / 4);
          esya.push({ x: cx - nx * 2, y: cy - ny * 2, z: ust - 1, sx: nx ? 7 : w + 3, sy: 8, sz: nx ? w + 3 : 7, color: tur === 2 ? '#7f858a' : '#b9b1a2' });   // çatı korkuluğu
          esya.push({ x: cx, y: cy, z: DUK - 2, sx: nx ? 3 : w + 3, sy: 3.4, sz: nx ? w + 3 : 3, color: '#a9a295' });
        }
        esya.push({ x, y, z: ust - 3, sx: b.w - 4, sy: 4, sz: b.h - 4, color: '#6b6a68' });
        esya.push({ x: x - b.w * .24, y: y + b.h * .18, z: h, sx: 34, sy: 16, sz: 26, color: '#8b9195' }, { x: x - b.w * .24, y: y + b.h * .18, z: h + 16, sx: 20, sy: 2, sz: 14, color: '#4c5155' });
        if (b.w > 95 && b.h > 95) { esya.push({ x: x + b.w * .2, y: y - b.h * .2, z: h, sx: 38, sy: 22, sz: 30, color: '#9c8f7e' }); depo.push({ x: x + b.w * .2, y: y + b.h * .2, z: h + 5, sx: 11, sy: 20, sz: 11, color: '#86786a' }); }
        lambalar.push({ x: x - b.w * .3, y: y - b.h * .3, z: h, sx: 0.8, sy: 32, sz: 0.8, color: '#4d5360' });
      }
      cephe.forEach((o, i) => {
        if (!o.p.length) return;
        const g = new T.BufferGeometry(), t = i === 3 ? this.doku.dukkan() : this.doku.pencere(i); this.textures.add(t);
        g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(o.c, 3));
        const m = new T.Mesh(g, this.yuzey(i === 0 ? 'tugla' : 'siva', i === 3 ? { map: t, vertexColors: true, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.3 } : { map: t, vertexColors: true }, 0.35));
        m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.world.add(m);
      });

      // Sokak lambası, bank, çalı
      map.blocks.forEach((b, i) => {
        for (const [u, v, dx, dy] of [0.14, 0.5, 0.86].flatMap(k => [[14, C.BLOCK * k, -1, 0], [C.BLOCK - 14, C.BLOCK * k, 1, 0], [C.BLOCK * k, 14, 0, -1], [C.BLOCK * k, C.BLOCK - 14, 0, 1]])) {
          const x = b.x + u, y = b.y + v;
          const dev = this.devir(x, y, 14);
          lambalar.push({ dev, x, y, sx: 1.1, sy: 84, sz: 1.1, color: '#4a5055' }, { x, y, sx: 2.2, sy: 8, sz: 2.2, color: '#3c4145' });
          esya.push({ dev, x: x + dx * 10, y: y + dy * 10, z: 83, sx: dx ? 22 : 1.4, sy: 1.4, sz: dx ? 1.4 : 22, color: '#4a5055' }, { dev, x: x + dx * 20, y: y + dy * 20, z: 81.4, sx: dx ? 12 : 5, sy: 2, sz: dx ? 5 : 12, color: '#d5d8da' });
        }
        // Kaldırım ağacı: küçük, çarpınca lamba gibi devrilir
        if (b.type !== 'kum' && b.type !== 'park') for (const k of [0.32, 0.68]) for (const [u, v] of [[14, C.BLOCK * k], [C.BLOCK - 14, C.BLOCK * k], [C.BLOCK * k, 14], [C.BLOCK * k, C.BLOCK - 14]]) {
          const x = b.x + u, y = b.y + v, dev = this.devir(x, y, 16), t = (x * 7 + y * 13 | 0) % 5, boy = 60 + t * 4;
          this.disAgac.push({ govde: { dev, x, y, sx: 1.9, sy: boy * 0.62, sz: 1.9, color: '#6d5a49' }, tepe: { dev, x, y, z: boy * 0.62, sx: 32 + t * 2, sy: boy * 0.74, sz: 32 + t * 2, a: t * 1.3, color: ['#ffffff', '#e6ecd2', '#d2dfc4'][t % 3] } });
        }
        const cy = b.y + C.BLOCK / 2;
        const dev = i % 3 === 0 && this.devir(b.x + 17, cy, 24);
        if (dev) esya.push({ dev, x: b.x + 17, y: cy, z: 6, sx: 8, sy: 1.4, sz: 34, color: '#7c5638' }, { dev, x: b.x + 21, y: cy, z: 9, sx: 1.4, sy: 7, sz: 34, color: '#7c5638' }, { dev, x: b.x + 17, y: cy - 13, z: 1.5, sx: 7, sy: 5, sz: 1.6, color: '#33373b' }, { dev, x: b.x + 17, y: cy + 13, z: 1.5, sx: 7, sy: 5, sz: 1.6, color: '#33373b' });
        if (b.type !== 'kum') for (const v of [-250, -236, -222, 180, 194, 208]) cali.push({ x: b.x + C.BLOCK - 15, y: cy + (i % 2 ? -v : v), z: 0, sx: 17, sy: 17, sz: 17, color: '#aebc98' });
      });
      this.sokak(map, esya, lambalar);
      this.many(this.box, bordur, this.yuzey('siva', undefined, 0.2));
      this.many(this.box, kaldirim, this.yuzey('kaldirim', undefined, 0.25));
      this.many(this.box, cim, this.yuzey('cim', undefined, 0.45)); this.many(this.box, kum, this.yuzey('kum'));
      this.many(this.box5, esya, this.yuzey('siva', undefined, 0.2)); this.many(this.ince, depo); this.many(this.direk, lambalar, null, true); // binanın gölgesini cepheler düşürür
      const kare = [[], [], [], [], [], [], [], [], []]; // dokuz parça: görünmeyen mahallenin boyası çizilmez
      for (const q of boyalar) kare[K.clamp(q.x / S * 3 | 0, 0, 2) + 3 * K.clamp(q.y / S * 3 | 0, 0, 2)].push(q);
      for (const l of kare) if (l.length) this.boya(l);
      this.cali = cali;
    }

    // Yolun tekdüzeliğini kıran izler: asfalt yaması, rögar kapağı, yağ lekesi, şerit okları
    yolIzleri(map, boyalar) {
      const P = map.pitch, Y = C.ROAD, r = this.zar(map.seed + 5);
      for (let dik = 0; dik < 2; dik++) for (let i = 0; i <= C.BLOCKS; i++) for (let j = 0; j < C.BLOCKS; j++) {
        const koy = (u, v, en, boy, color, z, a) => { const o = i * P + Y / 2 + u, s = Y + j * P + v; boyalar.push(dik ? { x: o, y: s, z, sx: en, sz: boy, a: a || 0, color } : { x: s, y: o, z, sx: boy, sz: en, a: -(a || 0), color }); };
        for (let k = 0; k < 2; k++) if (r() < 0.75) koy((r() - 0.5) * 130, 90 + r() * 600, 26 + r() * 34, 40 + r() * 130, ['#4b4d51', '#53555a', '#6a6b6e'][r() * 3 | 0], 0.25);
        if (r() < 0.5) { const u = (r() < 0.5 ? -1 : 1) * 20, v = 110 + r() * 560; for (const a of [0, 0.785]) koy(u, v, 8.4, 8.4, '#3f4043', 0.4, a); for (const a of [0, 0.785]) koy(u, v, 5.6, 5.6, '#5f6165', 0.45, a); }
        for (const s of [-1, 1]) { // kavşağa gelen iki şeride birer ok
          const ileri = dik ? s > 0 ? -1 : 1 : s, v0 = ileri > 0 ? C.BLOCK - 92 : 92;
          for (const u of [23, 66]) { koy(s * u, v0, 2.6, 30, '#ddd9cf', 0.5); for (const e of [-1, 1]) koy(s * u + e * 3.6, v0 + ileri * 12, 2.6, 12, '#ddd9cf', 0.5, e * ileri * 0.65); }
        }
      }
      for (const q of map.onarim) boyalar.push({ x: q.x, y: q.y, z: 0.45, sx: 118, sz: 42, a: q.a, color: '#37332e' }, { x: q.x + Math.cos(q.a) * 14, y: q.y + Math.sin(q.a) * 14, z: 0.48, sx: 60, sz: 30, a: q.a, color: '#6b5a43' });
    }
    zar(t) { t = t >>> 0 || 1; return () => { t = (Math.imul(t, 1664525) + 1013904223) >>> 0; return t / 4294967296; }; }

    // Park etmiş arabalar, trafik ışıkları, duraklar, yol onarımı, çöp kutuları
    sokak(map, esya, lambalar) {
      const RENK = ['#e9e8e4', '#c9ccd0', '#8b9096', '#24272b', '#f3f2ee', '#5a6068', '#7c1d1b', '#1f3a66', '#a9a294', '#27483a', '#b7bbbf', '#35383d'], TICARI = ['#efeee9', '#e9e8e4', '#d8d9d6', '#2f6da3', '#c9ccd0', '#8f2a22'];
      const boya = this.parlak('park', { vertexColors: true, roughness: 0.34, metalness: 0.25, envMapIntensity: 1.1 });
      boya.onBeforeCompile = s => { // beyaz köşe boyadır; cam parlak, lastik mat
        s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = min(color.r, color.b) > 0.99 ? instanceColor.xyz : color;');
        s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float kap = dot(vColor, vec3(1.0)); float roughnessFactor = kap < 0.02 ? 0.08 : kap < 0.05 ? 0.9 : roughness;');
      };
      boya.customProgramCacheKey = () => 'park';
      const kalip = [], temas = [];
      for (let tip = 0; tip < 4; tip++) {
        const yakin = K.parkAraba(tip), l = map.arac.filter(q => q.tip === tip).map(q => ({ x: q.x, y: q.y, z: q.z - 0.5, sx: 1, sy: 1, sz: 1, en: 48, a: q.a, color: (tip === 3 ? TICARI : RENK)[tip === 3 ? q.renk % 6 : q.renk] }));
        this.many(yakin, l, boya, false, [0, 520]); this.many(K.parkAraba(tip, true), l, boya, false, [520, 1e6]);
        for (const q of l) { kalip.push({ x: q.x, y: q.y, z: q.z + 0.5, sx: yakin.l, sy: yakin.h, sz: yakin.w, a: q.a, en: 48, color: '#ffffff' }); temas.push({ x: q.x, y: q.y, z: q.z + 1.3, sx: yakin.l * 1.25, sy: 0.01, sz: yakin.w * 1.7, a: q.a, color: '#ffffff' }); }
      }
      for (const q of kalip) q.z -= q.sy / 2; // kalıbın tabanı sıfırdadır
      this.many(this.kalip, kalip, this.kalipMat, true, [0, 520]); this.many(this.yer, temas, this.temas, false, [0, 1500]);

      const kutu = (dev, x, y, a) => (u, v, z, sx, sy, sz, color) => esya.push({ dev, x: x + Math.cos(a) * u - Math.sin(a) * v, y: y + Math.sin(a) * u + Math.cos(a) * v, z, sx, sy, sz, a, color });
      // Trafik ışığı: karşı köşede, kolu yolun üstüne uzanır
      const isik = [], S = map.size;
      for (const q of map.crossings) for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2, dx = Math.round(Math.cos(a)), dy = Math.round(Math.sin(a)), kose = C.ROAD / 2 + 13, x = q.x + (dx - dy) * kose, y = q.y + (dy + dx) * kose, g = [q.x - dx * 200, q.y - dy * 200];
        if (x < 0 || y < 0 || x > S || y > S || g[0] < 0 || g[1] < 0 || g[0] > S || g[1] > S) continue;
        if (map.ad === 'Meydan' && Math.hypot(x - S / 2, y - S / 2) < 700) continue; // meydanın içinde ışık olmaz
        const dev = this.devir(x, y, 14), b = kutu(dev, x, y, a);
        lambalar.push({ dev, x, y, sx: 1.4, sy: 82, sz: 1.4, color: '#3d4347' }, { x, y, sx: 2.6, sy: 6, sz: 2.6, color: '#33383c' });
        b(0, -24, 80, 1.6, 1.6, 48, '#3d4347'); b(0, -46, 62, 4, 18, 7, '#1d2124'); b(2.3, -46, 60.5, 0.6, 21, 10, '#15181a'); b(0, 0, 26, 4, 11, 5, '#1d2124');
        for (let n = 0; n < 3; n++) isik.push({ dev, dik: k % 2, n, x: x - dx * 2.2 + dy * 46, y: y - dy * 2.2 - dx * 46, z: 74.4 - n * 5.6, sx: 0.8, sy: 4.4, sz: 4.4, a, en: 26, color: '#000000' });
      }
      this.isiklar = { list: isik, m: this.many(this.box5, isik, this.mat2 || (this.mat2 = new T.MeshBasicMaterial({ color: '#ffffff' })), false, [0, 2600]) };

      // Durak: arka camı, çatısı, bankı ve ışıklı ilan panosu
      for (const q of map.durak) {
        const b = kutu(this.devir(q.x, q.y, 40), q.x, q.y, q.a);
        b(0, 0, 26, 66, 1.6, 20, '#2f3a44'); b(0, 8, 5, 62, 20, 0.7, '#9db4bf'); for (const u of [-31, 31]) b(u, 8, 0, 1.6, 27, 1.6, '#3c454d'); b(-31, -7, 0, 1.4, 26, 1.4, '#3c454d');
        b(-6, 3, 5, 38, 1.2, 5, '#a9713c'); for (const u of [-20, 8]) b(u, 3, 0, 1.4, 5, 4, '#3c454d'); b(31, 0, 5, 1.6, 20, 13, '#e6b83a'); b(30, 0, 9, 1.2, 9, 9, '#c0392b');
        b(44, -6, 0, 1.4, 34, 1.4, '#3c454d'); b(44, -6, 27, 1.2, 10, 10, '#1f5fae');
      }
      // Yol onarımı: çevresinde koni, iki ucunda kırmızı beyaz bariyer. Hepsi savrulur
      const koni = [];
      for (const q of map.onarim) {
        const at = (u, v) => [q.x + Math.cos(q.a) * u - Math.sin(q.a) * v, q.y + Math.sin(q.a) * u + Math.cos(q.a) * v];
        for (const [u, v] of [[-104, 12], [-88, -6], [-70, -25], [-35, -26], [0, -26], [35, -26], [70, -25]]) { const [x, y] = at(u, v); koni.push({ dev: this.devir(x, y, 8, 2.2), x, y, z: -0.8, sx: 1.6, sy: 1.6, sz: 1.6, a: u, en: 14, color: '#ffffff' }); }
        for (const u of [-66, 66]) { const [x, y] = at(u, 0), b = kutu(this.devir(x, y, 26, 1.5), x, y, q.a); for (let k = 0; k < 5; k++) b(0, -16 + k * 8, 9, 1.2, 5, 8, k % 2 ? '#f0ece2' : '#c5281c'); for (const v of [-15, 15]) { b(0, v, 0, 1.4, 14, 1.4, '#6e7276'); b(0, v, 0, 9, 1.2, 2, '#6e7276'); } }
      }
      this.many(this.koni || (this.koni = K.koni()), koni, this.yuzey('siva', { vertexColors: true }, 0.1), true, [0, 1800]);

      // Çöp kutusu, koli, yangın musluğu, reklam panosu: her kaldırımda başka
      const r = this.zar(map.seed + 9);
      for (const o of map.blocks) for (let yan = 0; yan < 4; yan++) {
        const at = (u, v) => yan === 0 ? [o.x + v, o.y + u] : yan === 1 ? [o.x + C.BLOCK - v, o.y + u] : yan === 2 ? [o.x + u, o.y + v] : [o.x + u, o.y + C.BLOCK - v], a = yan < 2 ? Math.PI / 2 : 0;
        const koy = (u, v, rad, kalin) => { const [x, y] = at(u, v); return kutu(this.devir(x, y, rad, kalin), x, y, a); };
        for (const k of [0.2, 0.44, 0.79]) if (r() < 0.6) { const b = koy(C.BLOCK * k, 13, 9, 3), c = ['#2f6b3a', '#3b4247', '#1f5fae'][r() * 3 | 0]; b(0, 0, 1.5, 7, 10.5, 7, c); b(0, 0, 12, 7.8, 1.6, 7.8, '#22262a'); }
        if (r() < 0.35) { const b = koy(C.BLOCK * 0.26, 12, 7, 2); b(0, 0, 1.5, 3.4, 7, 3.4, '#b8261c'); b(0, 0, 5.5, 6.4, 2, 2.2, '#b8261c'); b(0, 0, 8.5, 2.4, 1.6, 2.4, '#d8d4c8'); }
        if (o.type !== 'bina') continue;
        for (let n = r() * 3 | 0; n > 0; n--) { const u = 90 + r() * 600, b = koy(u, 33, 9, 3), s = 6 + r() * 4; b(0, 0, 1.5, s, s * 0.8, s, '#b08a5a'); if (r() < 0.5) b(1, 0.5, 1.5 + s * 0.8, s * 0.7, s * 0.6, s * 0.7, '#c19c6b'); }
        if (r() < 0.22) { const b = koy(C.BLOCK * 0.59, 15, 16); b(0, 0, 1.5, 15, 30, 2.4, '#2c3237'); for (const s of [-1, 1]) b(0, s * 1.35, 6, 12, 23, 0.3, ['#e0a526', '#c0392b', '#2f8f83', '#e8e0cf'][r() * 4 | 0]); }
      }
    }

    // Kavşak ışıkları iki yöne sırayla yanar; saat oyunun saatidir, her telefonda aynı
    trafik(t) {
      const L = this.isiklar; if (!L || !L.m) return;
      const s = t % 18, hal = s < 7.5 ? 0 : s < 9 ? 1 : s < 16.5 ? 2 : 3; if (hal === this.trafikHal) return;
      this.trafikHal = hal; const k = L.m.kopya, c = new T.Color(), RENK = [['#ff3322', '#2e0b08'], ['#ffc02a', '#2d2208'], ['#35ff8a', '#08290f']];
      L.list.forEach((q, i) => { const benim = hal >> 1 === q.dik, yanan = benim ? hal & 1 ? 1 : 2 : 0; c.set(RENK[q.n][yanan === q.n ? 0 : 1]).toArray(k.renk, i * 3); });
      k.x = 1e9;
    }

    // En yakın üç polisin tepe lambası çevresini boyar. v.siren: -1 mavi, 1 kırmızı
    sirenler(v) {
      const Y = this.doku.sirenYer.value, R = this.doku.sirenRenk.value, cam = this.cam.position;
      v.siren = this.fx.calm ? 0.35 : K.clamp(Math.sin(performance.now() / 1000 * Math.PI * 2 * 1.5) * 1.8, -1, 1);
      const l = v.mode === 'kovalama' ? v.cars.filter(c => c.id !== v.runnerId && !c.out && (!v.tek || c.id === v.tek)).map(c => ({ c, d: Math.hypot(c.x - cam.x, c.y - cam.z) })).filter(q => q.d < 1700).sort((a, b) => a.d - b.d) : [];
      for (let i = 0; i < 3; i++) {
        const q = l[i]; if (!q) { Y[i].w = 0; continue; }
        Y[i].set(q.c.x, 24 + q.c.z, q.c.y, Math.abs(v.siren) * (q.d < 220 ? 0.22 : 0.75) * K.clamp((1700 - q.d) / 300, 0, 1));
        if (v.siren > 0) R[i].setRGB(1.5, 0.12, 0.08); else R[i].setRGB(0.1, 0.32, 1.7);
      }
    }

    // Bariyerin ardındaki mahalle: yalnız görüntü, araba oraya geçemez. Aynı harita hep aynı görünür
    mahalle(map, kaldirim, cali) {
      const S = map.size, liste = [], agac = []; let t = map.seed >>> 0 || 1;
      const r = () => { t = (Math.imul(t, 1664525) + 1013904223) >>> 0; return t / 4294967296; };
      for (let yan = map.sahil ? 1 : 0; yan < 4; yan++) { // 0 batı, 1 doğu, 2 kuzey, 3 güney
        const yer = (u, d) => yan === 0 ? [-d, u] : yan === 1 ? [S + d, u] : yan === 2 ? [u, -d] : [u, S + d], dik = yan < 2;
        const bas = map.sahil && !dik ? 200 : -700, son = S + 700;
        const [kx, ky] = yer((bas + son) / 2, 92); kaldirim.push({ x: kx, y: ky, sx: dik ? 150 : son - bas, sy: 2, sz: dik ? son - bas : 150, color: '#b3aea4' });
        for (const [uzak, derin, az, cok] of [[172, 240, 0.12, 0.62], [620, 300, 0.45, 0.95]]) for (let u = bas; u < son - 200;) {
          const w = 190 + r() * 170, [x, y] = yer(u + w / 2, uzak + derin / 2), bosluk = r() < 0.18;
          if (!bosluk) liste.push({ x: x - (dik ? derin : w) / 2, y: y - (dik ? w : derin) / 2, w: dik ? derin : w, h: dik ? w : derin, tall: az + r() * (cok - az), color: r() * 6 | 0, deco: r() * 4 | 0 });
          u += w + (r() < 0.3 ? 70 : 6);
        }
        for (let u = bas + 60; u < son; u += 390) {
          const [x, y] = yer(u + r() * 90, 100), boy = 78 + r() * 26, en = 56 + r() * 14;
          agac.push({ govde: { x, y, sx: 3.4, sy: boy * 0.62, sz: 3.4, color: '#6d5a49' }, tepe: { x, y, z: boy * 0.62, sx: en, sy: boy * 0.78, sz: en, a: r() * 6.28, color: ['#ffffff', '#e6ecd2', '#d2dfc4'][r() * 3 | 0] } });
          const [cx, cy] = yer(u + 195, 34); cali.push({ x: cx, y: cy, z: 0, sx: 18, sy: 17, sz: 18, color: '#aebc98' });
        }
      }
      this.disAgac = agac;
      return liste;
    }

    // Pist: kıvrılan şerit, renkli bariyerler, ışıklı kenar, köprü ayakları, kemerler ve ufukta şehir
    buildTrack(map) {
      const [ana, ikinci, isik] = [['#e0402a', '#f1ede2', '#ff9b2f'], ['#1f63d8', '#f1ede2', '#39d3ff'], ['#f0a81a', '#23262d', '#ffe14a'], ['#7a36c9', '#f1ede2', '#ff4fc4']][map.renk || 0];
      const p = [], n = [], renk = [], ip = [], ic = [], c = new T.Color(), RENK = new Map();
      const boyaRengi = r => { let q = RENK.get(r); if (!q) { c.set(r); RENK.set(r, q = [c.r, c.g, c.b]); } return q; }; // yazıdan renge çevirme binlerce kez yinelenmesin
      const dort = (P, N, C1, A, B, D, E, w, r) => {
        // Yüzey dışarı baksın: ters örülen yüzde ışık tersine döner
        if (N) { const a = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], b = [E[0] - B[0], E[1] - B[1], E[2] - B[2]]; if ((a[1] * b[2] - a[2] * b[1]) * w[0] + (a[2] * b[0] - a[0] * b[2]) * w[1] + (a[0] * b[1] - a[1] * b[0]) * w[2] < 0) [A, E, D, B] = [A, B, D, E]; }
        const [cr, cg, cb] = boyaRengi(r);
        P.push(A[0], A[1], A[2], B[0], B[1], B[2], D[0], D[1], D[2], A[0], A[1], A[2], D[0], D[1], D[2], E[0], E[1], E[2]);
        for (let i = 0; i < 6; i++) { if (N) N.push(w[0], w[1], w[2]); C1.push(cr, cg, cb); } };
      // Başka parçanın yolunun içinde kalan bariyer ve çizgi çizilmez (çatal ağzı, meydan)
      const icinde = (x, y, h, ben, pay) => map.caps.some(q => {
        if (q === ben || ben.kol === q.kol && !q.uc && !ben.uc) return false;
        const dx = q.x2 - q.x1, dy = q.y2 - q.y1, l2 = dx * dx + dy * dy, t = l2 ? K.clamp(((x - q.x1) * dx + (y - q.y1) * dy) / l2, 0, 1) : 0;
        return (q.x1 + dx * t - x) ** 2 + (q.y1 + dy * t - y) ** 2 < ((q.w1 + (q.w2 - q.w1) * t) / 2 - pay) ** 2 && Math.abs(q.h1 + (q.h2 - q.h1) * t - h) < 40;
      });

      // Uç uca eklenen parçalar tek şerit olur; birleşimde kenarlar ortak yöne bakar
      const zincir = []; let son = null;
      for (const q of map.caps) {
        if (q.uc) continue;
        if (!son || son.kol !== q.kol || Math.hypot(son.x2 - q.x1, son.y2 - q.y1) > 1) zincir.push([]);
        zincir[zincir.length - 1].push(q); son = q;
      }
      for (const l of zincir) {
        const yon = l.map(q => Math.atan2(q.y2 - q.y1, q.x2 - q.x1));
        const uc = (i, bas) => { // i. parçanın başındaki ya da sonundaki kesit
          const q = l[i], j = bas ? i - 1 : i + 1, d = j >= 0 && j < l.length ? K.angDiff(yon[j], yon[i]) / 2 : 0;
          return { x: bas ? q.x1 : q.x2, y: bas ? q.y1 : q.y2, h: bas ? q.h1 : q.h2, w: bas ? q.w1 : q.w2, b: bas ? q.b1 : q.b2, a: yon[i] + d, m: 1 / Math.cos(d) };
        };
        l.forEach((q, i) => {
          const A = uc(i, true), B = uc(i, false), L = Math.hypot(q.x2 - q.x1, q.y2 - q.y1), cukur = (q.c1 || 0) + (q.c2 || 0), burk = cukur > 0 || Math.abs(q.b2 - q.b1) > 0.004, adet = Math.max(1, Math.round(L / 44)), alt = burk && !cukur ? 2 : 1, en = cukur ? 10 : burk ? 4 : 1; // yatıklığı değişen yol sık çizilir, tekerlek ile yol arası açılmaz
          const ey = (q.h2 - q.h1) / L, up = [-Math.cos(yon[i]) * ey, 1, -Math.sin(yon[i]) * ey];
          const sA = Math.sin(A.a), cA = Math.cos(A.a), sB = Math.sin(B.a), cB = Math.cos(B.a);
          const kes = t => { const w = A.w + (B.w - A.w) * t, bilinen = new Map(); return { w, at: (s, dis, z) => { // s: yan (-1, 1), dis: kenardan dışarı, z: yoldan yukarı
            const y1 = s * w / 2 + Math.sign(s) * dis; let n = bilinen.get(y1); // komşu yüzler aynı noktayı ister, yükseklik bir kez hesaplanır
            if (!n) {
              const ka = y1 * A.m, kb = y1 * B.m, ax = A.x - sA * ka, ay = A.y + cA * ka, X = ax + (B.x - sB * kb - ax) * t, Y = ay + (B.y + cB * kb - ay) * t;
              bilinen.set(y1, n = [X, K.yer(map, X, Y, q.k).h, Y]); // arabanın bastığı yüzeyle aynı
            }
            return [n[0], n[1] + z, n[2]];
          } }; };
          let u = kes(0);
          for (let k = 1; k <= adet; k++) {
            const v = kes(k / adet), orta = kes((k - 0.5) / adet), ust = '#6a6c70';
            const nb = (A.b + B.b) / 2; let N = [up[0] + Math.sin(yon[i]) * nb, 1, up[2] - Math.cos(yon[i]) * nb];
            for (let e = 0; e < alt; e++) { const A1 = e ? orta : u, B1 = e || alt === 1 ? v : orta; for (let j = 0; j < en; j++) { const s0 = -1 + 2 * j / en, s1 = s0 + 2 / en; if (cukur) { const e2 = nb + cukur * (s0 + s1) / 2 * q.w / 2; N = [up[0] + Math.sin(yon[i]) * e2, 1, up[2] - Math.cos(yon[i]) * e2]; } dort(p, n, renk, A1.at(s0, 0, 0), B1.at(s0, 0, 0), B1.at(s1, 0, 0), A1.at(s1, 0, 0), N, ust); } }
            if (map.mode === 'yuzyuze') { for (const s of [-0.03, 0.012]) dort(ip, 0, ic, u.at(s, 0, 0.5), v.at(s, 0, 0.5), v.at(s + 0.018, 0, 0.5), u.at(s + 0.018, 0, 0.5), 0, '#e2a92c'); } // iki yönlü yol: çift sarı çizgi
            else if (k % 2) dort(ip, 0, ic, u.at(-0.012, 0, 0.5), v.at(-0.012, 0, 0.5), v.at(0.012, 0, 0.5), u.at(0.012, 0, 0.5), 0, '#bdb9ae');
            for (const s of [-1, 1]) {
              const o = orta.at(s, -4, 0); if (icinde(o[0], o[2], o[1], q, 6)) continue;
              const yn = [-Math.sin(yon[i]) * s, 0, Math.cos(yon[i]) * s], ic1 = [-yn[0], 0.35, -yn[2]], r = (Math.round(q.s / 44) + k) % 2 ? ana : ikinci;
              dort(ip, 0, ic, u.at(s, -15, 0.5), v.at(s, -15, 0.5), v.at(s, -11, 0.5), u.at(s, -11, 0.5), 0, '#cfcbc0');
              if (K.acikYan(q, s)) { // açık kenar: boyalı şerit, bariyer yok
                dort(p, n, renk, u.at(s, -7, 0.3), v.at(s, -7, 0.3), v.at(s, 0, 0.3), u.at(s, 0, 0.3), [0, 1, 0], r);
                dort(p, n, renk, u.at(s, 0, 0.3), v.at(s, 0, 0.3), v.at(s, 0, -16), u.at(s, 0, -16), yn, r);
                dort(p, n, renk, u.at(s, 0, -16), v.at(s, 0, -16), v.at(0, 0, -24), u.at(0, 0, -24), [yn[0] * 0.3, -1, yn[2] * 0.3], '#5c5e63');
                continue;
              }
              dort(p, n, renk, u.at(s, -4, 0), v.at(s, -4, 0), v.at(s, -2, 9), u.at(s, -2, 9), ic1, r);
              dort(p, n, renk, u.at(s, -2, 9), v.at(s, -2, 9), v.at(s, 2, 9), u.at(s, 2, 9), [0, 1, 0], r);
              dort(p, n, renk, u.at(s, 2, 9), v.at(s, 2, 9), v.at(s, 2, -16), u.at(s, 2, -16), yn, r);
              dort(ip, 0, ic, u.at(s, 2.6, -3), v.at(s, 2.6, -3), v.at(s, 2.6, -8), u.at(s, 2.6, -8), 0, isik);
              dort(p, n, renk, u.at(s, 2, -16), v.at(s, 2, -16), v.at(0, 0, -24), u.at(0, 0, -24), [yn[0] * 0.3, -1, yn[2] * 0.3], '#5c5e63');
            }
            u = v;
          }
        });
        // Atlama ağzının ve inişin alın yüzü
        for (const [i, bas] of [[0, true], [l.length - 1, false]]) {
          const e = uc(i, bas); if (icinde(e.x, e.y, e.h, l[i], 6)) continue; // meydanın altında kalan yüz çizilmez
          const f = (s, z) => [e.x - Math.sin(e.a) * s * e.w / 2, e.h + e.b * s * e.w / 2 + z, e.y + Math.cos(e.a) * s * e.w / 2], y = bas ? -1 : 1;
          dort(p, n, renk, f(-1, 0), f(1, 0), f(1, -18), f(-1, -18), [Math.cos(e.a) * y, 0, Math.sin(e.a) * y], ana);
        }
      }
      const agac = (P, N, C1, mat, golge) => {
        const bolge = new Map(), KARE = 2600;
        for (let i = 0; i < P.length; i += 9) {
          const k = Math.floor(P[i] / KARE) * 1e6 + Math.floor(P[i + 2] / KARE), b = bolge.get(k); if (b) b.push(i); else bolge.set(k, [i]);
        }
        for (const l of bolge.values()) {
          const sec = D => { const d = new Float32Array(l.length * 9); let j = 0; for (const i of l) for (let t = i; t < i + 9; t++) d[j++] = D[t]; return new T.BufferAttribute(d, 3); };
          const g = new T.BufferGeometry(); g.setAttribute('position', sec(P)); g.setAttribute('color', sec(C1));
          if (N) g.setAttribute('normal', sec(N));
          const m = new T.Mesh(g, mat); m.receiveShadow = !!N; m.castShadow = !!golge; this.world.add(m);
        }
      };
      const isikli = this.mats.get('isikli') || new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.mats.set('isikli', isikli);

      // Uçtaki meydanlar
      const uclar = map.caps.filter(q => q.uc), bar = [];
      this.many(this.uc, uclar.map(q => ({ x: q.x1, y: q.y1, z: q.h1 - 18.3, sx: q.w / 2, sy: 18, sz: q.w / 2, color: '#6a6c70' })), this.yuzey('asfalt', { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 }));
      for (const q of uclar) for (let k = 0, adet = Math.round(Math.PI * q.w / 40); k < adet; k++) {
        const t = k * Math.PI * 2 / adet, x = q.x1 + Math.cos(t) * (q.w / 2 - 3), y = q.y1 + Math.sin(t) * (q.w / 2 - 3);
        if (!icinde(x, y, q.h1, q, 6)) bar.push({ x, y, z: q.h1, sx: Math.PI * q.w / adet + 1, sy: 9, sz: 6, a: t + Math.PI / 2, color: k % 2 ? ana : ikinci });
      }

      // Köprü ayakları denize iner; alttan geçen yolun üstüne basmaz
      const ayak = []; let sonS = -999;
      for (const q of map.caps) {
        if (!q.uc && q.s - sonS < 420) continue;
        const x = (q.x1 + q.x2) / 2, y = (q.y1 + q.y2) / 2, h = (q.h1 + q.h2) / 2;
        if (map.caps.some(o => o !== q && (o.h1 + o.h2) / 2 < h - 90 && Math.hypot((o.x1 + o.x2) / 2 - x, (o.y1 + o.y2) / 2 - y) < o.w / 2 + 40 + Math.hypot(o.x2 - o.x1, o.y2 - o.y1) / 2)) continue;
        if (!q.uc) sonS = q.s;
        ayak.push({ x, y, z: -90, sx: q.uc ? 40 : 15, sy: h + 72, sz: q.uc ? 40 : 15, color: '#a7a49b' }, { x, y, z: h - 34, sx: q.uc ? 90 : 46, sy: 14, sz: q.uc ? 90 : 46, color: '#8f8c84' });
      }
      // Helezonun ortasındaki kule: gövde, ışıklı kuşaklar, tepede geniş başlık
      const kusak = [];
      for (const q of map.kuleler) {
        ayak.push({ x: q.x, y: q.y, z: -90, sx: 95, sy: q.h + 90, sz: 95, color: '#a7a49b' }, { x: q.x, y: q.y, z: q.h, sx: 170, sy: 46, sz: 170, color: '#8f8c84' }, { x: q.x, y: q.y, z: q.h + 46, sx: 120, sy: 60, sz: 120, color: ana });
        for (let z = 40; z < q.h - 20; z += 90) kusak.push({ x: q.x, y: q.y, z, sx: 97, sy: 12, sz: 97, color: isik });
        kusak.push({ x: q.x, y: q.y, z: q.h + 16, sx: 172, sy: 12, sz: 172, color: isik });
      }
      if (kusak.length) { const km2 = new T.MeshBasicMaterial({ color: '#ffffff' }); this.mats.set('kusak', km2); this.many(this.ince, kusak, km2); }
      // Su çizgisinde köpük halkası; ıslak bant ayağın malzemesinde
      const kopuk = [];
      for (const q of ayak) if (q.z === -90) kopuk.push({ x: q.x, y: q.y, z: -69.4, sx: q.sx * 4.4, sy: 1, sz: q.sx * 4.4, a: q.x % 6 });
      const am = this.doku.yuzey('siva', undefined, 0.2, -70); this.mats.set('ayak', am); this.many(this.ince, ayak, am);
      const kt = this.doku.kopuk(); this.textures.add(kt); const km = new T.MeshBasicMaterial({ map: kt, transparent: true, depthWrite: false }); this.mats.set('kopuk', km);
      const kg = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), km, Math.max(1, kopuk.length)), ko = new T.Object3D(); kg.count = kopuk.length; kg.frustumCulled = false;
      kopuk.forEach((q, i) => { ko.position.set(q.x, q.z, q.y); ko.rotation.y = q.a; ko.scale.set(q.sx, 1, q.sz); ko.updateMatrix(); kg.setMatrixAt(i, ko.matrix); }); this.world.add(kg);

      // Yola boyanmış işaretler zeminin eğimine uyar
      const boya = (x, y, a, bx, bz, r, k, z) => { const co = Math.cos(a), si = Math.sin(a), f = (i, j) => { const X = x + co * i * bx / 2 - si * j * bz / 2, Y = y + si * i * bx / 2 + co * j * bz / 2; return [X, K.yer(map, X, Y, k).h + (z || 0.8), Y]; }; dort(ip, 0, ic, f(-1, -1), f(1, -1), f(1, 1), f(-1, 1), 0, r); };
      for (const q of map.pads) for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) boya(q.x + Math.cos(q.a) * k * 34 - Math.sin(q.a) * -s * 17, q.y + Math.sin(q.a) * k * 34 + Math.cos(q.a) * -s * 17, q.a + s * 0.75, 54, 10, '#6ff0ff', q.k);

      // İki yönlü yolda şerit okları: herkes kendi sağından
      if (map.mode === 'yuzyuze') { let son = 0; for (const q of map.caps) {
        if (q.uc || q.s - son < 420 || q.d && Math.abs(q.d) > 0.25) continue;
        son = q.s; const a = Math.atan2(q.y2 - q.y1, q.x2 - q.x1), X = (q.x1 + q.x2) / 2, Y = (q.y1 + q.y2) / 2;
        for (const s of [-1, 1]) { const yan = s * q.w * 0.27, b = s > 0 ? a : a + Math.PI, x = X - Math.sin(a) * yan, y = Y + Math.cos(a) * yan, co = Math.cos(b), si = Math.sin(b);
          boya(x - co * 16, y - si * 16, b, 44, 5, '#cfcbc0', q.k); for (const e of [-1, 1]) boya(x + co * 10 - si * -e * 7, y + si * 10 + co * -e * 7, b + e * 0.75, 24, 5, '#cfcbc0', q.k); }
      } }

      // Sallanan topun yolu yere çizilir: nereden geçeceği uzaktan okunur
      for (const q of map.circles) if (q.amp) for (let k = -5; k <= 5; k++) boya(q.x + q.ax * k * 17, q.y + q.ay * k * 17, q.a, 26, 9, '#ff5a3c', q.k);

      // Rampa: sarı siyah, araba bu eğimde havalanır
      for (const q of map.ramps) {
        const co = Math.cos(q.a), si = Math.sin(q.a), boy = q.hl * 2, yuk = boy * q.jump / q.v, f = (u, s, z) => [q.x + co * (u - q.hl) - si * s * q.en / 2, q.h + z, q.y + si * (u - q.hl) + co * s * q.en / 2];
        for (let k = 0; k < 6; k++) { const s0 = -1 + k / 3, s1 = s0 + 1 / 3; dort(p, n, renk, f(0, s0, 0.4), f(boy, s0, yuk), f(boy, s1, yuk), f(0, s1, 0.4), [-co * 0.25, 1, -si * 0.25], k % 2 ? '#22252c' : '#f0b41c'); }
        dort(p, n, renk, f(boy, -1, yuk), f(boy, 1, yuk), f(boy, 1, 0), f(boy, -1, 0), [co, 0, si], '#22252c');
        for (const s of [-1, 1]) dort(p, n, renk, f(0, s, 0), f(boy, s, yuk), f(boy, s, 0), f(boy, s, 0), [-si * s, 0, co * s], '#f0b41c');
      }

      // Başlangıç ve bitiş: damalı şerit ve üstte tak
      const tak = [], kapilar = [];
      const uclarda = [map.routes[0][0], map.routes[0].find(q => q.i === map.cps.length - 1)];
      uclarda.forEach((q, i) => {
        const { a, x, y } = q.cizgi, w = 262, k = q.k, h = K.yer(map, x, y, k).h;
        for (let s = 0; s < 2; s++) for (let t = -7; t < 7; t++) boya(x + Math.cos(a) * (s * 15 - 7) - Math.sin(a) * (t * 14.2 + 7), y + Math.sin(a) * (s * 15 - 7) + Math.cos(a) * (t * 14.2 + 7), a, 15, 14.2, (s + t) & 1 ? '#f5f1e6' : '#14161c', k);
        for (const s of [-1, 1]) tak.push({ x: x - Math.sin(a) * s * w / 2, y: y + Math.cos(a) * s * w / 2, z: h - 20, sx: 9, sy: 112, sz: 9, a, color: '#c9ccd0' });
        tak.push({ x, y, z: h + 66, sx: 7, sy: 26, sz: w, a, color: ana });
        for (let t = -9; t < 9; t++) for (let s = 0; s < 2; s++) kapilar.push({ x: x - Math.sin(a) * (t + 0.5) * 13, y: y + Math.cos(a) * (t + 0.5) * 13, z: h + 68 + s * 11, sx: 8.4, sy: 11, sz: 13, a, color: (s + t) & 1 ? '#f5f1e6' : '#14161c' });
      });
      this.many(this.box, bar.concat(tak, kapilar), null, true);

      // Tünel kemerleri: ışıklı halkalar
      if (map.kemer.length) {
        const R = 134, g = new T.TorusGeometry(R, 4.5, 5, 18, Math.PI).rotateY(Math.PI / 2), l = map.kemer.concat(map.kemer.filter(q => q.yuk).map(q => ({ ...q, alt: true }))), m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#ffffff' }), l.length), o = new T.Object3D(); // havadaki halka iki yarımdır
        l.forEach((q, i) => { o.position.set(q.x, q.yuk || q.h + (q.boru ? 52 : -6), q.y); o.rotation.set(0, -q.a + (q.alt ? Math.PI : 0), q.alt ? Math.PI : 0); o.scale.setScalar(q.dar || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(q.yuk || i % 2 ? isik : '#f4f1ea')); });
        m.frustumCulled = false; this.mats.set('kemer', m.material); this.world.add(m);
      }

      // Keskin virajın dışında ok levhaları
      const ok = [];
      for (const q of map.caps) if (Math.abs(q.b1) > 0.2 && Math.abs(q.b2) > 0.2) {
        const s = Math.sign(q.b1), a = Math.atan2(q.y2 - q.y1, q.x2 - q.x1), x = (q.x1 + q.x2) / 2 - Math.sin(a) * s * (q.w / 2 + 5), y = (q.y1 + q.y2) / 2 + Math.cos(a) * s * (q.w / 2 + 5), h = (q.h1 + q.h2) / 2 + Math.abs(q.b1) * q.w / 2;
        if (!icinde(x, y, h, q, 0)) ok.push({ x, y, h, a, s });
      }
      if (ok.length) {
        const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g2 = cv.getContext('2d');
        g2.fillStyle = '#14161c'; g2.fillRect(0, 0, 256, 96); g2.strokeStyle = isik; g2.lineWidth = 20; for (const x of [44, 116, 188]) { g2.beginPath(); g2.moveTo(x, 14); g2.lineTo(x + 32, 48); g2.lineTo(x, 82); g2.stroke(); } g2.fillStyle = '#8d9298'; g2.fillRect(0, 0, 256, 3);
        // İki ince direk levhayla aynı geometride: ek çizim çağrısı yok, rengi resmin üst şeridinden
        const parca = [new T.PlaneGeometry(72, 27)], levha = new T.BufferGeometry();
        for (const x of [-25, 25]) for (const a of [0, Math.PI / 2]) { const d = new T.PlaneGeometry(1.8, 26).rotateY(a).translate(x, -26.4, 0); d.attributes.uv.array.fill(0.99); parca.push(d); }
        for (const [ad, n] of [['position', 3], ['uv', 2]]) levha.setAttribute(ad, new T.Float32BufferAttribute(parca.flatMap(q => [...q.toNonIndexed().attributes[ad].array]), n));
        const tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding; this.textures.add(tex);
        const mt = new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }), m = new T.InstancedMesh(levha, mt, ok.length), o = new T.Object3D(); this.mats.set('ok', mt);
        // Levhanın yüzü yola, oku gidiş yönüne bakar
        ok.forEach((q, i) => { o.position.set(q.x, q.h + 27, q.y); o.rotation.set(0, -q.a + (q.s < 0 ? Math.PI : 0), 0); o.scale.set(q.s < 0 ? -1 : 1, 1, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
        m.frustumCulled = false; this.world.add(m); this.oklar = { m, list: ok, mat: m.instanceMatrix.array.slice() };
      }
      agac(p, n, renk, this.yuzey('asfalt', { vertexColors: true, side: T.DoubleSide }, 0.3), true);
      agac(ip, 0, ic, isikli);

      const gg = new T.CylinderGeometry(60, 80, 300, 24, 12, true), pos = gg.attributes.position, alphas = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) alphas[i] = Math.max(0.025, 0.28 * (1 - pos.getY(i) / 150));
      gg.setAttribute('alpha', new T.BufferAttribute(alphas, 1));
      const gateMat = new T.MeshBasicMaterial({ color: '#ffd06b', transparent: true, side: T.DoubleSide, depthWrite: false });
      gateMat.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float alpha; varying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = alpha;'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;'); };
      this.gate = new T.Mesh(gg, gateMat);
      this.world.add(this.gate);
    }

    // Platformun üstü ve yanı tek malzemeyle boyanır: kenar taşı, birazdan eriyecek kuşak, 10 saniye sonraki kenar çizgisi.
    // Desen dünyaya sabittir, zemin küçülürken arabanın altında kaymaz. yak: düşecek parçanın uyarı payı
    sumoZemin(yak) {
      const m = this.doku.yuzey('asfalt', { color: '#6a6c71' }), temel = m.onBeforeCompile, U = this.sumoU;
      m.onBeforeCompile = s => {
        temel(s); Object.assign(s.uniforms, U, { uYak: yak });
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uAlan, uSonra, uIleri; uniform float uDelik, uGoz, uNabiz, uYak, uCekirdek; uniform float uDus[8];')
          .replace('diffuseColor.rgb *= ft;', 'diffuseColor.rgb *= ft;' + `
          vec2 q = vYer.xz - uAlan.xy; float d = length(q), aci = atan(q.y, q.x), R = uAlan.z, yum = 0.5 + length(vViewPosition) * 0.0022;
          #define CIZ(x, en) (1.0 - smoothstep(en - yum, en + yum, abs(x)))
          float boya = 0.35 + 0.65 * fl; vec3 krem = vec3(0.86, 0.84, 0.78), kirmizi = vec3(0.78, 0.055, 0.035), sari = vec3(0.95, 0.5, 0.02);
          float dil = step(0.5, fract((aci + 3.14159) * 3.81972)); vec3 tas = mix(kirmizi, krem, dil);
          if (yn.y > 0.6) {
            float dd = length(vYer.xz), da = atan(vYer.z, vYer.x), ton = mod(floor(dd / 100.0) + floor((da + 3.14159) * 3.81972 * 0.5), 2.0);
            diffuseColor.rgb *= 0.86 + 0.26 * ton * smoothstep(20.0, 60.0, dd);
            diffuseColor.rgb = mix(diffuseColor.rgb, krem * boya, 0.4 * max(CIZ(dd - 100.0, 1.6), max(CIZ(dd - 200.0, 1.6), max(CIZ(dd - 300.0, 1.6), CIZ(dd - 400.0, 1.6)))));
            float ic = R - d; if (uDelik > 0.0) ic = min(ic, d - R * uDelik);
            if (uCekirdek > 0.0) {
              float sinir = R * uCekirdek, g = atan(vYer.z, vYer.x); int no = int(mod(floor((g + 6.283185) / 0.785398), 8.0)); float bos = 0.0;
              for (int i = 0; i < 8; i++) if (i == no) bos = uDus[i];
              if (d < sinir) { if (bos > 0.5) ic = min(ic, sinir - d); else diffuseColor.rgb = mix(diffuseColor.rgb, krem * boya, CIZ(sinir - d - 5.0, 2.0)); }
            }
            float gider = max(smoothstep(-yum, yum, length(vYer.xz - uSonra.xy) - uSonra.z), uYak) * uGoz;
            float serit = smoothstep(0.42, 0.58, abs(fract((vYer.x + vYer.z) / 26.0) * 2.0 - 1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05), sari, serit) * boya, gider * 0.8);
            totalEmissiveRadiance += sari * serit * gider * uNabiz * 0.55;
            diffuseColor.rgb = mix(diffuseColor.rgb, sari * boya, CIZ(length(vYer.xz - uIleri.xy) - uIleri.z, 3.0) * uIleri.w);
            diffuseColor.rgb = mix(diffuseColor.rgb, krem * boya, CIZ(ic - 19.0, 2.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, tas * boya, 1.0 - smoothstep(15.0 - yum, 15.0 + yum, ic));
          } else {
            float kaburga = smoothstep(0.42, 0.5, abs(fract((aci + 3.14159) * 7.63944) - 0.5));
            diffuseColor.rgb = vYer.y > -8.0 ? tas * boya : vec3(0.075, 0.085, 0.1) * boya * (1.0 + 1.4 * kaburga);
            totalEmissiveRadiance += sari * 1.1 * step(vYer.y, -15.0) * step(-18.0, vYer.y);
          }`);
      };
      m.customProgramCacheKey = () => 'sumo-zemin';
      return m;
    }

    buildSumo(map) {
      const g = this.plate = new T.Group(), H = 40, tur = Math.PI * 2, V = () => ({ value: new T.Vector4(0, 0, 1, 0) });
      this.parts = [];
      this.sumoU = { uAlan: V(), uSonra: V(), uIleri: V(), uDelik: { value: map.hole }, uGoz: { value: 1 }, uNabiz: { value: 0 }, uCekirdek: { value: map.segments.length ? C.SUMO_CORE : 0 }, uDus: { value: new Array(8).fill(0) } };
      const zemin = this.sumoZemin({ value: 0 }); this.mats.set('sumo-zemin', zemin);
      // Halka ya da dilim: içi [r0, r1], açısı [a0, a1], üstü y yüksekliğinde. Açılar fizikle aynı yönde
      const slice = (to, r0, r1, a0, a1, y, h, mat) => {
        const sh = new T.Shape(), full = a1 - a0 > 6.28;
        sh.absarc(0, 0, r1, a0, a1, false);
        if (full) { const d = new T.Path(); d.absarc(0, 0, r0, 0, tur, true); sh.holes.push(d); } else sh.absarc(0, 0, r0, a1, a0, true);
        const m = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: full ? 56 : 14 }).rotateX(Math.PI / 2), mat);
        m.position.y = y; m.receiveShadow = true; to.add(m); return m;
      };
      const dis = map.segments.length ? C.SUMO_CORE : 1;
      if (map.hole) slice(g, map.hole, 1, 0, tur, 0.8, H, zemin);
      else { const m = new T.Mesh(this.cyl, zemin); m.receiveShadow = true; m.scale.set(dis, H, dis); m.position.y = 0.8 - H / 2; g.add(m); }
      map.segments.forEach((o, i) => {
        const part = new T.Group(), yak = { value: 0 }, mat = this.sumoZemin(yak); this.mats.set('sumo-parca-' + i, mat);
        slice(part, dis, 1, o.a0 + 0.004, o.a1 - 0.004, 0.8, 26, mat);
        g.add(part); this.parts.push({ part, mat, yak, o, i, color: i % 2 ? '#74767b' : '#626469' });
      });
      // Gövde suya iner: platform boşlukta asılı durmaz
      const govde = (ust, alt, ters) => { const m = new T.Mesh(new T.CylinderGeometry(ust, alt, 36, 48, 1, true), this.yuzey('siva', { color: '#3b4046', side: ters ? T.BackSide : T.FrontSide }, 0.2)); m.position.y = 0.8 - H - 17; g.add(m); };
      govde(dis * 0.93, dis * 0.8); if (map.hole) govde(map.hole + 0.07, map.hole + 0.16, true);
      this.world.add(g); this.sumoCevre();
    }

    // Arenanın çevresi: ilk kenarı gösteren şamandıralar, ışık direkleri ve seyirci mavnaları. Her zaman yerinde durur
    sumoCevre() {
      const R = C.SUMO_R, kutu = [], direk = [], duba = [], renk = ['#ffc21a', '#3f8fd0', '#ff4b3e', '#f5f1e6'], kalabalik = ['#c94f3f', '#e8e2d2', '#3d6ea8', '#d9a92f', '#4f5a63', '#7fa35a'];
      for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14; duba.push({ x: Math.cos(a) * (R + 70), y: Math.sin(a) * (R + 70), z: -74, sx: 9, sy: 17, sz: 9, color: i % 2 ? '#f5f1e6' : '#ff4b3e' }); }
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2, x = Math.cos(a), y = Math.sin(a), koy = (u, v, z, sx, sy, sz, color) => kutu.push({ x: x * u - y * v, y: y * u + x * v, z, sx, sy, sz, a, color });
        // Mavna: denize bakan yüzü dik, arenaya bakan yüzü basamaklı
        koy(R + 390, 0, -76, 150, 26, 460, '#4a5258'); koy(R + 316, 0, -50, 4, 9, 460, renk[k]);
        for (let b = 0; b < 4; b++) {
          koy(R + 350 + b * 27, 0, -50, 27, 14 + b * 15, 420, b % 2 ? '#8d9398' : '#7c8388');
          for (let n = 0; n < 26; n++) if ((n * 7 + b * 5 + k * 3) % 11 > 1) koy(R + 350 + b * 27, -203 + n * 16.2, -36 + b * 15, 7, 12 + (n * 5 + b) % 4, 8, kalabalik[(n * 5 + b * 3 + k) % 6]);
        }
        koy(R + 462, 0, -50, 6, 104, 420, renk[k]);
        const c = a + Math.PI / 4, dx = Math.cos(c) * (R + 330), dy = Math.sin(c) * (R + 330);
        direk.push({ x: dx, y: dy, z: -76, sx: 26, sy: 24, sz: 26, color: '#5a6167' }, { x: dx, y: dy, z: -52, sx: 5, sy: 260, sz: 5, color: '#aeb4b8' });
        kutu.push({ x: dx, y: dy, z: 205, sx: 10, sy: 44, sz: 74, a: c, color: '#3c4247' });
        for (let n = 0; n < 6; n++) { const v = (n % 3 - 1) * 23; kutu.push({ x: dx - Math.cos(c) * 6 - Math.sin(c) * v, y: dy - Math.sin(c) * 6 + Math.cos(c) * v, z: n < 3 ? 209 : 229, sx: 3, sy: 16, sz: 18, a: c, color: '#fffbe8' }); }
      }
      this.many(this.box5, kutu, this.yuzey('siva', undefined, 0.15)); this.many(this.ince, direk, this.yuzey('siva', undefined, 0.15)); this.many(this.duba, duba, this.yuzey('siva', undefined, 0.15));
    }

    // Küçülen platformun o anki yeri, uyarıları ve düşen parçaları
    sumoGuncelle(v) {
      const r = Math.max(0.01, K.sumoRadius(v.el)), U = this.sumoU, yaz = (u, t, w) => { const o = K.sumoMerkez(v.map, t); u.value.set(o.x, o.y, K.sumoRadius(t), w); };
      const o = K.sumoMerkez(v.map, v.el); this.plate.scale.set(r, 1, r); this.plate.position.set(o.x, 0, o.y);
      yaz(U.uAlan, v.el, 0); yaz(U.uSonra, v.el + C.SUMO_WARN, 0); yaz(U.uIleri, v.el + 10, v.el > C.SUMO_CALM - 6 ? 1 : 0);
      U.uNabiz.value = 0.5 + 0.5 * Math.sin(v.el * 9);
      for (const { part, mat, yak, o, i, color } of this.parts) {
        const kalan = o.dropAt - v.el, oyun = v.phase !== 'geri';
        part.visible = kalan > -1.2;
        part.position.y = kalan < 0 ? -260 * kalan * kalan : 0;
        yak.value = oyun && kalan < C.SUMO_WARN + 2.5 && kalan > C.SUMO_WARN ? 1 : 0; U.uDus.value[i] = oyun && kalan < C.SUMO_WARN ? 1 : 0;
        mat.color.set(kalan > C.SUMO_WARN || !oyun ? color : kalan < 0 || Math.floor(kalan * 5) % 2 ? '#ff4b3e' : '#ffe08a');
      }
    }
    buildCircles(map) {
      const trunks = [], tops = [], posts = [];
      for (const o of map.circles) {
        if (o.tip === 'agac') {
          const boy = 84 + (o.x | 0) % 5 * 7, en = o.r * 4.4;
          trunks.push({ x: o.x, y: o.y, sx: 3.4, sy: boy * 0.62, sz: 3.4, color: '#6d5a49' });
          tops.push({ x: o.x, y: o.y, z: boy * 0.62, sx: en, sy: boy * 0.78, sz: en, a: o.x % 6.28, color: ['#ffffff', '#e6ecd2', '#d2dfc4'][(o.y | 0) % 3] });
        } else if (o.tip === 'direk') {
          for (let k = 0; k < 4; k++) posts.push({ x: o.x, y: o.y, z: (o.h || 0) + k * 13, sx: o.r, sy: 13, sz: o.r, color: k % 2 ? '#12141f' : '#ffc21a' });
        } else {
          const m = new T.Mesh(new T.SphereGeometry(o.r, 22, 14), this.parlak('top', { color: '#c22a1f', roughness: 0.35, metalness: 0.1 }));
          m.castShadow = true;
          this.world.add(m);
          this.movers.push({ m, o });
        }
      }
      for (const o of this.disAgac || []) { trunks.push(o.govde); tops.push(o.tepe); } this.disAgac = null;
      // Uzak ağaç sade çizilir ve gölge düşürmez; gölge zaten kameranın 90 metre çevresindedir
      const YAKIN = [0, 950], UZAK = [950, 1e6], kabuk = this.yuzey('siva', undefined, 0.3); for (const t of trunks) t.en = t.sy;
      this.many(K.agacGovdesi(), trunks, kabuk, true, YAKIN); this.many(this.direk, trunks, kabuk, false, UZAK);
      for (const t of tops) t.z -= t.sy / 2; // kart kümesinin merkezi gövdenin tepesinde
      const yesil = tops.concat(this.cali || []); this.cali = null; for (const t of yesil) t.en = Math.max(t.sx, t.sy);
      if (yesil.length) {
        const map = this.doku.yaprak(); this.textures.add(map);
        const mat = K.yaprakMalzeme(map, this.zaman); this.mats.set('yaprak', mat);
        this.many(K.agacTepesi(), yesil, mat, true, YAKIN); this.many(K.agacTepesi(true), yesil, mat, false, UZAK);
      }
      this.many(this.duba, posts, null, true);
    }

    // ---------- Arabalar ----------
    makeCar(veh, color, police, name, tag) {
      const model = K.carModel(veh, police), g = new T.Group(), body = new T.Group(), kasa = new T.Group();
      g.add(body); body.add(kasa); // kasa yaylanır, tekerlekler yolda kalır
      const add = (geo, mat, to) => { const m = new T.Mesh(geo, mat); m.castShadow = true; (to || kasa).add(m); return m; };
      // Boya gerçek araba boyası gibi biraz koyu ve metalik; oyuncunun rengi yine belli olur
      const renk = police ? new T.Color('#16233f') : new T.Color(color).multiplyScalar(0.62);
      const boya = add(model.paint, this.parlak('boya' + police + color, { color: renk, roughness: 0.27, metalness: 0.5, envMapIntensity: 1.25 })); boya.receiveShadow = true;
      const mat = this.parlak('mat', { vertexColors: true, roughness: 0.75, metalness: 0.1, envMapIntensity: 0.6 });
      add(model.detail, mat).castShadow = false;
      const golge = add(this.kalip, this.kalipMat); golge.scale.set(model.l, model.roof, model.w);
      const cam = add(model.gloss, this.parlak('cam', { vertexColors: true, roughness: 0.06, metalness: 0.45, envMapIntensity: 1.2 }));
      add(model.glow, this.glow).castShadow = false;
      const stop = add(model.stop, this.glow); stop.castShadow = false;
      const wheels = [];
      for (const x of [1, -1]) for (const z of [-1, 1]) {
        const w = add(K.carWheel(veh), mat, body); w.castShadow = false; // yakındaysa her karede açılır
        w.position.set(x > 0 ? model.axF : model.axR, model.wr, z * model.wz);
        w.scale.z = z; w.rotation.order = 'YXZ'; // önce kırılır, sonra yuvarlanır
        wheels.push(w);
      }
      const lights = police ? [['#ff2020', -4], ['#2f6bff', 4]].map(([c, z]) => {
        const m = add(this.box, this.mat(c, { emissive: c, emissiveIntensity: 1 }));
        m.position.set(model.isik.x, model.isik.y, z * 0.85); m.scale.set(2.8, 1.5, 6.2);
        return m;
      }) : null;

      const shadow = new T.Mesh(this.yer, this.temas);
      shadow.scale.set(model.l * 1.3, 1, model.w * 1.75);
      g.add(shadow);
      const label = tag ? this.makeTag(name, tag, model.roof + 1.5) : null;
      if (label) g.add(label);
      this.scene.add(g);
      return { g, body, kasa, stop, boya, cam, golge, wr: model.wr, lights, shadow, label, wheels, steer: 0, a: null, v: 0, yat: 0, yatV: 0, egil: 0, egilV: 0, fren: 0, itis: 0, impactRoll: 0, prevVx: null, prevVy: 0, prevHit: 0, prevZ: 0, prevVz: 0, bodyLand: 0, camLand: 0 };
    }

    // Seçim kartındaki araba resmi: oyundaki modelin çapraz önden görünüşü. Olmazsa null döner
    foto(veh, renk, w, h) {
      if (this.contextLost) return null;
      const gl = this.gl, o = this.makeCar(veh, renk, false, '', '');
      if (!this.fotoSahne) {
        const s = this.fotoSahne = new T.Scene(), g = new T.DirectionalLight('#fff4e2', 1.25);
        g.position.set(60, 120, 90); s.add(new T.HemisphereLight('#dfe8f8', '#8d877c', 0.9), g);
        this.fotoCam = new T.PerspectiveCamera(11.5, 1, 10, 600);
      }
      const s = this.fotoSahne, cam = this.fotoCam, hedef = new T.WebGLRenderTarget(w, h, { samples: 4, encoding: T.sRGBEncoding }), p = new Uint8Array(w * h * 4), saydam = gl.getClearAlpha();
      s.environment = this.scene.environment; s.add(o.g);
      o.golge.visible = false; o.shadow.position.y = 0.2; o.g.rotation.y = 0;
      for (const [i, t] of o.wheels.entries()) if (i < 2) t.rotation.y = -0.3;
      cam.aspect = w / h; cam.position.set(112, 50, 104); cam.lookAt(0, 6.5, 0); cam.updateProjectionMatrix();
      gl.setClearAlpha(0); gl.setRenderTarget(hedef); gl.clear(); gl.render(s, cam); gl.readRenderTargetPixels(hedef, 0, 0, w, h, p);
      gl.setRenderTarget(null); gl.setClearAlpha(saydam); s.remove(o.g); hedef.dispose();
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = h;
      const d = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // alttan üste okunur, renk saydamlıkla çarpılmış gelir
        const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 4, a = p[i + 3];
        if (a) { for (let k = 0; k < 3; k++) d.data[j + k] = Math.min(255, p[i + k] * 255 / a); d.data[j + 3] = a; }
      }
      g.putImageData(d, 0, 0);
      return c;
    }

    // Tekerlekler yola göre döner. Kendi arabanda ön teker basılan düğmeye bakar, ötekilerde gidişten bulunur
    turnWheels(o, c, dt, ben) {
      const rate = o.a === null || dt <= 0 ? 0 : K.angDiff(c.a, o.a) / dt;
      o.a = c.a;
      const v = Math.cos(c.a) * c.vx + Math.sin(c.a) * c.vy, yan = Math.cos(c.a) * c.vy - Math.sin(c.a) * c.vx, roll = v * dt / o.wr;
      const kir = ben ? ben[0] * (0.52 - 0.24 * K.clamp(Math.abs(v) / 480, 0, 1)) : Math.sign(v) * Math.atan2(yan + C.AXLE * 2 * rate, Math.max(Math.abs(v), 60)) * 1.4;
      o.steer += (K.clamp(kir, -0.52, 0.52) - o.steer) * ease(ben ? 18 : 10, dt);
      const push = dt > 0 ? (v - o.v) / dt : 0, yer = !c.z && !c.fall;
      o.v = v; o.itis += (K.clamp(push, -400, 400) - o.itis) * ease(14, dt); // vites geçişi gövdeyi silkelemez
      // Süspansiyon: virajda dışa yatar, frende burnunu eğer, gazda kuyruğuna çöker; yay ve amortisörle durulur
      const yatis = yer ? K.clamp(rate * v / 3000, -0.1, 0.1) : 0, egim = yer ? K.clamp(o.itis / 2400, -0.065, 0.045) : 0, h = Math.min(dt, 0.05) / 3;
      for (let i = 0; i < 3; i++) {
        o.yatV += ((yatis - o.yat) * 130 - o.yatV * 12) * h; o.yat += o.yatV * h;
        o.egilV += ((egim - o.egil) * 130 - o.egilV * 11) * h; o.egil += o.egilV * h;
      }
      o.kasa.rotation.x = yer ? o.yat + o.impactRoll : o.yat;
      o.kasa.rotation.z = o.egil;
      // Fren lambası
      o.fren += ((yer && c.hit <= 0 && v > 5 ? -push : 0) - o.fren) * ease(12, dt);
      c.frenli = o.fren > 60;
      const lamba = o.fren > 60 ? this.frenAcik : this.glow;
      o.stop.material = lamba;
      o.wheels.forEach((w, i) => { if (i < 2 || !ben || !ben[2]) w.rotation.z = (w.rotation.z - roll) % (Math.PI * 2); if (i < 2) w.rotation.y = -o.steer; });
    }

    makeTag(name, color, y) {
      const c = document.createElement('canvas'), g = c.getContext('2d'), font = '700 38px system-ui, sans-serif';
      g.font = font;
      const w = c.width = Math.ceil(g.measureText(name).width) + 24;
      c.height = 60;
      g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(10,12,18,.8)'; g.lineWidth = 7; g.strokeText(name, 12, 27);
      g.fillStyle = '#ffffff'; g.fillText(name, 12, 27);
      g.fillStyle = color; g.fillRect(12, 52, w - 24, 5);
      const tex = new T.CanvasTexture(c); this.textures.add(tex);
      const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, fog: false, sizeAttenuation: false }));
      s.scale.set(w / 60 * 0.044, 0.044, 1); // uzaklıktan bağımsız sabit boy
      s.center.set(0.5, 0); s.position.y = y; // yazının altı tavana oturur, uzaklık değişse de
      return s;
    }

    dropCar(id) {
      const o = this.cars.get(id);
      this.scene.remove(o.g);
      o.g.traverse(m => { if (m.isSprite) { m.material.map.dispose(); m.material.dispose(); } });
      this.cars.delete(id);
    }

    drawCars(v, meId, info, dt) {
      const now = performance.now(), seen = this.seenCars;
      seen.clear();
      const me = carById(v.cars, meId), cam = this.cam.position;
      for (const c of v.cars) {
        const p = info(c.id), police = v.mode === 'kovalama' && c.id !== v.runnerId;
        const tag = c.id === meId || v.vitrin ? '' : K.colorOf(c.id);
        const renk = p.renk || K.colorOf(c.id), key = c.veh + '|' + police + '|' + p.name + '|' + tag + '|' + renk;
        let o = this.cars.get(c.id);
        if (o && o.key !== key) { this.dropCar(c.id); o = null; }
        if (!o) { o = this.makeCar(c.veh, renk, police, p.name, tag); o.key = key; this.cars.set(c.id, o); }
        seen.add(c.id);
        if (o.label) {
          const toCam = Math.hypot(c.x - cam.x, c.y - cam.z), mine = me ? Math.hypot(me.x - cam.x, me.y - cam.z) : 0;
          const near = !!me && !me.out && (toCam < mine - 12 || (v.mode === 'parkur' && Math.hypot(c.x - me.x, c.y - me.y) < 42));
          // Ad ancak yaklaşınca, yavaşça belirir
          const ara = me && !me.out ? Math.hypot(c.x - me.x, c.y - me.y) : toCam, g = v.mode === 'sumo' ? K.clamp((1500 - ara) / 200, 0, 1) : K.clamp(((v.mode === 'yuzyuze' ? C.KARSI_UZAK * 0.4 : C.AD_UZAK) - ara) / 90, 0, 1);
          o.label.material.opacity = g; o.label.visible = !near && toCam > 90 && g > 0.02;
          o.body.visible = Math.hypot(toCam, cam.y - c.z - (c.yh || 0) - 14) > 36; // yalnız kameranın içine girdiği araba çizilmez
        }
        const f = c.fall > 0 ? C.FALL_TIME - c.fall : 0;
        if (v.mode === 'parkur' && o.prevZ > 0 && c.z <= 0 && o.prevVz < 0) {
          const impact = K.landingResponse(Math.hypot(c.vx, c.vy, o.prevVz));
          o.bodyLand = impact.body;
          o.camLand = impact.camera;
        }
        o.prevZ = c.z; o.prevVz = c.vz;
        // Sumoda darbe yiyen araba darbe yönüne kısa süre yatar
        if (v.mode === 'sumo' && c.hit > 0 && o.prevHit <= 0 && o.prevVx !== null) o.impactRoll = K.clamp((Math.cos(c.a) * (c.vy - o.prevVy) - Math.sin(c.a) * (c.vx - o.prevVx)) / 900, -0.2, 0.2);
        o.prevHit = c.hit; o.prevVx = c.vx; o.prevVy = c.vy;
        o.impactRoll *= Math.exp(-5.5 * Math.max(0, dt));
        o.bodyLand *= Math.exp(-8 * Math.max(0, dt));
        o.camLand *= Math.exp(-Math.max(0, dt) / C.LAND_CAM_TIME);
        o.g.visible = !c.out && !(c.ghost > 0 && Math.floor(now / 90) % 2);
        const co = Math.cos(c.a), si = Math.sin(c.a), hava = c.z > 0 || c.fall > 0, sakin = o.egX === undefined ? 1 : ease(hava ? 2.5 : 30, dt);
        o.egX = (o.egX || 0) + ((hava ? 0 : Math.atan((c.gy || 0) * co - (c.gx || 0) * si)) - (o.egX || 0)) * sakin;
        o.egZ = (o.egZ || 0) + ((hava ? 0 : Math.atan((c.gx || 0) * co + (c.gy || 0) * si)) - (o.egZ || 0)) * sakin;
        o.g.position.set(c.x, c.yh || 0, c.y);
        o.g.rotation.set(-o.egX, -c.a, o.egZ, 'YZX');
        o.body.position.y = c.z;
        o.kasa.position.y = -o.bodyLand * 14; // gövde yaylarına çöker, tekerlek yere gömülmez
        o.body.rotation.z = c.z ? K.clamp(c.vz / 620, -0.45, 0.35) : 0;
        this.turnWheels(o, c, dt, c.id === meId && this.kontrol);
        // Uzakta birkaç nokta kalan tekerlek ve cam ayrıntısı çizilmez
        const uzak = !v.vitrin && Math.hypot(c.x - cam.x, c.y - cam.z) > 1200; const yakin = Math.hypot(c.x - cam.x, c.y - cam.z) < 170; for (const w of o.wheels) { w.visible = !uzak; w.castShadow = yakin; } o.stop.visible = !uzak; o.boya.castShadow = v.vitrin || c.id === meId; o.golge.visible = !o.boya.castShadow && Math.hypot(c.x - cam.x, c.y - cam.z) < 650; o.cam.castShadow = v.vitrin || c.id === meId;
        o.shadow.visible = !f && (c.z <= 0 || this.map.kind !== 'pist' || K.onTrack(this.map, c.x, c.y, K.bolum(this.map, c)));
        o.shadow.position.y = this.map.kind === 'pist' ? 0.8 : this.map.kind === 'sumo' ? 1.4 : 0.9;
        if (o.lights) { const a = Math.floor(now / 160) % 2; o.lights[0].visible = !!a; o.lights[1].visible = !a; }
      }
      for (const [id] of this.cars) if (!seen.has(id)) this.dropCar(id);
      this.adlariAyir(v, dt);
    }

    // Yan yana arabaların adları üst üste binmesin: uzaktakinin adı yukarı kayar
    adlariAyir(v, dt) {
      const p = this.cam.projectionMatrix.elements, q = this.adNokta || (this.adNokta = new T.Vector3()), konan = [];
      const l = [...this.cars.values()].filter(o => o.label && o.label.visible);
      for (const o of l) { q.setFromMatrixPosition(o.g.matrixWorld); q.y += o.body.position.y + (o.adY || (o.adY = o.label.position.y)); o.adUzak = q.distanceTo(this.cam.position); q.project(this.cam); o.adX = q.x; o.adYer = q.y; }
      l.sort((a, b) => a.adUzak - b.adUzak);
      for (const o of l) {
        const en = o.label.scale.x * p[0], boy = 0.044 * p[5];
        let y = o.adYer;
        for (const k of konan) if (Math.abs(k.x - o.adX) < (k.en + en) / 2 && Math.abs(k.y - y) < boy) y = k.y + boy;
        konan.push({ x: o.adX, y, en });
        o.adKay = (o.adKay || 0) + (y - o.adYer - (o.adKay || 0)) * ease(10, dt);
        o.label.position.y = o.adY + o.body.position.y + o.adKay * o.adUzak / p[5];
      }
    }

    // ---------- Kamera ----------
    // Sumoda burun dışarı bakınca kamera yükselir ve arenaya doğru hafif döner: deniz yerine rakipler görünür.
    // Yalnız görüntüdür. Oyuncu kamerayı eliyle çevirdiyse karışmaz
    sumoKamera(v, t, jump, dt) {
      const q = this.sumoKam || (this.sumoKam = { don: 0, kenar: 0 }), o = K.sumoMerkez(v.map, v.el), dx = o.x - t.x, dy = o.y - t.y, bak = this.bakis, elle = !!bak && Math.abs(bak.x) + Math.abs(bak.y) > 0.01;
      const yakin = K.clamp((Math.hypot(dx, dy) / Math.max(K.sumoRadius(v.el), 60) - 0.35) / 0.4, 0, 1), f = K.angDiff(Math.atan2(dy, dx), this.camA), k = jump ? 1 : ease(2.2, dt);
      q.don += ((elle ? 0 : 0.42 * Math.sin(f) * yakin) - q.don) * k;
      q.kenar += ((elle ? 0 : yakin * K.clamp((0.25 - Math.cos(f)) / 1.05, 0, 1)) - q.kenar) * k;
      return q;
    }

    chase(v, me, dt) {
      const izlenen = this.izle ? carById(v.cars, this.izle) : null, c = izlenen || (me && !me.out && !me.fall ? me : null);
      const sumo = v.map.kind === 'sumo', tall = this.w < this.h;
      if (sumo && !c) {
        // Elenen oyuncu maçı yukarıdan izler
        const son = v.cars.filter(q => !q.out && !q.fall), p = son[0], s = son[son.length - 1], az = son.length > 0 && son.length < 3 && v.cars.length > 2, t = performance.now() / 9000, k = ease(2.5, dt);
        // Alan küçüldükçe yaklaşır, son ikide düelloya sokulur
        const o = az ? { x: (p.x + s.x) / 2, y: (p.y + s.y) / 2 } : K.sumoMerkez(v.map, v.el), R = Math.min(190 + K.sumoRadius(v.el) * 0.95, az ? 210 + 0.8 * Math.hypot(p.x - s.x, p.y - s.y) : 1e9);
        // Düştüğü yandan dönmeye başlar, kamera arenanın öbür ucuna savrulmaz
        if (this.elenTur !== v.round) { this.elenTur = v.round; this.elenA = Math.atan2(this.cam.position.z - o.y, this.cam.position.x - o.x) - t; }
        const a = this.elenA + t;
        this.camTarget.set(o.x + Math.cos(a) * R, R * (tall ? 1.3 : 0.72), o.y + Math.sin(a) * R); this.camOrigin.set(o.x, 0, o.y);
        this.cam.position.lerp(this.camTarget, k);
        this.look = this.camLook;
        this.look.lerp(this.camOrigin, k);
        this.cam.lookAt(this.look); this.gorus = Math.atan2(this.look.z - this.cam.position.z, this.look.x - this.cam.position.x);
        return;
      }
      let t = c || me || (v.mode === 'kovalama' && !v.solo && v.phase !== 'sonuc' ? null : carById(v.cars, v.runnerId) || v.cars[0]); // izleyene tur sürerken hırsız gösterilmez
      if (!t) return;
      // Kovalamaca bitince kamera arabanın çevresinde döner; yakalanan hırsızı yalnız onu zaten gören izler
      const son = v.phase === 'sonuc' && v.mode === 'kovalama' && !v.solo; let sonDon = 0;
      if (son) {
        const h = v.cap >= 1 && carById(v.cars, v.runnerId);
        if (h && Math.hypot(h.x - t.x, h.y - t.y) < C.GORUS && K.gorusAcik(v.map, t.x, t.y, h.x, h.y)) t = h;
        this.sonSure = (this.sonSure || 0) + dt;
        sonDon = this.fx.calm ? 0 : 0.22 * this.sonSure + 0.5 * ease(2, this.sonSure);
      } else this.sonSure = 0;
      const degisti = this.sonHedef !== t.id; this.sonHedef = t.id;
      const jump = degisti || !this.look || Math.hypot(this.look.x - t.x, this.look.z - t.y) > 700 || (v.phase === 'geri' && this.round !== v.round);
      // Zemin yüksekliği ve eğimi yumuşayarak izlenir; vites ve fren kamerayı hafif iter
      const cz = this.camZ || (this.camZ = { h: 0, e: 0, v: 0, i: 0 }), vt = Math.hypot(t.vx, t.vy), egim = (t.gx || 0) * Math.cos(this.camA) + (t.gy || 0) * Math.sin(this.camA);
      if (jump) { this.camA = t.a; this.camBack = 1; this.round = v.round; cz.h = t.yh || 0; cz.e = 0; cz.v = vt; cz.i = 0; }
      cz.h += ((t.yh || 0) - cz.h) * ease(14, dt); cz.e += (egim - cz.e) * ease(5, dt);
      if (dt > 0) cz.i += (K.clamp((vt - cz.v) / dt / 130, -1, 1) - cz.i) * ease(4, dt);
      cz.v = vt;
      this.camA += K.angDiff(t.a, this.camA) * ease(sumo ? 3.5 : 5.5, dt);
      const kn = sumo ? this.sumoKamera(v, t, jump, dt) : { don: sonDon, kenar: 0 };
      const uz = this.kamUzak || 1, back = (sumo ? 180 + 130 * kn.kenar : 104) * (tall ? 1.2 : 1) * uz + 8 * cz.i, up = (sumo ? 138 + 132 * kn.kenar : 42) * (tall ? 1.35 : 1) * (0.35 + 0.65 * uz) + 34 * (this.camUst || 0);
      const bak = this.bakis || { x: 0, y: 0 }, gorus = this.gorus = this.camA + kn.don + bak.x, cos = Math.cos(gorus), sin = Math.sin(gorus);

      // Kamera binanın içine girecekse arabaya yaklaş
      let free = 1;
      if (v.map.kind === 'sehir') for (let k = 1; k <= 10; k++) {
        const x = t.x - cos * back * k / 10, y = t.y - sin * back * k / 10;
        let blocked = false;
        for (const b of v.map.rects) if (x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8) { blocked = true; break; }
        if (blocked) { free = Math.max(0.25, (k - 1) / 10); break; }
      }
      this.camBack = free < this.camBack ? free : this.camBack + (free - this.camBack) * ease(4, dt);
      // Arkadan yanaşan araba önünü kapatmasın diye kamera onun üstüne yükselir
      let ust = 0;
      for (const o of v.cars) {
        if (o.id === t.id || o.out || o.fall) continue;
        const dx = o.x - t.x, dy = o.y - t.y, geride = -(dx * cos + dy * sin), yan = Math.abs(dy * cos - dx * sin);
        if (geride > 24 && geride < back + 70 && yan < 46) ust = Math.max(ust, 1 - Math.max(0, yan - 26) / 20);
      }
      this.camUst = (this.camUst || 0) + (ust - (this.camUst || 0)) * ease(5, dt);
      const b = back * this.camBack, z = (t.z || 0) - Math.min((t.z || 0) * 0.45, 16) + cz.h;
      const land = v.mode === 'parkur' ? (this.cars.get(t.id)?.camLand || 0) : 0;
      // Yukarı aşağı bakış: kamera arabanın çevresinde aynı uzaklıkta döner
      const R = Math.hypot(b, up - 14), dik = K.clamp(Math.atan2(up - 14, b) + bak.y, 0.02, 1.35), geri = bak.y ? R * Math.cos(dik) : b, boy = bak.y ? 14 + R * Math.sin(dik) : up;
      this.cam.position.set(t.x - cos * geri, boy + z + (1 - this.camBack) * 40 + land - Math.min(0, cz.e) * back * 0.7, t.y - sin * geri);
      const one = sumo ? 74 - 100 * kn.kenar : 90;
      if (this.izle && !tall) this.cam.setViewOffset(this.w, this.h, 0, this.h * 0.13, this.w, this.h); // izlenen araba alttaki kartın üstünde kalsın
      this.look = this.camLook.set(t.x + cos * one, 14 + z + cz.e * 70, t.y + sin * one);
      this.cam.lookAt(this.look);
    }

    draw(v, meId, info, dt) {
      if (this.contextLost) return;
      this.measureFrame();
      if (!this.hazir) { this.sira.length = 0; this.hazir = true; this.canvas.style.visibility = ''; } // oyun hazırlığı beklemez
      if (this.cam.view && this.cam.view.enabled) this.cam.clearViewOffset();
      if (v.phase === 'podyum' && this.odul && this.odul.length) { K.Podyum.ciz(this, v, dt, this.odul); return; }
      const basla = performance.now(); this.setMap(v.map); const kurulum = (performance.now() - basla) / 1000;
      if (this.seaMat) this.seaMat.normalMap.offset.set((v.time * 0.012) % 1, (v.time * 0.007) % 1);
      const me = carById(v.cars, meId);
      for (const c of v.cars) { const z = K.yer(v.map, c.x, c.y, v.map.kind === 'pist' ? K.bolum(v.map, c) : -1); c.yh = z.h; c.gx = z.gx; c.gy = z.gy; }
      for (const { m, o } of this.movers) {
        const s = o.amp ? Math.sin(v.time * o.hiz + o.faz) * o.amp : 0;
        const x = o.x + (o.amp ? o.ax * s : 0), y = o.y + (o.amp ? o.ay * s : 0);
        m.position.set(x, (o.h || 0) + o.r - 2, y);
        m.visible = v.map.kind !== 'sumo' || K.sumoFloor(v.map, x, y, v.el);
      }
      if (this.plate) this.sumoGuncelle(v);
      const next = me && v.map.kind === 'pist' ? v.map.routes[me.team].find((q, i) => i > me.cp && q.kayit) : null;
      if (v.map.kind === 'pist') {
        this.gate.visible = !!next;
        if (next) this.gate.position.set(next.x, next.h + 130, next.y);
      }
      this.drawRing(v, meId);
      K.Tanitim.bak(this, v, me, dt, kurulum);
      this.drawCars(v, meId, info, dt); K.Tanitim.gizle(this, v, meId);
      this.devirCiz(v, meId, dt);
      this.chase(v, me, dt); K.Tanitim.uygula(this, v, me); this.okGizle();
      if (v.map.kind === 'sehir') { this.trafik(v.time); this.sirenler(v); }
      this.fx.el = !!this.kontrol && !!this.kontrol[2]; this.fx.update(v, meId, this.cam, dt);
      const odak = this.izle && carById(v.cars, this.izle) || (me && !me.out ? me : null), on = this.look ? this.look.clone().sub(this.cam.position).setY(0).normalize() : new T.Vector3();
      this.gunes(odak ? odak.x + on.x * 230 : this.look ? this.look.x : 0, odak ? odak.y + on.z * 230 : this.look ? this.look.z : 0, odak ? odak.yh : this.look ? this.look.y - 14 : 0);
      this.suz(); this.gl.render(this.scene, this.cam);
      this.drawOver(v, me);
    }

    measureFrame() {
      if (document.hidden) { this.lastFrameStamp = 0; this.frameCount = 0; this.frameIndex = 0; return; }
      const now = performance.now();
      if (this.lastFrameStamp) {
        const elapsed = Math.min(now - this.lastFrameStamp, 250), i = this.frameIndex; // tek uzun duraklama (sekme değişimi) ortalamayı bozmasın
        this.frameTimes[i] = elapsed;
        this.frameStamps[i] = now;
        this.frameIndex = (i + 1) % this.frameTimes.length;
        this.frameCount = Math.min(this.frameCount + 1, this.frameTimes.length);
      }
      this.lastFrameStamp = now;
      if (now < this.nextQualityCheck || this.frameCount < 2) return;
      this.nextQualityCheck = now + 2000;
      let sum = 0, count = 0;
      for (let i = 0; i < this.frameCount; i++) {
        if (now - this.frameStamps[i] <= 2000) { sum += this.frameTimes[i]; count++; }
      }
      const avg = count ? sum / count : 0;
      const hedef = this.hedef || 1000 / 60;
      if (avg > hedef * 1.44) {
        this.qualityWait = 0;
        // Yükseltmek yetmediyse bir sonraki deneme daha geç: çözünürlük sürekli gidip gelmesin
        if (now - this.artAn < 15000) this.artBekle = Math.min(160000, (this.artBekle || 10000) * 2);
        const next = Math.max(0.75, Math.round((this.dpr - (avg > hedef * 2 ? 0.25 : 0.1)) * 100) / 100);
        // Önce çözünürlük biraz düşer, yetmezse gölge kapanır
        if (this.sun.castShadow && this.dpr <= this.tam - 0.25 || next >= this.dpr) this.sun.castShadow = false;
        else this.applyDpr(next);
      } else if (avg > 0 && avg < hedef * 1.14) {
        this.qualityWait += 2000;
        if (this.qualityWait >= (this.artBekle || 10000)) {
          this.qualityWait = 0;
          const next = Math.min(this.tam, Math.round((this.dpr + 0.1) * 100) / 100);
          if (next > this.dpr) { this.artAn = now; this.applyDpr(next); }
        }
      } else this.qualityWait = 0;
    }

    applyDpr(d) {
      this.dpr = d;
      this.gl.setPixelRatio(d);
      this.gl.setSize(this.w, this.h, false);
      this.over.width = Math.round(this.w * d);
      this.over.height = Math.round(this.h * d);
    }

    // Yakalama alanı: hırsızın çevresinde kırmızı halka
    drawRing(v, meId) {
      if (!this.ring) {
        this.ring = new T.Mesh(new T.RingGeometry(C.CAP_RADIUS - 5, C.CAP_RADIUS, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff4b3e', transparent: true, depthWrite: false }));
        this.scene.add(this.ring);
      }
      const r = v.mode === 'kovalama' && !v.solo ? carById(v.cars, v.runnerId) : null;
      const me = r && (carById(v.cars, meId) || carById(v.cars, this.izle)); // halka uzaktan yer belli etmesin
      this.ring.visible = !!me && Math.hypot(r.x - me.x, r.y - me.y) < C.AD_UZAK;
      if (r) { this.ring.position.set(r.x, 3, r.y); this.ring.material.opacity = 0.35 + 0.6 * v.cap; }
      if (!this.izHalka) {
        this.izHalka = new T.Mesh(new T.RingGeometry(52, 70, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffc21a', transparent: true, depthWrite: false }));
        this.scene.add(this.izHalka);
      }
      const iz = this.izVar(v, meId);
      this.izHalka.visible = iz;
      if (iz) { this.izHalka.position.set(v.iz.x, 2.6, v.iz.y); this.izHalka.material.opacity = 0.55 * v.iz.guc; }
    }

    // Hırsızın son görüldüğü yeri polis ve polisi izleyen görür, hırsız görmez
    izVar(v, meId) { return !!v.iz && v.iz.guc > 0 && (carById(v.cars, meId) ? meId : this.izle) !== v.runnerId; }

    // Menü arkası: şehirde dört plan sırayla gösterilir, araları kararıp açılır. İlk planda seçilen araba gezer
    drawIdle(map, t, veh, giris, renk) {
      if (this.contextLost) return;
      if (!this.ufuk.material.map) { this.ufukCiz(); return; }
      if (!this.cevre) { this.gokYenile(true); return; } // ilk kareler: her birinde bir iş, arada düğmeler çalışır
      const yeniHarita = this.map !== map; this.setMap(map); if (yeniHarita && !this.hazir) return;
      if (this.ring) this.ring.visible = this.izHalka.visible = false;
      const SURE = 9, S = map.size, P = map.pitch, yol = i => i * P + C.ROAD / 2, serit = C.ROAD * 0.2, sakin = matchMedia('(prefers-reduced-motion: reduce)').matches;
      veh = K.cleanVeh(veh);
      if (this.vitrinVeh !== veh || !(t - this.vitrinT < 1)) this.vitrinBas = t; // araba değişince hemen o gösterilir
      const dt = K.clamp(t - this.vitrinT || 0, 0, 0.1);
      this.vitrinVeh = veh; this.vitrinT = t;
      const gecen = sakin ? SURE / 2 : t - this.vitrinBas, plan = Math.floor(gecen / SURE) % 4, u = gecen % SURE / SURE, cam = this.cam;
      // Trafik: herkes kendi yolunda, sağ şeritten
      const cars = [[2, 1, 150, 0.1], [2, -1, 140, 0.45], [4, 1, 165, 0.4], [4, -1, 150, 0.8], [3, -1, 150, 0.52], [2, 1, 145, 0.36]].map(([y, d, hiz, bas], i) => {
        const s = (bas * S + (sakin ? 0 : t * hiz)) % S;
        return Object.assign(K.newCar(d > 0 ? s : S - s, yol(y) + d * serit, d > 0 ? 0 : Math.PI, 0, (i + 1) % 5), { id: i + 2, vx: d * hiz });
      });
      const ben = Object.assign(K.newCar(S * 0.2 + u * SURE * 150, yol(3) + serit, 0, 0, veh), { id: 1, vx: 150 });
      if (!plan) cars.push(ben);
      this.drawCars({ mode: 'vitrin', vitrin: true, cars }, 1, id => ({ name: '', veh: cars.find(c => c.id === id).veh, renk: id === 1 && renk }), dt);
      if (plan === 0) { cam.position.set(ben.x + 118 - 40 * u, 20 + 16 * u, ben.y - 62 - 14 * u); cam.lookAt(ben.x - 6, 15, ben.y); }
      else if (plan === 1) { cam.position.set(S * 0.2 + u * 500, 26 + 12 * u, yol(2) - serit * 0.2); cam.lookAt(S * 0.2 + u * 500 + 900, 110, yol(2)); }
      else if (plan === 2) { cam.position.set(yol(4) + 60, 60 + 620 * u * u * (3 - 2 * u), yol(4) + 60); cam.lookAt(yol(2), 160, yol(1.6)); }
      else { cam.position.set(S * (0.94 - 0.09 * u), 980, S * (0.9 + 0.04 * u)); cam.lookAt(S * 0.4, 120, S * 0.42); }
      // Konu, menünün kapatmadığı tarafta dursun
      const w = this.w, h = this.h;
      if (giris) cam.setViewOffset(w, h, w < h ? 0 : h > 520 ? -w * 0.17 : w * 0.06, w < h ? h * 0.2 : 0, w, h); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
      this.look = null;
      const odak = plan === 0 ? [ben.x, ben.y] : plan === 1 ? [cam.position.x + 260, yol(2)] : plan === 2 ? [yol(4) - 230, yol(4) - 230] : [S * 0.7, S * 0.7];
      this.gunes(odak[0], odak[1]);
      this.trafik(t); for (const q of this.doku.sirenYer.value) q.w = 0;
      this.suz();
      if (!this.hazir) {
        if (!this.ilkSira) { this.ilkSira = true; this.sira.push(...this.parcala(this.scene, new Set())); }
        this.sirala(24); if (this.sira.length) return;
        this.hazir = true; this.canvas.style.visibility = '';
      } else if (!this.oyunHazir) { // menü akıcı kalsın diye üç karede bir iş
        if (!this.oyunSira) { this.oyunSira = true; this.oyunHazirla(); } else if (this.sira.length && ++this.sayKare % 3 === 0) this.sirala(4);
      }
      this.gl.render(this.scene, cam);
      this.g.setTransform(1, 0, 0, 1, 0, 0);
      this.g.clearRect(0, 0, this.over.width, this.over.height);
      const kara = sakin ? 0 : K.clamp(1 - Math.min(u, 1 - u) * SURE / 0.6, 0, 1);
      if (kara) { this.g.fillStyle = 'rgba(8,10,16,' + kara + ')'; this.g.fillRect(0, 0, this.over.width, this.over.height); }
    }

    // ---------- Mini harita ve oklar ----------
    drawMini(map, S) {
      const c = document.createElement('canvas'), d = this.dpr;
      c.width = c.height = Math.ceil(S * d);
      const g = c.getContext('2d'), b = map.bounds, pad = 6, k = (S - pad * 2) / Math.max(b.w, b.h);
      const ox = (S - b.w * k) / 2 - b.x * k, oy = (S - b.h * k) / 2 - b.y * k;
      g.scale(d, d);
      g.fillStyle = 'rgba(18,20,31,.72)';
      g.fillRect(0, 0, S, S);
      if (map.kind === 'sehir') {
        if (map.sahil) { g.fillStyle = '#2a8a9c'; g.fillRect(0, 0, ox + 2, S); }
        for (const q of map.blocks) g.fillStyle = q.type === 'kum' ? 'rgba(230,207,156,.75)' : q.type === 'meydan' ? 'rgba(255,194,26,.35)' : 'rgba(245,241,230,.3)', g.fillRect(q.x * k + ox, q.y * k + oy, C.BLOCK * k, C.BLOCK * k);
      } else {
        g.strokeStyle = 'rgba(245,241,230,.55)'; g.lineWidth = 1.3; // atlanan boşluk: ince soluk çizgi
        for (const q of map.bosluk) { g.beginPath(); g.moveTo(q.x1 * k + ox, q.y1 * k + oy); g.lineTo(q.x2 * k + ox, q.y2 * k + oy); g.stroke(); }
        g.lineCap = 'round';
        for (const q of map.caps) { g.lineWidth = Math.max(3, Math.min(q.w, 200) * k); g.beginPath(); g.moveTo(q.x1 * k + ox, q.y1 * k + oy); g.lineTo(q.x2 * k + ox + 0.01, q.y2 * k + oy); g.stroke(); }
        if (map.mode === 'parkur') { // başlangıç: içi boş halka, bitiş: damalı kare
          const yol = map.routes[0], b0 = yol[0], b1 = yol[yol.length - 1], u = 3 * Math.max(1, S / 140), x = b1.x * k + ox - u * 1.5, y = b1.y * k + oy - u * 1.5;
          g.fillStyle = '#12141f'; g.strokeStyle = '#ffffff'; g.lineWidth = u * 0.6; g.beginPath(); g.arc(b0.x * k + ox, b0.y * k + oy, u * 1.2, 0, 7); g.fill(); g.stroke();
          g.fillRect(x - 1, y - 1, u * 3 + 2, u * 3 + 2); g.fillStyle = '#ffffff';
          for (let i = 0; i < 9; i += 2) g.fillRect(x + i % 3 * u, y + (i / 3 | 0) * u, u, u);
        }
      }
      return this.mini = { c, S, k, ox, oy };
    }

    drawOver(v, me) {
      const g = this.g, w = this.w, h = this.h;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (v.phase === 'sonuc' || v.phase === 'podyum') return;
      this.hizCizgisi(me && !me.out && !me.fall && !this.izle ? me : null);
      if (me && !this.izle) this.gerilim(v, me);
      if (this.izle) me = carById(v.cars, this.izle) || me; // izlenenin haritası ve hızı
      // Ekran düğmeleri gizliyken (klavye, oyun kolu) harita sol alta iner
      const hud = this.hudEl || (this.hudEl = document.getElementById('hud')), masa = !!hud && hud.classList.contains('tuslu') && w >= 760, S = masa ? Math.round(K.clamp(h * 0.26, 110, 200)) : Math.min(116, Math.min(w, h) * 0.3);
      if (v.map.kind !== 'sumo') {
        const m = this.mini && this.mini.S === S ? this.mini : this.drawMini(v.map, S);
        const X = masa ? 14 + this.safe.l : w - S - 12 - this.safe.r, Y = masa ? h - S - 14 : 12 + this.safe.t;
        g.drawImage(m.c, X, Y, S, S);
        for (const c of v.cars) {
          if (me && c.id === me.id) continue;
          if (v.mode === 'kovalama' && !v.solo && (!me || me.id === v.runnerId || c.id === v.runnerId)) continue; // haritada sadece takım arkadaşı
          g.fillStyle = v.mode === 'kovalama' ? (c.id === v.runnerId ? '#ff4b3e' : '#8fb0ff') : K.colorOf(c.id);
          g.beginPath(); g.arc(X + c.x * m.k + m.ox, Y + c.y * m.k + m.oy, 3.5, 0, 7);
          if (v.mode === 'kovalama') { g.strokeStyle = '#12141f'; g.lineWidth = 2; g.stroke(); } // açık renkli adada takım arkadaşı seçilsin
          g.fill();
        }
        if (this.izVar(v, me && me.id)) {
          const x = X + v.iz.x * m.k + m.ox, y = Y + v.iz.y * m.k + m.oy;
          // Geçen süreyle büyüyen çember: hırsız o andan beri en çok bu kadar uzaklaşmış olabilir
          g.save(); g.beginPath(); g.rect(X, Y, S, S); g.clip();
          g.globalAlpha = 0.16 * v.iz.guc; g.fillStyle = '#ffc21a'; g.beginPath(); g.arc(x, y, 7 + Math.max(0, v.el - v.iz.an) * C.V_RUNNER * m.k, 0, 7); g.fill();
          g.globalAlpha = 0.7 * v.iz.guc; g.strokeStyle = '#ffc21a'; g.lineWidth = 1; g.stroke(); g.restore();
          g.globalAlpha = v.iz.guc; g.fillStyle = 'rgba(18,20,31,.85)'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
          g.fillStyle = g.strokeStyle = '#ffc21a'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke();
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 10px system-ui, sans-serif'; g.fillText('?', x, y + 0.5);
          g.globalAlpha = 1;
        }
        if (me) this.arrow(X + me.x * m.k + m.ox, Y + me.y * m.k + m.oy, me.a, 7, '#ffffff');
      } else this.sumoRadar(v, me, masa ? 14 + this.safe.l : w - S - 12 - this.safe.r, masa ? h - S - 14 : 12 + this.safe.t, S);
      if (me && !me.out && !me.fall && !this.over.parentNode.querySelector('#hud[hidden]')) masa ? this.gosterge(v, me, 14 + this.safe.l + S + 124, h - 54) : this.gosterge(v, me, w - 12 - this.safe.r, 12 + this.safe.t + S + 8);
    }

    // Sumo haritası: kameranın baktığı yön yukarıdadır, arkadan gelen altta görünür. Alan küçüldükçe büyür
    sumoRadar(v, me, X, Y, S) {
      const g = this.g, map = v.map, a = this.gorus || 0, o = K.sumoMerkez(map, v.el), ox = o.x, oy = o.y, R = K.sumoRadius(v.el), k = S * 0.43 / Math.max(R, 150), tur = Math.PI * 2;
      g.save(); g.beginPath(); g.arc(X + S / 2, Y + S / 2, S / 2, 0, tur); g.fillStyle = 'rgba(18,20,31,.72)'; g.fill(); g.clip();
      g.translate(X + S / 2, Y + S / 2); g.rotate(-Math.PI / 2 - a); g.scale(k, k); g.translate(-ox, -oy);
      const halka = (r0, r1, a0, a1, renk) => { g.beginPath(); g.arc(ox, oy, r1, a0, a1); g.arc(ox, oy, r0, a1, a0, true); g.closePath(); g.fillStyle = renk; g.fill('evenodd'); };
      halka(R * (map.hole || 0), R * (map.segments.length ? C.SUMO_CORE : 1), 0, tur, '#8f939b');
      for (const q of map.segments) { const kalan = q.dropAt - v.el; if (kalan > 0) halka(R * C.SUMO_CORE, R, q.a0 + 0.03, q.a1 - 0.03, v.phase === 'geri' || kalan > C.SUMO_WARN + 2.5 ? '#7d8189' : kalan > C.SUMO_WARN || Math.floor(kalan * 5) % 2 ? '#ffc21a' : '#ff4b3e'); }
      g.strokeStyle = '#ff4b3e'; g.lineWidth = 2 / k; g.beginPath(); g.arc(ox, oy, R, 0, tur); if (map.hole) { g.moveTo(ox + R * map.hole, oy); g.arc(ox, oy, R * map.hole, 0, tur); } g.stroke();
      if (v.el > C.SUMO_CALM - 6) { const s = K.sumoMerkez(map, v.el + 10); g.strokeStyle = '#ffc21a'; g.lineWidth = 1.5 / k; g.beginPath(); g.arc(s.x, s.y, K.sumoRadius(v.el + 10), 0, tur); g.stroke(); }
      for (const c of v.cars) { if (c.out || c.fall || me && c.id === me.id) continue; g.beginPath(); g.arc(c.x, c.y, 4 / k, 0, tur); g.fillStyle = K.colorOf(c.id); g.strokeStyle = '#12141f'; g.lineWidth = 1.5 / k; g.stroke(); g.fill(); }
      g.restore();
      if (me && !me.out && !me.fall) { const x = (me.x - ox) * k, y = (me.y - oy) * k, c = Math.cos(a), s = Math.sin(a); this.arrow(X + S / 2 - x * s + y * c, Y + S / 2 - x * c - y * s, me.a - a - Math.PI / 2, 7, '#ffffff'); }
    }

    // Yüksek hızda ve hava koridorunda ekranın kenarından akan ince çizgiler
    hizCizgisi(me) {
      const hiz = me ? Math.hypot(me.vx, me.vy) : 0, guc = Math.max(K.clamp((hiz - 470) / 150, 0, 1) * 0.7, hiz > 240 ? me.kor || 0 : 0);
      this.cizgiGuc = (this.cizgiGuc || 0) + (guc - (this.cizgiGuc || 0)) * 0.12;
      if (this.cizgiGuc < 0.04 || this.fx.calm) return;
      const g = this.g, w = this.w, h = this.h, t = performance.now() / 1000, R = Math.hypot(w, h) / 2;
      g.lineCap = 'round'; g.strokeStyle = '#ffffff';
      for (let i = 0; i < 16; i++) {
        const tur = t * 2.6 + i * 0.618, n = Math.floor(tur), u = tur - n, a = ((i * 137.5 + n * 73.1) % 360) / 57.3, r = R * (0.62 + 0.5 * u), boy = R * (0.05 + 0.12 * u);
        const x = Math.cos(a), y = Math.sin(a);
        g.globalAlpha = 0.24 * this.cizgiGuc * Math.sin(u * Math.PI); g.lineWidth = 1 + 1.4 * u;
        g.beginPath(); g.moveTo(w / 2 + x * r, h * 0.46 + y * r); g.lineTo(w / 2 + x * (r + boy), h * 0.46 + y * (r + boy)); g.stroke();
      }
      g.globalAlpha = 1;
    }

    // Yaklaşan polis hırsızın ekranında, geldiği yandaki kenarı kırmızı mavi boyar. Önde görünen polis boyamaz
    gerilim(v, me) {
      const p = K.yakinPolis(v, me.id), d = p ? Math.hypot(p.x - me.x, p.y - me.y) : C.GERILIM, r = p ? K.angDiff(Math.atan2(p.y - me.y, p.x - me.x), this.gorus || 0) : 0;
      const guc = p && Math.abs(r) > 0.6 ? 0.35 + 0.6 * (1 - d / C.GERILIM) : 0;
      this.gerGuc = (this.gerGuc || 0) + (guc - (this.gerGuc || 0)) * 0.1;
      if (p) this.gerYon = r;
      if (this.gerGuc < 0.03) return;
      if (!this.gerIsik) this.gerIsik = ['255,60,48', '60,120,255'].map(q => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const g = c.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        k.addColorStop(0, 'rgba(' + q + ',.95)'); k.addColorStop(0.45, 'rgba(' + q + ',.4)'); k.addColorStop(1, 'rgba(' + q + ',0)');
        g.fillStyle = k; g.fillRect(0, 0, 128, 128); return c;
      });
      const g = this.g, w = this.w, h = this.h, s = Math.sin(this.gerYon), k = -Math.cos(this.gerYon), m = 1 / Math.max(Math.abs(s), Math.abs(k)), x = w / 2 + s * m * w / 2, y = h / 2 + k * m * h / 2;
      const boy = Math.abs(s) > Math.abs(k) ? h * 1.15 : h * 0.6, en = Math.abs(s) > Math.abs(k) ? h * 0.5 : w * 0.8, renk = v.siren || 0;
      for (const [i, a] of [[0, 0.5 + renk / 2], [1, 0.5 - renk / 2]]) { g.globalAlpha = K.clamp(this.gerGuc * a, 0, 1); if (g.globalAlpha > 0.02) g.drawImage(this.gerIsik[i], x - en / 2, y - boy / 2, en, boy); }
      g.globalAlpha = 1;
    }

    // Hız ve vites: sağ üstte, mini haritanın altında
    gosterge(v, me, sag, y) {
      const g = this.g, hiz = Math.hypot(me.vx, me.vy), geri = Math.cos(me.a) * me.vx + Math.sin(me.a) * me.vy < -4;
      const devir = geri ? 0.3 : K.devir(K.oran(me), me.vit || 1), en = 116, x = sag - en;
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, en, 40);
      g.fillStyle = 'rgba(245,241,230,.2)'; g.fillRect(x + 8, y + 31, en - 16, 4);
      g.fillStyle = devir > 0.93 ? '#ff4b3e' : '#f5f1e6'; g.fillRect(x + 8, y + 31, (en - 16) * devir, 4);
      g.fillStyle = '#f5f1e6'; g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = '800 22px system-ui, sans-serif';
      g.fillText(String(Math.round(hiz * C.KMS)), x + 50, y + 24);
      g.textAlign = 'left'; g.font = '600 11px system-ui, sans-serif'; g.fillText('km/sa', x + 54, y + 24);
      g.textAlign = 'right'; g.font = '800 18px system-ui, sans-serif'; g.fillStyle = '#ffc21a';
      g.fillText(geri ? 'R' : hiz < 3 ? 'N' : String(me.vit || 1), x + en - 8, y + 24);
    }

    arrow(x, y, a, s, color) {
      const g = this.g;
      g.save();
      g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, s * 0.75); g.lineTo(-s * 0.4, 0); g.lineTo(-s * 0.8, -s * 0.75); g.closePath();
      g.fillStyle = color; g.strokeStyle = '#12141f'; g.lineWidth = 2;
      g.stroke(); g.fill();
      g.restore();
    }
  };
})(window.K = window.K || {});
