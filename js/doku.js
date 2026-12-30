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

  // İndirme burada başlar: sahne kurulurken ağ boş beklemesin. Yükleyici aynı resmi yeniden indirmez
  K.onYukle = ['gokyuzu', ...Object.keys(FOTO)].map(ad => Object.assign(new Image(), { crossOrigin: 'anonymous', src: KOK + ad + '.jpg' }));

  const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const rastgele = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

  K.Doku = class {
    constructor(gl, degisti) {
      this.gl = gl;
      this.foto = {};
      this.siren = false; // şehir haritasında açılır
      this.sirenYer = { value: [0, 1, 2].map(() => new T.Vector4()) }; this.sirenRenk = { value: [0, 1, 2].map(() => new T.Color(0, 0, 0)) };
      const isler = [], yukle = (ad, is) => { const s = new Promise(bitti => new T.TextureLoader().load(KOK + ad + '.jpg', t => { is(t); bitti(); }, undefined, bitti)); isler.push(s); return s; };
      for (const ad in FOTO) {
        const c = new T.Color(FOTO[ad][0]), bos = new T.DataTexture(new Uint8Array(c.clone().convertLinearToSRGB().toArray().map(v => Math.round(v * 255)).concat(255)), 1, 1);
        bos.encoding = T.sRGBEncoding; bos.needsUpdate = true;
        this.foto[ad] = { value: bos };
        yukle(ad, t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); this.foto[ad].value = t; });
      }
      this.gok = this.yedekGok(); this.gokU = { value: this.gok };
      yukle('gokyuzu', t => { t.encoding = T.sRGBEncoding; t.wrapS = T.RepeatWrapping; this.gok = this.gokU.value = t; degisti(); }).then(() => { this.gokBitti = true; });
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

    // Yüzeyin dünyadaki yerine göre döşenen malzeme. Rengi parçanın kendi rengi verir, ayrıntıyı fotoğraf. su: bu yüksekliğin hemen üstü ıslak ve yosunlu
    yuzey(ad, opt, sat, su) {
      const siren = !!this.siren, m = new T.MeshLambertMaterial(opt), ort = new T.Color(FOTO[ad][0]), pencere = !!(opt && opt.map), yol = ad === 'asfalt';
      m.onBeforeCompile = s => {
        s.uniforms.uFoto = this.foto[ad]; s.uniforms.uOrt = { value: ort }; s.uniforms.uBoy = { value: 1 / FOTO[ad][1] }; s.uniforms.uSat = { value: sat === undefined ? 0.5 : sat }; if (pencere) s.uniforms.uGok = this.gokU;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer; varying vec3 vYon;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 yer = vec4(transformed, 1.0); vec3 yn = normal;\n#ifdef USE_INSTANCING\nyer = instanceMatrix * yer; yn = mat3(instanceMatrix) * yn;\n#endif\nvYer = (modelMatrix * yer).xyz; vYon = mat3(modelMatrix) * yn;');
        const foto = 'vec3 yn = abs(normalize(vYon)); vec2 yuv = yn.y > 0.6 ? vYer.xz : yn.x > yn.z ? vYer.zy : vYer.xy;\nvec3 ft = texture2D(uFoto, yuv * uBoy).rgb;\n' +
          // Aynı fotoğrafın büyük boyu üst üste binince karo tekrarı belli olmaz
          'float iri = clamp(dot(texture2D(uFoto, yuv * uBoy * 0.13).rgb, vec3(0.333)) / dot(uOrt, vec3(0.333)) * 0.5, 0.0, 1.0); ft *= mix(0.8, 1.2, iri);\n' +
          'float fl = dot(ft, vec3(0.3, 0.6, 0.1)) / dot(uOrt, vec3(0.3, 0.6, 0.1)); ft = clamp(mix(vec3(fl), ft / uOrt, uSat), 0.0, 2.2);\n' +
          // Yolda çatlak yalnız seyrek yamalarda kalır; açık renkli boya asfaltın beneğini almaz
          (yol ? 'float yama = smoothstep(0.47, 0.4, texture2D(uFoto, yuv * uBoy * 0.031 + 0.37).g / uOrt.g * 0.5); ft = mix(ft, vec3(0.92), smoothstep(0.8, 0.5, fl) * (1.0 - 0.75 * yama)); ft = mix(vec3(1.0), ft, 0.72 - 0.42 * smoothstep(0.22, 0.6, dot(diffuseColor.rgb, vec3(0.333))));\n' : '');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vYer; varying vec3 vYon; uniform sampler2D uFoto; uniform vec3 uOrt; uniform float uBoy; uniform float uSat;' + (pencere ? ' uniform sampler2D uGok;' : ''))
          .replace('#include <map_fragment>', pencere ? 'vec4 pen = texture2D(map, vUv);' : '')
          .replace('#include <color_fragment>', '#include <color_fragment>\n' + foto + 'diffuseColor.rgb *= ft;' + (su === undefined ? '' : '\nfloat islak = vYer.y - (' + su.toFixed(1) + ') - 9.0 * iri - 3.0 * fl; diffuseColor.rgb *= mix(vec3(0.17, 0.21, 0.17), vec3(1.0), smoothstep(-7.0, 10.0, islak));') + (pencere ? '\ndiffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.0, 70.0, vYer.y));\ndiffuseColor.rgb = mix(diffuseColor.rgb, pen.rgb, max(pen.a, smoothstep(0.42, 0.58, pen.a)));' : ''));
        // Cam (yarı saydam işaretli) gökyüzünü yansıtır: tek resim okuması, sıyırarak bakınca güçlenir
        if (pencere) s.fragmentShader = s.fragmentShader.replace('#include <output_fragment>',
          'vec3 bk = normalize(vYer - cameraPosition), ns = normalize(vYon), ya = reflect(bk, ns); ya.y = max(ya.y, 0.03);\n' +
          'float camlik = smoothstep(0.42, 0.56, pen.a) * (1.0 - smoothstep(0.72, 0.92, pen.a)), kir = 1.0 - abs(dot(bk, ns));\n' +
          'vec2 gu = vec2(atan(ya.z, ya.x) * RECIPROCAL_PI2 + 0.5, asin(clamp(normalize(ya).y, -1.0, 1.0)) * RECIPROCAL_PI + 0.5);\n' +
          '#if __VERSION__ >= 300\nvec3 gr = textureLod(uGok, gu, 2.0).rgb;\n#else\nvec3 gr = texture2D(uGok, gu).rgb;\n#endif\n' +
          'outgoingLight = mix(outgoingLight, gr * 0.92, camlik * (0.2 + 0.62 * kir * kir));\n#include <output_fragment>');
        // Polis tepe lambası yola ve duvara vurur
        if (siren) {
          s.uniforms.uSirenYer = this.sirenYer; s.uniforms.uSirenRenk = this.sirenRenk;
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSirenYer[3]; uniform vec3 uSirenRenk[3];')
            .replace('#include <output_fragment>', 'for (int i = 0; i < 3; i++) { vec3 sf = uSirenYer[i].xyz - vYer; float sd = dot(sf, sf), sg = max(0.0, 1.0 - sd / 78000.0); outgoingLight += (diffuseColor.rgb + 0.04) * uSirenRenk[i] * (sg * sg * uSirenYer[i].w * (0.3 + 0.7 * max(0.0, dot(normalize(vYon), sf) / sqrt(sd + 1.0)))); }\n#include <output_fragment>');
        }
      };
      m.customProgramCacheKey = () => 'yuzey' + pencere + yol + su + siren;
      return m;
    }

    hazir(c, tekrar) {
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
      if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping;
      return t;
    }

    // Saydam yerlerin rengini de doldurur: uzakta küçülen resimde koyu kenar çizgisi oluşmaz
    doldur(c, renk, tekrar) {
      // Dört renk baytı tek sayı olarak taşınır (telefon işlemcileri küçük uçludur: saydamlık en üst bayt)
      const w = c.width, h = c.height, k = new Uint32Array(c.getContext('2d').getImageData(0, 0, w, h).data.buffer), k2 = new Uint32Array(w * h), d = new Uint8Array(k2.buffer), r = renk[0] | renk[1] << 8 | renk[2] << 16;
      for (let y = 0, i = 0; y < h; y++) for (let j = (h - 1 - y) * w, son = j + w; j < son; j++, i++) { const v = k[i], a = v >>> 24; k2[j] = a < 12 ? r | a << 24 : v; }
      const t = new T.DataTexture(d, w, h); t.encoding = T.sRGBEncoding; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
      if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    }

    // Ufku saran şehir: 360 derecelik tek resim. Uzak sıra puslu ve soluk, yakın sıra koyu ve pencereli
    ufuk() {
      const W = 4096, H = 256, c = tuval(W, H), g = c.getContext('2d'), r = rastgele(77), PUS = [179, 182, 190];
      const renk = (k, u) => 'rgb(' + k.map((v, i) => Math.round(v + (PUS[i] - v) * u)).join(',') + ')';
      const tepe = (u, boy, f) => { g.fillStyle = renk([84, 98, 92], u); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) { const q = x / W * 6.283; g.lineTo(x, H - 8 - boy * (0.5 + 0.27 * Math.sin(q * 3 + f) + 0.16 * Math.sin(q * 7 + f * 2) + 0.07 * Math.sin(q * 17 + f * 5))); } g.lineTo(W, H); g.fill(); };
      tepe(0.86, 74, 1); tepe(0.76, 46, 4);
      for (const [u, say, en, boy] of [[0.62, 420, 17, 0.75], [0.42, 380, 20, 0.95], [0.2, 340, 25, 1.1]]) for (let i = 0; i < say; i++) {
        const x = r() * W, merkez = Math.exp(-(((x / W - 0.5) / 0.13) ** 2)) + 0.45 * Math.exp(-(((x / W - 0.12) / 0.06) ** 2)) + 0.12;
        const w = en * (0.5 + r()), h = Math.min(H - 22, (16 + r() * 34 + r() * r() * 210 * merkez) * boy + 6), kul = r(), y = H - 6 - h, k = [[104, 112, 124], [142, 130, 114], [84, 96, 114], [150, 122, 104], [118, 128, 134], [166, 158, 146]][r() * 6 | 0], cam = r() < 0.4;
        const f = g.createLinearGradient(0, y, 0, H); f.addColorStop(0, renk(k, u)); f.addColorStop(1, renk(k, Math.min(0.9, u + 0.26))); g.fillStyle = f;
        g.fillRect(x, y, w, h + 6); if (kul < 0.3 && h > 60) { g.fillRect(x + w * 0.2, y - 9, w * 0.6, 10); g.fillRect(x + w * 0.47, y - 26, 1.6, 18); }
        if (kul > 0.55 && h > 48) { const b = h * 0.16; g.clearRect(x - 0.5, y - 1, w * 0.26, b); g.clearRect(x + w * 0.74, y - 1, w * 0.27, b); }                    // kademeli tepe
          g.fillStyle = renk([214, 208, 192], u + 0.16); g.fillRect(x, y + (kul > 0.55 && h > 48 ? h * 0.16 : 0), Math.max(1.2, w * 0.16), h);                    // güneş alan yan
        g.fillStyle = renk([58, 68, 82], u + 0.14); for (let b = y + h * 0.18 + 3; b < H - 16; b += 5) if (cam) g.fillRect(x + w * 0.24, b, w * 0.68, 2.4); else for (let e = w * 0.24; e < w * 0.88; e += 3.6) g.fillRect(x + e, b, 1.8, 2.2);
      }
      // Kıyı: puslu ağaç sırtı, sonra dibe doğru koyulaşan deniz pusu. En altta rengi sisle aynı, kıyı çizgisi belli olmaz
      for (let x = 0; x < W; x += 5) { g.fillStyle = renk([74, 88, 70], 0.34 + r() * 0.16); g.beginPath(); g.arc(x, H - 9, 5 + r() * r() * 9, 0, 6.283); g.fill(); }
      const p = g.createLinearGradient(0, H - 78, 0, H); for (const [y, s] of [[0, 0], [0.3, 0.12], [0.6, 0.42], [0.8, 0.76], [0.93, 1], [1, 1]]) p.addColorStop(y, 'rgba(' + PUS + ',' + s + ')'); g.fillStyle = p; g.fillRect(0, H - 78, W, 78);
      const t = this.doldur(c, PUS); t.wrapS = T.RepeatWrapping; return t;
    }

    // 4 x 4 pencere. tur 0: ahşap çerçeveli apartman, 1: balkonlu, 2: cam cepheli ofis
    pencere(tur) {
      const c = tuval(1024), g = c.getContext('2d'), r = rastgele(31 + tur * 7), H = 128; g.scale(2, 2);
      if (tur < 2) for (let j = 0; j < 4; j++) { g.fillStyle = 'rgba(255,250,240,.2)'; g.fillRect(0, j * H + 3, 512, 3); g.fillStyle = 'rgba(20,16,12,.3)'; g.fillRect(0, j * H + 6, 512, 3); }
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
        if (tur < 2 && r() < 0.3) { g.fillStyle = 'rgba(208,200,182,.9)'; g.fillRect(x, y, w, h * (0.2 + r() * 0.35)); }   // yarım stor
        g.fillStyle = 'rgba(8,10,14,.5)'; g.fillRect(x, y, w, 5); g.fillRect(x, y, 3, h);
        g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.36)'; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'source-over'; // cam işareti
        if (tur === 0 && r() < 0.2) { g.fillStyle = 'rgba(15,14,12,.4)'; g.fillRect(x + w * 0.42, y + h + 12, 34, 24); g.fillStyle = '#c3c2bb'; g.fillRect(x + w * 0.38, y + h + 9, 34, 22); g.fillStyle = '#6f716f'; g.beginPath(); g.arc(x + w * 0.38 + 13, y + h + 20, 8, 0, 6.283); g.fill(); }
        g.fillStyle = tur === 2 ? '#4a4f55' : '#ece8de';
        if (tur === 2) { g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.3, w, 3); }
        else { g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.32, w, 3); }
        if (tur === 1 && (i + j) % 2) {                                                            // balkon korkuluğu
          g.fillStyle = 'rgba(15,15,18,.4)'; g.fillRect(x - 14, y + h + 6, w + 28, 9); g.fillStyle = '#c9c4ba'; g.fillRect(x - 14, y + h - 1, w + 28, 8);
          g.fillStyle = '#2e3237'; g.fillRect(x - 13, y + h - 36, w + 26, 4); for (let k = 0; k <= 12; k++) g.fillRect(x - 13 + k * (w + 23) / 12, y + h - 34, 2.4, 34);
        }
      }
      return this.doldur(c, [96, 104, 112], true);
    }

    // Zemin kat: içi aydınlık sekiz dükkân yan yana, biri kapalı. Tabelalarda yalnız mesleğin adı yazar
    dukkan() {
      const c = tuval(2048, 256), g = c.getContext('2d'), r = rastgele(19);
      const D = [['FIRIN', '#a8431f', '#fff1d6', '#f0c98a'], ['ECZANE', '#e9ece9', '#b3202a', '#e4efe9'], ['KAHVE', '#33241b', '#f0d9ae', '#d9a866'], ['MANAV', '#2f6b3a', '#fdf6dc', '#eadfae'], ['BERBER', '#24508a', '#ffffff', '#dfe6ea'], ['KİTAP', '#6d2440', '#f6e3c4', '#e2c08e'], ['TERZİ', '#565b61', '#e6e2d8', ''], ['LOKANTA', '#c98a16', '#2a1a10', '#f2cf94']];
      const MAL = ['#c0392b', '#e0a526', '#3f7f4c', '#2f6da3', '#e8e0cf', '#8a4b2a', '#d9713a', '#7a4d8f'];
      D.forEach(([ad, zemin, yazi, ic], i) => {
        const x = i * 256;
        g.fillStyle = '#5a554d'; g.fillRect(x, 0, 256, 256); g.fillStyle = '#6d675d'; g.fillRect(x, 0, 9, 256); g.fillRect(x + 247, 0, 9, 256); g.fillStyle = '#77716a'; g.fillRect(x, 230, 256, 26);
        g.fillStyle = zemin; g.fillRect(x + 9, 12, 238, 48); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 9, 12, 238, 4); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 9, 60, 238, 7);
        g.save(); g.translate(x + 128, 37); g.scale(1, 1.55); g.fillStyle = yazi; g.font = '800 25px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ad, 0, 1, 200); g.restore();
        if (!ic) { for (let y = 70; y < 230; y += 9) { g.fillStyle = '#8d9296'; g.fillRect(x + 14, y, 228, 9); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + 14, y + 7, 228, 2); } g.fillStyle = '#4e5358'; g.fillRect(x + 112, 218, 32, 6); return; } // kepenk
        const cam = (a, w, kapi) => {
          const X = x + a, f = g.createLinearGradient(0, 72, 0, 226); f.addColorStop(0, ic); f.addColorStop(0.55, ic); f.addColorStop(1, '#6a4a30');
          g.fillStyle = '#25282b'; g.fillRect(X - 5, 67, w + 10, 163); g.fillStyle = f; g.fillRect(X, 72, w, 154);
          g.fillStyle = 'rgba(255,252,235,.95)'; for (let k = 14; k < w - 8; k += 34) g.fillRect(X + k, 78, 16, 5);
          if (kapi) { g.fillStyle = 'rgba(40,34,28,.4)'; g.fillRect(X, 150, w, 76); g.fillStyle = '#e9e4d6'; g.fillRect(X + 6, 142, 5, 36); g.fillStyle = i % 2 ? '#3f9a55' : '#d9d2bf'; g.fillRect(X + w / 2 - 11, 98, 24, 15); return; }
          for (let y = 104; y < 176; y += 26) { g.fillStyle = 'rgba(70,46,28,.75)'; g.fillRect(X, y + 18, w, 4); for (let k = 3; k < w - 8;) { const b = 5 + r() * 9, h = 7 + r() * 10; g.fillStyle = MAL[r() * 8 | 0]; g.globalAlpha = 0.85; g.fillRect(X + k, y + 18 - h, b, h); g.globalAlpha = 1; k += b + 2 + (r() < 0.15 ? 14 : 0); } }
          g.fillStyle = 'rgba(58,38,26,.9)'; g.fillRect(X, 196, w, 30); for (let k = 5; k < w - 10; k += 13) { g.fillStyle = MAL[(k + i * 3) % 8]; g.beginPath(); g.ellipse(X + k + 5, 196, 6, 9, 0, Math.PI, 0); g.fill(); }
          const k = X + w * (0.3 + r() * 0.4); g.fillStyle = 'rgba(36,30,30,.82)'; g.beginPath(); g.ellipse(k, 118, 7, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(k, 170, 14, 42, 0, 0, 7); g.fill(); // tezgâhtaki kişi
          g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(X + w * 0.42, 72); g.lineTo(X + w * 0.66, 72); g.lineTo(X + w * 0.3, 226); g.lineTo(X + w * 0.06, 226); g.fill();
        };
        if (i % 3 === 1) { cam(16, 60, true); cam(92, 148); } else { cam(16, 148); cam(180, 60, true); }
      });
      return this.hazir(c, true);
    }

    // Yaprak kümesi: dallar, altta koyu üstte aydınlık küçük yapraklar, arada boşluk
    yaprak() {
      const N = 512, c = tuval(N), g = c.getContext('2d'), r = rastgele(5), kume = [];
      for (let i = 0; i < 15; i++) { const a = i * 2.39996, d = Math.sqrt((i + 0.4) / 15) * 176; kume.push([N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, 44 + r() * 26]); }
      g.strokeStyle = '#4a3d2e'; g.lineCap = 'round';
      for (const [x, y] of kume) { g.lineWidth = 3.4; g.beginPath(); g.moveTo(N / 2, N * 0.56); g.quadraticCurveTo((x + N / 2) / 2 + (r() - 0.5) * 40, (y + N / 2) / 2 + 14, x, y); g.stroke(); }
      const say = 2300;
      for (let i = 0; i < say; i++) {
        const k = i / say, q = kume[r() * kume.length | 0], a = r() * 6.283, d = Math.sqrt(r()) * q[2], x = q[0] + Math.cos(a) * d, y = q[1] + Math.sin(a) * d * 0.86 - k * 7;
        const ust = K.clamp01(0.5 - (y - q[1]) / q[2] * 0.42), l = 17 + k * 17 + ust * 15 + r() * 8;
        g.fillStyle = 'hsl(' + (72 + r() * 26) + ',' + (34 + r() * 16) + '%,' + l + '%)';
        g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.beginPath(); g.moveTo(-9, 0); g.quadraticCurveTo(0, -5.4 - r() * 1.6, 10, 0); g.quadraticCurveTo(0, 5.4, -9, 0); g.fill(); g.restore();
      }
      return this.doldur(c, [84, 100, 46]);
    }

    // Yumuşak kenarlı temas gölgesi
    golge() {
      const c = tuval(128, 64), g = c.getContext('2d');
      // Gövdenin altı koyu, kenarı yumuşak; dört tekerleğin bastığı yer en koyu
      g.shadowBlur = 9; g.shadowColor = '#000'; g.shadowOffsetX = 200; g.fillRect(-181, 17, 90, 30); g.fillRect(-177, 19, 82, 26);
      g.shadowBlur = 4; for (const x of [32, 87]) for (const y of [14, 41]) g.fillRect(x - 200, y, 11, 9);
      return new T.CanvasTexture(c);
    }

    // Lamba halesi: ortası parlak, kenarı tam karanlık
    hale() {
      const c = tuval(64), g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, '#fff'); f.addColorStop(0.12, '#c8c8c8'); f.addColorStop(0.4, '#3c3c3c'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
      return new T.CanvasTexture(c);
    }

    // Köprü ayağının çevresindeki köpük: ortası boş, kenarı dağınık halka
    kopuk() {
      const N = 128, c = tuval(N), g = c.getContext('2d'), d = g.createImageData(N, N), r = rastgele(41), dal = [];
      for (let i = 0; i < 8; i++) { const a = r() * 6.283, k = 3 + i * 1.3; dal.push([Math.cos(a) * k, Math.sin(a) * k, r() * 6.283]); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = (x + 0.5) / N * 4.4 - 2.2, Y = (y + 0.5) / N * 4.4 - 2.2, u = Math.hypot(X, Y); // u = 1: ayağın yüzü
        let s = 0; for (const [n, k, f] of dal) s += Math.sin(X * n + Y * k + f) / 2;
        const dantel = K.clamp01(1 - Math.abs(s) * 1.1), dip = Math.exp(-((Math.max(0, u - 0.98 - 0.06 * s) / 0.16) ** 2)), yay = K.clamp01((2.1 - u) / 1.1) ** 1.3; // dantel: köpük ağı
        d.data.set([232, 240, 240, 255 * K.clamp01(0.5 * dip + yay * (0.16 + 0.38 * dantel))], (y * N + x) * 4);
      }
      g.putImageData(d, 0, 0); return this.doldur(c, [232, 240, 240]);
    }

    // Kenarları birleşen dalga dokusu (yüzey eğimi)
    dalga() {
      const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), r = rastgele(23), dal = [];
      for (let i = 0; i < 26; i++) { const k = 1 + r() * 11 | 0, l = (r() * 14 | 0) - 7; dal.push([k, l, r() * 6.283, 1 / Math.hypot(k, l)]); }
      // Sinüs yalnız k * x + l * y tam sayısına bağlı: önce çizelgesi çıkarılır, sonra toplanır
      const tab = dal.map(([k, l, f, a]) => { const az = Math.min(0, l * (N - 1)), t = new Float64Array(k * (N - 1) + Math.abs(l) * (N - 1) + 1); for (let i = 0; i < t.length; i++) t[i] = (1 - Math.abs(Math.sin((i + az) / N * Math.PI + f))) * a; return { k, l, az, t }; });
      const top = new Float64Array(N * N); for (const { k, l, az, t } of tab) for (let y = 0; y < N; y++) for (let x = 0, i = l * y - az; x < N; x++, i += k) top[y * N + x] += t[i];
      h.set(top);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 2.4, dy = (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * 2.4, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
        d[i] = 128 - dx / l * 127; d[i + 1] = 128 - dy / l * 127; d[i + 2] = 128 + 127 / l; d[i + 3] = 255;
      }
      const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    }
  };
  // Çizilen resimler her turda aynıdır: bir kez hazırlanır, tur başında takılma olmaz. Ekran kartındaki kopya yine silinir
  for (const ad of ['dalga', 'pencere', 'dukkan', 'yaprak', 'kopuk']) {
    const ciz = K.Doku.prototype[ad];
    K.Doku.prototype[ad] = function (tur) { const l = this.cizilen || (this.cizilen = new Map()), k = ad + (tur || 0); if (!l.has(k)) l.set(k, ciz.call(this, tur)); return l.get(k); };
  }

  // Ağaç tepesi: beş öbek, her biri dışa bakan yaprak kartlarından. Işık yönü kartın değil öbeğin yönüdür; içi ve altı koyu
  K.agacTepesi = function (uzak) {
    const r = rastgele(17), pos = [], nor = [], uv = [], ren = [], ix = [], V = (x, y, z) => new T.Vector3(x, y, z);
    const obek = [[0, 0.3, 0, 0.44, 9], [0.36, 0.02, 0.12, 0.36, 7], [-0.3, 0.05, 0.26, 0.37, 7], [-0.1, -0.02, -0.37, 0.36, 7], [0.18, -0.2, -0.12, 0.34, 5]];
    for (const [ox, oy, oz, or, adet] of obek) for (let i = 0, say = uzak ? Math.ceil(adet * 0.4) : adet; i < say; i++) {
      const y = 1 - 1.7 * (i + 0.5) / say, a = i * 2.39996 + ox * 9, k = Math.sqrt(Math.max(0, 1 - y * y)), m = V(Math.cos(a) * k, y, Math.sin(a) * k), boy = or * (1.75 + r() * 0.4) * (uzak ? 1.18 : 1);
      const g = new T.PlaneGeometry(boy, boy).rotateZ(r() * 6.283).applyMatrix4(new T.Matrix4().lookAt(V(0, 0, 0), m.clone().negate().add(V(r() - 0.5, r() - 0.5, r() - 0.5)), V(0, 1, 0.01))).translate(ox + m.x * or * 0.5, oy + m.y * or * 0.5, oz + m.z * or * 0.5);
      const o = pos.length / 3, p = g.attributes.position, u = g.attributes.uv;
      for (let q = 0; q < 4; q++) {
        const P = V(p.getX(q), p.getY(q), p.getZ(q)), n = P.clone().add(V(0, 0.2, 0)).normalize().lerp(P.clone().sub(V(ox, oy, oz)).normalize(), 0.45).normalize(), t = 0.66 + 0.34 * K.clamp01(P.length() * 0.9 + P.y * 0.7);
        pos.push(P.x, P.y, P.z); nor.push(n.x, n.y, n.z); uv.push(u.getX(q), u.getY(q)); ren.push(t, t, t);
      }
      ix.push(o, o + 2, o + 1, o + 2, o + 3, o + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(ren, 3)); g.setIndex(ix);
    return g;
  };

  // Yaprak malzemesi: iki yüzü aynı ışığı alır, rüzgârda hafifçe sallanır
  K.yaprakMalzeme = function (map, zaman) {
    const m = new T.MeshLambertMaterial({ map, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true });
    m.onBeforeCompile = s => {
      s.uniforms.uZaman = zaman;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uZaman;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat fz = uZaman * 1.3 + instanceMatrix[3].x * 0.013 + instanceMatrix[3].z * 0.017; transformed.xz += vec2(sin(fz + position.y * 3.0), cos(fz * 0.8 + position.x * 4.0)) * 0.018;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 geometryNormal = normal;');
    };
    m.customProgramCacheKey = () => 'yaprak';
    return m;
  };

  // Gövde: yukarı incelir, üstte üç dala ayrılır. Kutu boyu 1, taban yarıçapı 1
  K.agacGovdesi = function () {
    const pos = [], nor = [], ix = [], N = 6;
    const boru = (a, b, ra, rb) => { // a, b: [x, y, z]
      const o = pos.length / 3;
      for (const [p, q] of [[a, ra], [b, rb]]) for (let i = 0; i < N; i++) { const f = i / N * 6.283, c = Math.cos(f), s = Math.sin(f); pos.push(p[0] + c * q, p[1], p[2] + s * q); nor.push(c, 0.1, s); }
      for (let i = 0; i < N; i++) { const j = (i + 1) % N; ix.push(o + i, o + N + i, o + j, o + j, o + N + i, o + N + j); }
    };
    boru([0, -0.5, 0], [0.2, 0.2, 0.1], 1, 0.62);
    for (const [x, y, z] of [[3.6, 0.62, 1.4], [-3.4, 0.66, 1.9], [0.4, 0.72, -3.4]]) boru([0.2, 0.12, 0.1], [x, y, z], 0.55, 0.22);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
    return g;
  };
})(window.K = window.K || {});
