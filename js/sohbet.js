// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Sesli sohbet. Mikrofonu açan, odadaki herkesi tek yönlü arar; dinleyen kendi sesini göndermeden cevaplar.
// Ses telefonlar arasında doğrudan gider. Kimin aranacağını hostun gönderdiği liste belirler.
(function (K) {
  'use strict';
  const quiet = fn => { try { return fn(); } catch (e) { /* kapanırken oluşan hatalar önemsiz */ } };
  const KIMLIK = /^[\w-]{4,80}$/;

  // Hostun listesi: [oyuncu no, bağlantı kimliği, mikrofon açık mı, oda sahibi susturdu mu, ping]
  K.cleanSohbet = l => !Array.isArray(l) ? [] : l.filter((q, i) => i < K.CFG.MAX_PLAYERS && Array.isArray(q) && Number.isInteger(q[0]) && q[0] > 0 && typeof q[1] === 'string' && KIMLIK.test(q[1]))
    .map(q => ({ id: q[0], peer: q[1], mik: q[2] === 1 && q[3] !== 1, sus: q[3] === 1, ping: Number.isFinite(q[4]) ? K.clamp(Math.round(q[4]), 0, 9999) : 0 }));

  // Konuşmaya yeten düşük bant, sessizken neredeyse sıfır
  K.sesSdp = sdp => String(sdp).replace(/a=fmtp:(\d+) ([^\r\n]*useinbandfec[^\r\n]*)/g, (m, n, o) => /maxaveragebitrate/.test(o) ? m : 'a=fmtp:' + n + ' ' + o + ';maxaveragebitrate=24000;usedtx=1;stereo=0');

  K.Sohbet = class {
    // cb: degisti(), hata(mesaj)
    constructor(store, cb) {
      this.store = store; this.cb = cb;
      this.hoparlor = store.get('hoparlor') !== 'kapali';
      this.mik = false;      // her girişte kapalı başlar
      this.bekliyor = false;
      this.akis = null;
      this.oturum = null;
      this.peer = null;
      this.giden = new Map(); // kimlik -> { call, at, kez }
      this.gelen = new Map(); // kimlik -> { call, ses }
      this.konusan = new Set();
      this.kisik = new Set(); // bu oyuncunun kendisi için susturdukları
      this.cagri = c => this.gelenCagri(c);
      document.addEventListener('visibilitychange', () => this.sustur());
      setInterval(() => this.adim(), 250);
      document.addEventListener('pointerup', () => this.yenidenCal(), true); // iPhone sesi ancak dokununca açar
    }

    baslat(oturum) { this.kapat(); this.oturum = oturum; this.kisik.clear(); this.susum = false; }
    kapat() {
      this.mikKapat();
      for (const k of [...this.gelen.keys()]) this.gelenBitir(k);
      if (this.peer) quiet(() => this.peer.off('call', this.cagri));
      this.peer = this.oturum = null; this.konusan.clear();
      this.cb.degisti();
    }

    async mikrofon(ac) {
      if (!ac) { this.mikKapat(); this.cb.degisti(); return; }
      if (this.mik || this.bekliyor || !this.oturum) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.cb.hata('Bu tarayıcı mikrofonu açamıyor.'); return; }
      if (this.susum) { this.cb.hata('Oda sahibi seni susturdu.'); return; }
      this.bekliyor = true; this.cb.degisti();
      const oturum = this.oturum;
      try {
        if (navigator.audioSession) quiet(() => { navigator.audioSession.type = 'play-and-record'; }); // iPhone oyun sesini tamamen susturmasın
        const akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
        if (this.oturum !== oturum || !oturum || this.susum) { for (const t of akis.getTracks()) t.stop(); return; } // izin beklenirken odadan çıkmış ya da susturulmuş
        this.akis = akis; this.mik = true;
        for (const t of akis.getAudioTracks()) t.onended = () => { this.mikKapat(); this.cb.degisti(); this.cb.hata('Mikrofon kapandı.'); };
        this.sustur();
        oturum.setMik(true);
      } catch (e) {
        this.cb.hata(e && e.name === 'NotFoundError' ? 'Mikrofon bulunamadı.' : e && e.name === 'NotReadableError' ? 'Mikrofonu başka bir uygulama kullanıyor.' : 'Mikrofon izni verilmedi. Tarayıcının site ayarlarından açabilirsin.');
      } finally { if (!this.akis) this.sesOturumu(); this.bekliyor = false; this.cb.degisti(); }
    }
    mikKapat() {
      if (this.akis) for (const t of this.akis.getTracks()) { t.onended = null; t.stop(); }
      if (this.akis) this.sesOturumu();
      this.akis = null;
      if (this.mik && this.oturum) quiet(() => this.oturum.setMik(false));
      this.mik = false;
      for (const q of this.giden.values()) quiet(() => q.call && q.call.close());
      this.giden.clear();
    }
    sesOturumu() { if (navigator.audioSession) quiet(() => { navigator.audioSession.type = 'auto'; }); }
    sustur() { if (this.akis) for (const t of this.akis.getAudioTracks()) t.enabled = !document.hidden; } // sekme arkadayken kimse dinleyemez

    hoparlorAyarla(ac) {
      this.hoparlor = ac; this.store.set('hoparlor', ac ? 'acik' : 'kapali');
      for (const q of this.gelen.values()) if (q.ses) { q.ses.muted = this.kapali(q.call.peer); if (ac) quiet(() => q.ses.play().catch(() => {})); }
      this.cb.degisti();
    }

    // Hoparlör kapalıysa ya da oyuncu o kişiyi susturduysa duyulmaz
    kapali(peer) { const x = this.liste().find(q => q.peer === peer); return !this.hoparlor || !!x && (x.sus || this.kisik.has(x.id)); }
    kisayim(id, v) { if (v) this.kisik.add(id); else this.kisik.delete(id); for (const q of this.gelen.values()) if (q.ses) q.ses.muted = this.kapali(q.call.peer); this.cb.degisti(); }

    liste() { return this.oturum ? this.oturum.sohbet : []; }

    gelenCagri(call) {
      if (!call || call.type !== 'media' || !this.oturum || !this.liste().some(q => q.peer === call.peer && !q.sus)) { quiet(() => call.close()); return; }
      this.gelenBitir(call.peer);
      const q = { call, ses: null };
      this.gelen.set(call.peer, q);
      call.on('stream', s => {
        const iz = s.getAudioTracks();
        if (!iz.length || this.gelen.get(call.peer) !== q || q.ses) return;
        q.ses = new Audio(); q.ses.autoplay = true; q.ses.playsInline = true; q.ses.muted = this.kapali(call.peer);
        q.ses.srcObject = new MediaStream(iz);
        quiet(() => q.ses.play().catch(() => { q.bekle = true; })); // tarayıcı dokunuş isterse sonraki adımda yeniden denenir
      });
      const bitti = () => { if (this.gelen.get(call.peer) === q) this.gelenBitir(call.peer); };
      call.on('close', bitti); call.on('error', bitti);
      quiet(() => call.answer(undefined, { sdpTransform: K.sesSdp }));
    }
    gelenBitir(k) {
      const q = this.gelen.get(k);
      if (!q) return;
      this.gelen.delete(k);
      if (q.ses) { q.ses.pause(); q.ses.srcObject = null; }
      quiet(() => q.call.close());
    }

    adim() {
      const o = this.oturum;
      if (!o || o.dead) return;
      if (o.peer !== this.peer) { // yeniden bağlanınca kimlik değişir
        if (this.peer) quiet(() => this.peer.off('call', this.cagri));
        this.peer = o.peer;
        if (this.peer) this.peer.on('call', this.cagri);
        for (const q of this.giden.values()) quiet(() => q.call && q.call.close());
        this.giden.clear();
      }
      const p = this.peer, t = performance.now(), l = this.liste(), ben = p && p.id;
      const susum = l.some(q => q.id === o.meId && q.sus);
      if (susum !== !!this.susum) { this.susum = susum; if (susum) this.mikKapat(); this.cb.degisti(); this.cb.hata(susum ? 'Oda sahibi seni susturdu.' : 'Yeniden konuşabilirsin.'); }
      for (const k of [...this.gelen.keys()]) if (!l.some(q => q.peer === k && q.mik)) this.gelenBitir(k);
      for (const [k, q] of [...this.giden]) if (!l.some(x => x.peer === k)) { quiet(() => q.call && q.call.close()); this.giden.delete(k); }
      // Tanışma sunucusu koptuysa ne aranabilir ne aranır: yalnız dinleyen de yeniden bağlanır
      if (p && !p.destroyed && p.disconnected && !o.isHost && t - (this.tazele || 0) > 5000) { this.tazele = t; quiet(() => p.reconnect()); }
      if (this.mik && p && !p.destroyed) {
        if (p.open && !p.disconnected) for (const x of l) if (x.peer !== ben) this.ara(x.peer, t);
      }
      this.konusanlar(l, ben);
    }
    ara(k, t) {
      let q = this.giden.get(k);
      const pc = q && q.call && q.call.peerConnection, hal = pc && pc.iceConnectionState;
      if (hal === 'connected' || hal === 'completed') { q.kez = 0; return; }
      if (q && t - q.at < 9000 + q.kez * 4000) return;
      if (q && q.kez >= 6) return;
      if (q) quiet(() => q.call && q.call.close());
      q = { call: null, at: t, kez: q ? q.kez + 1 : 0 };
      this.giden.set(k, q);
      q.call = quiet(() => this.peer.call(k, this.akis, { sdpTransform: K.sesSdp }));
      if (q.call) q.call.on('error', () => {});
    }

    yenidenCal() { if (this.hoparlor) for (const q of this.gelen.values()) if (q.bekle && q.ses) { q.bekle = false; quiet(() => q.ses.play().catch(() => { q.bekle = true; })); } }

    konusanlar(l, ben) {
      this.yenidenCal();
      const yeni = new Set();
      const duz = alicilar => alicilar.some(r => r.track && r.track.kind === 'audio' && (r.getSynchronizationSources() || []).some(s => s.audioLevel > 0.012));
      for (const x of l) {
        const q = this.gelen.get(x.peer), pc = q && q.call.peerConnection;
        if (pc && x.peer !== ben && quiet(() => duz(pc.getReceivers()))) (this.son = this.son || {})[x.id] = performance.now();
        if (this.son && performance.now() - this.son[x.id] < 700 && !x.sus && !this.kisik.has(x.id)) yeni.add(x.id); // kelime arasında yanıp sönmesin
      }
      const eski = this.konusan; this.konusan = yeni;
      const mik = l.map(q => q.id + (q.sus ? '!' : q.mik ? '+' : '-')).join();
      if (mik !== this.sonMik || eski.size !== yeni.size || [...yeni].some(i => !eski.has(i))) { this.sonMik = mik; this.cb.degisti(); }
    }
  };
})(window.K = window.K || {});