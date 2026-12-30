// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Telefonda tam ekran, yatay kilit ve gerçekten görünen alan. Bilgisayarda hiçbir şey yapmaz.
(function (K) {
  'use strict';
  let hak = false; // oyun başına bir kez, ilk dokunuşta tam ekran istenir
  const uyar = q => matchMedia(q).matches;
  const dokun = () => uyar('(pointer: coarse)');
  const uygulama = () => navigator.standalone === true || uyar('(display-mode: standalone), (display-mode: fullscreen)');
  const tam = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || uygulama();
  const istek = () => document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
  const yaziyor = () => /^(INPUT|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
  function kilit() { try { const s = screen.orientation.lock('landscape'); if (s && s.catch) s.catch(() => {}); } catch (e) { /* iPhone'da yok */ } }

  const T = K.Telefon = {
    // Saf kurallar, testler bunları sınar. kisa: cihaz ekranının kısa kenarı, tablet elenir
    dikMi: (dokunmatik, w, h, kisa) => !!dokunmatik && h > w && kisa < 600,
    // Klavye açıkken ya da sayfa büyütülmüşken görünen alan ölçü sayılmaz
    boy: (ic, vv, yazi) => !vv || yazi || Math.abs(vv.scale - 1) > 0.01 ? ic : Math.min(ic, Math.round(vv.height)),
    ipucuMu: (ua, app, tamVar, kapali) => /iPhone|iPod/.test(ua) && /Safari\//.test(ua) && !app && !tamVar && !kapali,

    dik: () => T.dikMi(dokun(), innerWidth, innerHeight, Math.min(screen.width, screen.height)),
    ipucu: store => T.ipucuMu(navigator.userAgent, uygulama(), !!istek(), store.get('anaekran')),
    // Görünen yüksekliği CSS'e yazar ve döndürür
    yerles() {
      const kok = document.documentElement, yazi = yaziyor(), h = dokun() ? T.boy(innerHeight, window.visualViewport, yazi) : innerHeight;
      if (dokun() && !yazi) { kok.style.setProperty('--yuk', h + 'px'); if (scrollY) scrollTo(0, 0); } else kok.style.removeProperty('--yuk');
      T.w = innerWidth; T.h = h;
      return h;
    },
    // Yalnız dokunuş sırasında çağrılınca işe yarar, olmazsa oyun yine sürer
    iste() {
      hak = false;
      if (!dokun() || navigator.userActivation && !navigator.userActivation.isActive) return;
      if (tam()) { kilit(); return; }
      const f = istek(); if (!f) return;
      try { const s = f.call(document.documentElement, { navigationUI: 'hide' }); if (s && s.then) s.then(kilit, () => {}); } catch (e) { /* desteklenmiyor */ }
    },
    basladi() { hak = dokun() && !tam(); },
    birak() { hak = false; try { screen.orientation.unlock(); } catch (e) { /* desteklenmiyor */ } },
    kur(yenile) {
      let z = 0;
      const olc = () => { if (dokun() && (innerWidth !== T.w || T.boy(innerHeight, window.visualViewport, yaziyor()) !== T.h)) yenile(); };
      // Tarayıcı çubuğu kayarken ölçü geç oturur, bir kez daha bakılır
      const bak = () => { olc(); clearTimeout(z); z = setTimeout(olc, 350); };
      if (window.visualViewport) visualViewport.addEventListener('resize', bak);
      addEventListener('focusout', bak);
      for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { if (tam()) hak = false; bak(); });
      addEventListener('pointerup', e => { if (hak && e.target.closest && e.target.closest('#hud, #cevir')) T.iste(); }, true);
      for (const id of ['hud', 'cevir']) document.getElementById(id).addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    }
  };
})(window.K = window.K || {});
