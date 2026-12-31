// © 2026 KOD: Kings of Downtown. Tüm hakları saklıdır, izinsiz kullanılamaz (LISANS.txt). Üçüncü taraf parçalar: lisanslar.txt
// Oyunun bütün ayarları burada. Denge değiştirmek için başka dosyaya dokunmaya gerek yok.
(function (K) {
  'use strict';

  // Ölçü: 10 birim 1 metre. Hız: birim/sn x 0,36 = km/sa. Araba 4,4 m, son hız 190 km/sa, yol 19 m
  K.CFG = {
    KMS: 0.36,
    // Oyunun adı: NAME logodaki kısaltma, TAGLINE altındaki ve paylaşım metnindeki tam ad.
    // Değişirse index.html <title> ve manifest.webmanifest içindeki adı da değiştir.
    NAME: 'KOD',
    TAGLINE: 'Kings of Downtown',

    // Ağ protokolü değişirse artır: eski sayfası açık kalan oyuncu uyarı alır.
    PROTO: 28,
    ROOM_PREFIX: 'nab-oda-v1-',
    CODE_LEN: 5,
    CODE_ALPHABET: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
    MAX_PLAYERS: 12,

    // null iken PeerJS'in ücretsiz STUN/TURN sunucuları kullanılır (kart ya da hesap yok).
    // Başka bir sunucu eklemek istersen örnek:
    // ICE_SERVERS: [
    //   { urls: 'stun:stun.cloudflare.com:3478' },
    //   { urls: 'turn:ORNEK:3478', username: '...', credential: '...' }
    // ],
    ICE_SERVERS: null,

    // Zamanlama
    TICK: 1 / 120,          // fizik saniyede 120 adım: 120 Hz ekranda her kare yeni hesap
    SNAP_EVERY: 6,          // 120 / 6 = saniyede 20 durum paketi
    INPUT_EVERY: 4,         // saniyede 30 kontrol paketi
    INTERP_MS: 110,         // diğer arabalar bu kadar geçmişten çizilir (akıcılık için)
    INPUT_TIMEOUT: 90,      // bu kadar adım paket gelmezse araba gazı bırakır
    PEER_TIMEOUT_MS: 6000,  // bu süre ses çıkmayan oyuncu kopmuş sayılır
    KOPMA_MS: 4000,         // hattı kopan bu sürede dönerse arabasını kaybetmez, tur bozulmaz
    SEAT_KEEP_MS: 60000,    // kopan oyuncunun puanı bu süre saklanır

    // Tur
    COUNTDOWN: 3,
    RESULT: 10,
    PODIUM: 12,             // turnuva sonu ekranı
    RANK_PTS: [100, 75, 60, 50, 40, 30, 20, 10], // Parkur, Yüz Yüze ve Sumo'da sıraya göre puan

    // Hırsız Polis
    CHASE_TIME: 90,
    CAP_RADIUS: 130,
    CAP_TIME: 2.0,          // tek polisle yakalama süresi (sn)
    CAP_EXTRA: 0.5,         // her ek polis süreyi bu oranda hızlandırır
    CAP_DECAY: 0.3,         // uzaklaşınca göstergenin saniyede düşüşü
    COP_START: 1100,         // polisin hırsıza başlangıç uzaklığı; haritada görmediği için yakın başlar
    BOT_START: 2600,        // polis bot daha uzaktan gelir
    BOT_HUNT: [1, 2, 3, 2, 2, 1, 1, 1, 1, 1, 1], // polis sayısına göre doğrudan kovalayan bot
    BOT_KEEP: 3200,         // öteki botlar bu kadar uzakta bekler, hırsıza kaçacak yer kalır
    GORUS: 1400,            // polis hırsızı arada bina yoksa bu uzaklıktan görür (140 m)
    IZ_ARA: 0.2,            // görüş bu aralıkla yoklanır (sn)
    IZ_GEC: 0.6,            // gözden kaybolduktan sonra son görüldüğü yer bu gecikmeyle işaretlenir
    IZ_SURE: 7,             // işaretin solup kaybolma süresi
    GERILIM: 800,           // hırsız, bu kadar yaklaşan polisi kendi ekranında sezer (80 m)
    RAMAK: 0.5,             // gösterge buraya çıkıp boşalırsa hırsız ucuz kurtulmuştur
    SON_AN: 1.9,            // tur bitince sonuç tablosundan önceki kısa sahne (sn)
    PTS_SURVIVE: 50,      // dayanılan süreye göre 0-50
    PTS_ESCAPE: 50,         // süre sonuna kadar kaçana ek
    PTS_CATCH: 60,
    PTS_ASSIST: 30,

    // Parkur ve Yüz Yüze
    RACE_TIME: 900,         // yarış herkes bitirince biter; bu yalnız en uç sınır
    RACE_DNF_SURE: 30,      // sürücülerin yarısı bitirince kalanlara verilen süre
    F2F_DNF_SURE: 45,       // Yüz Yüze'de düşen geri döner, bir uçtan ötekine 18 saniye sürer
    RACE_LAST: 20,          // biri bitirdikten sonra bu süre hiç düğmeye basmayan, oyuncular bitirince de bot beklenmez
    RACE_IDLE: 120,         // kimse bitirmemişken hiç düğmeye basmayan bu kadar beklenir
    RACE_DNF: 5,
    STUCK_TIME: 2.5,        // duvara dayanıp kalan bu sürede kontrol noktasına döner
    F2F_LEGS: 10,           // Yüz Yüze: noktalar iki uçta sırayla gelir, bu kadarını ilk toplayan kazanır
    F2F_EN: 84,             // yolun eni: üç araba yan yana
    F2F_BOY: 2400,          // iki uç arasındaki açık yolun boyu
    F2F_DUS: 4,             // arabanın ortası kenarı bu kadar geçince düşer
    F2F_HAYALET: 2.5,       // uca dönen araba bu süre çarpışmaz: orası kalabalıktır
    KIL_BOSLUK: 15,         // Yüz Yüze: karşıdan gelenle arada kalan boşluk bundan azsa kıl payı (1,5 m)
    KIL_HIZ: 250,           // iki araba da en az bu hızda olmalı (90 km/sa)
    KIL_ARA: 10,            // aynı rakip bu süre geçmeden yeniden sayılmaz
    KIL_PUAN: 5,            // kıl payı başına ek puan
    KIL_EN: 3,              // en çok bu kadarı puan verir
    KARSI_UZAK: 2200,       // Yüz Yüze: karşıdan gelen bu uzaklıktan haber verilir (220 m)
    CP_R: 165,
    CP_END: 320,            // uç noktalar: bitiş çizgisini geçen araba meydan ortasına en çok bu kadar uzaktır
    FALL_TIME: 0.9,         // düşen araba bu süre sonra yola döner
    GHOST_TIME: 1.6,        // düşüp dönen araba bu süre çarpışmaz

    // Sumo
    SUMO_R: 500,            // platformun başlangıç yarıçapı
    SUMO_TIME: 60,
    SUMO_CALM: 8,           // bu saniyeden sonra platform küçülmeye başlar
    SUMO_HOLE: 0.3,         // Halka: ortadaki boşluk, yarıçapın oranı
    SUMO_CORE: 0.6,         // Parçalı: düşmeyen orta kısım
    SUMO_KAY: 0.8,          // Kayan: güvenli alanın kayma payı, 1 altı kaldıkça zemin yalnız kenardan erir
    SUMO_DROP: 10,          // ilk parça bu saniyede düşer
    SUMO_DROP_STEP: 3.5,
    SUMO_WARN: 3,           // düşmeden önce yanıp sönme süresi
    SUMO_VURUS: 60,         // bundan hızlı çarpan, rakibine vurmuş sayılır
    SUMO_VURAN: 3,          // vurduktan sonra bu sürede düşen rakip vurana yazılır
    SUMO_DUSUR: 5,          // düşürülen rakip başına ek puan
    SUMO_DUSUR_EN: 4,       // en çok bu kadarı puan verir: ek puan birinciliği geçmez
    V_SUMO: 230,
    GRIP_SUMO: 300,
    PUSH: 0.6,              // çarpışma sertliği
    PUSH_SUMO: 0.95,
    HIT_TIME: 0.45,         // darbe yiyen araba bu süre kayar
    RUB_TIME: 0.12,         // duvara sürten araba bu süre kayar
    AD_UZAK: 600,           // rakibin adı ancak bu kadar yaklaşınca görünür

    // Araç farkları K.SPECS tablosundadır.
    CAR_R: 19,              // duvara ve engele çarparken
    CAR_EN: 10.5,           // araba arabaya çarparken: yarı en
    CAR_BOY: 11.5,          // burun ve kuyruk dairelerinin ortaya uzaklığı
    CAR_YUK: 14,            // araba boyu; farkı bundan çok olan yükseklikte çarpışma olmaz
    V_RUNNER: 440,
    V_COP: [475, 460, 446, 440, 430, 422, 411, 408, 402, 399, 396], // polis sayısı arttıkça polis yavaşlar
    V_RACE: 528,
    TOP_SEHIR: 0.25,        // Hırsız Polis'te son hız farkının kalan payı: araba seçimi kovalamacayı bitirmesin
    TOP_SUMO: 0.5,
    V_PAD: 575,             // hızlandırıcının çıkaracağı en yüksek hız (207 km/sa)
    PAD_ITIS: 320,          // hızlandırıcının itişi: hız bir anda değil, üstünden geçerken artar
    V_RAMP: 440,            // rampa en az bu hızı verir, boşluk her zaman geçilir
    ACC: 84,                // lastiğin yere aktarabildiği en büyük çekiş (0,86 g)
    GUC: 15500,             // motor gücü / ağırlık: hız arttıkça çekiş güç / hız olur
    V_HAVA: 720,            // hava direncinin motoru yeneceği hız
    KORIDOR: 260,           // öndeki arabanın arkasındaki sakin havanın boyu (26 m)
    KORIDOR_HAVA: 0.4,      // koridorda hava direncinin azalan payı
    KORIDOR_HIZ: 0.045,     // koridorda son hıza eklenen pay
    BRAKE: 125,             // 100'den durma yaklaşık 31 metre
    BITIS_FREN: 300,        // çizgiyi geçen araba meydanda durur
    ROLL: 0.05,             // gaz bırakılınca hava ve lastik direnci
    MOTOR_FREN: 26,         // gaz bırakılınca motorun tuttuğu hız (saniyede)
    SURT: 0.32,             // gazsız dönerken lastiğin yediği hız, viraj kuvvetinin oranı
    SURT_GAZ: 0.49,         // aynı kayıp gaza basarken: virajda motor lastiğe yetişemez, araba yavaşlar
    V_REVERSE: 140,
    GRIP: 195,              // lastiğin viraj gücü: yarış lastiği, virajda yaklaşık 1,7 g
    GRIP_HIT: 0.2,          // darbe yiyen ya da duvara sürten arabada kalan tutunma
    REAR: 1.65,             // arka lastiğin öne göre tutunması: 1'in altı spin attırır
    ABS_LOAD: 0.3,          // frende yük kaymasının payı: ABS dört tekeri eşit tutar, araba savrulmaz
    EL_GRIP: 0.41,          // el freni: kilitli arka tekerlekte kalan tutunma
    EL_BRAKE: 62,          // el freninin yavaşlatması
    EL_SPIN: 1.4,           // el freniyle en hızlı dönüş (radyan/sn)
    EL_TUT: 1.05,           // el freni bırakılınca iki lastiğin yana tutunması: araba burnunun yönüne çekilir
    EL_ITIS: 1.5,           // o sırada gaza basılıysa öne çekiş (ACC katı); arabaya yeni hız katmaz
    EL_KAYIP: 0.2,          // yana giden hızdan yiten pay
    EL_DUMEN: 0.75,         // toparlanırken direksiyonun burnu en hızlı çevirişi (radyan/sn); hızlıyken normal viraj kadar
    EL_ACI: 0.1,            // bu açının altında normal lastik fiziği sürer (radyan)
    EL_ACI_EN: 2.2,         // araba bundan çok döndüyse toparlanma yok
    EL_SURE: 1.5,           // toparlanma en çok bu kadar sürer (sn)
    POWER_SLIDE: 0.25,      // tam gazda, güçlü ve az tutunan arabada
    FRONT_PULL: 0.07,       // önden çekişte gaza basılıyken ön lastiğin kaybettiği tutunma
    SOFT_GRIP: 0.7,         // çimde ve kumda kalan tutunma
    SOFT_SURT: 0.4,         // çim ve kum hızı yer (saniyede oranı)
    SOFT_TOP: 0.8,          // çimde ve kumda son hız
    GEARS: [0, 0.30, 0.51, 0.74, 0.94, 1.22], // vites değişen hızlar (V_RACE oranı): 57, 97, 141, 179 km/sa
    SHIFT: 0.14,            // vites geçişinin süresi (sn)
    SHIFT_CEKIS: 0.6,       // bu sürede kalan çekiş: araba itilmeye devam eder
    SLIP: 0.13,             // lastiğin kaymaya başladığı açı (radyan)
    LOCK: 0.5,              // yavaşken ön tekerleğin en büyük açısı
    WALL_ROLL: 150,         // duvara dayanmış arabada tekerleğin döndüğü hız
    LOAD: 0.0008,           // gaz ve frende yükün kayması
    LOAD_KES: 0.0014,       // gaz kesilince öne geçen yük: burun viraja girer
    KES_ARKA: 0.03,         // gaz kesilince motor freninin çeken arka lastikten yediği tutunma
    KES_HIZ: 280,           // bu hızda etki tamdır, yavaşken azdır
    AXLE: 13,               // araba merkezinden akslara uzaklık
    INERTIA: 110,           // dönmeye başlama ve durma ağırlığı
    SPIN: 4,                // en hızlı dönüş (radyan/sn)
    HIT_SPIN: 0.03,         // köşeden gelen darbenin savurması
    AIR_TURN: 0.8,
    STEER_RATE: 6,          // düğmeye basınca direksiyon 1/6 saniyede tam döner
    RAIL_SURT: 0.9985,      // bariyere sürtünürken her adımda kalan hız
    RAIL: 22,               // bariyerin araba merkezine payı
    GRAVITY: 98,
    JUMP: 95,
    V_BIG: 560,             // büyük atlayışın rampası
    JUMP_BIG: 185,
    LAND_SOFT_MIN: 380,     // görsel iniş hızı aralıkları
    LAND_SOFT_MAX: 560,
    LAND_HARD_MIN: 560,
    LAND_HARD_MAX: 800,
    LAND_BODY_SOFT: 0.025,
    LAND_BODY_MID: 0.08,
    LAND_BODY_MAX: 0.15,
    LAND_CAM_SOFT: 1.2,
    LAND_CAM_MID: 2.4,
    LAND_CAM_MAX: 4.0,
    LAND_CAM_TIME: 0.22,

    // Şehir
    BLOCKS: 6,
    BLOCK: 780,
    ROAD: 190,
    WALK: 40,
    ALLEY: 100
  };

  K.MODES = {
    kovalama: { ad: 'Hırsız Polis', bilgi: 'Bir hırsız kaçar, herkes kovalar. Süre dolana kadar dayan ya da yakala.' },
    parkur: { ad: 'Parkur', bilgi: 'Gökyüzünde kıvrılan altı pist: borular, spiraller, uzun atlayışlar. Bitişe ilk varan kazanır.' },
    yuzyuze: { ad: 'Yüz Yüze', bilgi: 'Dar yolda karşıdan gelenlere rağmen düşmeden karşıya geç. 10 noktayı ilk toplayan kazanır, her uçta araban değişir.' },
    sumo: { ad: 'Sumo', bilgi: 'Küçülen platformda birbirinizi itin. Son kalan kazanır.' }
  };
  // Turnuva: kısa turlar art arda gelir, son turda puanlar ikiye katlanır
  K.TOUR = ['parkur', 'sumo', 'kovalama', 'yuzyuze', 'sumo'];
  // Oyun listeleri: turlar sırayla oynanır, puanlar toplanır. 'mod' ya da 'mod:harita no'
  // Parkurda her pistin iki sabit düzeni var: tanınır, rekoru karşılaştırılır
  K.PIST_TOHUM = [[577, 53], [828, 204], [739, 544], [606, 169], [752, 82], [46, 479]];
  // İkinci düzenlerin kendi adı, pistler karışmasın
  K.PIST_ADI = ['Çift Rampa', 'Deniz Uçuşu', 'Yılan Yolu', 'Riskli Yol', 'Yarım Boru', 'Yüksek Dalış'];
  K.haritaAdi = map => { const i = K.PIST_TOHUM.findIndex(l => l[1] === map.seed); return (map.ad || '') + (map.mode === 'parkur' && i >= 0 ? ': ' + K.PIST_ADI[i] : ''); };
  K.HARITALAR = {
    parkur: ['Klasik', 'Büyük Atlayış', 'Kıvrım', 'Çatal', 'Boru Hattı', 'Kule'], yuzyuze: [],
    sumo: ['Yuvarlak', 'Halka', 'Parçalı', 'Kayan'], kovalama: ['Çarşı', 'Meydan', 'Sahil']
  };
  K.LISTE_EN = 12;
  K.LISTS = {
    turnuva: { ad: 'Turnuva', bilgi: 'Her tur başka mod.', liste: K.TOUR },
    yaris: { ad: 'Yarış Gecesi', bilgi: 'Altı pistin hepsi, arada karşı karşıya.', liste: ['parkur:0', 'parkur:4', 'parkur:2', 'yuzyuze', 'parkur:3', 'parkur:5', 'parkur:1'] },
    arena: { ad: 'Arena', bilgi: 'Dört platform, arada bir karşılaşma.', liste: ['sumo:0', 'sumo:3', 'yuzyuze', 'sumo:2', 'sumo:1'] },
    kacis: { ad: 'Büyük Kaçış', bilgi: 'Üç semtte kovalamaca, sonunda büyük atlayış.', liste: ['kovalama:0', 'kovalama:1', 'kovalama:2', 'parkur:1'] },
    ozel: { ad: 'Kendi Listem', bilgi: 'Turları sen seç, sırala.', liste: ['parkur', 'sumo', 'kovalama'] }
  };
  K.PICKS = Object.assign({}, K.LISTS, K.MODES);
  // Dışarıdan gelen listeyi ayıklar
  K.cleanListe = raw => (Array.isArray(raw) ? raw : []).filter(s => {
    const m = typeof s === 'string' && /^([a-z]{1,12})(?::(\d))?$/.exec(s);
    return m && Object.hasOwn(K.MODES, m[1]) && (m[2] === undefined || +m[2] < K.HARITALAR[m[1]].length);
  }).slice(0, K.LISTE_EN);
  K.turAdi = s => { const [m, h] = s.split(':'); return K.MODES[m].ad + (h === undefined ? '' : ' · ' + K.HARITALAR[m][h]); };

  K.cleanCode = s => String(s || '').toUpperCase().split('').filter(c => K.CFG.CODE_ALPHABET.includes(c)).join('').slice(0, K.CFG.CODE_LEN);
  // İlk beşin sırası değişmez: oyuncunun kayıtlı seçimi bu sayılardır
  K.VEHICLES = ['Hafif Spor', 'Kas', 'Sedan', 'SUV', 'Pikap', 'Spor GT', 'Ralli Spor', 'Süper Spor'];
  K.CEKIS = ['Arkadan itiş', 'Arkadan itiş', 'Önden çekiş', 'Dört çeker', 'Arkadan itiş', 'Arkadan itiş', 'Dört çeker', 'Arkadan itiş'];
  // Ağırlık, kalkış, motor gücü, son hız, tutuş, viraj ve fren çarpanları. on: çekişin ön tekerleğe giden payı
  // Sporlar yolda önde, aralarındaki fark huylarında. Ağırlar itişmede güçlü
  K.SPECS = [
    { weight: 0.78, accel: 1.02, guc: 0.97, top: 0.985, grip: 1.08, corner: 1.05, brake: 1.08, on: 0 },
    { weight: 1.10, accel: 0.96, guc: 1.10, top: 1.00, grip: 0.95, corner: 0.955, brake: 0.93, on: 0 },
    { weight: 1.00, accel: 0.95, guc: 0.90, top: 0.95, grip: 1.00, corner: 0.965, brake: 0.97, on: 1 },
    { weight: 1.28, accel: 0.96, guc: 0.82, top: 0.90, grip: 1.02, corner: 0.93, brake: 0.93, on: 0.5 },
    { weight: 1.45, accel: 0.93, guc: 0.84, top: 0.89, grip: 0.96, corner: 0.915, brake: 0.87, on: 0 },
    { weight: 0.98, accel: 0.99, guc: 1.15, top: 1.035, grip: 0.97, corner: 1.00, brake: 1.02, on: 0 },
    { weight: 0.96, accel: 1.20, guc: 1.04, top: 1.00, grip: 1.04, corner: 1.01, brake: 1.02, on: 0.4 },
    { weight: 0.88, accel: 1.08, guc: 1.12, top: 1.045, grip: 0.99, corner: 1.04, brake: 1.08, on: 0 }
  ];
  K.COLORS = ['#ff4b3e', '#ffc21a', '#29c7ac', '#ff7bbd', '#9b6bff', '#ff8a1f', '#5cc2ff', '#b5e04a', '#e8e4da', '#3f6bff', '#c98a4b', '#00b86b'];
  K.colorOf = id => K.COLORS[(id - 1) % K.COLORS.length];
})(window.K = window.K || {});
