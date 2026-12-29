// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Kaplamalar: fotoğraf dokuları (Poly Haven, CC0), kodla çizilen pencere, yaprak ve dalga dokuları.
// Fotoğraf yüklenmezse yüzey düz renkle çizilir, oyun sürer.
(function (K) {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  // Üç boyutlu ışık hesabı doğrusal renkte yapılır
  if ('enabled' in T.ColorManagement) T.ColorManagement.enabled = true; else T.ColorManagement.legacyMode = false;
  const KOK = new URL('../resim/', document.currentScript.src).href;
  // Fotoğrafın ortalama rengi (sRGB) ve bir karosunun oyundaki boyu
  const FOTO = { asfalt: ['#5a5a54', 150], cim: ['#4f3d15', 130], kaldirim: ['#958069', 84], tugla: ['#ac7453', 46], siva: ['#8d877a', 90], kum: ['#a5956e', 170] };

  const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const rastgele = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

  K.Doku = class {
    constructor(gl, degisti) {
      this.gl = gl;
      this.foto = {};
      const isler = [], yukle = (ad, is) => isler.push(new Promise(bitti => new T.TextureLoader().load(KOK + ad + '.jpg', t => { is(t); bitti(); }, undefined, bitti)));
      for (const ad in FOTO) {
        const c = new T.Color(FOTO[ad][0]), bos = new T.DataTexture(new Uint8Array(c.clone().convertLinearToSRGB().toArray().map(v => Math.round(v * 255)).concat(255)), 1, 1);
        bos.encoding = T.sRGBEncoding; bos.needsUpdate = true;
        this.foto[ad] = { value: bos };
        yukle(ad, t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); this.foto[ad].value = t; });
      }
      this.gok = this.yedekGok();
      yukle('gokyuzu', t => { t.encoding = T.sRGBEncoding; t.wrapS = T.RepeatWrapping; this.gok = t; degisti(); });
      this.yuklendi = Promise.all(isler);
    }

    yedekGok() {
      const c = tuval(64, 256), g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 256);
      f.addColorStop(0, '#5a76ad'); f.addColorStop(0.4, '#8ea6cc'); f.addColorStop(0.5, '#b4b8c2'); f.addColorStop(1, '#8a8d95');
      g.fillStyle = f; g.fillRect(0, 0, 64, 256);
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
      return t;
    }

    // Arabaların yansıttığı çevre: gökyüzü, ufukta binalar, altta asfalt
    cevre(gl) {
      const c = tuval(512, 256), g = c.getContext('2d'), r = rastgele(11);
      g.drawImage(this.gok.image, 0, 0, 512, 256);
      const y = g.createLinearGradient(0, 126, 0, 256);
      y.addColorStop(0, '#77756f'); y.addColorStop(0.3, '#45464a'); y.addColorStop(1, '#2a2b2e');
      g.fillStyle = y; g.fillRect(0, 127, 512, 129);
      for (let x = 0; x < 512;) { const w = 8 + r() * 26, h = 4 + r() * r() * 26; g.fillStyle = ['#5b554e', '#6f675d', '#4a4d54', '#7b6a5b'][r() * 4 | 0]; g.fillRect(x, 128 - h, w, h + 2); x += w + r() * 10; }
      const t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.encoding = T.sRGBEncoding;
      const p = new T.PMREMGenerator(gl || this.gl), hedef = p.fromEquirectangular(t);
      p.dispose(); t.dispose();
      return hedef;
    }

    // Yüzeyin dünyadaki yerine göre döşenen malzeme. Rengi parçanın kendi rengi verir, ayrıntıyı fotoğraf
    yuzey(ad, opt, sat) {
      const m = new T.MeshLambertMaterial(opt), ort = new T.Color(FOTO[ad][0]), pencere = !!(opt && opt.map);
      m.onBeforeCompile = s => {
        s.uniforms.uFoto = this.foto[ad]; s.uniforms.uOrt = { value: ort }; s.uniforms.uBoy = { value: 1 / FOTO[ad][1] }; s.uniforms.uSat = { value: sat === undefined ? 0.5 : sat };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer; varying vec3 vYon;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 yer = vec4(transformed, 1.0); vec3 yn = normal;\n#ifdef USE_INSTANCING\nyer = instanceMatrix * yer; yn = mat3(instanceMatrix) * yn;\n#endif\nvYer = (modelMatrix * yer).xyz; vYon = mat3(modelMatrix) * yn;');
        const foto = 'vec3 yn = abs(normalize(vYon)); vec2 yuv = yn.y > 0.6 ? vYer.xz : yn.x > yn.z ? vYer.zy : vYer.xy;\nvec3 ft = texture2D(uFoto, yuv * uBoy).rgb;\n' +
          // Aynı fotoğrafın büyük boyu üst üste binince karo tekrarı belli olmaz
          'ft *= mix(0.8, 1.2, clamp(dot(texture2D(uFoto, yuv * uBoy * 0.13).rgb, vec3(0.333)) / dot(uOrt, vec3(0.333)) * 0.5, 0.0, 1.0));\n' +
          'float fl = dot(ft, vec3(0.3, 0.6, 0.1)) / dot(uOrt, vec3(0.3, 0.6, 0.1)); ft = clamp(mix(vec3(fl), ft / uOrt, uSat), 0.0, 2.2);\n';
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer; varying vec3 vYon; uniform sampler2D uFoto; uniform vec3 uOrt; uniform float uBoy; uniform float uSat;')
          .replace('#include <map_fragment>', pencere ? 'vec4 pen = texture2D(map, vUv);' : '')
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + foto + 'diffuseColor.rgb *= ft;' + (pencere ? '\ndiffuseColor.rgb = mix(diffuseColor.rgb, pen.rgb, pen.a);' : ''));
      };
      m.customProgramCacheKey = () => 'yuzey' + pencere;
      return m;
    }

    hazir(c, tekrar) {
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
      if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping;
      return t;
    }

    // 4 x 4 pencere. tur 0: ahşap çerçeveli apartman, 1: balkonlu, 2: cam cepheli ofis
    pencere(tur) {
      const c = tuval(512), g = c.getContext('2d'), r = rastgele(31 + tur * 7), H = 128;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const [px, py, w, h] = tur === 2 ? [3, 26, 122, 88] : tur === 1 ? [22, 20, 84, 92] : [36, 26, 56, 78], x = i * H + px, y = j * H + py;
        if (tur < 2) {
          g.fillStyle = 'rgba(25,20,16,.28)'; g.fillRect(x - 3, y - 2, w + 10, h + 8);              // gömme gölgesi
          g.fillStyle = tur ? '#d9d6cf' : '#e4dfd3'; g.fillRect(x - 5, y - 5, w + 10, h + 10);
          g.fillStyle = '#b9b2a4'; g.fillRect(x - 9, y + h + 4, w + 18, 6); g.fillStyle = 'rgba(20,18,16,.35)'; g.fillRect(x - 9, y + h + 10, w + 18, 4);
        } else { g.fillStyle = '#6d7277'; g.fillRect(i * H, y - 5, H, h + 10); }
        const f = g.createLinearGradient(x, y, x + w * 0.35, y + h);
        if (r() < 0.22) { f.addColorStop(0, '#b9ab90'); f.addColorStop(1, '#8b7c62'); }              // çekili perde
        else { const k = r() * 0.25; f.addColorStop(0, k > 0.12 ? '#9fb4c9' : '#7f97b0'); f.addColorStop(0.45, '#4d6072'); f.addColorStop(1, '#1d262e'); }
        g.fillStyle = f; g.fillRect(x, y, w, h);
        if (tur < 2 && r() < 0.5) { g.fillStyle = 'rgba(226,218,200,.75)'; const p = w * (0.12 + r() * 0.16); g.fillRect(x, y, p, h); g.fillRect(x + w - p, y, p, h); }
        g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(x + w * 0.2, y); g.lineTo(x + w * 0.5, y); g.lineTo(x + w * 0.15, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h * 0.6); g.fill();
        g.fillStyle = tur === 2 ? '#4a4f55' : '#ece8de';
        if (tur === 2) { g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.3, w, 3); }
        else { g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.32, w, 3); }
        if (tur === 1 && (i + j) % 2) {                                                            // balkon korkuluğu
          g.fillStyle = 'rgba(15,15,18,.4)'; g.fillRect(x - 14, y + h + 6, w + 28, 9); g.fillStyle = '#c9c4ba'; g.fillRect(x - 14, y + h - 1, w + 28, 8);
          g.fillStyle = '#2e3237'; g.fillRect(x - 13, y + h - 36, w + 26, 4); for (let k = 0; k <= 12; k++) g.fillRect(x - 13 + k * (w + 23) / 12, y + h - 34, 2.4, 34);
        }
      }
      return this.hazir(c, true);
    }

    // Zemin kat: vitrin, kapı, tente ve yazısız tabela. 4 dükkân yan yana
    dukkan() {
      const c = tuval(1024, 256), g = c.getContext('2d'), renk = ['#7d2f26', '#25483f', '#2c3c58', '#6b5636'];
      for (let i = 0; i < 4; i++) {
        const x = i * 256;
        g.fillStyle = '#4b4742'; g.fillRect(x, 0, 256, 256); g.fillStyle = '#5d5851'; g.fillRect(x, 226, 256, 30);
        g.fillStyle = renk[i]; g.fillRect(x + 8, 8, 240, 42); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 8, 8, 240, 5);
        g.fillStyle = 'rgba(238,226,196,.75)'; g.fillRect(x + 60 + i * 8, 24, 120 - i * 12, 9);
        const cam = (a, w) => { const f = g.createLinearGradient(x + a, 70, x + a + w * 0.6, 226); f.addColorStop(0, '#8ea3b4'); f.addColorStop(0.4, '#52626c'); f.addColorStop(0.75, i % 2 ? '#6b5c42' : '#3c4347'); f.addColorStop(1, '#1f2427'); g.fillStyle = '#25282b'; g.fillRect(x + a - 4, 66, w + 8, 160); g.fillStyle = f; g.fillRect(x + a, 70, w, 152); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(x + a + w * 0.3, 70); g.lineTo(x + a + w * 0.55, 70); g.lineTo(x + a + w * 0.2, 222); g.lineTo(x + a, 222); g.fill(); };
        cam(14, 144); cam(180, 58); g.fillStyle = '#c9c1ae'; g.fillRect(x + 186, 140, 4, 34);
        if (i % 2) for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#e8e2d4' : renk[i]; g.fillRect(x + 8 + k * 26.7, 52, 26.7, 30); }
        else { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 8, 50, 240, 14); }
      }
      return this.hazir(c, true);
    }

    yaprak() {
      const c = tuval(256), g = c.getContext('2d'), r = rastgele(5);
      for (let i = 0; i < 620; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * 112 * (0.82 + 0.18 * Math.sin(a * 5)), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, k = i / 620;
        g.fillStyle = 'hsl(' + (82 + r() * 28) + ',' + (30 + r() * 18) + '%,' + (15 + k * 22 + r() * 9) + '%)';
        g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.beginPath(); g.ellipse(0, 0, 9 + r() * 5, 4 + r() * 2.5, 0, 0, 6.283); g.fill(); g.restore();
      }
      return this.hazir(c);
    }

    // Yumuşak kenarlı temas gölgesi
    golge() {
      const c = tuval(128, 64), g = c.getContext('2d');
      // Gövdenin altı koyu, kenarı yumuşak; dört tekerleğin bastığı yer en koyu
      g.shadowBlur = 12; g.shadowColor = '#000'; g.shadowOffsetX = 200; g.fillRect(-188, 9, 104, 46); g.fillRect(-184, 12, 96, 40);
      g.shadowBlur = 4; for (const x of [32, 87]) for (const y of [9, 44]) g.fillRect(x - 200, y, 11, 11);
      return new T.CanvasTexture(c);
    }

    // Kenarları birleşen dalga dokusu (yüzey eğimi)
    dalga() {
      const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), r = rastgele(23), dal = [];
      for (let i = 0; i < 26; i++) { const k = 1 + r() * 11 | 0, l = (r() * 14 | 0) - 7; dal.push([k, l, r() * 6.283, 1 / Math.hypot(k, l)]); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [k, l, f, a] of dal) s += (1 - Math.abs(Math.sin((k * x + l * y) / N * Math.PI + f))) * a * (k % 2 || l % 2 ? 1 : 1); h[y * N + x] = s; }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 2.4, dy = (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * 2.4, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
        d[i] = 128 - dx / l * 127; d[i + 1] = 128 - dy / l * 127; d[i + 2] = 128 + 127 / l; d[i + 3] = 255;
      }
      const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    }
  };

  // Ağaç tepesi: yaprak dokulu, dışa bakan kartlar. Işık küre gibi vurur
  K.agacTepesi = function () {
    const r = rastgele(17), pos = [], nor = [], uv = [], ix = [];
    for (let i = 0; i < 22; i++) {
      const y = 1 - 2 * (i + 0.5) / 22, a = i * 2.39996, k = Math.sqrt(1 - y * y), m = new T.Vector3(Math.cos(a) * k, y, Math.sin(a) * k), n = m.clone();
      const g = new T.PlaneGeometry(1.15 + r() * 0.3, 1.15 + r() * 0.3).applyMatrix4(new T.Matrix4().lookAt(new T.Vector3(), m.clone().negate().add(new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5)), new T.Vector3(0, 1, 0.01))).translate(m.x * 0.52, m.y * 0.52, m.z * 0.52);
      const o = pos.length / 3, p = g.attributes.position, u = g.attributes.uv;
      for (let q = 0; q < 4; q++) { pos.push(p.getX(q), p.getY(q), p.getZ(q)); const v = new T.Vector3(p.getX(q), p.getY(q) + 0.25, p.getZ(q)).normalize().lerp(n, 0.4).normalize(); nor.push(v.x, v.y, v.z); uv.push(u.getX(q), u.getY(q)); }
      ix.push(o, o + 2, o + 1, o + 2, o + 3, o + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    return g;
  };
})(window.K = window.K || {});
