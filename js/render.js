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
    const { olcu, mat, renk } = k, n = olcu.length / 4; let j = 0;
    for (let i = 0; i < n; i++) {
      const dx = olcu[i * 4] - X, dy = olcu[i * 4 + 1] - Y, d2 = dx * dx + dy * dy;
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
      this.ufuk = new T.Mesh(ug, new T.MeshBasicMaterial({ map: this.doku.ufuk(), side: T.BackSide, transparent: true, depthWrite: false, fog: false }));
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
      this.fx = new K.Effects(this.scene);
      this.gokYenile();

      // Mini harita ve yön okları için üst katman
      this.over = document.createElement('canvas');
      this.over.id = 'ust';
      canvas.after(this.over);
      this.g = this.over.getContext('2d');
      this.resize();
    }

    // Gökyüzü fotoğrafı gelince ya da ekran kartı sıfırlanınca kubbe ve yansımalar yenilenir
    gokYenile() {
      if (!this.kubbe || !this.fx || this.contextLost) return;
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
    many(geo, list, mat, golge) {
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
      if (this.map.kind === 'sehir' && list.length > 100) {
        m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage);
        const olcu = new Float64Array(list.length * 4); // x, y, en uzun ve ortanca kenar
        list.forEach((b, i) => { const en = Math.max(b.sx, b.sy, b.sz); olcu.set([b.x, b.y, en, golge ? 9 : b.sx + b.sy + b.sz - en - Math.min(b.sx, b.sy, b.sz)], i * 4); });
        const k = { m, olcu, mat: m.instanceMatrix.array.slice(), renk: m.instanceColor.array.slice(), x: 1e9, y: 0, a: 0, f: 0 };
        this.kalabalik.push(k); list.forEach((b, i) => { if (b.dev) b.dev.parca.push({ k, i, ilk: k.mat.slice(i * 16, i * 16 + 16) }); });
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
    devir(x, y, r) { const q = { x, y, r, t: -1, a: 0, v: 0, parca: [] }; this.devrilen.push(q); return q; }
    devirCiz(v, meId, dt) {
      if (!this.devrilen.length) return;
      if (this.devirTur !== v.round) { this.devirTur = v.round; for (const q of this.devrilen) if (q.t >= 0) { q.t = -1; for (const p of q.parca) { p.k.mat.set(p.ilk, p.i * 16); p.k.x = 1e9; } } }
      for (const c of v.cars) {
        const hiz = Math.hypot(c.vx, c.vy); if (hiz < 45 || c.out || c.fall > 0 || c.ghost > 0) continue;
        const cos = Math.cos(c.a), sin = Math.sin(c.a);
        for (const q of this.devrilen) {
          const dx = q.x - c.x, dy = q.y - c.y; if (q.t >= 0 || dx * dx + dy * dy > 1600) continue;
          if (Math.abs(dx * cos + dy * sin) > 14 + q.r / 2 || Math.abs(dy * cos - dx * sin) > 8 + q.r / 3) continue;
          q.t = 0; q.a = Math.atan2(c.vy, c.vx); q.v = hiz;
          this.fx.burst('spark', q.x, q.y, 6, 7, c.vx * 0.5, c.vy * 0.5);
          const me = carById(v.cars, meId), ara = me ? Math.hypot(q.x - me.x, q.y - me.y) : 1e9;
          if (c.id === meId) this.fx.shake = Math.max(this.fx.shake, K.clamp(hiz / 900, 0.15, 0.5));
          if (ara < 900) this.devrildi = Math.max(this.devrildi || 0, 0.34 * (1 - ara / 900));
        }
      }
      const M = this.dM || (this.dM = new T.Matrix4()), P = this.dP || (this.dP = new T.Matrix4()), e = this.dE || (this.dE = new T.Vector3());
      for (const q of this.devrilen) {
        if (q.t < 0 || q.t > 0.8) continue;
        q.t += dt; const u = Math.min(1, q.t / 0.6), aci = 1.54 * u * u, kay = Math.min(q.v * 0.16, 60) * (1 - (1 - u) ** 2), x = Math.cos(q.a), y = Math.sin(q.a);
        M.makeRotationAxis(e.set(y, 0, -x), aci).setPosition(q.x + x * kay, 1, q.y + y * kay); M.multiply(P.makeTranslation(-q.x, 0, -q.y));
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
      m.receiveShadow = true; m.frustumCulled = false; this.world.add(m);
      return m;
    }

    flat(w, h, mat, y) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat);
      m.position.y = y; m.receiveShadow = true;
      return m;
    }

    setMap(map, force) {
      if (this.map === map && !force) return;
      this.map = map;
      this.lastFrameStamp = this.frameCount = this.frameIndex = 0; this.nextQualityCheck = performance.now() + 2000; // harita kurulurken geçen süre telefonu yavaş göstermesin
      this.fx.clear();
      if (this.world) {
        this.scene.remove(this.world);
        this.world.traverse(o => {
          if (o.isInstancedMesh) o.dispose();
          if (o.geometry && ![this.box, this.box5, this.cyl, this.ince, this.direk, this.duba, this.uc, this.kutu, this.yer].includes(o.geometry)) o.geometry.dispose();
        });
      }
      if (this.map) {
        for (const id of [...this.cars.keys()]) this.dropCar(id);
        // Malzeme silinse de derlenmiş gölgelendirici kalsın: sayısı sınırlı, yeni turda yeniden derlemek oyunu dondurur
        for (const p of this.gl.info.programs) if (!p.kalici) { p.kalici = true; p.usedTimes++; }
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
      if (map.kind === 'sehir') this.buildCity(map);
      if (map.kind !== 'sehir' || map.sahil) {
        const dalga = this.doku.dalga(); dalga.repeat.set(200, 200); this.textures.add(dalga);
        const su = this.parlak('su', { color: '#1d5566', roughness: 0.22, metalness: 0.1, normalMap: dalga, normalScale: new T.Vector2(0.55, 0.55), envMapIntensity: 0.9 });
        // Denizin sisi gerçek uzaklığa göredir ve ufuk silindirinden (9000) önce tamamlanır: birleşim çizgisi görünmez
        su.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, 8800.0, length(vViewPosition)));'); };
        const sea = this.flat(40000, 40000, su, -70); this.seaMat = su;
        sea.position.x = map.bounds.x + map.bounds.w / 2;
        sea.position.z = map.bounds.y + map.bounds.h / 2;
        this.world.add(sea);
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
      const cephe = [0, 1, 2, 3].map(() => ({ p: [], n: [], u: [], c: [] })), renk = new T.Color(), KAT = 33, DUK = 42;
      const duvar = (o, x, y, nx, ny, w, z0, z1, u1, v0, v1) => {
        const tx = -ny, ty = nx, k = [[-1, z0, 0, v0], [1, z0, u1, v0], [1, z1, u1, v1], [-1, z0, 0, v0], [1, z1, u1, v1], [-1, z1, 0, v1]];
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
          renk.set('#ffffff'); duvar(cephe[3], cx, cy, nx, ny, w, 0, DUK, Math.max(1, Math.round(w / 74)) / 4, 0, 1);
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
        const m = new T.Mesh(g, this.yuzey(i === 0 ? 'tugla' : 'siva', { map: t, vertexColors: true }, 0.35));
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
      this.many(this.box, bordur, this.yuzey('siva', undefined, 0.2));
      this.many(this.box, kaldirim, this.yuzey('kaldirim', undefined, 0.25));
      this.many(this.box, cim, this.yuzey('cim', undefined, 0.45)); this.many(this.box, kum, this.yuzey('kum'));
      this.many(this.box5, esya, this.yuzey('siva', undefined, 0.2)); this.many(this.ince, depo); this.many(this.direk, lambalar, null, true); // binanın gölgesini cepheler düşürür
      this.boya(boyalar);
      this.cali = cali;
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
      const p = [], n = [], renk = [], ip = [], ic = [], c = new T.Color();
      const dort = (P, N, C1, A, B, D, E, w, r) => {
        // Yüzey dışarı baksın: ters örülen yüzde ışık tersine döner
        if (N) { const a = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], b = [E[0] - B[0], E[1] - B[1], E[2] - B[2]]; if ((a[1] * b[2] - a[2] * b[1]) * w[0] + (a[2] * b[0] - a[0] * b[2]) * w[1] + (a[0] * b[1] - a[1] * b[0]) * w[2] < 0) [A, E, D, B] = [A, B, D, E]; }
        c.set(r); for (const q of [A, B, D, A, D, E]) { P.push(q[0], q[1], q[2]); if (N) N.push(w[0], w[1], w[2]); C1.push(c.r, c.g, c.b); } };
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
          const kes = t => { const w = A.w + (B.w - A.w) * t; return { w, at: (s, dis, z) => { // s: yan (-1, 1), dis: kenardan dışarı, z: yoldan yukarı
            const y1 = s * w / 2 + Math.sign(s) * dis, f = u => { const k = y1 * u.m; return [u.x - Math.sin(u.a) * k, u.y + Math.cos(u.a) * k]; }, a = f(A), b = f(B), X = a[0] + (b[0] - a[0]) * t, Y = a[1] + (b[1] - a[1]) * t;
            return [X, K.yer(map, X, Y, q.k).h + z, Y]; // arabanın bastığı yüzeyle aynı
          } }; };
          let u = kes(0);
          for (let k = 1; k <= adet; k++) {
            const v = kes(k / adet), orta = kes((k - 0.5) / adet), ust = '#6a6c70';
            const nb = (A.b + B.b) / 2; let N = [up[0] + Math.sin(yon[i]) * nb, 1, up[2] - Math.cos(yon[i]) * nb];
            for (let e = 0; e < alt; e++) { const A1 = e ? orta : u, B1 = e || alt === 1 ? v : orta; for (let j = 0; j < en; j++) { const s0 = -1 + 2 * j / en, s1 = s0 + 2 / en; if (cukur) { const e2 = nb + cukur * (s0 + s1) / 2 * q.w / 2; N = [up[0] + Math.sin(yon[i]) * e2, 1, up[2] - Math.cos(yon[i]) * e2]; } dort(p, n, renk, A1.at(s0, 0, 0), B1.at(s0, 0, 0), B1.at(s1, 0, 0), A1.at(s1, 0, 0), N, ust); } }
            if (k % 2) dort(ip, 0, ic, u.at(-0.012, 0, 0.5), v.at(-0.012, 0, 0.5), v.at(0.012, 0, 0.5), u.at(0.012, 0, 0.5), 0, '#bdb9ae');
            for (const s of [-1, 1]) {
              const o = orta.at(s, -4, 0); if (icinde(o[0], o[2], o[1], q, 6)) continue;
              const yn = [-Math.sin(yon[i]) * s, 0, Math.cos(yon[i]) * s], ic1 = [-yn[0], 0.35, -yn[2]], r = (Math.round(q.s / 44) + k) % 2 ? ana : ikinci;
              dort(ip, 0, ic, u.at(s, -15, 0.5), v.at(s, -15, 0.5), v.at(s, -11, 0.5), u.at(s, -11, 0.5), 0, '#cfcbc0');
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
          const k = Math.floor(P[i] / KARE) + ':' + Math.floor(P[i + 2] / KARE); let b = bolge.get(k); if (!b) bolge.set(k, b = [[], [], []]);
          for (let j = i; j < i + 9; j++) { b[0].push(P[j]); if (N) b[1].push(N[j]); b[2].push(C1[j]); }
        }
        for (const [p, n, c] of bolge.values()) {
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
          if (N) g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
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

      // Rampa: sarı siyah, araba bu eğimde havalanır
      for (const q of map.ramps) {
        const co = Math.cos(q.a), si = Math.sin(q.a), boy = q.hl * 2, yuk = boy * q.jump / q.v, f = (u, s, z) => [q.x + co * (u - q.hl) - si * s * q.en / 2, q.h + z, q.y + si * (u - q.hl) + co * s * q.en / 2];
        for (let k = 0; k < 6; k++) { const s0 = -1 + k / 3, s1 = s0 + 1 / 3; dort(p, n, renk, f(0, s0, 0.4), f(boy, s0, yuk), f(boy, s1, yuk), f(0, s1, 0.4), [-co * 0.25, 1, -si * 0.25], k % 2 ? '#22252c' : '#f0b41c'); }
        dort(p, n, renk, f(boy, -1, yuk), f(boy, 1, yuk), f(boy, 1, 0), f(boy, -1, 0), [co, 0, si], '#22252c');
        for (const s of [-1, 1]) dort(p, n, renk, f(0, s, 0), f(boy, s, yuk), f(boy, s, 0), f(boy, s, 0), [-si * s, 0, co * s], '#f0b41c');
      }

      // Başlangıç ve bitiş: damalı şerit ve üstte tak
      const tak = [], kapilar = [];
      const uclarda = [map.routes[0][0], map.routes[0][map.routes[0].length - 1]];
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
        const R = 134, g = new T.TorusGeometry(R, 4.5, 5, 18, Math.PI).rotateY(Math.PI / 2), m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#ffffff' }), map.kemer.length), o = new T.Object3D();
        map.kemer.forEach((q, i) => { o.position.set(q.x, q.h + (q.boru ? 52 : -6), q.y); o.rotation.set(0, -q.a, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(i % 2 ? isik : '#f4f1ea')); });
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

    buildSumo(map) {
      const g = this.plate = new T.Group();
      this.parts = [];
      // Halka ya da dilim: içi [r0, r1], açısı [a0, a1], üstü y yüksekliğinde. Açılar fizikle aynı yönde
      const slice = (to, r0, r1, a0, a1, y, h, mat) => {
        const sh = new T.Shape(), full = a1 - a0 > 6.28;
        sh.absarc(0, 0, r1, a0, a1, false);
        if (full) { const d = new T.Path(); d.absarc(0, 0, r0, 0, Math.PI * 2, true); sh.holes.push(d); } else sh.absarc(0, 0, r0, a1, a0, true);
        const m = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: full ? 56 : 14 }).rotateX(Math.PI / 2), mat);
        m.position.y = y; m.receiveShadow = true; to.add(m); return m;
      };
      if (map.hole) {
        const q = map.hole, tur = Math.PI * 2;
        slice(g, q, 1, 0, tur, 0, 34, this.yuzey('asfalt', { color: '#ff4b3e' }));
        slice(g, q + 0.03, 0.965, 0, tur, 0.4, 2, this.yuzey('asfalt', { color: '#f5f1e6' }));
        slice(g, q + 0.06, 0.93, 0, tur, 0.8, 2, this.yuzey('asfalt', { color: '#66686c' }));
        slice(g, 0.635, 0.66, 0, tur, 1.2, 2, this.yuzey('asfalt', { color: '#ffc21a' }));
        this.world.add(g);
        return;
      }
      if (map.segments.length) {
        const q = C.SUMO_CORE;
        map.segments.forEach((o, i) => {
          const part = new T.Group(), mat = this.doku.yuzey('asfalt', { color: '#ffffff' }); this.mats.set('sumo-parca-' + i, mat);
          slice(part, q, 1, o.a0 + 0.012, o.a1 - 0.012, 0, 26, mat);
          slice(part, 0.94, 1, o.a0 + 0.012, o.a1 - 0.012, 0.6, 2, this.yuzey('asfalt', { color: '#ff4b3e' }));
          g.add(part); this.parts.push({ part, mat, o, color: i % 2 ? '#74767b' : '#626469' });
        });
      }
      const disc = (r, y, h, color) => { const m = new T.Mesh(this.cyl, this.yuzey('asfalt', { color: color === '#4d5268' ? '#66686c' : color })); m.receiveShadow = true; m.scale.set(r, h, r); m.position.y = y - h / 2; g.add(m); };
      const dis = map.segments.length ? C.SUMO_CORE : 1;
      disc(dis, 0, 34, '#ff4b3e');
      disc(dis - 0.035, 0.4, 2, '#f5f1e6');
      disc(dis - 0.07, 0.8, 2, '#4d5268');
      disc(0.5, 1.2, 2, '#ffc21a');
      disc(0.47, 1.6, 2, '#4d5268');
      this.world.add(g);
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
      this.many(K.agacGovdesi(), trunks, this.yuzey('siva', undefined, 0.3), true);
      for (const t of tops) t.z -= t.sy / 2; // kart kümesinin merkezi gövdenin tepesinde
      const yesil = tops.concat(this.cali || []); this.cali = null;
      if (yesil.length) {
        const map = this.doku.yaprak(); this.textures.add(map);
        const mat = K.yaprakMalzeme(map, this.zaman); this.mats.set('yaprak', mat);
        this.many(K.agacTepesi(), yesil, mat, true);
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
        const tag = c.id === meId || v.vitrin ? '' : v.mode === 'yuzyuze' ? (c.team ? '#5cc2ff' : '#ffc21a') : K.colorOf(c.id);
        const renk = p.renk || K.colorOf(c.id), key = p.veh + '|' + police + '|' + p.name + '|' + tag + '|' + renk;
        let o = this.cars.get(c.id);
        if (o && o.key !== key) { this.dropCar(c.id); o = null; }
        if (!o) { o = this.makeCar(p.veh, renk, police, p.name, tag); o.key = key; this.cars.set(c.id, o); }
        seen.add(c.id);
        if (o.label) {
          const toCam = Math.hypot(c.x - cam.x, c.y - cam.z), mine = me ? Math.hypot(me.x - cam.x, me.y - cam.z) : 0;
          const near = !!me && !me.out && (toCam < mine - 12 || (v.mode === 'parkur' && Math.hypot(c.x - me.x, c.y - me.y) < 42));
          // Ad ancak yaklaşınca, yavaşça belirir
          const ara = me && !me.out ? Math.hypot(c.x - me.x, c.y - me.y) : toCam, g = K.clamp((C.AD_UZAK - ara) / 90, 0, 1);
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
    chase(v, me, dt) {
      const izlenen = this.izle ? carById(v.cars, this.izle) : null, c = izlenen || (me && !me.out && !me.fall ? me : null);
      const sumo = v.map.kind === 'sumo', tall = this.w < this.h;
      if (sumo && !c) {
        // Elenen oyuncu maçı yukarıdan izler
        const a = performance.now() / 9000, k = ease(2.5, dt);
        this.camTarget.set(Math.cos(a) * 690, tall ? 900 : 540, Math.sin(a) * 690);
        this.cam.position.lerp(this.camTarget, k);
        this.look = this.camLook;
        this.look.lerp(this.camOrigin, k);
        this.cam.lookAt(this.look);
        return;
      }
      const t = c || me || carById(v.cars, this.izle) || carById(v.cars, v.runnerId) || v.cars[0];
      if (!t) return;
      const degisti = this.sonHedef !== t.id; this.sonHedef = t.id;
      const jump = degisti || !this.look || Math.hypot(this.look.x - t.x, this.look.z - t.y) > 700 || (v.phase === 'geri' && this.round !== v.round);
      // Zemin yüksekliği ve eğimi yumuşayarak izlenir; vites ve fren kamerayı hafif iter
      const cz = this.camZ || (this.camZ = { h: 0, e: 0, v: 0, i: 0 }), vt = Math.hypot(t.vx, t.vy), egim = (t.gx || 0) * Math.cos(this.camA) + (t.gy || 0) * Math.sin(this.camA);
      if (jump) { this.camA = t.a; this.camBack = 1; this.round = v.round; cz.h = t.yh || 0; cz.e = 0; cz.v = vt; cz.i = 0; }
      cz.h += ((t.yh || 0) - cz.h) * ease(14, dt); cz.e += (egim - cz.e) * ease(5, dt);
      if (dt > 0) cz.i += (K.clamp((vt - cz.v) / dt / 130, -1, 1) - cz.i) * ease(4, dt);
      cz.v = vt;
      this.camA += K.angDiff(t.a, this.camA) * ease(sumo ? 3.5 : 5.5, dt);
      const uz = this.kamUzak || 1, back = (sumo ? 175 : 104) * (tall ? 1.2 : 1) * uz + 8 * cz.i, up = (sumo ? 125 : 42) * (tall ? 1.35 : 1) * (0.35 + 0.65 * uz) + 34 * (this.camUst || 0);
      const bak = this.bakis || { x: 0, y: 0 }, gorus = this.gorus = this.camA + bak.x, cos = Math.cos(gorus), sin = Math.sin(gorus);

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
      this.look = this.camLook.set(t.x + cos * 90, 14 + z + cz.e * 70, t.y + sin * 90);
      this.cam.lookAt(this.look);
    }

    draw(v, meId, info, dt) {
      if (this.contextLost) return;
      this.measureFrame();
      if (this.cam.view && this.cam.view.enabled) this.cam.clearViewOffset();
      this.setMap(v.map);
      if (this.seaMat) this.seaMat.normalMap.offset.set((v.time * 0.012) % 1, (v.time * 0.007) % 1);
      const me = carById(v.cars, meId);
      for (const c of v.cars) { const z = K.yer(v.map, c.x, c.y, v.map.kind === 'pist' ? K.bolum(v.map, c) : -1); c.yh = z.h; c.gx = z.gx; c.gy = z.gy; }
      for (const { m, o } of this.movers) {
        const s = o.amp ? Math.sin(v.time * o.hiz + o.faz) * o.amp : 0;
        const x = o.x + (o.amp ? o.ax * s : 0), y = o.y + (o.amp ? o.ay * s : 0);
        m.position.set(x, (o.h || 0) + o.r - 2, y);
        m.visible = v.map.kind !== 'sumo' || K.sumoFloor(v.map, x, y, v.el);
      }
      if (this.plate) {
        const r = Math.max(0.01, K.sumoRadius(v.el));
        const o = K.sumoMerkez(v.map, v.el); this.plate.scale.set(r, 1, r); this.plate.position.set(o.x, 0, o.y);
        for (const { part, mat, o, color } of this.parts) {
          const kalan = o.dropAt - v.el;
          part.visible = kalan > -1.2;
          part.position.y = kalan < 0 ? -260 * kalan * kalan : 0;
          mat.color.set(kalan > C.SUMO_WARN || v.phase === 'geri' ? color : kalan < 0 || Math.floor(kalan * 5) % 2 ? '#ff4b3e' : '#ffe08a');
        }
      }
      const next = me && v.map.kind === 'pist' ? v.map.routes[me.team].find((q, i) => i > me.cp && q.kayit) : null;
      if (v.map.kind === 'pist') {
        this.gate.visible = !!next;
        if (next) this.gate.position.set(next.x, next.h + 130, next.y);
      }
      this.drawRing(v, meId);
      this.drawCars(v, meId, info, dt);
      this.devirCiz(v, meId, dt);
      this.chase(v, me, dt); this.okGizle();
      this.fx.el = !!this.kontrol && !!this.kontrol[2]; this.fx.update(v, meId, this.cam, dt);
      const odak = me && !me.out ? me : null, on = this.look ? this.look.clone().sub(this.cam.position).setY(0).normalize() : new T.Vector3();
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
      const me = r && carById(v.cars, meId); // halka uzaktan yer belli etmesin
      this.ring.visible = !!r && (!me || Math.hypot(r.x - me.x, r.y - me.y) < C.AD_UZAK);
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
      this.setMap(map);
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
      // Ekran düğmeleri gizliyken (klavye, oyun kolu) harita sol alta iner
      const hud = this.hudEl || (this.hudEl = document.getElementById('hud')), masa = !!hud && hud.classList.contains('tuslu') && w >= 760, S = masa ? Math.round(K.clamp(h * 0.26, 110, 200)) : Math.min(116, Math.min(w, h) * 0.3);
      if (v.map.kind !== 'sumo') {
        const m = this.mini && this.mini.S === S ? this.mini : this.drawMini(v.map, S);
        const X = masa ? 14 + this.safe.l : w - S - 12 - this.safe.r, Y = masa ? h - S - 14 : 12 + this.safe.t;
        g.drawImage(m.c, X, Y, S, S);
        for (const c of v.cars) {
          if (me && c.id === me.id) continue;
          if (v.mode === 'kovalama' && !v.solo && (!me || me.id === v.runnerId || c.id === v.runnerId)) continue; // haritada sadece takım arkadaşı
          g.fillStyle = v.mode === 'kovalama' ? (c.id === v.runnerId ? '#ff4b3e' : '#8fb0ff') : v.mode === 'yuzyuze' ? (c.team ? '#5cc2ff' : '#ffc21a') : K.colorOf(c.id);
          g.beginPath(); g.arc(X + c.x * m.k + m.ox, Y + c.y * m.k + m.oy, 3.5, 0, 7); g.fill();
        }
        if (this.izVar(v, me && me.id)) {
          const x = X + v.iz.x * m.k + m.ox, y = Y + v.iz.y * m.k + m.oy;
          g.globalAlpha = v.iz.guc; g.fillStyle = g.strokeStyle = '#ffc21a'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke();
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 10px system-ui, sans-serif'; g.fillText('?', x, y + 0.5);
          g.globalAlpha = 1;
        }
        if (me) this.arrow(X + me.x * m.k + m.ox, Y + me.y * m.k + m.oy, me.a, 7, '#ffffff');
      }
      if (me && !me.out && !me.fall && !this.over.parentNode.querySelector('#hud[hidden]')) masa ? this.gosterge(v, me, 14 + this.safe.l + (v.map.kind === 'sumo' ? 116 : S + 124), h - 54) : this.gosterge(v, me, w - 12 - this.safe.r, 12 + this.safe.t + (v.map.kind === 'sumo' ? 0 : S + 8));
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
