// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Ekranlar ve oyun döngüsü. Oyunculardan gelen metinler her zaman textContent ile yazılır.
(function (K) {
  'use strict';
  const C = K.CFG;
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

  const store = K.store;

  const canvas = $('saha');
  let renderer;
  try { renderer = new K.Renderer(canvas); } catch (e) {
    $('hataYazi').textContent = window.THREE ? 'Bu telefon ya da tarayıcı 3D grafik açamıyor. Linki Chrome veya Safari ile dene.' : 'Oyun dosyaları yüklenemedi. İnterneti kontrol edip tekrar dene.';
    $('tekrar').onclick = () => location.reload();
    $('basaDon').hidden = true;
    K.devral(); $('giris').hidden = $('bekle').hidden = true; $('hata').hidden = false;
    return;
  }
  const input = new K.Input($('yon'), $('fren'), $('gaz'), $('el'));
  const bakis = new K.Bakis($('hud'), () => setMenu(true));
  const ses = new K.Ses(store);
  const sohbet = new K.Sohbet(store, { degisti: () => paintSohbet(), hata: m => toast(m) });
  let settings = K.Ayarlar.read(store), settingsOpen = false, settingsFromMenu = false;
  input.configure(settings);
  const idleMap = K.makeMap('kovalama', 20261);

  let session = null;
  let screen = '';
  let menuOpen = false;
  let veh = K.cleanVeh(parseInt(store.get('araba'), 10));
  let lastTry = null;       // hata ekranındaki "Tekrar dene"
  let signalOk = true;
  let token = '';           // depolama kapalıysa bile aynı oyuncu olarak dönebilmek için
  let cihaz = '';           // odadan atılan, yeni sekmeyle geri dönemesin diye
  let who = new Map();      // oyuncu no -> { name, veh, score, online }
  let shownKey = '';

  let invite = K.davetKodu();

  // ---------- Genel ----------
  function show(id) {
    if (screen === id) return;
    if (id === 'giris') K.Telefon.birak(); else if (id === 'oyun' && screen === 'lobi') K.Telefon.basladi();
    // Lobide açık kalan liste oyunu örtmesin, oyunda açık kalan pencere lobide durmasın
    if (id !== 'sonuc' && !(id === 'oyun' && screen === 'sonuc')) { listeGoster(''); closeSettings(false); }
    screen = id;
    if (id === 'giris' || id === 'lobi') {
      $(id === 'giris' ? 'girisAraba' : 'lobiAraba').insertAdjacentElement('afterend', $('arabaOzellikleri'));
    }
    for (const s of ['giris', 'bekle', 'hata', 'lobi', 'sonuc']) $(s).hidden = s !== id;
    $('hud').hidden = id !== 'oyun' && id !== 'sonuc';
    $('hud').classList.toggle('bitti', id === 'sonuc');
    paintSohbet();
    if (id !== 'oyun' && id !== 'sonuc') setMenu(false);
  }

  // Sağ üstteki hoparlör ve mikrofon; altında o an konuşanlar
  function paintSohbet() {
    const odada = !!session && (screen === 'lobi' || screen === 'oyun' || screen === 'sonuc');
    $('sohbet').hidden = !odada;
    $('sohbet').classList.toggle('oyunda', screen === 'oyun');
    $('hoparlor').setAttribute('aria-pressed', String(sohbet.hoparlor));
    $('mikrofon').setAttribute('aria-pressed', String(sohbet.mik));
    $('mikrofon').classList.toggle('bekle', sohbet.bekliyor);
    ses.kis(odada && sohbet.hoparlor && sohbet.konusan.size > 0);
    const adlar = [...sohbet.konusan].map(id => (who.get(id) || {}).name).filter(Boolean);
    $('konusan').replaceChildren(...(sohbet.hoparlor && screen !== 'lobi' ? adlar.slice(0, 3) : []).map(a => el('div', a)));
    const acik = new Set(sohbet.liste().filter(q => q.mik).map(q => q.id));
    for (const li of $('oyuncular').children) { const id = +li.dataset.id; li.classList.toggle('mik', acik.has(id)); li.classList.toggle('konusuyor', sohbet.konusan.has(id)); }
  }

  function setMenu(v) {
    menuOpen = v;
    $('menu').hidden = !v;
    paintSoundButtons();
    ask(false);
    if (!v && document.activeElement && !(screen === 'giris' && document.activeElement.closest('#girisForm'))) document.activeElement.blur(); // yüklenirken yazan oyuncunun klavyesi kapanmasın
    if (v) $('yolaDon').hidden = !(screen === 'oyun' && renderer.map && renderer.map.kind === 'pist' && renderer.kontrol && !renderer.izle);
    if (v) $('lobiyeDon').hidden = !(session && session.isHost);
  }

  function paintSoundButtons() {
    const label = 'Ses: ' + (ses.on ? 'açık' : 'kapalı');
    for (const id of ['sesDugme', 'sesGiris']) {
      $(id).textContent = label;
      $(id).setAttribute('aria-pressed', String(ses.on));
    }
  }

  const SESLER = [['off', 'Kapalı'], ['low', 'Kısık'], ['mid', 'Orta'], ['high', 'Yüksek']];
  const UC = [['soft', 'Yavaş'], ['normal', 'Normal'], ['fast', 'Hızlı']], ACIK = [['off', 'Kapalı'], ['on', 'Açık']];
  const settingGroups = {
    Kontrol: [
      ['steer', 'Direksiyon', [['soft', 'Yumuşak'], ['normal', 'Normal'], ['fast', 'Hızlı']]],
      ['bakis', 'Kamera çevirme', UC],
      ['side', 'Düğme yeri', [['left', 'Yön solda'], ['right', 'Yön sağda']]],
      ['size', 'Düğme boyu', [['small', 'Küçük'], ['normal', 'Normal'], ['large', 'Büyük']]],
      ['titre', 'Titreşim', ACIK]
    ],
    'Görüntü': [
      ['view', 'Kalite', [['smooth', 'Akıcı'], ['balanced', 'Dengeli'], ['sharp', 'Keskin']]],
      ['hz', 'Ekran hızı', [['60', '60 Hz'], ['90', '90 Hz'], ['120', '120 Hz']]],
      ['kam', 'Kamera uzaklığı', [['near', 'Yakın'], ['normal', 'Normal'], ['far', 'Uzak']]],
      ['fps', 'Kare sayacı', ACIK]
    ],
    Ses: [['genel', 'Genel ses', SESLER], ['motor', 'Motor', SESLER], ['efekt', 'Lastik, siren, çarpma', SESLER]]
  };
  let ayarSekme = 'Kontrol';
  // Telefon ya da oyun kolu titrer
  function titret(sure) {
    if (settings.titre === 'off') return;
    try {
      const g = input.kol && input.kol.g.vibrationActuator, ms = [].concat(sure).reduce((a, b) => a + b, 0);
      if (g && g.playEffect) g.playEffect('dual-rumble', { duration: ms, strongMagnitude: 0.7, weakMagnitude: 0.4 }).catch(() => {});
      else if (navigator.vibrate) navigator.vibrate(sure);
    } catch (e) { /* önemsiz */ }
  }
  function applySettings() {
    input.configure(settings);
    ses.setDuzey(K.Ayarlar.duzey(settings));
    bakis.hiz = K.Ayarlar.bakisHizi(settings); renderer.kamUzak = K.Ayarlar.kamera(settings);
    $('fps').hidden = settings.fps !== 'on';
    $('hud').classList.toggle('yon-sag', settings.side === 'right');
    $('hud').dataset.size = settings.size;
    layout();
  }
  let ekranHz = 0;
  // Düğmeler yeniden çizilince klavye odağı aynı düğmede kalır; o düğme gittiyse başkasına geçmez
  function odakla(kutu, ciz) {
    const l = () => [...kutu.querySelectorAll('button')], ad = (b, i) => b.dataset.odak || i, e = l(), i = e.indexOf(document.activeElement), k = i < 0 ? '' : ad(e[i], i);
    ciz();
    const b = i < 0 ? null : l().find((q, j) => ad(q, j) === k); if (b) b.focus({ preventScroll: true });
  }
  const paintSettings = () => odakla($('ayarEkrani'), cizSettings);
  function cizSettings() {
    const box = $('ayarListesi');
    $('ayarSekme').replaceChildren(...Object.keys(settingGroups).map(ad => {
      const b = el('button', ad); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(ad === ayarSekme));
      b.onclick = () => { ayarSekme = ad; box.scrollTop = 0; paintSettings(); };
      return b;
    }));
    box.replaceChildren(...settingGroups[ayarSekme].map(([key, title, options]) => {
      const group = el('div', null, 'ayarSatir'), label = el('span', key === 'hz' && ekranHz ? title + ' · ekranın ' + ekranHz + ' Hz' : title, 'etiket');
      const choices = el('div', null, 'ayarSecenek');
      choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', title);
      for (const [value, name] of options) {
        const b = el('button', name); b.type = 'button'; b.dataset.value = value;
        b.setAttribute('aria-pressed', String(settings[key] === value));
        b.onclick = () => { settings = K.Ayarlar.write(store, K.Ayarlar.select(settings, key, value)); applySettings(); paintSettings(); };
        choices.append(b);
      }
      group.append(label, choices); return group;
    }));
  }
  function openSettings(fromMenu) {
    settingsFromMenu = !!fromMenu; settingsOpen = true;
    if (fromMenu) $('menu').hidden = true;
    $('ayarEkrani').hidden = false;
    history.pushState({ ayarlar: true }, '');
    paintSettings();
  }
  function closeSettings(fromPop) {
    if (!settingsOpen) return;
    settingsOpen = false; $('ayarEkrani').hidden = true;
    if (settingsFromMenu) $('menu').hidden = !menuOpen;
    settingsFromMenu = false;
    if (fromPop) history.pushState(null, '');
  }

  // ---------- Oyuncu listesi ----------
  // 'bak': Tab basılıyken yalnız görünür. 'ac': menüden ya da lobiden açılır, düğmeleri çalışır
  let listeHal = '', listeKey = '', emin = 0, eminAn = 0;
  function listeGoster(hal) {
    if (hal === listeHal) return;
    const menuden = listeHal === 'ac' && menuOpen;
    listeHal = hal; listeKey = ''; emin = 0;
    $('oyuncuListe').hidden = !hal; $('oyuncuListe').classList.toggle('bak', hal === 'bak');
    if (menuden) $('menu').hidden = false;
    if (hal === 'ac') $('menu').hidden = true;
    paintListePanel();
  }
  function paintListePanel() {
    if (!listeHal) return;
    if (!session) { listeGoster(''); return; }
    if (emin && performance.now() - eminAn > 3000) emin = 0;
    const ses2 = new Map(sohbet.liste().map(q => [q.id, q])), kurucu = session.isHost, n = [...who.values()].filter(p => p.online).length;
    const sirali = [...who].sort((a, b) => b[1].score - a[1].score || a[0] - b[0]);
    const durum = q => !q ? '' : q.sus ? 'susturuldu' : sohbet.kisik.has(q.id) ? 'sesi kapalı' : q.mik ? 'mikrofon açık' : '';
    $('listeOda').textContent = session.code + ' · ' + n + '/' + (session.roster.sinir || C.MAX_PLAYERS);
    const key = JSON.stringify([listeHal, emin, kurucu && [session.kilit, session.yasak.size], sirali.map(([id, p]) => [id, p.name, p.online, p.bot, durum(ses2.get(id))])]);
    if (key !== listeKey) {
      listeKey = key;
      $('kilit').hidden = !kurucu; $('affet').hidden = !(kurucu && session.yasak.size);
      if (kurucu) { $('kilit').setAttribute('aria-pressed', String(session.kilit)); $('kilit').textContent = session.kilit ? 'Kilidi aç' : 'Odayı kilitle'; }
      odakla($('listeSatirlar'), () => $('listeSatirlar').replaceChildren(...sirali.map(([id, p]) => {
        const q = ses2.get(id), ben = id === session.meId, li = el('li', null, (ben ? 'ben ' : '') + (p.online ? '' : 'yok')), ad = el('span', p.name, 'ad'), d = durum(q);
        li.dataset.id = id; li.style.setProperty('--renk', K.colorOf(id));
        const not = !p.online ? 'koptu' : p.bot ? 'bot' : [ben ? 'sen' : '', id === 1 ? 'oda sahibi' : ''].filter(Boolean).join(', ');
        if (not) ad.append(el('small', not));
        if (d) ad.append(el('small', d, d === 'mikrofon açık' ? 'mik' : 'sus'));
        li.append(ad);
        if (!ben && listeHal === 'ac') {
          const is = el('div', null, 'isler'), dugme = (yazi, cls, fn) => { const b = el('button', yazi, cls); b.type = 'button'; b.dataset.odak = id + (/^at/.test(cls) ? 'at' : 'ses'); b.onclick = () => { fn(); paintListePanel(); }; is.append(b); };
          if (!p.bot && p.online) {
            if (kurucu) dugme(q && q.sus ? 'Sesini aç' : 'Sustur', '', () => session.sustur(id, !(q && q.sus)));
            else if (!(q && q.sus)) dugme(sohbet.kisik.has(id) ? 'Sesini aç' : 'Sesini kapat', '', () => sohbet.kisayim(id, !sohbet.kisik.has(id)));
          }
          if (kurucu) dugme(emin === id ? 'Emin misin?' : 'At', emin === id ? 'at emin' : 'at', () => { if (emin === id || p.bot) { emin = 0; if (session.at(id)) toast(p.name + ' odadan çıkarıldı'); } else { emin = id; eminAn = performance.now(); } });
          if (is.children.length) { li.classList.add('isli'); li.append(is); }
        }
        li.append(el('b'), el('em'));
        return li;
      })));
    }
    for (const li of $('listeSatirlar').children) {
      const id = +li.dataset.id, p = who.get(id), q = ses2.get(id), ping = q && p && p.online && !p.bot && id !== 1 ? id === session.meId ? Math.round(session.ping || q.ping) : q.ping : 0;
      if (p) text2(li.querySelector('b'), String(p.score));
      const e = li.querySelector('em'); text2(e, ping ? ping + ' ms' : '–');
      e.className = !ping ? '' : ping < 90 ? 'iyi' : ping < 180 ? 'orta' : 'kotu';
      li.classList.toggle('konusuyor', sohbet.konusan.has(id));
    }
  }
  const text2 = (e, v) => { if (e.textContent !== v) e.textContent = v; };
  setInterval(paintListePanel, 500);

  // Odayı kapatma onayı. confirm() kullanılmaz: hostun oyununu herkes için dondurur
  function ask(v) { $('onay').hidden = !v; $('menuKart').hidden = v; }

  let toastTimer = 0;
  function toast(text) {
    const b = $('bildirim');
    b.textContent = text;
    b.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => b.classList.remove('on'), 2600);
  }

  // Oyun sırasında ekran kararmasın
  let lock = null;
  async function keepAwake(on) {
    try {
      if (on && !lock && navigator.wakeLock && !document.hidden) {
        lock = await navigator.wakeLock.request('screen');
        lock.addEventListener('release', () => { lock = null; });
        if (!session && lock) lock.release();
      } else if (!on && lock) lock.release();
    } catch (e) { /* desteklenmiyorsa oyun yine çalışır */ }
  }

  function pressed(box, value) {
    for (const b of box.querySelectorAll(':scope > button')) b.setAttribute('aria-pressed', String(b.dataset.v === String(value)));
  }

  function buildCars(box) {
    K.arabaKartlari(box).forEach((b, i) => {
      b.onclick = () => {
        veh = i;
        store.set('araba', i);
        if (session) session.setVeh(i);
        paintCars();
      };
    });
  }
  const carStats = K.OZELLIKLER;
  // Odada herkesin rengi bellidir; girişte her model başka renkte durur
  const kartRengi = i => session && session.meId ? K.colorOf(session.meId) : K.COLORS[[0, 1, 6, 7, 9, 3, 5, 4][i] || 0];
  const fotolar = new Map(), cizilecek = new Map(); // cizilecek: tuval -> araba
  let yeniFoto = false, peerIstendi = false;
  function foto(v, renk, w, h) {
    const k = [v, renk, w, h, renderer.gokNo || 0].join('|');
    if (!fotolar.has(k)) { yeniFoto = true; if (fotolar.size > 40) fotolar.clear(); let f = null; try { f = renderer.foto(v, renk, w, h); } catch (e) { console.warn(e); } fotolar.set(k, f); }
    return fotolar.get(k);
  }
  // Yeni araba resmi kare başına bir tane çizilir, menü takılmaz. Gelene kadar eskisi durur
  function kartCiz() {
    if (!renderer.hazir || !renderer.doku.gokBitti) return; // yansımalar gökyüzünden gelir
    yeniFoto = false;
    for (const [c, i] of cizilecek) { cizilecek.delete(c); K.drawCarPreview(c, i, kartRengi(i), foto); if (yeniFoto) return; }
  }
  // Sonuç ekranında sonraki yarışın arabası seçilir. Sıra kartlardakiyle aynıdır
  const SIRA = [7, 5, 6, 0, 1, 2, 3, 4], sonraki = $('sonrakiAraba');
  let sonrakiKey = '';
  const arabaKaydir = yon => { veh = SIRA[(SIRA.indexOf(veh) + yon + SIRA.length) % SIRA.length]; store.set('araba', veh); if (session) session.setVeh(veh); sonrakiCiz(); };
  $('arabaGeri').onclick = () => arabaKaydir(-1); $('arabaIleri').onclick = () => arabaKaydir(1);
  function sonrakiCiz() {
    const k = veh + '|' + kartRengi(veh); if (k === sonrakiKey) return; sonrakiKey = k;
    $('sonrakiAd').textContent = K.VEHICLES[veh]; K.drawCarPreview($('sonrakiResim'), veh, kartRengi(veh), foto); paintCars();
  }
  function paintCars() {
    const stats = $('arabaOzellikleri');
    for (const box of [$('girisAraba'), $('lobiAraba')]) {
      pressed(box, veh);
      [...box.querySelectorAll(':scope > button')].forEach((b, i) => cizilecek.set(b.firstChild, i));
    }
    const spec = K.SPECS[veh];
    stats.lastChild.textContent = K.CEKIS[veh];
    carStats.forEach(([key, label], i) => {
      const deger = item => key === 'guc' ? item.guc + item.accel : item[key], values = K.SPECS.map(deger), lo = Math.min(...values), hi = Math.max(...values);
      const percent = 45 + Math.round(55 * (deger(spec) - lo) / (hi - lo || 1));
      stats.children[i].lastChild.firstChild.style.width = String(percent) + '%';
      stats.children[i].lastChild.setAttribute('aria-label', label + ': ' + percent + '%');
    });
  }

  // ---------- Giriş ----------
  function home() {
    K.ozellikSatirlari($('arabaOzellikleri'), carStats);
    renderer.onGok = paintCars;
    K.girisYaz(invite);
    paintCars();
    show('giris');
  }

  function readName() {
    const name = K.cleanName($('ad').value);
    store.set('ad', $('ad').value.trim() ? name : '');
    return name;
  }

  let baglanNo = 0;
  // Yüklenemezse oturum yine kurulur ve bağlantı hatasını kendisi söyler
  function baglan(is) { if (window.Peer) { is(); return; } const no = baglanNo; K.peerYukle().then(() => { if (no === baglanNo) is(); }); }

  function end(cikti) {
    baglanNo++;
    listeGoster('');
    if (session) session.close(cikti === true);
    session = null;
    who = new Map();
    sohbet.kapat();
    shownKey = '';
    gecis.round = akis.round = gecisHal.round = elen.round = izleyici.round = -1; // yeni odada turlar yine 1'den başlar
    signalOk = true;
    input.enable(false);
    keepAwake(false);
  }

  function failed(msg) {
    end();
    $('hataYazi').textContent = msg;
    show('hata');
  }

  function wait(text) { $('bekleYazi').textContent = text; show('bekle'); }

  // Geri tuşunu yakalamak için geçmişe bir kez ek kayıt koy
  let guarded = false;
  function guardBack() { if (!guarded) { guarded = true; history.pushState(null, ''); } }

  function createRoom(kod) {
    K.Telefon.iste();
    end();
    guardBack();
    lastTry = () => createRoom();
    wait('Oda kuruluyor…');
    signalOk = true;
    baglan(() => { session = new K.Host(readName(), veh, {
      onOpen: () => { try { session.game.setListe(JSON.parse(store.get('liste'))); } catch (e) { /* kayıt bozuksa hazır liste kalır */ } drawInvite(); onRoster(); show('lobi'); keepAwake(true); },
      onFail: failed,
      onRoster,
      onSignal: ok => { signalOk = ok; $('sinyal').hidden = ok; },
      onEski: eskiKaldik
    }, kod);
    sohbet.baslat(session); });
  }

  // Yeni sürümle gelen giremedi: odada başkası yoksa sayfa yenilenir ve aynı kodla oda yeniden açılır
  async function eskiKaldik() {
    const s = session, kod = s.code;
    if (s.game.phase === 'lobi' && ![...s.game.players.values()].some(p => p.online && !p.bot && p.id !== s.meId) && await K.surum.bak() && session === s) {
      end(); wait('Yeni sürüm alınıyor…');
      setTimeout(() => { if (!K.surum.yenile('kur:' + kod)) createRoom(kod); }, 700);
    } else toast('Yeni sürüm çıktı. Sayfayı yenileyip odayı yeniden kur');
  }

  function joinRoom(code) {
    K.Telefon.iste();
    end();
    guardBack();
    lastTry = () => joinRoom(code);
    wait('Odaya bağlanılıyor…');
    // Sekme başına ayrı anahtar: aynı telefonda iki sekme iki oyuncu sayılır,
    // sayfa yenilenince ise aynı oyuncu puanıyla geri döner.
    token = store.get('anahtar', 'sessionStorage') || token;
    if (!token) {
      token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    store.set('anahtar', token, 'sessionStorage');
    if (!cihaz) { cihaz = store.get('cihaz') || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('cihaz', cihaz); }
    baglan(() => { session = new K.Client(code, readName(), veh, token, {
      cihaz,
      onWait: wait,
      onJoin: () => { drawInvite(); show('lobi'); keepAwake(true); },
      onFail: async (msg, why) => {
        failed(msg);
        if (why === 'surum' && await K.surum.bak() && !session) K.surum.yenile('gir:' + code);
      },
      onRoster,
      onLost: v => { if (v) toast('Bağlantı koptu, yeniden bağlanılıyor…'); else toast('Yeniden bağlandı'); }
    });
    sohbet.baslat(session); });
  }

  function leave() {
    end(true);
    if (invite) { invite = ''; history.replaceState(null, '', location.pathname); }
    home();
  }

  // ---------- Davet ----------
  const link = () => location.origin + location.pathname + '?oda=' + session.code;
  const shareable = () => location.protocol === 'https:' || /^192\.168\.|^10\.|^172\./.test(location.hostname);

  function drawInvite() {
    $('kodGoster').textContent = session.code;
    $('sinyal').hidden = signalOk;
    const url = link(), box = $('qr');
    $('linkNot').textContent = shareable() ? url : 'Oyun henüz bu bilgisayarda çalışıyor. Link, oyun yayınlanınca arkadaşlarında da açılır.';
    box.hidden = !window.qrcode;
    if (!window.qrcode) return;
    const q = window.qrcode(0, 'M');
    q.addData(url);
    q.make();
    const n = q.getModuleCount(), s = 6, m = 3;
    box.width = box.height = (n + m * 2) * s;
    const g = box.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, box.width, box.height);
    g.fillStyle = '#12141f';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * s, (y + m) * s, s, s);
  }

  async function share() {
    const url = link();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: C.TAGLINE, text: C.TAGLINE + ' oynuyoruz, gel! Oda: ' + session.code, url }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Link kopyalandı'); }
    catch (e) { toast('Kopyalanamadı. Link lobide yazıyor, oradan seçebilirsin.'); }
  }

  // ---------- Lobi ----------
  function onRoster() {
    if (!session) return;
    const r = session.roster, once = who;
    who = new Map(r.list.map(p => [p[0], { name: p[1], score: p[2], online: !!p[3], veh: p[4], bot: !!p[5] }]));
    // Giren ve çıkan arkadaşlar haber verilir
    if (once.has(session.meId)) {
      const giren = [...who].filter(([id, p]) => !p.bot && p.online && !(once.get(id) || {}).online).map(q => q[1].name), cikan = [...once].filter(([id, p]) => !p.bot && p.online && !(who.get(id) || {}).online).map(q => q[1].name);
      if (giren.length) toast(giren.join(', ') + ' katıldı'); else if (cikan.length) toast(cikan.join(', ') + ' ayrıldı');
    }
    const list = $('oyuncular');
    list.replaceChildren(...[...who].map(([id, p]) => {
      const li = el('li', null, p.online ? '' : 'yok');
      li.dataset.id = id;
      const dot = el('i');
      dot.style.background = K.colorOf(id);
      const note = !p.online ? 'koptu' : id === session.meId ? 'sen' : id === 1 ? 'kurucu' : '';
      li.append(dot, el('span', p.name + (p.bot ? ' · bot' : '')), el('small', note), el('b', p.score));
      return li;
    }));
    const n = [...who.values()].filter(p => p.online).length;
    const sinir = r.sinir || C.MAX_PLAYERS;
    $('sayi').textContent = n + '/' + sinir;
    for (const box of [$('listeler'), $('modlar')]) { pressed(box, r.pick); for (const b of box.children) b.disabled = !session.isHost; }
    const liste = K.LISTS[r.pick] && r.liste;
    $('modBilgi').textContent = !Object.hasOwn(K.PICKS, r.pick) ? '' : K.PICKS[r.pick].bilgi + (liste ? ' ' + liste.length + ' tur, son turda puanlar iki kat.' : '');
    paintListe(liste, r.pick === 'ozel' && session.isHost && session.game.phase === 'lobi');
    $('basla').hidden = !session.isHost;
    $('hostBekle').hidden = session.isHost;
    $('lobi').classList.toggle('misafir', !session.isHost);
    $('basla').textContent = n > 1 ? 'Oyunu başlat' : 'Tek başına dene';
    const bots = [...who.values()].filter(p => p.bot).length;
    $('botAyar').hidden = $('sinirAyar').hidden = !session.isHost || session.game.phase !== 'lobi';
    $('sinirSayi').textContent = String(sinir);
    $('sinirAz').disabled = sinir <= Math.max(2, who.size - bots);
    $('sinirCok').disabled = sinir >= C.MAX_PLAYERS;
    $('botSayi').textContent = String(bots);
    $('botAz').disabled = bots <= 0;
    $('botCok').disabled = who.size >= sinir;
    paintCars();
    paintSohbet();
    paintListePanel();
    shownKey = '';
  }

  // Listenin turları. Kurucu kendi listesine tur ekler, çıkarır
  function paintListe(liste, duzenle) {
    $('turlar').hidden = !liste;
    $('listeEkle').hidden = !duzenle;
    const yaz = l => { if (session.game.setListe(l)) store.set('liste', JSON.stringify(l)); };
    $('turlar').replaceChildren(...(liste || []).map((s, i) => {
      const li = el('li', K.turAdi(s));
      if (duzenle && liste.length > 1) {
        const b = el('button', '×'); b.type = 'button'; b.setAttribute('aria-label', K.turAdi(s) + ' turunu çıkar');
        b.onclick = () => yaz(liste.filter((_, k) => k !== i));
        li.append(b);
      }
      return li;
    }));
    $('turEkle').disabled = !liste || liste.length >= K.LISTE_EN;
    $('turEkle').onclick = () => yaz(liste.concat($('turSec').value));
  }

  // ---------- Oyun ekranı ----------
  const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  const clock = s => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  let goUntil = 0, wasPhase = '', wasCap = 0, sonDarbe = 0;
  const hintTimers = new Map(), hintSeen = new Set();
  let lastSumoHit = 0;
  function hideHint(key) {
    const node = $('ipucu' + key);
    if (node.hidden) return;
    node.hidden = true;
    clearTimeout(hintTimers.get(key));
    hintTimers.delete(key);
    store.set('ipucu-' + key.toLowerCase(), '1');
  }
  function showHint(key, mode) {
    if (hintSeen.has(key)) return;
    hintSeen.add(key);
    if (store.get('ipucu-' + key.toLowerCase())) return;
    const node = $('ipucu' + key);
    node.hidden = false;
    if (mode === 'sumo') node.classList.add('sumo');
    hintTimers.set(key, setTimeout(() => hideHint(key), 5000));
  }
  function startHints(mode) {
    text('ipucuDon', input.kol ? 'Sol çubukla dön' : input.tus ? 'A ve D ile dön' : 'Buradan dön'); text('ipucuGaz', input.kol ? 'Sağ tetik gaz, sol tetik fren' : input.tus ? 'W gaz, S fren' : 'Basılı tut: gaz');
    showHint('Don');
    showHint('Gaz');
    if (mode === 'sumo') showHint('Sumo', 'sumo');
  }
  for (const [id, keys] of [['yon', ['Don']], ['gaz', ['Gaz']]]) {
    $(id).addEventListener('pointerdown', () => keys.forEach(hideHint), { passive: true });
  }
  window.addEventListener('keydown', e => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') hideHint('Don');
    if (e.code === 'ArrowUp' || e.code === 'KeyW') hideHint('Gaz');
  });
  // Yarışta kim ne zaman nereden geçti: saniye farkı ve bitiş sırası bundan bulunur
  const BIR = new Intl.NumberFormat('tr', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), saniye = s => BIR.format(s); // yarışta her karede yazılır, biçimleyici bir kez kurulur
  const dakika = s => Math.floor(s / 60) + ':' + (s % 60).toLocaleString('tr', { minimumIntegerDigits: 2, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gecis = { round: -1, iz: new Map(), bitis: new Map(), once: new Set() }; // once: ilk gördüğümde çoktan bitirmişti, sırası bilinmez
  function yarisIzle(v) {
    if (gecis.round !== v.round) { gecis.round = v.round; gecis.iz.clear(); gecis.bitis.clear(); gecis.once.clear(); }
    if (v.phase !== 'oyun') return;
    for (const c of v.cars) {
      const p = K.raceProgress(c, v.map);
      let l = gecis.iz.get(c.id); if (!l) { gecis.iz.set(c.id, l = []); if (c.done) gecis.once.add(c.id); }
      if (!l.length || p > l[l.length - 1][0] + 0.04) l.push([p, v.el]);
      if (c.done && !gecis.bitis.has(c.id)) gecis.bitis.set(c.id, v.el - (c.id === session.meId || session.isHost || !v.cars.some(o => o.id === session.meId) ? 0 : C.INTERP_MS / 1000));
    }
  }
  // Öndeki, benim bulunduğum yerden kaç saniye önce geçti
  function fark(on, p, el) {
    const l = gecis.iz.get(on);
    if (!l) return 0;
    for (let i = l.length - 1; i > 0; i--) if (l[i - 1][0] <= p && l[i][0] >= p) return el - l[i - 1][1] - (l[i][1] - l[i - 1][1]) * (p - l[i - 1][0]) / (l[i][0] - l[i - 1][0] || 1);
    return 0;
  }
  const BITIS_YAZI = 4;

  // Kişisel rekor: ara noktalarda kısa süre fark görünür
  const rekor = new K.Rekor(store);
  let rekorSon = 0;
  const rekorSn = f => Math.abs(f).toLocaleString('tr', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' sn';
  function rekorIzle(v, now) {
    const f = rekor.izle(v, session.meId), e = $('rekorFark');
    if (f !== undefined) {
      const s = saniye(Math.abs(f));
      e.textContent = (s === '0,0' ? '' : f < 0 ? '-' : '+') + s + ' sn';
      e.className = f < 0 || s === '0,0' ? 'iyi' : 'kotu';
      rekorSon = now + 2000;
    }
    e.hidden = now > rekorSon || v.phase !== 'oyun' || !rekor.kosu || rekor.kosu.bitis > 0;
  }

  // Olay akışı: kim kimi düşürdü, kim bitirdi, kim öne geçti
  const akis = { round: -1, once: new Map(), dusen: new Set(), vurAn: 0, vurYazi: '', kil: 0, kilAn: 0, kilYazi: '', lider: 0, aday: 0, adayAn: 0, sira: 0, siraAn: 0 };
  function akisYaz(yazi, ben) {
    const b = $('akis'), d = el('div', yazi, ben ? 'ben' : '');
    b.append(d); while (b.children.length > 4) b.firstChild.remove();
    setTimeout(() => d.remove(), 5000);
  }
  // Efe'yi, Can'ı: ismin son sesine göre belirtme eki
  function belirtme(ad) {
    const s = ad.toLocaleLowerCase('tr'), h = s.match(/[a-zçğıöşü]/g) || [], unlu = h.filter(q => 'aıoueiöü'.includes(q)).pop();
    if (/\d$/.test(s)) return ad + "'" + ['ı', 'i', 'yi', 'ü', 'ü', 'i', 'yı', 'yi', 'i', 'u'][+s.slice(-1)];
    return ad + "'" + (unlu && unlu === h[h.length - 1] ? 'y' : '') + ({ a: 'ı', ı: 'ı', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[unlu] || 'i');
  }
  // Sumoda kaçıncı oldu: ondan sonra düşenler ve kalanlar önündedir
  const elen = { round: -1, an: 0, kim: 0 };
  function sumoSira(v, id) {
    const d = v.dusen.map(q => q[0]), i = d.indexOf(id);
    return i < 0 ? 0 : 1 + d.filter((q, k) => k > i && who.has(q)).length + v.cars.filter(c => !d.includes(c.id)).length; // düştükten sonra kopan da sayılır
  }
  function elenIzle(v, now) {
    const q = v.phase === 'oyun' && !v.solo && elen.round !== v.round && v.dusen.find(o => o[0] === session.meId);
    if (q) { elen.round = v.round; elen.an = now + 2200; elen.kim = q[1]; }
  }
  // Yarışta kaçıncı bitirdi. Kopup dönen, önce kimlerin bitirdiğini göremediği için 0 alır
  function bitisSira(id) {
    const t = gecis.bitis.get(id), l = [...gecis.bitis].filter(q => q[0] !== id);
    return t === undefined || gecis.once.has(id) || l.some(q => q[1] === t) ? 0 : 1 + l.filter(q => q[1] < t).length;
  }
  // Sumoda iki kişi kalınca herkes görür: düello başladı
  const sonIki = { round: -1, an: 0, yazi: '' };
  let sonKenar = false;
  function sonIkiIzle(v, kalan, now) {
    if (v.phase !== 'oyun') { if (v.phase === 'geri') { sonIki.round = -1; sonIki.an = 0; } return; }
    if (kalan.length !== 2 || v.cars.length < 3 || sonIki.round === v.round) return;
    const ad = c => (who.get(c.id) || { name: '' }).name, rakip = kalan.find(c => c.id !== session.meId);
    sonIki.round = v.round; sonIki.an = Math.max(now, akis.vurAn, elen.an) + 1800; sonIki.yazi = kalan.some(c => c.id === session.meId) ? 'Rakibin ' + ad(rakip) : ad(kalan[0]) + ' - ' + ad(kalan[1]);
    ses.isaret('nokta');
  }
  // Yüz Yüze'de son dönüşü yapan kısa süre görür
  const gecisHal = { round: -1, no: 0, an: 0 };
  function sonGecis(v, me, now) {
    if (v.mode !== 'yuzyuze' || v.phase !== 'oyun' || !me || me.done) return false;
    const no = K.gecisNo(me, v.map);
    if (gecisHal.round !== v.round) { gecisHal.round = v.round; gecisHal.no = no; gecisHal.an = 0; }
    if (no > gecisHal.no) { gecisHal.no = no; if (no === C.F2F_LEGS) { gecisHal.an = now + 1500; ses.isaret('nokta'); } }
    return now < gecisHal.an;
  }
  // Uçta gelen yeni arabanın adı kısa süre görünür
  const arabaHal = { round: -1, veh: 0, an: 0 };
  function yeniAraba(v, me, now) {
    if (v.mode !== 'yuzyuze' || v.phase !== 'oyun' || !me || me.done) return false;
    if (arabaHal.round !== v.round) { arabaHal.round = v.round; arabaHal.veh = me.veh; arabaHal.an = 0; }
    if (me.veh !== arabaHal.veh) { arabaHal.veh = me.veh; arabaHal.an = now + 1300; }
    return now < arabaHal.an;
  }
  // Hırsız Polis: ucuz kurtulma anı ve tur sonu yazısı
  const ramak = { say: new K.Ramak(), an: 0, en: 0 }, sonAn = { round: -1, an: 0 };
  function sonAniYaz(v, thief, ad) {
    const r = session.roster.res || {}, ben = (r.gained || {})[session.meId] || 0;
    if (v.cap >= 1) return thief ? ['YAKALANDIN!', Math.floor(v.el) + ' saniye dayandın'] : [ben >= C.PTS_CATCH * (isFinal() ? 2 : 1) ? 'YAKALADIN!' : 'YAKALANDI!', ad + ' ' + Math.floor(v.el) + ' saniye dayandı'];
    if (!session.roster.res) return ['', '']; // liste gelmedi, tur iptal olmuş olabilir
    return thief ? ['KAÇTIN!', 'Süre bitti, yakalanmadın'] : ['KAÇTI!', ad + ' süre bitene kadar dayandı'];
  }
  const kilSayi = (v, id) => (v.kil.find(q => q[0] === id) || [0, 0])[1];
  function akisIzle(v, now) {
    if (akis.round !== v.round) { akis.round = v.round; akis.once.clear(); akis.dusen.clear(); akis.vurAn = akis.kilAn = 0; akis.kil = kilSayi(v, session.meId); akis.lider = akis.aday = akis.sira = 0; $('akis').replaceChildren(); }
    if (v.phase !== 'oyun' && v.phase !== 'sonuc' || v.solo) return;
    const ad = id => (who.get(id) || { name: '' }).name, ben = session.meId;
    // Kimin kimi düşürdüğünü host söyler
    for (const [id, kim] of v.dusen) {
      if (akis.dusen.has(id) || !who.has(id)) continue;
      akis.dusen.add(id);
      akisYaz(who.has(kim) ? ad(kim) + ', ' + belirtme(ad(id)) + ' düşürdü' : ad(id) + ' düştü', kim === ben || id === ben);
      if (kim !== ben) continue;
      const n = v.dusen.filter(q => q[1] === ben).length;
      akis.vurAn = now + 1500; akis.vurYazi = ad(id) + (n <= C.SUMO_DUSUR_EN ? ' · +' + C.SUMO_DUSUR * (isFinal() ? 2 : 1) + ' puan' : '');
      ses.isaret('dusur');
    }
    const kil = v.kil.find(q => q[0] === ben);
    if (kil && kil[1] > akis.kil) {
      akis.kil = kil[1]; akis.kilAn = now + 1200;
      akis.kilYazi = [ad(kil[2]), kil[1] <= C.KIL_EN ? '+' + C.KIL_PUAN * (isFinal() ? 2 : 1) + ' puan' : ''].filter(Boolean).join(' · ');
      ses.isaret('dusur');
    }
    for (const c of v.cars) {
      const o = akis.once.get(c.id) || { done: c.done };
      if (c.done && !o.done && gecis.bitis.has(c.id)) akisYaz([...gecis.bitis.keys()].indexOf(c.id) + 1 + '. ' + ad(c.id) + ' · ' + dakika(gecis.bitis.get(c.id)), c.id === ben);
      akis.once.set(c.id, { done: c.done });
    }
  }
  // Sıra değişince yazı kısa süre renklenir, öne geçişte ses çıkar
  function siraIzle(v, sira, lider, now) {
    if (v.phase !== 'oyun' || v.solo) return;
    if (lider !== akis.aday) { akis.aday = lider; akis.adayAn = now; }
    else if (lider !== akis.lider && now - akis.adayAn > 1500) { if (v.el > 6) akisYaz((who.get(lider) || { name: '' }).name + ' öne geçti', lider === session.meId); akis.lider = lider; }
    if (!sira || sira === akis.sira || now - akis.siraAn < 900) return;
    if (akis.sira && v.el > 3) { const art = sira < akis.sira, r = $('rol'); r.classList.remove('art', 'dus'); void r.offsetWidth; r.classList.add(art ? 'art' : 'dus'); if (art) ses.isaret('sira'); }
    akis.sira = sira; akis.siraAn = now;
  }
  const isFinal = () => { const t = session.roster.tur; return !!t && t[0] === t[1]; };

  // Bekleyenin alt ortadaki kartı: kimi izliyor, o ne durumda
  function izlePanel(v) {
    const acik = izleyici.acik && (v.phase === 'oyun' || v.phase === 'geri');
    $('izle').hidden = !acik; $('hud').classList.toggle('izler', acik);
    if (!acik) return;
    const c = v.cars.find(o => o.id === renderer.izle), p = c && who.get(c.id), l = izleyici.liste(v), sumo = v.mode === 'sumo', kalan = l.length - (sumo ? 1 : 0);
    let alt = '';
    if (sumo) {
      const n = c ? v.dusen.filter(q => q[1] === c.id).length : 0;
      alt = c && c.fall ? 'Düştü' : !c && kalan === 2 ? l.slice(1).map(id => (who.get(id) || { name: '' }).name).join(' - ') : kalan + ' kişi kaldı' + (n ? ' · ' + n + ' düşürme' : '');
    } else if (v.mode === 'kovalama') alt = c ? 'Polis' : 'Polis bekleniyor';
    else if (c) {
      const s = v.cars.map(o => ({ o, p: K.raceProgress(o, v.map) })).sort((a, b) => b.p - a.p), i = s.findIndex(q => q.o === c), sn = i > 0 && !s[i - 1].o.done && v.phase === 'oyun' ? fark(s[i - 1].o.id, s[i].p, v.el) : 0;
      alt = c.done ? 'Bitirdi' : i + 1 + '. sırada · %' + Math.floor(100 * Math.min(1, c.cp / (v.map.routes[0].length - 1))) + (sn > 0.05 && sn < 60 ? ' · öndekiyle ' + saniye(sn) + ' sn' : '');
    }
    text('izleAd', p ? p.name + (p.bot ? ' · bot' : '') : sumo ? 'Tüm arena' : 'İzleniyor');
    text('izleAlt', alt);
    text('izleMod', izleyici.elle ? (input.kol ? 'Gazla ' : input.tus ? 'W ile ' : '') + (sumo ? (input.kol || input.tus ? 'tüm' : 'Tüm') + ' arenaya dön' : (input.kol || input.tus ? 'otomatiğe' : 'Otomatiğe') + ' dön') : l.length < 2 ? '' : input.kol ? 'Sol çubukla değiştir' : input.tus ? 'A ve D ile değiştir' : sumo ? '' : 'Otomatik');
    $('izleKart').style.setProperty('--renk', c ? K.colorOf(c.id) : 'var(--sari)');
    $('izleSol').hidden = $('izleSag').hidden = l.length < 2;
  }

  function hud(v, now) {
    const meCar = v.cars.find(c => c.id === session.meId), izleAlt = 'Sonraki turda sen de varsın';
    const chase = v.mode === 'kovalama', thief = v.runnerId === session.meId;
    const runner = who.get(v.runnerId), kosu = v.mode === 'parkur' || v.mode === 'yuzyuze';
    if (kosu) yarisIzle(v);
    $('altbilgi').style.color = '';
    rekorIzle(v, now);
    akisIzle(v, now);
    if (v.mode === 'sumo') elenIzle(v, now);
    izlePanel(v);
    const benBitis = kosu && meCar && meCar.done && v.phase === 'oyun' && !gecis.once.has(meCar.id) ? gecis.bitis.get(meCar.id) : undefined;

    // Rol
    if (chase) {
      const polisYakin = meCar && K.yakinPolis(v, session.meId);
      text('rol', !meCar ? 'İZLİYORSUN' : v.solo ? 'SERBEST SÜRÜŞ' : thief ? 'HIRSIZSIN' : 'POLİSSİN');
      text('altbilgi', !meCar ? izleAlt : v.phase === 'sonuc' ? '' : v.solo ? 'Arkadaşın gelince tur başlar' : thief ? (polisYakin ? 'Polis ' + K.neresi(meCar, polisYakin.x, polisYakin.y) : v.iz.goruldu ? 'Seni gördüler' : v.iz.guc ? 'İzini kaybettirdin' : 'Süre bitene kadar kaç') : v.iz.guc ? 'Son görüldüğü yer ' + K.neresi(meCar, v.iz.x, v.iz.y) : 'Hedef: ' + (runner ? runner.name + (runner.bot ? ' · bot' : '') : ''));
      $('rol').style.color = v.solo || !meCar ? '#ffc21a' : thief ? '#ff8b80' : '#8fb0ff';
    } else if (v.mode === 'sumo') {
      const kalan = v.cars.filter(c => !c.out && !c.fall), alive = kalan.length, inGame = meCar && !meCar.out, oyun = v.phase === 'oyun';
      sonIkiIzle(v, kalan, now);
      const kenar = oyun && inGame && !meCar.fall && !K.sumoFloor(v.map, meCar.x, meCar.y, v.el + C.SUMO_WARN); // durduğu zemin birazdan gidecek
      if (kenar && !sonKenar) titret(30); sonKenar = kenar;
      text('rol', !meCar ? 'İZLİYORSUN' : !inGame ? 'ELENDİN' : v.solo ? 'SUMO' : alive === 2 && oyun ? 'SON İKİ' : alive + ' KİŞİ KALDI');
      text('altbilgi', !meCar ? izleAlt : kenar ? 'Zemin gidiyor, içeri gir!' : inGame && oyun && v.el < C.SUMO_CALM ? 'Platform ' + Math.ceil(C.SUMO_CALM - v.el) + ' sn sonra küçülür' : inGame ? (v.map.hole ? 'Ortası boş, halkada kal' : v.map.kay ? 'Zemin kayıyor, sarı halkayı izle' : v.map.segments.length ? 'Yanıp sönen parça düşer' : 'Platform küçülüyor, ortada kal') : (sumoSira(v, meCar.id) ? sumoSira(v, meCar.id) + '. oldun · ' : '') + alive + ' kişi kaldı');
      $('rol').style.color = !kenar && (!meCar || inGame) ? '#ffc21a' : '#ff8b80';
    } else {
      const order = v.cars.map(c => ({ id: c.id, p: K.raceProgress(c, v.map) })).sort((a, b) => b.p - a.p);
      const place = order.findIndex(o => o.id === session.meId) + 1;
      if (order.length > 1) siraIzle(v, meCar && !meCar.done ? place : 0, order[0].id, now);
      const total = v.map.routes[0].length - 1, sn = place > 1 ? fark(order[place - 2].id, order[place - 1].p, v.el) : place === 1 && order[1] ? fark(session.meId, order[1].p, v.el) : 0;
      const ara = sn > 0.05 && sn < 60 && v.phase === 'oyun' ? ' · ' + (place > 1 ? 'öndekiyle ' : 'arkadakiyle ') + saniye(sn) + ' sn' : '';
      const yuz = v.mode === 'yuzyuze', gelen = yuz && meCar && v.phase === 'oyun' ? K.karsiGelen(v.cars, meCar, v.map) : { n: 0, d: 0 };
      text('rol', !meCar ? 'İZLİYORSUN' : meCar.done ? 'BİTİRDİN' : v.solo ? K.MODES[v.mode].ad.toLocaleUpperCase('tr') : place + '. SIRADASIN');
      text('altbilgi', !meCar ? izleAlt : meCar.done && !v.solo ? (bitisSira(meCar.id) ? bitisSira(meCar.id) + '. oldun · ' : '') + v.cars.filter(c => !c.done).length + ' kişi yolda' : v.dnf ? 'Süre dolmadan bitişe var!' : yuz && gelen.n ? 'Karşıdan ' + gelen.n + ' araba · ' + Math.max(10, Math.round(gelen.d / 100) * 10) + ' m' : yuz ? 'Nokta ' + K.gecisNo(meCar, v.map) + '/' + C.F2F_LEGS + ara : '%' + Math.floor(100 * Math.min(1, meCar.cp / total)) + ara);
      $('altbilgi').style.color = yuz && gelen.n && !meCar.done && !v.dnf ? '#ff8b80' : '';
      $('rol').style.color = '#ffc21a';
    }
    const yaris = v.mode === 'parkur' || v.mode === 'yuzyuze'; // yarışta süre ileri sayar
    text('sure', v.phase !== 'oyun' || (chase && v.solo) ? '' : yaris && v.dnf ? 'DNF ' + clock(v.dnf) : clock(yaris ? Math.floor(v.el) : v.left));
    $('sure').classList.toggle('az', v.phase === 'oyun' && (yaris ? v.dnf > 0 : v.left <= 10));

    $('yakala').hidden = !(chase && v.phase === 'oyun' && v.cap > 0.02);
    $('yakala').firstChild.style.transform = 'scaleX(' + v.cap + ')';
    if (thief && v.cap > 0 && wasCap === 0) titret(60);
    const darbe = meCar ? meCar.hit : 0; if (darbe > 0.3 && sonDarbe <= 0.04) titret(45); sonDarbe = darbe;
    if (thief && Math.abs(v.cap - wasCap) > 1e-4) text('yakalaYazi', v.cap > wasCap ? 'YAKALANIYORSUN' : 'KURTULUYORSUN'); else if (!thief) text('yakalaYazi', 'YAKALANIYOR');
    $('yakala').classList.toggle('ramak', v.cap >= C.RAMAK);
    const kurtuldu = ramak.say.bak(v); if (kurtuldu) { ramak.an = now + 1600; ramak.en = kurtuldu; if (thief) { titret([40, 60, 40]); ses.isaret('dusur'); } }
    wasCap = v.cap;

    const drive = !!meCar && !meCar.out && !meCar.done && (v.phase === 'oyun' || v.phase === 'geri');
    for (const id of ['yon', 'fren', 'gaz', 'el']) $(id).hidden = !drive;
    if (meCar && v.mode === 'sumo' && v.phase === 'oyun') {
      if (meCar.hit > 0.1 && lastSumoHit <= 0.1) hideHint('Sumo');
      lastSumoHit = meCar.hit || 0;
    } else lastSumoHit = 0;
    if (drive && v.phase === 'oyun' && $('cevir').hidden) startHints(v.mode);

    // Ortadaki büyük yazı
    if (wasPhase === 'geri' && v.phase === 'oyun') goUntil = now + 900;
    wasPhase = v.phase;
    let big = '', small = '', top = '';
    if (v.phase === 'geri') {
      big = String(Math.max(1, Math.ceil(v.left)));
      const t = session.roster.tur;
      top = (t ? (isFinal() ? 'FİNAL, puanlar iki kat' : 'Tur ' + t[0] + '/' + t[1]) + ' · ' : '') + K.MODES[v.mode].ad + (v.map && v.map.ad ? ' · ' + K.haritaAdi(v.map) : '');
      small = !meCar ? 'Bu turu izliyorsun' : chase && !v.solo ? (thief ? 'Sen kaçıyorsun!' : (runner ? runner.name : 'Hırsız') + ' kaçıyor, yakala!')
        : v.mode === 'yuzyuze' ? 'Sağından git, yoldan düşme!' : v.mode === 'sumo' ? 'Rakibini it, platformda son sen kal!' : chase ? 'Gez, dolaş, alış' : rekor.kosu && rekor.kosu.eski ? 'Rekorun ' + dakika(rekor.kosu.eski.t) : 'Bitişe ilk sen var!';
    } else if (now < goUntil) big = 'GAZLA!';
    else if (v.phase === 'oyun' && meCar && now < akis.vurAn) { big = 'DÜŞÜRDÜN!'; small = akis.vurYazi; }
    else if (v.phase === 'oyun' && v.mode === 'sumo' && meCar && now < elen.an) { top = 'ELENDİN'; big = sumoSira(v, meCar.id) + '. OLDUN'; small = who.has(elen.kim) ? who.get(elen.kim).name + ' düşürdü' : ''; }
    else if (v.phase === 'oyun' && v.mode === 'sumo' && now < sonIki.an) { big = 'SON İKİ!'; small = sonIki.yazi; }
    else if (v.phase === 'oyun' && meCar && !meCar.done && now < akis.kilAn) { big = 'KIL PAYI!'; small = akis.kilYazi; }
    else if (sonGecis(v, meCar, now)) { big = 'SON NOKTA!'; small = 'Karşıya ilk varan kazanır'; }
    else if (yeniAraba(v, meCar, now)) { top = 'YENİ ARABA'; big = K.VEHICLES[meCar.veh].toLocaleUpperCase('tr'); }
    else if (benBitis !== undefined && v.el - benBitis < BITIS_YAZI) {
      const sira = 1 + [...gecis.bitis].filter(q => q[0] !== meCar.id && q[1] < benBitis).length;
      top = 'BİTİŞ'; big = v.solo ? dakika(benBitis) : sira + '. OLDUN'; small = v.solo ? '' : dakika(benBitis);
      const f = rekor.onFark();
      if (f !== null) { if (f < 0) top = 'YENİ REKOR'; small += (small ? ' · ' : '') + (f < 0 ? '-' + rekorSn(f) : 'Rekorun ' + rekorSn(f) + ' gerisinde'); }
    }
    else if (chase && v.phase === 'oyun' && meCar && now < ramak.an) { big = thief ? 'UCUZ KURTULDUN!' : 'ELİNİZDEN KAÇTI!'; small = 'Gösterge %' + Math.round(ramak.en * 100) + ' dolmuştu'; }
    else if (chase && v.phase === 'sonuc' && now < sonAn.an) [big, small] = sonAniYaz(v, thief, runner ? runner.name : 'Hırsız');
    const buyuk = big && chase && (now < sonAn.an || now < ramak.an);
    const key = top + '|' + big + '|' + small;
    if (key !== $('mesaj').dataset.k) {
      $('mesaj').dataset.k = key;
      $('mesaj').classList.toggle('sayim', v.phase === 'geri' || now < goUntil || now < akis.vurAn || big === 'KIL PAYI!' || big === 'SON İKİ!' || big === 'SON GEÇİŞ!' || !!buyuk);
      $('mesaj').replaceChildren(document.createTextNode(big));
      if (top) $('mesaj').prepend(el('small', top, 'ust'));
      if (small) $('mesaj').append(el('small', small));
    }
    $('kopuk').hidden = !v.stale;
  }

  function results(v) {
    const r = session.roster.res, tour = session.roster.tur, left = Math.max(0, Math.ceil(v.left)), podium = v.phase === 'podyum';
    const many = [...who.values()].filter(p => p.online).length > 1;
    text('sonrasi', !podium && session.isHost && session.game.bekler ? 'Arkadaşının bağlantısı koptu, dönmesi bekleniyor' : podium || !many && !isFinal() ? left + ' sn içinde lobiye dönülüyor'
      : tour ? (isFinal() ? 'Sonuçlar ' : 'Sırada ' + (tour[0] + 1 === tour[1] ? 'final: ' : '') + (session.roster.liste && session.roster.liste[tour[0]] ? K.turAdi(session.roster.liste[tour[0]]) : 'yeni tur') + ' · ') + left + ' sn' : (session.roster.liste ? 'Sırada ' + K.turAdi(session.roster.liste[0]) : 'Sırada yine ' + K.MODES[v.mode].ad) + ' · ' + left + ' sn');
    sonraki.hidden = podium || v.phase !== 'sonuc'; if (!sonraki.hidden) sonrakiCiz();
    $('birDaha').hidden = !(podium && session.isHost && session.game.tekrar);
    if (!r) return;
    const key = v.round + ':' + v.phase;
    if (key === shownKey) return;
    shownKey = key;
    const secs = s => s.toLocaleString('tr', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' sn';
    const rows = [...who].sort((a, b) => b[1].score - a[1].score);
    let title, sub;
    if (podium) {
      const kings = rows.filter(x => x[1].score === rows[0][1].score).map(x => x[1].name + (x[1].bot ? ' · bot' : ''));
      title = kings.join(' ve ') + (kings.length > 1 ? ' berabere!' : ' şehrin kralı!');
      sub = (K.LISTS[session.roster.pick] || K.LISTS.turnuva).ad + ' bitti.';
    } else if (r.type === 'yakalandi') { title = r.runner + ' yakalandı!'; sub = r.secs + ' saniye dayandı.'; }
    else if (r.type === 'kacti') { title = r.runner + ' kaçtı!'; sub = 'Polisler süresinde yetişemedi.'; }
    else if (r.type === 'iptal') { title = 'Tur iptal'; sub = 'Oyuncunun bağlantısı koptu.'; }
    else {
      const first = r.order[0], alone = r.order.length < 2, sumo = r.type === 'sumo';
      title = !first || !first[1] ? 'Süre doldu' : alone ? (sumo ? secs(first[1]) + ' dayandın!' : 'Bitirdin!') : first[0] + ' kazandı!';
      sub = alone ? (sumo ? '' : r.order.map(o => o[1] ? secs(o[1]) : 'Bitiremedin').join(' · ')) : '';
    }
    const rek = podium ? null : rekor.bitir(v, session.meId, r);
    if (rek && rek.fark !== null) sub += (sub ? ' · ' : '') + (rek.yeni ? 'YENİ REKOR, ' + rekorSn(rek.fark) + ' daha hızlı' : 'Rekorun ' + rekorSn(rek.fark) + ' gerisinde');
    if (!podium && isFinal()) sub +=' Final turu: puanlar iki kat.';
    $('sonucBaslik').textContent = title;
    $('sonucAlt').textContent = sub;
    // Yarış ve sumoda tablo bu turun sırasıyla, ötekilerde toplam puanla dizilir
    const tur = !podium && Array.isArray(r.order) && r.order.length > 1 ? r.order.map(o => o[2]) : null, sumo = r.type === 'sumo', ilk = tur && +r.order[0][1] || 0;
    if (tur) rows.sort((a, b) => (tur.indexOf(a[0]) + 1 || 99) - (tur.indexOf(b[0]) + 1 || 99));
    // Genel sıra: bu turun puanı çıkarılınca kaçıncıydı, şimdi kaçıncı
    const genel = once => { const l = [...who].map(([id, p]) => [id, p.score - (once ? +r.gained[id] || 0 : 0)]); return new Map(l.map(([id, s]) => [id, 1 + l.filter(q => q[1] > s).length])); };
    const puanli = !podium && rows.length > 1 && !!r.gained && Object.keys(r.gained).length > 0, simdi = genel(false), eski = puanli && rows.some(([id, p]) => p.score > (+r.gained[id] || 0)) && genel(true);
    const yonu = id => { const d = eski ? eski.get(id) - simdi.get(id) : 0; return [d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '–', d > 0 ? 'art' : d < 0 ? 'dus' : '']; };
    $('sonucBen').hidden = !(puanli && simdi.has(session.meId));
    const once = [...who].sort((a, b) => b[1].score - a[1].score)[0], lider = puanli && once[1].score && simdi.get(session.meId) > 1 ? 'Önde ' + once[1].name : '';
    if (!$('sonucBen').hidden) {
      const [y, cls] = yonu(session.meId), n = +r.gained[session.meId] || 0;
      $('sonucBen').replaceChildren(el('b', n ? '+' + n + ' puan' : 'Puan yok'), el('span', 'Genelde ' + simdi.get(session.meId) + '. sıradasın'), el('i', cls ? y : '', cls), el('span', lider));
    }
    $('sonucAlt').hidden = !sub; $('puanlar').classList.toggle('uzun', rows.length > 5);
    $('puanlar').replaceChildren(...rows.map(([id, p], i) => {
      const y = tur ? tur.indexOf(id) : -1, s = y >= 0 ? +r.order[y][1] || 0 : 0;
      const sure = y < 0 ? '' : sumo ? (y ? secs(s) : '') : !s ? 'DNF' : y ? '+' + (s - ilk).toLocaleString('tr', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : dakika(s);
      const li = el('li', null, id === session.meId ? 'ben' : '');
      const n = sumo && y >= 0 ? v.dusen.filter(q => q[1] === id).length : 0;
      const kil = !podium && r.type === 'yaris' && y >= 0 ? kilSayi(v, id) : 0;
      const got = podium ? 0 : r.gained[id];
      const em = el('em', n ? n + ' düşürme' : sure); if (kil) em.prepend(el('i', kil + ' kıl payı · '));
      li.append(el('b', !tur ? simdi.get(id) + '.' : y < 0 ? '–' : i + 1 + '.', 'sira'), el('span', p.name + (p.bot ? ' · bot' : '')), em, el('small', got ? '+' + got : ''), el('b', p.score));
      if (eski) li.append(el('u', ...yonu(id)));
      return li;
    }));
  }
  const info = id => { const p = who.get(id) || { name: '', veh: 0 }; return Object.assign({}, p, { name: p.name + (p.bot ? ' · bot' : '') }); };
  const sonYer = new K.SonYer(), izleyici = new K.Izleyici();
  let last = performance.now();
  let izleYon = 0, izleBas = 0, izleGaz = false, kolMenu = false, kolBak = false, kareler = 0, kareAn = 0;
  const kareZamani = K.Ayarlar.kareSiniri(), ekran = K.Ayarlar.ekranOlcer();
  function loop(now) {
    requestAnimationFrame(loop);
    ekranHz = ekran(now);
    if (!kareZamani(now, +settings.hz)) return;
    renderer.hedef = 1000 / Math.min(+settings.hz, ekranHz || 60); // kalite bu kare süresini tutturacak kadar düşer
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    // Telefon dik tutulurken basılı düğmeler bırakılır, oyun arkada sürer
    const dik = screen === 'oyun' && K.Telefon.dik();
    if ($('cevir').hidden === dik) $('cevir').hidden = !dik;
    const inRoom = session && (screen === 'lobi' || screen === 'oyun' || screen === 'sonuc');
    if (inRoom) {
      input.enable(screen === 'oyun' && !menuOpen && !settingsOpen && !dik);
      bakis.enable(screen === 'oyun' && !menuOpen && !settingsOpen && !dik);
      const controls = input.read();
      session.setInput(controls);
      const v = session.frame();
      if (window.__oyun) window.__oyun.lastView = v;
      if (v) {
        const over = v.phase === 'sonuc' || v.phase === 'podyum';
        // Kovalamacanın sonu önce sahnede görünür, tablo ardından açılır
        if (v.phase === 'oyun') sonAn.round = v.round; else if (v.phase === 'sonuc' && v.mode === 'kovalama' && !v.solo && sonAn.round === v.round) { sonAn.round = -1; sonAn.an = now + C.SON_AN * 1000; }
      if (v.phase === 'sonuc' && (session.roster.res || {}).type === 'iptal') sonAn.an = 0; // liste durum paketinden sonra gelebilir
        show(v.phase === 'lobi' ? 'lobi' : over && !(v.phase === 'sonuc' && now < sonAn.an) ? 'sonuc' : 'oyun');
        if (v.phase !== 'lobi') {
          const ben = v.cars.find(c => c.id === session.meId);
          renderer.kontrol = ben && controls;
          // Bitiren, sonucunu gördükten sonra yolda kalanları izler
          const bitti = ben && ben.done && v.phase === 'oyun' && !v.solo && v.el - (gecis.bitis.get(ben.id) || v.el) > BITIS_YAZI && (renderer.izle || v.cars.some(c => !c.done));
          v.iz = sonYer.bak(v);
          const cubuk = input.enabled && input.kol ? input.kol.yon : 0, yon = input.dir() || (Math.abs(cubuk) > 0.5 ? Math.sign(cubuk) : 0);
          const gaz = controls[1] > 0; if (gaz && !izleGaz && izleyici.elle) izleyici.otomatik(); izleGaz = gaz; // fare kilitliyken karta basılamaz
          if (over) { const c = v.cars.find(q => q.id === renderer.izle); if (!c || c.out) renderer.izle = 0; } // sonuçta görüntü sıçramasın
          else if (!ben || bitti || v.mode === 'sumo' && ben.out && !v.solo) renderer.izle = izleyici.sec(v, now, izleBas || (izleYon ? 0 : yon), v.iz);
          else { izleyici.birak(); renderer.izle = 0; }
          izleYon = yon; izleBas = 0;
          renderer.bakis = bakis.oku(dt, ben ? Math.hypot(ben.vx, ben.vy) : 0, input.enabled && input.kol);
          const menuTus = !!(K.kol() || {}).menu; if (menuTus && !kolMenu && !settingsOpen && !over) setMenu(!menuOpen); kolMenu = menuTus;
          const kolListe = !!(input.kol && input.kol.liste); if (kolListe !== kolBak) { kolBak = kolListe; if (listeHal !== 'ac' && !menuOpen) listeGoster(kolListe ? 'bak' : ''); }
          if (settings.fps === 'on') { kareler++; if (now - kareAn > 500) { text('fps', Math.round(kareler * 1000 / (now - kareAn)) + ' kare/sn' + (session.isHost ? '' : ' · ' + Math.round(v.ping) + ' ms')); kareler = 0; kareAn = now; } }
          // Ödül sahnesi bitene kadar aynı üç araba durur, biri çıksa da
          const podyum = v.phase === 'podyum'; if (!podyum) renderer.odul = null; else if (!renderer.odul && who.size) renderer.odul = K.Podyum.sec([...who].sort((a, b) => b[1].score - a[1].score).filter((q, i) => !i || q[1].score));
          $('sonuc').classList.toggle('podyum', podyum);
          renderer.draw(v, session.meId, info, dt);
          if (renderer.devrildi) { ses.vur('gum', renderer.devrildi, 1.5); renderer.devrildi = 0; }
          const izlenen = renderer.izle && v.cars.find(c => c.id === renderer.izle); // izleyen, izlediği arabanın sesini duyar
          ses.update(v, izlenen ? izlenen.id : session.meId, izlenen ? +(Math.hypot(izlenen.vx, izlenen.vy) > 60) : controls[1], renderer.gorus, izlenen ? 0 : controls[2], !!izlenen);
          hud(v, now);
          if (over) results(v);
          return;
        }
      }
    }
    ses.update(null); // lobide motor susar
    if (!inRoom) bakis.enable(false);
    renderer.odul = null;
    kartCiz();
    renderer.drawIdle(idleMap, now / 1000, veh, screen === 'giris', kartRengi(veh));
    if (renderer.hazir && !cizilecek.size && !peerIstendi && !/^(INPUT|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) { peerIstendi = true; K.peerYukle(); } // ad yazılırken takılmasın
  }

  // ---------- Olaylar ----------
  function layout() {
    renderer.yuk = K.Telefon.yerles();
    renderer.resize(K.Ayarlar.pixelRatio(settings));
    const cs = getComputedStyle(document.documentElement);
    const probe = el('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:' + cs.getPropertyValue('--ust') + ' ' + cs.getPropertyValue('--sag') + ' 0 0';
    document.body.append(probe);
    const p = getComputedStyle(probe);
    renderer.safe = { t: parseFloat(p.paddingTop) || 0, r: parseFloat(p.paddingRight) || 0, l: parseFloat(p.paddingLeft) || 0 };
    probe.remove();
  }
  addEventListener('resize', layout);
  addEventListener('orientationchange', () => setTimeout(layout, 300));
  K.Telefon.kur(layout);
  $('anaEkranKapat').onclick = () => { store.set('anaekran', '1'); $('anaEkran').hidden = true; };

  $('girisForm').onsubmit = e => {
    e.preventDefault();
    if (invite) { joinRoom(invite); return; }
    if (!$('kod').value.trim()) { document.activeElement.blur(); return; } // adını yazıp Git'e bastı
    const code = K.cleanCode($('kod').value);
    if (code.length !== C.CODE_LEN) { toast('Oda kodu ' + C.CODE_LEN + ' karakter olmalı'); $('kod').focus(); return; }
    joinRoom(code);
  };
  // Kod kutusuna linkin tamamı yapıştırılırsa içinden kodu al
  $('kod').oninput = () => {
    const e = $('kod'), m = /[?&]oda=([^&#\s]+)/i.exec(e.value);
    if (m || e.value.length > C.CODE_LEN) e.value = K.cleanCode(m ? m[1] : e.value);
  };
  $('kur').onclick = () => createRoom();
  $('guncelle').onclick = async () => {
    const b = $('guncelle'); b.disabled = true; text('guncelle', 'Bakılıyor…');
    const y = await K.surum.bak();
    b.disabled = false; text('guncelle', 'Güncelle');
    if (y) { if (!session && !K.surum.yenile('', true)) location.reload(); } else toast(y === null ? 'İnternete ulaşılamadı, sonra tekrar dene' : 'En güncel sürümdesin');
  };
  $('kendiOdam').onclick = leave;
  $('vazgec').onclick = () => { end(); home(); };
  $('basaDon').onclick = leave;
  $('tekrar').onclick = () => lastTry && lastTry();
  $('paylas').onclick = $('menuPaylas').onclick = share;
  $('basla').onclick = () => { if (session && session.isHost) { K.Telefon.iste(); session.game.begin(); bakis.kilitle(); } };
  const botEkle = n => { if (session && session.isHost) session.setBotCount([...session.game.players.values()].filter(p => p.bot).length + n); };
  $('botAz').onclick = () => botEkle(-1);
  const sinirEkle = n => { if (session && session.isHost) session.setSinir(session.game.sinir + n); };
  $('sinirAz').onclick = () => sinirEkle(-1);
  $('sinirCok').onclick = () => sinirEkle(1);
  $('botCok').onclick = () => botEkle(1);
  $('lobidenCik').onclick = $('oyundanCik').onclick = () => {
    const others = session && session.isHost && [...who.values()].filter(p => p.online).length > 1;
    if (others) { setMenu(true); ask(true); } else leave();
  };
  $('onayEvet').onclick = leave;
  $('onayHayir').onclick = () => { if (screen === 'lobi') setMenu(false); else ask(false); };
  $('listeAc').onclick = $('menuOyuncular').onclick = () => listeGoster('ac');
  $('listeKapat').onclick = () => listeGoster('');
  $('kilit').onclick = () => { if (session && session.isHost) { session.kilit = !session.kilit; toast(session.kilit ? 'Oda kilitli, yeni oyuncu giremez' : 'Oda herkese açık'); paintListePanel(); } };
  $('affet').onclick = () => { if (session && session.isHost) { session.affet(); toast('Atılanlar yeniden girebilir'); paintListePanel(); } };
  addEventListener('keydown', e => { if (e.code !== 'Tab' || !session || menuOpen || settingsOpen || listeHal === 'ac' || screen !== 'oyun' && screen !== 'sonuc') return; e.preventDefault(); listeGoster('bak'); });
  addEventListener('keyup', e => { if (e.code === 'Tab' && listeHal === 'bak') listeGoster(''); });
  addEventListener('blur', () => { if (listeHal === 'bak') listeGoster(''); });
  for (const [id, yon] of [['izleSol', -1], ['izleSag', 1]]) $(id).onclick = () => { izleBas = yon; $(id).blur(); };
  $('izleKart').onclick = () => { if (izleyici.elle) izleyici.otomatik(); $('izleKart').blur(); };
  $('sonucMenu').onclick = () => setMenu(true);
  $('birDaha').onclick = () => { setMenu(false); if (session && session.isHost && session.game.yeniden()) { K.Telefon.iste(); bakis.kilitle(); } };
  $('menuAc').onclick = () => setMenu(true);
  $('girisAyarlar').onclick = () => openSettings(false);
  $('menuAyarlar').onclick = () => openSettings(true);
  const toggleSound = () => { ses.setEnabled(!ses.on); paintSoundButtons(); };
  $('sesDugme').onclick = toggleSound;
  $('sesGiris').onclick = toggleSound;
  $('hoparlor').onclick = () => { sohbet.hoparlorAyarla(!sohbet.hoparlor); $('hoparlor').blur(); };
  const mikDegis = () => { sohbet.mikrofon(!sohbet.mik); $('mikrofon').blur(); };
  $('mikrofon').onclick = mikDegis;
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && session && screen !== 'giris' && !/^(INPUT|SELECT)$/.test(document.activeElement && document.activeElement.tagName)) mikDegis(); });
  $('ayarKapat').onclick = () => closeSettings(false);
  $('varsayilan').onclick = () => { settings = K.Ayarlar.write(store, K.Ayarlar.defaults); applySettings(); paintSettings(); };
  $('devam').onclick = () => { setMenu(false); bakis.kilitle(); };
  $('yolaDon').onclick = () => { setMenu(false); input.don(); };
  $('lobiyeDon').onclick = () => { setMenu(false); if (session && session.isHost) session.game.toLobby(); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && settingsOpen) closeSettings(false); else if (e.key === 'Escape' && listeHal === 'ac') listeGoster(''); else if (e.key === 'Escape' && performance.now() - bakis.cikis > 400 && (screen === 'oyun' || screen === 'sonuc' || menuOpen)) setMenu(!menuOpen); });

  // Telefonda geri hareketi oyundan atmasın: menüyü açsın
  addEventListener('popstate', () => {
    if (settingsOpen) { closeSettings(true); return; }
    if (!session) { guarded = false; if (screen === 'bekle') $('vazgec').onclick(); return; }
    history.pushState(null, '');
    if (listeHal === 'ac') { listeGoster(''); return; }
    if (screen === 'oyun' || screen === 'sonuc') setMenu(!menuOpen);
    else if (screen === 'lobi') $('lobidenCik').onclick();
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden && session) keepAwake(true); });
  document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  document.addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('beforeunload', e => {
    if (session && session.isHost && session.links.size) { e.preventDefault(); e.returnValue = ''; }
  });
  addEventListener('pagehide', e => { if (!e.persisted) end(); });

  // ---------- Başlat ----------
  buildCars($('girisAraba'));
  buildCars($('lobiAraba'));
  for (const [mod, ad] of Object.entries(K.HARITALAR)) {
    const g = el('optgroup'); g.label = K.MODES[mod].ad;
    g.append(Object.assign(el('option', K.MODES[mod].ad + (ad.length ? ' · rastgele' : '')), { value: mod }), ...ad.map((_, i) => Object.assign(el('option', K.turAdi(mod + ':' + i)), { value: mod + ':' + i })));
    $('turSec').append(g);
  }
  for (const [id, m] of Object.entries(K.PICKS)) {
    const b = el('button', m.ad);
    b.type = 'button';
    b.dataset.v = id;
    b.onclick = () => { if (session && session.isHost) session.game.setPick(id); };
    $(K.LISTS[id] ? 'listeler' : 'modlar').append(b);
  }
  layout();
  applySettings();
  home();
  text('surumAd', 'Sürüm ' + (K.surum.ad || 'deneme'));
  // Yenilenmeden önce odaya giriyor ya da oda kuruyorduysa kaldığı yerden sürer
  const kalan = K.surum.kalanIs();
  if (kalan && kalan.kod.length === C.CODE_LEN) { if (kalan.is === 'gir') joinRoom(kalan.kod); else createRoom(kalan.kod); }
  // Sayfa eskiyse, kimse odaya girmeden yenilenir
  const surumBak = async () => { if (!session && screen === 'giris' && await K.surum.bak() && !session && screen === 'giris' && !$('kod').value) { if ($('ad').value.trim()) readName(); K.surum.yenile(); } }; // yazılan ad kaybolmasın
  surumBak();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) surumBak(); });
  paintSoundButtons();
  if ($('kod').value) $('kod').oninput();
  for (const b of K.devral()) if (b === $('girisForm')) b.onsubmit(new Event('submit')); else b.click(); // yüklenirken basılanlar
  document.addEventListener('DOMContentLoaded', () => { if (session && screen === 'lobi') drawInvite(); }); // QR kitaplığı sonradan gelir
  requestAnimationFrame(loop);

  // Testler oturuma buradan bakar; yayında kapalıdır
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__oyun = { get session() { return session; }, get screen() { return screen; }, renderer, input, sohbet, createRoom, joinRoom };
  }
})(window.K = window.K || {});



