// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Turnuva sonu ödül sahnesi ve tur başı kamera tanıtımı. Sadece çizim; oyunun durumunu değiştirmez.
(function (K) {
  'use strict';
  const C = K.CFG;

  // ---------- Tur başı tanıtımı ----------
  const SON = 1.1;        // geri sayımın bu anında kamera normal yerindedir
  const EN_AZ = 0.9;      // kalan süre bundan kısaysa tanıtım yapılmaz
  // aci: arabanın arkasından yana açılma, uzak: kameranın uzaklığı, yuk: normalden kaç birim yukarıda
  const PLAN = { kovalama: { aci: 1.75, uzak: 112, yuk: 0 }, sumo: { aci: 1.1, uzak: 430, yuk: 110 }, yaris: { aci: 1.7, uzak: 165, yuk: 14 } };

  const Tan = K.Tanitim = {
    SON,
    // 1 tanıtımın başı, 0 normal kamera. Yalnız kalan süreye bakar: kare atlansa da zamanında biter
    pay(left, bas) {
      const u = K.clamp((bas - left) / (bas - SON), 0, 1);
      return 1 - u * u * (3 - 2 * u);
    },
    // Normal kameranın yerini (p) araba (c) çevresinde açar. w 0 ise p aynen kalır
    yer(q, c, p, w, cik) {
      const x = p.x - c.x, z = p.z - c.y, a = Math.atan2(z, x) + q.aci * w, r0 = Math.hypot(x, z), r = r0 + (q.uzak - r0) * w;
      cik.x = c.x + Math.cos(a) * r; cik.y = p.y + q.yuk * w; cik.z = c.y + Math.sin(a) * r;
      return cik;
    },
    // Kamera bu noktada bir şeyin içinde mi
    dolu(map, x, y, z) {
      if (map.kind === 'sehir') for (const b of map.rects) if (x > b.x - 14 && x < b.x + b.w + 14 && z > b.y - 14 && z < b.y + b.h + 14) return true;
      for (const o of map.circles) if (Math.hypot(o.x - x, o.y - z) < (o.tip === 'agac' ? o.r * 2.4 : o.r) + (o.amp || 0) + 14 && Math.abs((o.h || 0) + 40 - y) < 80 + o.r) return true;
      for (const q of map.caps || []) {
        const dx = q.x2 - q.x1, dy = q.y2 - q.y1, l2 = dx * dx + dy * dy, t = l2 ? K.clamp(((x - q.x1) * dx + (z - q.y1) * dy) / l2, 0, 1) : 0, h = q.h1 + (q.h2 - q.h1) * t;
        if (y > h - 70 && y < h + 16 && Math.hypot(q.x1 + dx * t - x, q.y1 + dy * t - z) < q.w / 2 + 16) return true;
      }
      // Başlangıç ve bitiş takı
      if (map.routes && map.routes.length) for (const n of [map.routes[0][0], map.routes[0][map.routes[0].length - 1]]) {
        const { a, x: X, y: Y } = n.cizgi, dx = x - X, dy = z - Y, ileri = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)), yan = Math.abs(dy * Math.cos(a) - dx * Math.sin(a)), h = K.yer(map, X, Y, n.k).h;
        if (ileri < 18 && y < h + 108 && y > h - 20 && (Math.abs(yan - 131) < 18 || y > h + 52 && yan < 145)) return true;
      }
      return false;
    },
    // Yol boyunca ve arabaya bakarken önü açık olan yanı seçer; ikisi de kapalıysa daha az açılır, olmazsa null
    plan(map, mode, c, p) {
      const t = PLAN[mode] || PLAN.yaris, yok = {}, h = c.yh || 0;
      for (const k of [1, 0.6]) for (const s of [1, -1]) {
        const q = { aci: t.aci * k * s, uzak: t.uzak * (0.4 + 0.6 * k), yuk: t.yuk * k };
        let acik = true;
        for (let i = 0; i <= 12 && acik; i++) {
          const n = Tan.yer(q, c, p, i / 12, yok);
          for (let j = 0; j < 5 && acik; j++) { const m = j / 6; acik = !Tan.dolu(map, n.x + (c.x - n.x) * m, n.y + (h + 14 - n.y) * m, n.z + (c.y - n.z) * m) || j > 0 && map.kind !== 'sehir'; }
        }
        if (acik) return q;
      }
      return null;
    },
    // Her karede bir kez, arabalar çizilmeden önce. kurulum: haritayı kurarken geçen saniye
    bak(r, v, me, dt, kurulum) {
      const s = r.tan || (r.tan = { round: -1, w: 0 }), b = r.bakis || { x: 0, y: 0 }, elle = Math.abs(b.x) + Math.abs(b.y) > 0.06;
      if (v.phase !== 'geri') { s.w = 0; s.q = null; s.round = v.round; return; }
      if (s.round !== v.round) {
        s.round = v.round; s.q = null; s.kes = 1; s.bas = v.left - kurulum;
        s.iste = !!me && !me.out && !r.izle && !elle && !r.fx.calm && v.left > C.COUNTDOWN - 0.7 && s.bas - SON > EN_AZ;
      }
      if (!me || r.izle) s.iste = false;
      if (elle || s.kes < 1) s.kes *= Math.exp(-9 * dt); // oyuncu kamerayı tuttu: tanıtım çekilir
      s.w = s.iste ? Tan.pay(v.left, s.bas) * (s.kes < 0.01 ? 0 : s.kes) : 0;
    },
    // Hırsız polis: tanıtım açısından kimsenin yeri öğrenilmesin, yalnız kendi araban durur
    gizle(r, v, meId) {
      if (!r.tan.w || v.mode !== 'kovalama') return; v.tek = meId; // siren ve parıltı da yalnız kendi arabanda
      for (const [id, o] of r.cars) if (id !== meId) o.g.visible = false;
      r.ring.visible = r.izHalka.visible = false;
    },
    // Normal kamera kurulduktan sonra onu tanıtım yerine çeker
    uygula(r, v, me) {
      const s = r.tan, p = r.cam.position; if (!s.w) return;
      if (!s.q) {
        s.q = Tan.plan(v.map, v.mode, me, p); if (!s.q) { s.iste = false; s.w = 0; return; }
        // Bakılan yer: yarışta kalkış ızgarası, sumoda platform, kovalamada kendi araban
        const l = v.mode === 'kovalama' ? [me] : v.cars.filter(o => Math.hypot(o.x - me.x, o.y - me.y) < 400), n = l.length;
        s.q.hx = v.mode === 'sumo' ? me.x * 0.45 : (me.x + l.reduce((t, o) => t + o.x, 0) / n) / 2;
        s.q.hy = v.mode === 'sumo' ? me.y * 0.45 : (me.y + l.reduce((t, o) => t + o.y, 0) / n) / 2;
      }
      const w = s.w, L = r.look;
      Tan.yer(s.q, me, p, w, p);
      L.set(L.x + (s.q.hx - L.x) * w, L.y + ((me.yh || 0) + 12 - L.y) * w, L.z + (s.q.hy - L.z) * w);
      r.cam.lookAt(L);
    }
  };

  // ---------- Ödül sahnesi ----------
  // Şehrin büyük meydanında basamaklı platform. Zemin, bina ve gökyüzü oyundakiyle aynıdır
  const ARA = 60, BOY = [0, 30, 21, 13], RENK = ['', '#ffc21a', '#cfd6dd', '#d08a4e'], YER = 4;
  const Pod = K.Podyum = {
    tohum: 2004, yon: 0, // arkasında yüksek kuleler ve cadde olan meydan
    // rows: puana göre dizili [no, oyuncu]. Eşit puan aynı basamağı alır
    sec: rows => rows.slice(0, 3).map(([id, p]) => ({ id, ad: p.name, veh: p.veh, renk: K.colorOf(id), sira: 1 + rows.filter(q => q[1].score > p.score).length })),
    // Birinci ortada, ikinci solda, üçüncü sağda; iki kişide ikisi ortalanır
    yerler: n => n === 1 ? [0] : n === 2 ? [ARA / 2, -ARA / 2] : [0, -ARA, ARA],

    rakam(r, no) {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 128;
      g.fillStyle = RENK[no]; g.font = '900 italic 112px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(no, 122, 72);
      const t = new window.THREE.CanvasTexture(c); t.encoding = window.THREE.sRGBEncoding; t.anisotropy = 4; r.textures.add(t);
      return t;
    },
    zemin(r) {
      const N = 1024, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N; g.translate(N / 2, N / 2);
      const daire = (q, renk) => { g.fillStyle = renk; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); };
      daire(512, '#ffc21a'); daire(500, '#1b1d23');
      for (let i = 0; i < 72; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#e9e6dc' : '#1b1d23'; g.beginPath(); g.arc(0, 0, 488 - j * 24, i * Math.PI / 36, (i + 1) * Math.PI / 36); g.arc(0, 0, 464 - j * 24, (i + 1) * Math.PI / 36, i * Math.PI / 36, true); g.fill(); }
      daire(436, '#ffc21a'); daire(430, '#41454f');
      const t = new window.THREE.CanvasTexture(c); t.encoding = window.THREE.sRGBEncoding; t.anisotropy = 8; r.textures.add(t);
      return t;
    },
    bayrak(r, zemin, yazi) {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 128; c.height = 512;
      g.fillStyle = zemin; g.fillRect(0, 0, 128, 512);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#f1ede2' : '#15171d'; g.fillRect(i * 32, 416 + j * 32, 32, 32); }
      g.fillStyle = yazi; g.beginPath(); // taç
      for (const [x, y] of [[26, 92], [20, 44], [44, 64], [64, 32], [84, 64], [108, 44], [102, 92]]) g.lineTo(x, y); g.fill();
      g.save(); g.translate(66, 250); g.rotate(Math.PI / 2); g.font = '900 italic 104px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(C.NAME, 0, 0); g.restore();
      const t = new window.THREE.CanvasTexture(c); t.encoding = window.THREE.sRGBEncoding; t.anisotropy = 4; r.textures.add(t);
      return t;
    },

    kur(r, liste) {
      const T = window.THREE, M = r.map.size / 2, g = new T.Group(); r.world.add(g);
      g.position.set(M, YER, M); g.rotation.y = Math.PI / 2 - Pod.yon; // yerel +Z seyirciye bakar
      const ekle = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m; };
      const boya = (ad, opt, Tur) => { const m = new (Tur || T.MeshLambertMaterial)(opt); r.mats.set('podyum' + ad, m); return m; };
      const koyu = r.parlak('podyum', { color: '#1a1c22', roughness: 0.42, metalness: 0.35 }), serit = [0, 1, 2, 3].map(i => i && boya('serit' + i, { color: RENK[i] }, T.MeshBasicMaterial));
      const taban = ekle(new T.CylinderGeometry(128, 132, 5, 72, 1, true), koyu, 0, 2.5, 0); taban.castShadow = true;
      ekle(new T.CircleGeometry(128, 72).rotateX(-Math.PI / 2), boya('zemin', { map: Pod.zemin(r) }), 0, 5, 0);

      const yer = Pod.yerler(liste.length), S = r.sahne = { dunya: r.world, g, t: 0, araba: [], konfeti: 0 };
      liste.forEach((p, i) => {
        const no = Math.min(3, p.sira), h = BOY[no], x = yer[i], en = ARA - 1.5;
        const kutu = ekle(new T.BoxGeometry(en, h, 60), koyu, x, 5 + h / 2, 0); kutu.castShadow = true;
        ekle(new T.BoxGeometry(en + 0.8, 1, 60.8), serit[no], x, 5 + h - 0.9, 0);
        const yuz = Math.min(h - 2.4, 20); ekle(new T.PlaneGeometry(yuz * 2, yuz), boya('rakam' + i, { map: Pod.rakam(r, no), transparent: true }, T.MeshBasicMaterial), x, 5 + (h - 1.4) / 2, 30.15);
        // Araba dünyada durur ki harita değişince öbür arabalarla birlikte silinsin
        const o = r.makeCar(p.veh, p.renk, false, p.ad, p.renk), k = i ? -Math.sign(x) || 1 : 1, d = (i ? 0.55 : 0.62) * k; o.key = 'podyum';
        o.g.position.copy(g.localToWorld(new T.Vector3(x, 5 + h, 0))); o.g.rotation.y = g.rotation.y - Math.PI / 2 + d;
        o.shadow.position.y = 0.35; o.golge.visible = false; o.wheels.forEach((w, j) => { w.castShadow = true; if (j < 2) w.rotation.y = -0.38 * k; });
        r.cars.set('podyum' + i, o); S.araba.push(o);
      });

      // Arkada yarım daire bayraklar
      const n = 7, direk = [], geo = new T.PlaneGeometry(19, 76), o = new T.Object3D(), bezler = [['#ffc21a', '#15171d'], ['#15171d', '#ffc21a']].map((q, i) => {
        const m = new T.InstancedMesh(geo, boya('bayrak' + i, { map: Pod.bayrak(r, q[0], q[1]), side: T.DoubleSide }), i ? n >> 1 : n + 1 >> 1);
        m.castShadow = true; m.frustumCulled = false; g.add(m); return m;
      });
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i + 0.5) / n * Math.PI, x = Math.cos(a) * 122, z = Math.sin(a) * 122 * 0.86;
        o.position.set(x + 10.5, 62, z); o.rotation.y = 0; o.updateMatrix(); bezler[i % 2].setMatrixAt(i >> 1, o.matrix); direk.push([x, z]);
      }
      const dm = new T.InstancedMesh(new T.CylinderGeometry(0.9, 1.1, 1, 8), r.parlak('podyumDirek', { color: '#c9ccd0', roughness: 0.3, metalness: 0.8 }), n);
      direk.forEach(([x, z], i) => { o.position.set(x, 53, z); o.scale.set(1, 98, 1); o.updateMatrix(); dm.setMatrixAt(i, o.matrix); }); dm.castShadow = true; dm.frustumCulled = false; g.add(dm);
      // Sahneyle kamera arasındaki lamba ve ağaçlar kalkar
      for (const k of r.kalabalik) { for (let i = 0; i < k.olcu.length / 4; i++) if (k.olcu[i * 4 + 2] < 120 && Math.hypot(k.olcu[i * 4] - M, k.olcu[i * 4 + 1] - M) < 620) k.mat.fill(0, i * 16, i * 16 + 16); k.x = 1e9; }
      // Yakın sahne: gölge daha keskin
      const G = r.sun.shadow.camera; Object.assign(G, { left: -190, right: 190, top: 190, bottom: -190 }); G.updateProjectionMatrix();
    },

    // Sahneden çıkınca (setMap) kamera ve gölge ayarı geri alınır; gerisini harita değişimi siler
    bitir(r, golge) {
      if (!r.sahne) return;
      r.sahne = null;
      const G = r.sun.shadow.camera; Object.assign(G, { left: -golge, right: golge, top: golge, bottom: -golge }); G.updateProjectionMatrix();
      r.cam.fov = r.w < r.h ? 74 : 60; r.cam.updateProjectionMatrix();
    },

    // Efektlerdeki konfetiyi yavaş ve küçük taneli kullanır
    sac(r, x, y, z, n, vx, vy, vz, hiz) {
      const b = r.fx.bits; r.fx.burst('party', x, z, y - YER, n, 0, 0, YER);
      for (const p of b.slice(-n)) { p.vx = p.vx * hiz + vx; p.vy = p.vy * hiz + vz; p.vz = p.vz * hiz * 0.4 + vy; p.g = vy > 0 ? 110 : 16; p.size *= 0.36; p.life = 2.6 + Math.random() * 2; p.floor = YER + 5.6; }
    },
    konfeti(r, dt) {
      const S = r.sahne; if (r.fx.calm) return;
      const v = Pod.v || (Pod.v = new window.THREE.Vector3());
      if (!S.patladi && S.t > 0.35) { S.patladi = true; for (const s of [-1, 1]) { S.g.localToWorld(v.set(s * 108, 8, 34)); const a = S.g.rotation.y, ix = -s * 38; Pod.sac(r, v.x, v.y, v.z, 45, Math.cos(a) * ix, 125, -Math.sin(a) * ix, 0.3); } }
      S.konfeti += dt * 16;
      while (S.konfeti > 1) { S.konfeti--; S.g.localToWorld(v.set((Math.random() - 0.5) * 210, 112, (Math.random() - 0.5) * 120)); Pod.sac(r, v.x, v.y, v.z, 1, 0, -16, 0, 0.09); }
    },

    ciz(r, v, dt, liste) {
      const cam = r.cam, w = r.w, h = r.h;
      if (!r.podyumHarita) r.podyumHarita = K.makeMap('kovalama', Pod.tohum);
      r.setMap(r.podyumHarita);
      if (!r.sahne || r.sahne.dunya !== r.world) Pod.kur(r, liste);
      if (r.ring) r.ring.visible = r.izHalka.visible = false;
      const S = r.sahne, M = r.map.size / 2; S.t += dt;

      // Tablonun kapatmadığı yer: yatayda yanı, dikte üstü
      const e = r.sonucEl || (r.sonucEl = document.querySelector('#sonuc .kart')), k = e && e.getBoundingClientRect(), dik = w < h;
      const sol = k && k.width && !dik ? Math.min(k.right, w * 0.6) : 0, alt = k && k.height && dik ? Math.max(k.top, h * 0.35) : h;
      const en = (w - sol) / w, boy = alt / h, n = S.araba.length;
      cam.fov = dik ? 46 : 30; cam.updateProjectionMatrix(); // önce efektlerin görüş açısı ezilir
      const tg = Math.tan(cam.fov * Math.PI / 360), uzak = Math.max((n > 2 ? 108 : n > 1 ? 84 : 68) / (tg * w / h * en), 62 / (tg * boy));
      const a = Pod.yon - (r.fx.calm ? 0.3 : 0.52 * Math.cos(S.t * Math.PI / 13)), yuk = 0.06 + 0.025 * Math.sin(S.t * 0.4);
      cam.position.set(M + Math.cos(a) * uzak * Math.cos(yuk), YER + 42 + uzak * Math.sin(yuk), M + Math.sin(a) * uzak * Math.cos(yuk));
      r.look = r.camLook.set(M, YER + (dik ? 44 : 50), M); cam.lookAt(r.look);
      Pod.konfeti(r, dt);
      const fov = cam.fov; r.fx.update({ cars: [], round: v.round, map: r.map }, 0, cam, dt); cam.fov = fov;
      if (sol || alt < h) cam.setViewOffset(w, h, -sol / 2, (h - alt) / 2, w, h); else { if (cam.view && cam.view.enabled) cam.clearViewOffset(); cam.updateProjectionMatrix(); }

      // Ad, basamağından taşmayacak boyda
      const aralik = ARA / uzak * 1.02;
      for (const o of S.araba) if (o.label) { const q = o.label, oran = q.material.map.image.width / 60, b = Math.min(tg * (dik ? 0.075 : 0.15), aralik / oran); q.scale.set(oran * b, b, 1); }
      r.trafik(S.t); for (const q of r.doku.sirenYer.value) q.w = 0; // son turun siren ışığı kalmasın
      r.gunes(M, M, 0); r.suz(); r.gl.render(r.scene, cam);
      r.g.setTransform(1, 0, 0, 1, 0, 0); r.g.clearRect(0, 0, r.over.width, r.over.height);
    }
  };
})(window.K = window.K || {});