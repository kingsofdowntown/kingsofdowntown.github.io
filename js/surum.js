// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Tarayıcı eski sayfayı saklar. Yayındaki sürüm değiştiyse sayfa kendini bir kez yeniler.
// Sürüm numarasını paketleyici yazar; bilgisayarda denerken numara yoktur, bu dosya bir şey yapmaz.
(function (K) {
  'use strict';
  const m = document.querySelector('meta[name="surum"]'), benim = m ? m.content : '', AD = 'nab.surum', IS = 'nab.is';
  const depo = (ad, v) => { try { if (v === undefined) return sessionStorage.getItem(ad); if (v === null) sessionStorage.removeItem(ad); else sessionStorage.setItem(ad, v); } catch (e) { /* depolama kapalı */ } return null; };
  let yeni = '';
  K.surum = {
    benim,
    ad: m ? m.dataset.ad : '',
    // Yayında başka sürüm varsa numarası, yoksa boş metin, ulaşılamazsa null
    async bak() {
      if (!benim) return '';
      try {
        const r = await fetch('surum.txt?' + Date.now(), { cache: 'no-store' }), t = r.ok ? (await r.text()).trim() : '';
        yeni = /^[0-9a-f]{10}$/.test(t) && t !== benim ? t : '';
      } catch (e) { yeni = ''; return null; }
      return yeni;
    },
    // is: yenilenen sayfanın yapacağı iş ('gir:KOD' ya da 'kur:KOD'). Aynı sürüm için bir kez dener
    yenile(is, zorla) {
      if (!yeni || !zorla && depo(AD) === yeni) return false;
      depo(AD, yeni); if (!zorla && depo(AD) !== yeni) return false; // depolama kapalıysa sonsuz yenilemeye girmesin
      if (is) depo(IS, is);
      const u = new URL(location.href); u.searchParams.set('s', yeni); location.replace(u); return true;
    },
    // Yenilemeden önce bırakılan iş, bir kez okunur
    kalanIs() {
      const q = /^(gir|kur):([A-Z0-9]{3,8})$/.exec(depo(IS) || ''); depo(IS, null);
      return q ? { is: q[1], kod: K.cleanCode(q[2]) } : null;
    }
  };
})(window.K = window.K || {});
