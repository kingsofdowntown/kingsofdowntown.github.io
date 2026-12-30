// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Bağlantı katmanı. Host telefon oyunu işletir, diğerleri ona WebRTC ile doğrudan bağlanır.
// PeerJS sunucusu sadece iki telefonu tanıştırır.
//
// Oyuncu -> host:  h (merhaba)  i (kontrol)  v (araba seçimi)  p (ping)  c (çıktım)
// Host -> oyuncu:  w (hoş geldin)  r (oyuncu listesi)  s (durum)  q (pong)  x (kapat)  k (sesli sohbet listesi)
(function (K) {
  'use strict';
  const C = K.CFG;

  const now = () => performance.now();
  const peerOptions = () => C.ICE_SERVERS ? { debug: 0, config: { iceServers: C.ICE_SERVERS } } : { debug: 0 };
  const send = (conn, msg) => {
    try { if (conn && conn.open) conn.send(msg); } catch (e) { /* bağlantı o anda kapanmış olabilir */ }
  };
  const quiet = fn => { try { fn(); } catch (e) { /* kapanırken oluşan hatalar önemsiz */ } };

  const ileri = (c, dt) => ({ x: c.x + c.vx * dt, y: c.y + c.vy * dt, a: c.a + c.w * dt, z: c.fall > 0 ? c.z + (c.offRoute < 1 ? c.vz * dt : 0) : c.z > 0 ? Math.max(0, c.z + c.vz * dt) : c.z });

  K.randomCode = function () {
    const n = C.CODE_ALPHABET.length, out = [];
    const buf = new Uint32Array(C.CODE_LEN);
    crypto.getRandomValues(buf);
    for (const v of buf) out.push(C.CODE_ALPHABET[v % n]);
    return out.join('');
  };
  K.cleanCode = s => String(s || '').toUpperCase().split('').filter(c => C.CODE_ALPHABET.includes(c)).join('').slice(0, C.CODE_LEN);

  // Sekme arka plandayken tarayıcı zamanlayıcıları yavaşlatır; worker'daki yavaşlamaz.
  function makeTicker(fn) {
    let worker = null, timer = 0;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000/120)'], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = fn;
      worker.onerror = () => { worker = null; if (!timer) timer = setInterval(fn, 1000 / 120); };
    } catch (e) {
      timer = setInterval(fn, 1000 / 120);
    }
    return () => { if (worker) worker.terminate(); clearInterval(timer); };
  }

  const gizli = s => typeof s === 'string' && s.length >= 16 && s.length <= 64 ? s : '';

  // ================= HOST =================
  // cb: onOpen(kod), onFail(mesaj), onRoster(), onSignal(bağlı mı)
  K.Host = class {
    constructor(name, veh, cb, kod) { // kod: sayfa yenilenince aynı oda yeniden açılır
      this.isHost = true;
      this.istenen = kod || '';
      this.cb = cb;
      this.game = new K.Game();
      this.me = this.game.addPlayer(name, veh);
      this.meId = this.me.id;
      this.links = new Set();   // { conn, pid, heard, born }
      this.tokens = new Map();  // gizli anahtar -> oyuncu no (kopan geri gelince tanımak için)
      this.leftAt = new Map();  // oyuncu no -> kopma zamanı
      this.cihazlar = new Map(); // oyuncu no -> cihaz anahtarı
      this.yasak = new Set();   // odadan atılanların anahtarları
      this.susan = new Set();   // herkes için susturulan oyuncular
      this.kopan = new Map();   // hattı yeni kopan oyuncu no -> an
      this.kilit = false;       // kilitliyken yeni oyuncu giremez
      this.code = '';
      this.input = K.NEUTRAL;
      this.inputAt = 0;
      this.sentRev = 0;
      this.acc = 0;
      this.last = now();
      this.dead = false;
      this.tries = 0;
      this.stopTicker = makeTicker(() => this.advance());
      this.sweeper = setInterval(() => this.sweep(), 1000);
      this.openPeer();
    }

    openPeer() {
      if (!window.Peer) { setTimeout(() => this.fail('Bağlantı kütüphanesi yüklenemedi. İnterneti kontrol edip sayfayı yenile.')); return; }
      const code = this.istenen || K.randomCode();
      const peer = this.peer = new window.Peer(C.ROOM_PREFIX + code, peerOptions());
      let opened = false;
      const guard = setTimeout(() => { if (!opened) this.fail('Tanışma sunucusuna ulaşılamadı. İnterneti kontrol edip tekrar dene.'); }, 15000);
      peer.on('open', () => {
        clearTimeout(guard);
        this.retry = 0;
        if (!opened) { opened = true; this.code = code; this.cb.onOpen(code); }
        this.cb.onSignal(true);
      });
      peer.on('connection', conn => this.accept(conn));
      peer.on('disconnected', () => {
        if (this.dead || peer.destroyed || !opened) return;
        // Oyundakiler etkilenmez; sadece yeni oyuncu giremez. Aralıkla yeniden dene.
        this.cb.onSignal(false);
        this.retry = Math.min((this.retry || 0) + 1, 6);
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => { if (!this.dead && !peer.destroyed && peer.disconnected) quiet(() => peer.reconnect()); }, 1000 * Math.pow(2, this.retry - 1));
      });
      peer.on('error', err => {
        if (this.dead || opened) return; // açıldıktan sonraki hatalar tek tek bağlantılara aittir
        clearTimeout(guard);
        quiet(() => peer.destroy());
        if (err.type === 'unavailable-id' && this.tries++ < 5) {
          // İstenen kodu sunucu henüz bırakmamış olabilir: biraz bekle, olmazsa yeni kod al
          if (this.istenen && this.tries > 3) this.istenen = '';
          setTimeout(() => { if (!this.dead) this.openPeer(); }, this.istenen ? 1500 : 0);
          return;
        }
        this.fail(err.type === 'browser-incompatible'
          ? 'Bu tarayıcı oyunu desteklemiyor. Chrome veya Safari ile aç.'
          : 'Oda kurulamadı. İnterneti kontrol edip tekrar dene.');
      });
    }

    fail(msg) {
      if (this.dead) return;
      this.close();
      this.cb.onFail(msg);
    }

    accept(conn) {
      if (this.links.size >= C.MAX_PLAYERS + 6) { conn.on('open', () => quiet(() => conn.close())); return; }
      const link = { conn, pid: 0, heard: now(), born: now() };
      this.links.add(link);
      conn.on('data', d => this.onData(link, d));
      conn.on('close', () => this.drop(link));
      conn.on('error', () => this.drop(link));
    }

    drop(link) {
      if (!this.links.delete(link)) return;
      quiet(() => link.conn.close());
      if (link.pid) {
        const p = this.game.players.get(link.pid); if (p) p.kopuk = true;
        this.kopan.set(link.pid, now()); // hemen düşürülmez: çoğu birkaç saniyede geri gelir
      }
    }

    refuse(link, why) {
      send(link.conn, { t: 'x', why, v: C.PROTO });
      setTimeout(() => this.drop(link), 800);
    }

    onData(link, m) {
      if (this.dead || !m || typeof m !== 'object' || !this.links.has(link)) return;
      link.heard = now();
      if (m.t === 'h') this.hello(link, m);
      else if (m.t === 'p') { send(link.conn, { t: 'q', at: m.at }); if (Number.isFinite(m.g)) link.ping = K.clamp(Math.round(m.g), 0, 9999); const mik = m.m === 1; if (link.mik !== mik) { link.mik = mik; if (link.pid) this.sohbetYay(); } }
      else if (!link.pid) return;
      else if (m.t === 'c') { // kendi isteğiyle çıktı: dönmesi beklenmez
        const pid = link.pid, p = this.game.players.get(pid);
        link.pid = 0; this.drop(link);
        if (p) { p.cikti = true; this.game.setOnline(pid, false); this.leftAt.set(pid, now()); }
      } else if (m.t === 'i') this.game.setInput(link.pid, m.k, m.i);
      else if (m.t === 'v') {
        // Paketler sırasız gelebilir: eski seçimi yok say
        if (!Number.isSafeInteger(m.n) || m.n <= (link.vehN || 0)) return;
        link.vehN = m.n;
        this.game.setVeh(link.pid, m.veh);
      }
    }

    hello(link, m) {
      if (link.pid) { this.welcome(link); return; }
      if (m.v !== C.PROTO) {
        this.refuse(link, 'surum');
        if (typeof m.v === 'number' && m.v > C.PROTO && this.cb.onEski) this.cb.onEski();
        return;
      }
      const token = gizli(m.token), cihaz = gizli(m.cihaz);
      if (!token) return;
      if (this.yasak.has(token) || cihaz && this.yasak.has(cihaz)) { this.refuse(link, 'atildi'); return; }

      const known = this.tokens.get(token);
      if (known && this.game.players.has(known)) {
        for (const other of [...this.links]) {
          if (other === link || other.pid !== known) continue;
          // Aynı oyuncu yeniden bağlandı ya da sekmeyi çoğalttı: eski bağlantı bırakılır
          other.pid = 0;
          this.refuse(other, 'baska');
        }
        const p = this.game.players.get(known);
        link.pid = known;
        this.leftAt.delete(known); this.kopan.delete(known);
        p.kopuk = p.cikti = false; p.input = K.NEUTRAL; p.inputTick = p.since = 0; // yeni sayfa adımları baştan sayar
        this.game.setName(known, m.name);
        this.game.setVeh(known, m.veh);
        this.game.setOnline(known, true);
      } else {
        if (this.kilit) { this.refuse(link, 'kilitli'); return; }
        this.game.makeRoomForHuman();
        if (this.game.dolu) {
          // Yer yoksa en uzun süredir kopuk olan oyuncunun yeri verilir
          const yeni = [...this.kopan.keys()], old = [...this.leftAt.keys(), ...yeni.filter(id => cihaz && this.cihazlar.get(id) === cihaz), ...yeni][0]; // önce uzun süredir kopuk olan
          if (old === undefined) { this.refuse(link, 'dolu'); return; }
          this.forget(old);
        }
        const p = this.game.addPlayer(m.name, m.veh);
        this.tokens.set(token, p.id);
        link.pid = p.id;
      }
      if (cihaz) {
        this.cihazlar.set(link.pid, cihaz);
        for (const [id, c] of this.cihazlar) if (c === cihaz && this.susan.has(id)) this.susan.add(link.pid); // yeni sekmeyle susturma aşılmaz
      }
      this.welcome(link);
    }

    welcome(link) {
      send(link.conn, { t: 'w', id: link.pid });
      send(link.conn, this.game.roster());
      send(link.conn, this.packet(link, this.game.snapshot()));
    }

    // Kimin mikrofonu açık, kime ses gönderilecek. Paket kaybolabilir, saniyede bir yinelenir
    get sohbet() {
      const l = this.code ? [[this.meId, C.ROOM_PREFIX + this.code, this.mik ? 1 : 0, 0, 0]] : []; // tanışma sunucusu kopunca peer.id boşalır
      for (const q of this.links) if (q.pid) l.push([q.pid, q.conn.peer, q.mik ? 1 : 0, this.susan.has(q.pid) ? 1 : 0, q.ping || 0]);
      return K.cleanSohbet(l);
    }
    sohbetYay() { const msg = { t: 'k', l: this.sohbet.map(q => [q.id, q.peer, q.mik ? 1 : 0, q.sus ? 1 : 0, q.ping]) }; for (const q of this.links) if (q.pid) send(q.conn, msg); }
    setMik(v) { this.mik = v; this.sohbetYay(); }

    // ----- Oda sahibinin yetkileri -----
    at(pid) {
      const p = this.game.players.get(pid);
      if (!p || pid === this.meId) return false;
      if (!p.bot) {
        for (const [tok, id] of this.tokens) if (id === pid) this.yasak.add(tok);
        if (this.cihazlar.has(pid)) this.yasak.add(this.cihazlar.get(pid));
        for (const l of [...this.links]) if (l.pid === pid) { l.pid = 0; this.refuse(l, 'atildi'); }
      }
      this.forget(pid);
      this.sohbetYay();
      return true;
    }
    affet() { this.yasak.clear(); }
    sustur(pid, v) {
      if (pid === this.meId || !this.game.players.has(pid)) return;
      const c = this.cihazlar.get(pid);
      for (const id of this.game.players.keys()) if (id === pid || c && this.cihazlar.get(id) === c) { if (v) this.susan.add(id); else this.susan.delete(id); }
      if (!v) for (const [id, q] of this.cihazlar) if (c && q === c) this.susan.delete(id);
      this.sohbetYay();
    }

    packet(link, snap) {
      const p = this.game.players.get(link.pid);
      return Object.assign({}, snap, { ak: p ? this.game.ack(p) : 0 });
    }

    forget(pid) {
      this.leftAt.delete(pid); this.kopan.delete(pid);
      this.game.remove(pid);
      for (const [tok, id] of [...this.tokens]) if (id === pid) this.tokens.delete(tok);
    }

    sweep() {
      const t = now();
      if (t - this.last > 1500) return; // telefon yeni uyandı, süreler bayat
      for (const link of [...this.links]) {
        // Tanışma aşaması yavaş ağda uzun sürebilir, ona ayrı süre tanı
        if (link.pid ? t - link.heard > C.PEER_TIMEOUT_MS : t - link.born > 16000) this.drop(link);
      }
      this.sohbetYay();
      for (const [pid, at] of [...this.kopan]) if (t - at >= C.KOPMA_MS) { this.kopan.delete(pid); this.game.setOnline(pid, false); this.leftAt.set(pid, at); }
      for (const [pid, at] of [...this.leftAt]) {
        if (t - at >= C.SEAT_KEEP_MS) this.forget(pid);
      }
    }

    advance() {
      if (this.dead) return;
      const t = now();
      const gap = t - this.last;
      this.last = t;
      // Telefon uykudan dönünce herkesi "sessiz kaldı" diye atma
      if (gap > 1500) for (const l of this.links) l.heard = t;
      this.acc = Math.min(this.acc + gap / 1000, 0.25);
      while (this.acc >= C.TICK) {
        this.acc -= C.TICK;
        const g = this.game;
        // Ekran çizilmiyorsa (sekme arkada) araba son tuşla gitmeye devam etmesin
        g.setInput(this.meId, this.me.inputTick + 1, t - this.inputAt > 750 ? K.NEUTRAL : this.input);
        g.tick(C.TICK);
        const every = g.phase === 'lobi' ? 30 : C.SNAP_EVERY;
        if (g.tickNo % every === 0) this.broadcast();
      }
      if (this.sentRev !== this.game.rev) {
        this.sentRev = this.game.rev;
        const msg = this.game.roster();
        for (const l of this.links) if (l.pid) send(l.conn, msg);
        this.cb.onRoster();
      }
    }

    broadcast() {
      if (!this.links.size) return;
      const snap = this.game.snapshot();
      for (const l of this.links) {
        if (!l.pid) continue;
        const dc = l.conn.dataChannel;
        if (dc && dc.bufferedAmount > 32768) continue; // hattı tıkalı oyuncuya eski durum yığma
        send(l.conn, this.packet(l, snap));
      }
    }

    // ----- Ekranın kullandığı arayüz (Client ile aynı) -----
    setInput(i) { this.input = i; this.inputAt = now(); }
    setVeh(v) { this.game.setVeh(this.meId, v); }
    setBotCount(v) { return this.game.setBotCount(v); }
    setSinir(v) { return this.game.setSinir(v); }
    get roster() { return this.game.roster(); }

    frame() {
      this.advance();
      const g = this.game, ahead = g.phase === 'oyun' ? this.acc : 0;
      const cars = [];
      for (const p of g.players.values()) {
        const c = p.car;
        if (c) cars.push(Object.assign({}, c, { id: p.id }, ileri(c, ahead)));
      }
      return {
        round: g.round, phase: g.phase, mode: g.mode, left: g.left, runnerId: g.runnerId, cap: g.cap, dnf: Math.ceil(g.dnf), solo: g.solo,
        map: g.map, time: g.time + this.acc, el: g.elapsed + ahead, cars, dusen: g.dusenler, kil: g.kilPaylari, stale: false, ping: 0
      };
    }

    close() {
      if (this.dead) return;
      this.dead = true;
      for (const l of this.links) send(l.conn, { t: 'x', why: 'kapandi' });
      this.stopTicker();
      clearInterval(this.sweeper);
      clearTimeout(this.retryTimer);
      const peer = this.peer;
      setTimeout(() => quiet(() => peer && peer.destroy()), 300);
    }
  };

  // ================= OYUNCU =================
  // cb: onJoin(), onFail(mesaj), onRoster(), onLost(kopuk mu), onWait(mesaj)
  const REASONS = {
    dolu: 'Oda dolu. Kurucu oyuncu sınırını artırabilir ya da biri çıkınca girebilirsin.',
    surum: 'Oyunun yeni sürümü çıktı. Odadaki herkes sayfayı yenilesin, sonra tekrar deneyin.',
    kapandi: 'Odayı kuran kişi oyunu kapattı.',
    atildi: 'Oda sahibi seni odadan çıkardı.',
    kilitli: 'Oda kilitli. Oda sahibinden kilidi açmasını iste.',
    baska: 'Bu oyuncu başka bir sekmede açıldı. Oyuna oradan devam et.'
  };

  K.Client = class {
    constructor(code, name, veh, token, cb) {
      this.isHost = false;
      this.cb = cb;
      this.code = code;
      this.name = name;
      this.veh = veh;
      this.token = token;
      this.meId = 0;
      this.roster = { list: [], pick: 'turnuva', res: null, tur: null, liste: null };
      this.rev = 0;
      this.sohbet = [];
      this.mik = false;
      this.input = K.NEUTRAL;
      this.dead = false;
      this.joined = false;
      this.lost = false;
      this.attempt = 0;
      this.vehN = 0;
      this.badSince = 0;   // ilk başarısız denemenin zamanı
      this.ping = 0;
      this.tick = 0;       // oyuncunun kendi adım sayacı, hiç geri gitmez
      this.reset();
      this.acc = 0;
      this.last = now();
      this.beat = setInterval(() => this.pulse(), 1000);
      this.connect();
    }

    reset() {
      this.snaps = [];
      this.lastN = 0;
      this.offset = null;
      this.pred = null;
      this.hist = [];
      this.err = { x: 0, y: 0, a: 0 };
    }

    connect() {
      if (this.dead) return;
      if (!window.Peer) { setTimeout(() => this.fail('Bağlantı kütüphanesi yüklenemedi. İnterneti kontrol edip sayfayı yenile.')); return; }
      const mine = ++this.attempt;
      const fresh = () => !this.dead && mine === this.attempt;
      if (this.peer) quiet(() => this.peer.destroy());
      this.conn = null;
      this.startedAt = now();
      const peer = this.peer = new window.Peer(peerOptions());
      peer.on('open', () => {
        if (!fresh() || this.conn) return;
        const conn = this.conn = peer.connect(C.ROOM_PREFIX + this.code, { reliable: false, serialization: 'json' });
        conn.on('open', () => { if (fresh()) { this.heard = now(); this.hello(); } });
        conn.on('data', d => { if (fresh()) this.onData(d); });
        conn.on('close', () => { if (fresh()) this.retry(); });
        conn.on('error', () => { if (fresh()) this.retry(); });
      });
      peer.on('error', err => {
        if (!fresh()) return;
        if (err.type === 'browser-incompatible') this.fail('Bu tarayıcı oyunu desteklemiyor. Linki Chrome veya Safari ile aç.');
        else if (err.type === 'peer-unavailable' && !this.joined) {
          // Kurucunun telefonu o an kopmuş olabilir: hemen pes etme
          this.noRoom = true;
          this.cb.onWait('Oda aranıyor…');
          this.retry();
        }
        else if (this.welcomed) return; // tanışma sunucusu koptu ama oyun bağlantısı sürüyor
        else this.retry();
      });
    }

    retry() {
      if (this.dead || this.waiting) return;
      this.welcomed = false;
      this.setLost(this.joined);
      const t = now();
      if (!this.badSince) this.badSince = t;
      // Oyundayken kopan, yeri saklandığı sürece dener
      if (t - this.badSince > (this.joined ? C.SEAT_KEEP_MS : this.noRoom ? 15000 : 30000)) {
        this.fail(this.joined ? 'Bağlantı koptu ve geri gelmedi.'
          : this.noRoom ? 'Bu kodla açık bir oda yok. Kodu kontrol et ya da arkadaşından yeni link iste.'
          : 'Odaya bağlanılamadı. Bazı ağlar doğrudan bağlantıyı engeller: Wi-Fi yerine mobil veri (ya da tersi) ile dene.');
        return;
      }
      this.waiting = setTimeout(() => { this.waiting = 0; this.connect(); }, 1500);
    }

    setLost(v) { if (this.lost !== v) { this.lost = v; this.cb.onLost(v); } }

    pulse() {
      if (this.dead || this.waiting) return;
      const t = now();
      // Sayfa uyuduysa bayat süreye bakıp hemen koparma, bir tur bekle
      const slept = t - (this.lastPulse || t) > 4000;
      this.lastPulse = t;
      if (this.welcomed) {
        send(this.conn, { t: 'p', at: Math.round(t), m: this.mik ? 1 : 0, g: Math.round(this.ping) });
        if (!slept && t - this.heard > C.PEER_TIMEOUT_MS) this.retry();
      } else {
        this.hello();
        if (!slept && t - this.startedAt > 14000) this.retry();
      }
    }

    hello() { send(this.conn, { t: 'h', v: C.PROTO, name: this.name, veh: this.veh, token: this.token, cihaz: this.cb.cihaz || '' }); }

    fail(msg, why) {
      if (this.dead) return;
      this.close();
      this.cb.onFail(msg, why);
    }

    onData(m) {
      if (!m || typeof m !== 'object') return;
      this.heard = now();
      if (m.t === 'w') {
        if (this.welcomed) return;
        this.welcomed = true;
        this.badSince = 0;
        this.noRoom = false;
        this.meId = m.id;
        this.rev = 0;
        this.reset();
        this.setLost(false);
        if (!this.joined) { this.joined = true; this.cb.onJoin(); }
      } else if (m.t === 'r') {
        // Paketler sırasız gelebilir: eski listeyi yok say
        if (!Array.isArray(m.list) || m.rev < this.rev) return;
        this.rev = m.rev;
        const liste = K.cleanListe(m.liste);
        this.roster = { sinir: Number.isInteger(m.sinir) ? K.clamp(m.sinir, 2, C.MAX_PLAYERS) : C.MAX_PLAYERS, list: m.list, pick: m.pick, res: m.res, tur: m.tur, liste: liste.length ? liste : null };
        this.cb.onRoster();
      } else if (m.t === 's') {
        if (this.welcomed && Array.isArray(m.c)) this.onSnap(m);
      } else if (m.t === 'q') {
        const p = now() - m.at;
        if (p >= 0 && p < 10000) this.ping = this.ping ? this.ping * 0.7 + p * 0.3 : p;
      } else if (m.t === 'k') {
        this.sohbet = K.cleanSohbet(m.l);
      } else if (m.t === 'x') {
        this.fail(m.why === 'surum' && m.v < C.PROTO ? 'Oda yeni sürüme geçiyor. Birkaç saniye sonra tekrar dene.' : REASONS[m.why] || 'Oda bağlantıyı kapattı.', m.why);
      }
    }

    onSnap(m) {
      if (m.n <= this.lastN) return;
      this.lastN = m.n;
      const d = now() - m.T;
      if (this.offset === null || d < this.offset || d - this.offset > 500) this.offset = d;
      else this.offset += (d - this.offset) * 0.02;

      if (!this.map || this.mapSeed !== m.sd || this.mapMode !== m.md) {
        if (!K.MODES[m.md]) return;
        this.map = K.makeMap(m.md, m.sd);
        this.mapSeed = m.sd;
        this.mapMode = m.md;
      }
      const s = Object.assign({}, m, { cars: m.c.map(K.unpackCar), du: K.cleanDusen(m.du), kp: K.cleanKil(m.kp) });
      const prev = this.snaps[this.snaps.length - 1];
      if (prev && prev.rd !== s.rd) { this.snaps = []; this.pred = null; this.hist = []; }
      this.snaps.push(s);
      if (this.snaps.length > 40) this.snaps.shift();
      this.reconcile(s);
    }

    vmax(s) {
      return K.carSpeed(s.md, s.ru === this.meId, s.cars.filter(c => c.id !== s.ru).length);
    }

    // Hostun onayladığı durumdan başla, henüz onaylanmamış kontrolleri tekrar oyna
    reconcile(s) {
      const mine = s.cars.find(c => c.id === this.meId);
      if (!mine) { this.pred = null; this.hist = []; return; }
      const old = this.pred;
      this.hist = this.hist.filter(h => h.k > s.ak);
      const car = Object.assign({}, mine);
      if (s.ph === 'oyun') {
        const v = this.vmax(s);
        this.hist.forEach((h, i) => K.stepCar(car, h.i, v, this.map, C.TICK, s.T / 1000 + (i + 1) * C.TICK, s.el + i * C.TICK));
      }
      this.pred = car;
      if (old) {
        const dx = old.x + this.err.x - car.x, dy = old.y + this.err.y - car.y;
        // Küçük farkı yumuşat, ışınlanma gibi büyük farkı doğrudan göster
        if (dx * dx + dy * dy < 140 * 140 && !old.fall === !car.fall) {
          this.err = { x: dx, y: dy, a: K.angDiff(old.a + this.err.a, car.a) };
        } else this.err = { x: 0, y: 0, a: 0 };
      }
    }

    step() {
      const s = this.snaps[this.snaps.length - 1];
      this.tick++;
      const i = this.input;
      if (this.pred && s) {
        this.hist.push({ k: this.tick, i });
        if (this.hist.length > 180) this.hist.shift();
        if (s.ph === 'oyun') {
          const n = this.hist.length;
          K.stepCar(this.pred, i, this.vmax(s), this.map, C.TICK, s.T / 1000 + n * C.TICK, s.el + (n - 1) * C.TICK);
        }
      }
      if (this.tick % C.INPUT_EVERY === 0 && this.welcomed && s && s.ph !== 'lobi') {
        send(this.conn, { t: 'i', k: this.tick, i });
      }
    }

    setInput(i) { this.input = i; }
    setMik(v) { this.mik = v; send(this.conn, { t: 'p', at: Math.round(now()), m: v ? 1 : 0 }); }
    setVeh(v) { this.veh = v; send(this.conn, { t: 'v', veh: v, n: ++this.vehN }); }

    frame() {
      const t = now();
      const dt = Math.min((t - this.last) / 1000, 0.25);
      this.last = t;
      this.acc += dt;
      while (this.acc >= C.TICK) { this.acc -= C.TICK; this.step(); }

      const s = this.snaps[this.snaps.length - 1];
      if (!s) return null;
      const k = Math.exp(-10 * dt);
      this.err.x *= k; this.err.y *= k; this.err.a *= k;

      const cars = this.interpolate(t - this.offset - C.INTERP_MS);
      const me = this.pred, ahead = s.ph === 'oyun' ? this.acc : 0;
      if (me) {
        const o = ileri(me, ahead), c = Object.assign({}, me, o, { id: this.meId, x: o.x + this.err.x, y: o.y + this.err.y, a: o.a + this.err.a });
        const i = cars.findIndex(o => o.id === this.meId);
        if (i >= 0) cars[i] = c; else cars.push(c);
      }
      const age = Math.max(0, (t - this.offset - s.T) / 1000);
      // İzleyenin tahmini yok: dünya, gördüğü arabalarla aynı andan gösterilir
      const ileriSn = me ? this.hist.length * C.TICK + this.acc : K.clamp(t - this.offset - C.INTERP_MS - s.T, -500, 150) / 1000;
      return {
        round: s.rd, phase: s.ph, mode: s.md, left: Math.max(0, s.ph === 'oyun' && s.solo && s.md === 'kovalama' ? s.tl : s.tl - Math.min(age, 1)),
        runnerId: s.ru, cap: s.cap, dnf: Number.isFinite(s.dn) ? s.dn : 0, solo: !!s.solo, map: this.map,
        time: s.T / 1000 + ileriSn,
        el: Math.max(0, s.el + (s.ph === 'oyun' ? ileriSn : 0)), cars, dusen: s.du, kil: s.kp,
        stale: this.lost || t - this.heard > 1500, ping: this.ping
      };
    }

    interpolate(at) {
      const list = this.snaps;
      let i = list.length - 1;
      while (i > 0 && list[i].T > at) i--;
      const a = list[i], b = list[i + 1];
      if (!b || at <= a.T) {
        // Yeni paket gecikti: en fazla 150 ms düz devam ettir
        const x = a.ph === 'oyun' ? K.clamp((at - a.T) / 1000, 0, 0.15) : 0;
        return a.cars.map(c => Object.assign({}, c, ileri(c, x)));
      }
      const f = (at - a.T) / (b.T - a.T);
      return a.cars.map(c => {
        const d = b.cars.find(o => o.id === c.id);
        if (!d || Math.hypot(d.x - c.x, d.y - c.y) > 300) return Object.assign({}, c);
        return Object.assign({}, d, {
          x: c.x + (d.x - c.x) * f, y: c.y + (d.y - c.y) * f, z: c.z + (d.z - c.z) * f, a: c.a + K.angDiff(d.a, c.a) * f
        });
      });
    }

    close(cikti) { // cikti: oyuncu kendi çıktı
      if (this.dead) return;
      this.dead = true;
      clearInterval(this.beat);
      clearTimeout(this.waiting);
      if (cikti) send(this.conn, { t: 'c' }); else quiet(() => this.conn && this.conn.close()); // mesaj gitsin diye hat aşağıda kapanır
      const peer = this.peer;
      setTimeout(() => quiet(() => peer && peer.destroy()), 200);
    }
  };
})(window.K = window.K || {});
