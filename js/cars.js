// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Araba modelleri. Hepsi bu oyun için kodla çizilmiş özgün modellerdir;
// gerçek ya da başka oyundaki bir markanın adı, logosu, dosyası kullanılmaz.
// Araba +x yönüne bakar, merkez (0,0).
(function (K) {
  'use strict';

  const GLASS = '#1b2540';

  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  const box = (g, x, y, w, h, r, color) => { rr(g, x, y, w, h, r); g.fillStyle = color; g.fill(); };
  const poly = (g, pts, color) => {
    g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return 'rgb(' + c(16) + ',' + c(8) + ',' + c(0) + ')';
  }
  K.shade = shade;

  function wheels(g, fx, rx, w) {
    for (const x of [fx, rx]) for (const s of [-1, 1]) box(g, x - 5.5, s * w - 2.5, 11, 5, 2, '#14161d');
  }
  function lights(g, front, rear, w) {
    for (const s of [-1, 1]) {
      box(g, front - 4, s * w - 2.5, 4, 5, 1.5, '#fff3c4');
      box(g, rear, s * w - 3, 3, 6, 1, '#ff2f2f');
    }
  }

  // Her modelin alt gövdesi (body) ve daha yüksekte duran üst kısmı (top) var;
  // üst kısım kameradan uzağa hafif kaydırılarak yükseklik hissi verilir.
  const MODELS = [
    { // Spor: alçak, sivri burun, arkada kanat
      body(g, c) {
        wheels(g, 15, -16, 13);
        poly(g, [[27, -6], [27, 6], [17, 12], [-6, 13], [-24, 12], [-26, 8], [-26, -8], [-24, -12], [-6, -13], [17, -12]], c);
        poly(g, [[25, -4], [25, 4], [9, 8], [9, -8]], shade(c, 1.18));
        box(g, -19, -10, 5, 20, 2, shade(c, 0.62));
        lights(g, 23, -26, 8);
      },
      top(g, c) {
        poly(g, [[8, -7], [8, 7], [-4, 10], [-13, 8], [-13, -8], [-4, -10]], GLASS);
        poly(g, [[1, -7], [1, 7], [-9, 7.5], [-9, -7.5]], shade(c, 1.05));
        box(g, -27, -13, 5, 26, 2, shade(c, 0.5));
      }
    },
    { // Kas: uzun kaput, çift şerit
      body(g, c) {
        wheels(g, 16, -16, 13.5);
        box(g, -27, -13, 54, 26, 5, c);
        box(g, -27, -7, 54, 4, 0, '#15171f');
        box(g, -27, 3, 54, 4, 0, '#15171f');
        box(g, 8, -4, 11, 8, 2, shade(c, 0.55));
        lights(g, 27, -27, 9.5);
      },
      top(g, c) {
        poly(g, [[4, -10], [4, 10], [-18, 9], [-18, -9]], GLASS);
        box(g, -13, -9, 11, 18, 2, shade(c, 1.08));
        box(g, -13, -6.5, 11, 3.5, 0, '#15171f');
        box(g, -13, 3, 11, 3.5, 0, '#15171f');
      }
    },
    { // Sedan
      body(g, c) {
        wheels(g, 15, -15, 12.5);
        box(g, -25, -12.5, 50, 25, 7, c);
        box(g, 11, -10, 12, 20, 4, shade(c, 1.12));
        lights(g, 25, -25, 8.5);
      },
      top(g, c) {
        poly(g, [[10, -9], [10, 9], [5, 10.5], [-13, 10.5], [-17, 9], [-17, -9], [-13, -10.5], [5, -10.5]], GLASS);
        box(g, -11, -9, 15, 18, 3, shade(c, 1.08));
      }
    },
    { // SUV: uzun yüksek tavan, bagaj rayları, arkada stepne
      body(g, c) {
        wheels(g, 15, -15, 14);
        box(g, -25, -14, 50, 28, 4, c);
        box(g, -29, -5, 5, 10, 2, '#14161d');
        lights(g, 25, -25, 10);
      },
      top(g, c) {
        box(g, -22, -12, 34, 24, 3, GLASS);
        box(g, -20, -10.5, 27, 21, 2, shade(c, 1.1));
        box(g, -18, -9, 23, 2, 1, '#2b3040');
        box(g, -18, 7, 23, 2, 1, '#2b3040');
      }
    },
    { // Pikap: önde kabin, arkada açık kasa
      body(g, c) {
        wheels(g, 17, -18, 14);
        box(g, -29, -14, 58, 28, 4, c);
        box(g, -26, -11, 27, 22, 1, '#2a2e3a');
        for (let i = -22; i < 0; i += 5) box(g, i, -10, 1.4, 20, 0, '#3c4252');
        lights(g, 29, -29, 10);
      },
      top(g, c) {
        box(g, 1, -12, 17, 24, 3, GLASS);
        box(g, 2, -10.5, 11, 21, 2, shade(c, 1.1));
      }
    }
  ];

  // Polis kaplaması her modelin üstüne uygulanır
  function policeBody(g) {
    box(g, -10, -14, 17, 5, 0, '#1f4fd8');
    box(g, -10, 9, 17, 5, 0, '#1f4fd8');
  }
  function policeTop(g, time) {
    const on = Math.floor(time * 7) % 2 === 0;
    box(g, -7, -9, 6, 18, 2, '#10131c');
    box(g, -6.5, -8.5, 5, 8, 1.5, on ? '#ff3b3b' : '#6b1a1a');
    box(g, -6.5, 0.5, 5, 8, 1.5, on ? '#17316e' : '#4d8dff');
  }

  // lift: üst kısmın dünya koordinatında kayması {x, y}
  K.drawCar = function (g, o) {
    const m = MODELS[K.cleanVeh(o.veh)];
    const color = o.police ? '#f2f4f8' : o.color;
    g.save();
    g.rotate(o.a);
    m.body(g, color);
    if (o.police) policeBody(g);
    g.restore();
    g.save();
    g.translate(o.lift ? o.lift.x : 0, o.lift ? o.lift.y : 0);
    g.rotate(o.a);
    m.top(g, color);
    if (o.police) policeTop(g, o.time || 0);
    g.restore();
  };

  // Lobi ve giriş ekranındaki küçük önizleme
  K.drawCarPreview = function (canvas, veh, color) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3), w = 76, h = 44;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(w / 2, h / 2);
    g.fillStyle = 'rgba(0,0,0,.35)';
    rr(g, -26, -10, 56, 26, 8);
    g.fill();
    K.drawCar(g, { veh, color, a: 0, lift: { x: 0, y: -2 } });
  };

  K.roundRect = rr;
})(window.K = window.K || {});
