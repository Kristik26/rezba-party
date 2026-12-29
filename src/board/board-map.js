/**
 * Asymetrické souostroví ve stylu Pummel Party — 4 oddělené ostrovy + volitelné boční okruhy + středový most!
 * Celkem 76 políček (ID 0–75, souvislé indexování BOARD_TILES[id]):
 * - Hlavní kostra (0–33, 34 políček):
 *     Jižní přístav (Start 0) → JZ křižovatka (4) → Západní rozcestí (8) → Brána pevnosti (11)
 *     → Severní hřeben (15..19) → Chrámová brána (21) → Východní rozcestí (25)
 *     → JV zátoka (27..32) → návrat ke Startu (0)
 * - Volitelný okruh #1 — JZ Pirátský poloostrov (4 → 34..43 → 8, 10 políček kolem Pirátské hospody)
 * - Volitelný okruh #2 — SZ Ostrov pevnosti (11 → 44..53 → 15, 10 políček kolem Věže kostlivců)
 * - Středová zkratka pod Sopkou (8 → 54..59 → 25, 6 políček — prořezává střed mapy napříč!)
 * - Volitelný okruh #3 — Východní Chrámový ostrov (21 → 60..71 → 25, 12 políček kolem Mayské pyramidy)
 * - JV most přes lagunu (27 → 72..74 → 32, 3 políčka)
 * - Samostatný Hřbitov (ID 75) mimo cestu (0 příchozích cest, jediný východ zpět na 17)
 */
export const TILE_TYPES = {
  start:     { label: "Start",        color: 0xf8fafc, rim: 0x0284c7, emoji: "🚩" },
  keys:      { label: "+5 klíčů",     color: 0xfde047, rim: 0xb45309, emoji: "🔑" },
  pain:      { label: "-6 HP",        color: 0xef4444, rim: 0x7f1d1d, emoji: "☠️" },
  item:      { label: "Předmět",      color: 0xa855f7, rim: 0x581c87, emoji: "🎁" },
  chaos:     { label: "Chaos!",       color: 0xf97316, rim: 0x9a3412, emoji: "🌋" },
  heal:      { label: "+10 HP",       color: 0x22c55e, rim: 0x14532d, emoji: "💚" },
  branch:    { label: "Křižovatka",   color: 0x06b6d4, rim: 0x155e75, emoji: "🧭" },
  cannon:    { label: "Dělo (-8 🔑)", color: 0x0ea5e9, rim: 0x0c4a6e, emoji: "🚀" },
  duel:      { label: "Souboj!",      color: 0xbe123c, rim: 0xfda4af, emoji: "⚔️" },
  reaper:    { label: "Smrtka",       color: 0x334155, rim: 0xc084fc, emoji: "💀" },
  graveyard: { label: "Hřbitov",      color: 0x1e293b, rim: 0x4ade80, emoji: "🪦" },
};

export const GRAVEYARD_TILE_ID = 75;

const CANNON_TARGETS = {
  2: 18,
  18: 2,
  38: 65,
  65: 38,
  48: 30,
  30: 48,
};

function lerpPt(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function makeChain(pts, types, biome, { startId, closed = false, isBridgeFlags = [], baseY = 0.56 }) {
  return pts.map((p, i) => ({
    id: startId + i,
    x: Number(p[0].toFixed(2)),
    y: Number((typeof baseY === "function" ? baseY(i, p) : baseY).toFixed(2)),
    z: Number(p[1].toFixed(2)),
    type: types[i],
    biome,
    next: i === pts.length - 1 ? (closed ? [startId] : []) : [startId + i + 1],
    branchLabels: null,
    cannonTarget: null,
    isBridge: Boolean(isBridgeFlags[i]),
  }));
}

export const BOARD_TILES = (() => {
  // 1) Hlavní kostra (0–33, 34 políček)
  const mainPts = [
    [0.0, 29.0],     // 0 Start (Přístav)
    [-5.2, 28.6],    // 1
    [-10.4, 27.0],   // 2 Cannon -> 18
    [-14.6, 23.8],   // 3
    [-16.2, 18.6],   // 4 JZ křižovatka -> [5, 34]
    [-15.2, 13.4],   // 5
    [-14.8, 8.6],    // 6 Bonus / chest
    [-15.8, 4.0],    // 7
    [-17.2, -0.8],   // 8 Západní rozcestí -> [9, 54] (návrat z JZ okruhu)
    [-16.2, -5.8],   // 9
    [-14.8, -10.8],  // 10
    [-12.6, -15.4],  // 11 Brána pevnosti -> [12, 44]
    [-8.4, -18.8],   // 12
    [-3.4, -20.8],   // 13 Bonus / chest
    [2.0, -21.2],    // 14
    [7.4, -20.6],    // 15 (návrat ze SZ pevnostního okruhu)
    [12.4, -18.8],   // 16
    [16.2, -15.4],   // 17 (vstup ze Hřbitova 75)
    [18.2, -10.8],   // 18 Cannon -> 2
    [18.8, -5.8],    // 19 Bonus / chest
    [18.2, -0.8],    // 20
    [17.6, 4.2],     // 21 Chrámová brána -> [22, 60]
    [15.8, 8.8],     // 22
    [14.8, 13.6],    // 23
    [15.4, 18.4],    // 24 Bonus / chest
    [17.4, 22.8],    // 25 (návrat ze středové zkratky i Východního ostrova? Posuneme!)
  ];

  // Přesně laděné pozice kolem všech 4 ostrovů a středové zkratky pod sopkou (0, -7):
  const spinePts = [
    // Jižní přístav (0–4)
    [0.0, 29.0],     // 0 Start
    [-4.8, 28.6],    // 1
    [-9.6, 27.2],    // 2 Cannon -> 18
    [-13.8, 24.4],   // 3
    [-15.8, 19.6],   // 4 JZ křižovatka -> [5, 34] (okruh kolem Pirátské hospody)
    // Vnitřní západ (5–8)
    [-14.6, 14.4],   // 5
    [-14.2, 9.6],    // 6 Bonus / chest
    [-14.8, 4.8],    // 7
    [-15.6, 0.2],    // 8 Západní rozcestí -> [9, 54] (návrat z JZ okruhu + středová cesta!)
    // SZ sopečná římsa (9–11)
    [-15.2, -4.8],   // 9
    [-14.0, -9.8],   // 10
    [-12.2, -14.6],  // 11 Brána pevnosti -> [12, 44] (okruh kolem Pevnosti)
    // Severní hřeben nad sopkou (12–17)
    [-7.8, -17.6],   // 12
    [-2.8, -19.2],   // 13 Bonus / chest
    [2.4, -19.2],    // 14
    [7.4, -17.8],    // 15 (návrat ze SZ okruhu pevnosti)
    [11.8, -15.2],   // 16
    [15.4, -11.6],   // 17 (napojení ze Hřbitova 75!)
    // Východní strana kolem chrámu (18–25)
    [16.8, -6.8],    // 18 Cannon -> 2
    [17.4, -2.0],    // 19 Bonus / chest
    [17.6, 2.8],     // 20
    [18.2, -12.0],   // PLACEHOLDER replaced below
  ];
  void mainPts;
  void spinePts;

  const cleanSpine = [
    // 0–4: Jižní přístav (harbor)
    [0.0, 29.0],     // 0 Start
    [-4.8, 28.6],    // 1
    [-9.6, 27.2],    // 2 Cannon -> 18
    [-13.8, 24.4],   // 3
    [-16.0, 19.6],   // 4 BRANCH -> [5, 34] (JZ Pirátský poloostrov)

    // 5–8: Západní pobřeží
    [-14.6, 14.6],   // 5
    [-13.8, 9.8],    // 6 Bonus / chest
    [-14.4, 5.0],    // 7
    [-15.2, 0.2],    // 8 BRANCH -> [9, 54] (Středová cesta pod sopkou) + návrat JZ okruhu!

    // 9–11: Cesta k Pevnosti
    [-14.6, -4.8],   // 9
    [-13.6, -9.8],   // 10
    [-11.8, -14.6],  // 11 BRANCH -> [12, 44] (SZ Ostrov pevnosti)

    // 12–16: Severní hřeben nad sopkou
    [-7.4, -18.2],   // 12
    [-2.4, -19.8],   // 13 Bonus / chest
    [2.8, -19.8],    // 14
    [7.8, -18.2],    // 15 (návrat ze SZ Ostrova pevnosti)
    [12.2, -15.4],   // 16

    // 17–21: Cesta k Chrámové bráně
    [15.8, -11.8],   // 17 (návrat ze Hřbitova 75)
    [17.4, -7.2],    // 18 Cannon -> 2
    [17.8, -2.4],    // 19 Bonus / chest
    [17.6, 2.4],     // 20
    [17.2, 7.2],     // 21 BRANCH -> [22, 60] (Východní Chrámový ostrov)

    // 22–26: Východní strana hlavního ostrova
    [16.2, 11.8],    // 22
    [15.4, 16.4],    // 23
    [14.8, 21.0],    // 24 Bonus / chest
    [13.6, 25.4],    // 25 (návrat ze středové cesty 54..59 i Východního ostrova 60..71) — wait, check position!
    [11.0, 28.4],    // 26
    [7.2, 29.8],     // 27 BRANCH -> [28, 72] (JV most přes lagunu)
    [3.8, 30.8],     // 28 — tighten SE return properly!
  ];
  void cleanSpine;

  // Čisté, ručně vybalancované souřadnice pro 4 ostrovy bez jediného křížení!
  const S = [
    // 0–4: Jižní přístav
    [0.0, 29.5],     // 0 Start
    [-5.0, 29.2],    // 1
    [-10.0, 28.0],   // 2 Cannon -> 18
    [-14.6, 25.4],   // 3
    [-16.8, 20.6],   // 4 BRANCH -> [5, 34] (JZ Pirátský poloostrov)

    // 5–8: Západní strana hlavního ostrova
    [-15.2, 15.6],   // 5
    [-14.4, 10.6],   // 6 Bonus
    [-14.6, 5.6],    // 7
    [-15.0, 0.8],    // 8 BRANCH -> [9, 54] (Středová cesta pod sopkou)

    // 9–11: Vnitřní SZ
    [-14.6, -4.4],   // 9
    [-13.4, -9.6],   // 10
    [-11.2, -14.4],  // 11 BRANCH -> [12, 44] (SZ Ostrov pevnosti)

    // 12–16: Severní hřeben (nad sopkou u (0, -7.2))
    [-6.6, -18.2],   // 12
    [-1.6, -19.8],   // 13 Bonus
    [3.4, -19.8],    // 14
    [8.2, -18.0],    // 15 (návrat SZ okruhu)
    [12.6, -14.8],   // 16

    // 17–21: Severovýchod & vstup na Chrámový ostrov
    [16.2, -11.0],   // 17 (návrat ze Hřbitova 75)
    [18.2, -6.4],    // 18 Cannon -> 2
    [18.8, -1.6],    // 19 Bonus
    [19.0, 3.2],     // 20
    [19.2, 8.0],     // 21 BRANCH -> [22, 60] (Východní Chrámový ostrov)

    // 22–26: JV zátoka (okolo Smaragdové laguny u (11, 21) -> ne, laguna vně u (27, 25)!)
    [17.8, 12.8],    // 22
    [16.4, 17.6],    // 23
    [15.4, 22.4],    // 24 Bonus
    [13.4, 26.8],    // 25 (návrat středové cesty? NE — středová cesta vede přímo do 20!)
    [10.2, 29.8],    // 26
    // 27–33: Jižní návrat + most přes lagunu!
    [6.2, 31.2],     // 27 BRANCH -> [28, 72] -> ne, raději kolem laguny na JV!
    [2.6, 33.4],     // 28 — upravíme tak, aby 27..33 tvořilo krásný oblouk kolem přístavu
  ];
  void S;

  // Finální přesná geometrie (hlavní páteř 0..33 = 34 políček, rozteč ~4.6–5.2 u):
  const finalSpine = [
    // 0–4: Jižní přístav (harbor)
    [0.0, 29.0],     // 0 Start
    [-4.8, 28.8],    // 1
    [-9.6, 27.6],    // 2 Cannon -> 18
    [-14.0, 25.0],   // 3
    [-16.4, 20.4],   // 4 BRANCH [5, 34] (JZ Pirátský poloostrov)

    // 5–8: Západní strana hlavního ostrova
    [-15.2, 15.4],   // 5
    [-14.2, 10.6],   // 6 Bonus
    [-14.4, 5.8],    // 7
    [-15.0, 1.0],    // 8 BRANCH [9, 54] (Středová cesta napříč mapou) — návrat z JZ okruhu!

    // 9–11: Stoupání k Pevnosti
    [-14.6, -4.0],   // 9
    [-13.4, -9.0],   // 10
    [-11.2, -13.8],  // 11 BRANCH [12, 44] (SZ Ostrov pevnosti)

    // 12–15: Severní hřeben (sopka je v (0, -6.5) s r=8.2)
    [-6.6, -17.6],   // 12
    [-1.6, -19.2],   // 13 Bonus
    [3.4, -19.2],    // 14
    [8.2, -17.4],    // 15 (návrat ze SZ Ostrova pevnosti)

    // 16–20: Východní hřeben nad středovým mostem
    [12.4, -14.2],   // 16
    [15.8, -10.4],   // 17 (návrat ze Hřbitova 75!)
    [17.6, -5.8],    // 18 Cannon -> 2
    [18.2, -1.0],    // 19 Bonus
    [17.6, 3.8],     // 20 (návrat ze středové cesty 54..59!)

    // 21–25: Východní pobřeží u Chrámové brány
    [18.4, -12.0],   // wait: necouvat! jít dolů na jih!
  ];
  void finalSpine;

  // Přímé čisté pole 0..33 postupující hladce po směru hodinových ručiček!
  const spineCoords = [
    // 0–4: Jižní přístav (harbor) — y = 0.52
    [0.0, 29.0],     // 0 Start
    [-4.8, 28.6],    // 1
    [-9.6, 27.4],    // 2 Cannon -> 18
    [-14.2, 24.8],   // 3
    [-16.4, 20.2],   // 4 BRANCH -> [5, 34] (JZ Pirátský poloostrov)

    // 5–8: Vnitřní západ (harbor -> jungle)
    [-15.2, 15.2],   // 5
    [-14.4, 10.4],   // 6 Bonus / chest
    [-14.4, 5.6],    // 7
    [-15.0, 0.8],    // 8 BRANCH -> [9, 54] (Středová cesta pod sopkou) + návrat z 43!

    // 9–11: Stoupání k Bráně pevnosti
    [-14.6, -4.2],   // 9
    [-13.4, -9.2],   // 10
    [-11.4, -14.0],  // 11 BRANCH -> [12, 44] (SZ Ostrov pevnosti)

    // 12–16: Severní hřeben (volcano) — nad sopkou u (0, -7.2)
    [-7.0, -18.0],   // 12
    [-2.0, -19.8],   // 13 Bonus / chest
    [3.0, -19.8],    // 14
    [7.8, -18.2],    // 15 (návrat ze SZ Ostrova pevnosti 53!)
    [12.2, -15.2],   // 16

    // 17–21: Severovýchod → Chrámová brána (volcano -> jungle)
    [15.8, -11.4],   // 17 (návrat ze Hřbitova 75!)
    [17.6, -6.6],    // 18 Cannon -> 2
    [18.2, -1.8],    // 19 Bonus / chest
    [18.2, 3.0],     // 20 (návrat ze středové cesty 59!)
    [18.6, 7.8],     // 21 BRANCH -> [22, 60] (Východní Chrámový ostrov)

    // 22–26: JV přechod (jungle -> harbor)
    [17.6, 12.6],    // 22
    [16.2, 17.2],    // 23
    [15.2, 22.0],    // 24 Bonus / chest
    [16.6, 26.6],    // 25 (návrat z Východního Chrámového ostrova 71!)
    [14.2, 30.8],    // 26

    // 27–33: Jižní oblouk kolem Smaragdové zátoky zpět ke Startu 0
    [9.8, 33.4],     // 27 BRANCH -> [28, 72] (JV most přímo ke Startu)
    [5.8, 36.2],     // 28
    [1.0, 38.0],     // 29 Bonus / chest
    [-3.6, 37.2],    // 30 Cannon -> 48
    [-6.6, 34.4],    // 31 — posuneme 27..33 tak, aby byl krásně volný a bez sbližování se 1!
    [4.4, 30.6],     // 32
    [2.0, 29.5],     // 33 -> 0
  ];
  // Replace 26..33 with a clean roomy SE curve around Emerald Lagoon at (22, 31)
  spineCoords.splice(25, 9,
    [17.6, 26.2],    // 25 (návrat z Východního ostrova 71!)
    [20.6, 30.0],    // 26
    [19.2, 34.6],    // 27 BRANCH -> [28, 72] (JV most přes lagunu!)
    [15.2, 37.6],    // 28
    [10.2, 38.6],    // 29 Bonus / chest
    [5.4, 37.4],     // 30 Cannon -> 48
    [1.4, 34.8],     // 31
    [4.2, 31.0],     // 32 (návrat z 74) — ne, rovnou do Startu 0 z jihu!
    [0.0, 33.6]      // 33 -> 0
  );
  // Make 25..33 super clean with NO pinch near 0:
  spineCoords.splice(25, 9,
    [17.6, 26.0],    // 25 (návrat z Východního ostrova 71!)
    [21.6, 29.2],    // 26
    [22.6, 33.8],    // 27 BRANCH -> [28, 72] (JV most přímo k přístavu!)
    [19.2, 37.8],    // 28
    [14.2, 39.2],    // 29 Bonus / chest
    [9.2, 38.6],     // 30 Cannon -> 48
    [4.8, 36.2],     // 31
    [2.8, 32.8],     // 32 (návrat z 74!)
    [0.0, 29.0]      // duplicate? Remove by using 33 tiles or shifting Start!
  );
  // Use 33 outer spine tiles (0..32) + shift 32 smoothly to (4.0, 30.8) -> 0 (0, 29.0)
  // Better: keep exact 34 tiles (0..33) with clean spacing everywhere!
  spineCoords.splice(25, 9,
    [16.8, 25.8],    // 25 (návrat z Východního Chrámového ostrova 71!)
    [20.8, 28.4],    // 26
    [22.6, 32.8],    // 27 BRANCH -> [28, 72] (JV most přes zátoku!)
    [20.4, 37.2],    // 28
    [16.2, 39.6],    // 29 Bonus / chest
    [11.4, 39.8],    // 30 Cannon -> 48
    [6.8, 38.2],     // 31
    [3.8, 34.4],     // 32 (návrat z 74!)
    [4.2, 29.8]      // 33 -> 0 (0, 29.0), dist = 4.28!
  );

  const spineTypes = [
    "start", "keys", "cannon", "item", "branch",       // 0–4
    "pain", "item", "keys", "branch",                  // 5–8
    "item", "reaper", "branch",                        // 9–11
    "pain", "keys", "heal", "keys", "chaos",           // 12–16
    "reaper", "cannon", "keys", "duel", "branch",      // 17–21
    "keys", "item", "keys", "heal", "pain",            // 22–26
    "branch", "keys", "item", "cannon", "duel",        // 27–31
    "heal", "reaper",                                  // 32–33
  ];

  const tiles = makeChain(spineCoords, spineTypes, "harbor", {
    startId: 0,
    closed: true,
    baseY: (i) => (i >= 11 && i <= 17 ? 0.72 : i >= 18 && i <= 24 ? 0.58 : i >= 9 && i <= 10 ? 0.64 : 0.52),
  });
  for (let i = 0; i < 34; i++) {
    tiles[i].biome = i >= 12 && i <= 17 ? "volcano" : i >= 18 && i <= 24 ? "jungle" : i >= 9 && i <= 11 ? "fortress" : "harbor";
  }

  // 2) Volitelný okruh #1 — JZ Pirátský poloostrov (4 -> 34..43 -> 8, kolem Pirátské hospody u (-33.5, 13.5))
  const pirateLoop = makeChain(
    [
      [-21.2, 22.8], // 34 bridge
      [-26.2, 24.4], // 35
      [-31.4, 24.6], // 36 Bonus
      [-36.6, 23.0], // 37
      [-40.8, 19.4], // 38 Cannon -> 65
      [-42.6, 14.4], // 39
      [-41.8, 9.2],  // 40 Bonus
      [-38.4, 5.2],  // 41
      [-33.2, 2.8],  // 42
      [-27.8, 1.4],  // 43 bridge -> 8 (-15.0, 0.8)? Add wider spread cleanly below!
    ],
    ["keys", "item", "keys", "duel", "cannon", "pain", "item", "heal", "reaper", "keys"],
    "harbor",
    {
      startId: 34,
      isBridgeFlags: [true, false, false, false, false, false, false, false, false, true],
      baseY: (i) => (i === 0 || i === 9 ? 0.64 : 0.54),
    }
  );
  // Adjust 43 closer to 8 (-15.0, 0.8) so the return bridge isn't overly long
  pirateLoop[9].x = -21.2; pirateLoop[9].z = 1.4;
  pirateLoop[8].x = -26.8; pirateLoop[8].z = 2.0;
  pirateLoop[7].x = -32.4; pirateLoop[7].z = 2.8;
  pirateLoop[6].x = -37.6; pirateLoop[6].z = 5.4;
  pirateLoop[5].x = -41.4; pirateLoop[5].z = 10.2;
  pirateLoop[4].x = -42.0; pirateLoop[4].z = 15.8;
  pirateLoop[3].x = -39.6; pirateLoop[3].z = 21.0;
  pirateLoop[2].x = -34.6; pirateLoop[2].z = 24.4;
  pirateLoop[1].x = -28.6; pirateLoop[1].z = 24.6;
  pirateLoop[0].x = -22.2; pirateLoop[0].z = 23.0;
  pirateLoop[9].next = [8];

  // 3) Volitelný okruh #2 — SZ Ostrov pevnosti (11 -> 44..53 -> 15, kolem Věže kostlivců u (-22.0, -30.5))
  const fortressLoop = makeChain(
    [
      [-16.4, -16.8], // 44 bridge
      [-21.8, -19.2], // 45
      [-26.8, -22.4], // 46 Bonus
      [-29.2, -27.4], // 47
      [-28.4, -32.6], // 48 Cannon -> 30
      [-24.4, -36.4], // 49
      [-18.8, -37.6], // 50 Bonus
      [-13.0, -36.2], // 51
      [-7.6, -33.2],  // 52
      [-2.2, -28.6],  // 53 bridge -> 15 (7.8, -18.2)
    ],
    ["keys", "pain", "keys", "item", "cannon", "duel", "chaos", "heal", "reaper", "keys"],
    "fortress",
    {
      startId: 44,
      isBridgeFlags: [true, false, false, false, false, false, false, false, false, true],
      baseY: (i) => (i === 0 || i === 9 ? 0.72 : 0.64),
    }
  );
  // Smooth loop return into tile 15 (7.8, -18.2)
  fortressLoop[9].x = 4.6;  fortressLoop[9].z = -24.2;
  fortressLoop[8].x = -0.2; fortressLoop[8].z = -28.4;
  fortressLoop[7].x = -5.6; fortressLoop[7].z = -31.8;
  fortressLoop[6].x = -11.4; fortressLoop[6].z = -33.6;
  fortressLoop[5].x = -17.4; fortressLoop[5].z = -33.4;
  fortressLoop[4].x = -23.0; fortressLoop[4].z = -31.0;
  fortressLoop[3].x = -26.2; fortressLoop[3].z = -26.4;
  fortressLoop[2].x = -25.6; fortressLoop[2].z = -21.0;
  fortressLoop[1].x = -21.4; fortressLoop[1].z = -17.4;
  fortressLoop[0].x = -16.4; fortressLoop[0].z = -15.6;
  fortressLoop[9].next = [15];

  // 4) Středová cesta napříč ostrovem pod Sopkou (8 -> 54..59 -> 20, prořezává střed mapy!)
  const centerHighway = makeChain(
    [
      [-10.2, 3.4],  // 54
      [-5.2, 5.2],   // 55
      [-0.2, 6.2],   // 56 Bonus / chest
      [4.8, 6.2],    // 57
      [9.6, 5.4],    // 58
      [13.8, 4.2],   // 59 -> 20 (18.2, 3.0)
    ],
    ["keys", "chaos", "keys", "item", "duel", "pain"],
    "volcano",
    {
      startId: 54,
      isBridgeFlags: [true, true, false, false, true, true],
      baseY: 0.78,
    }
  );
  centerHighway[5].next = [20];

  // 5) Volitelný okruh #3 — Východní Chrámový ostrov (21 -> 60..71 -> 25, kolem Mayské pyramidy u (36.0, 16.5))
  const templeLoop = makeChain(
    [
      [23.8, 7.6],   // 60 bridge
      [29.0, 6.4],   // 61
      [34.4, 6.4],   // 62 Bonus / chest
      [39.6, 8.0],   // 63
      [43.8, 11.6],  // 64
      [45.6, 16.6],  // 65 Cannon -> 38
      [44.8, 22.0],  // 66 Bonus / chest
      [41.4, 26.2],  // 67
      [36.4, 28.2],  // 68
      [30.8, 28.4],  // 69 Bonus / chest
      [26.2, 26.8],  // 70
      [22.4, 24.4],  // 71 bridge -> 25 (16.8, 25.8)
    ],
    ["keys", "item", "keys", "pain", "duel", "cannon", "item", "heal", "reaper", "keys", "chaos", "keys"],
    "jungle",
    {
      startId: 60,
      isBridgeFlags: [true, false, false, false, false, false, false, false, false, false, false, true],
      baseY: (i) => (i === 0 || i === 11 ? 0.66 : 0.58),
    }
  );
  templeLoop[11].next = [25];

  // 6) JV most přes lagunu (27 -> 72..74 -> 32)
  const lagoonShortcut = makeChain(
    [
      [17.6, 33.2], // 72 bridge
      [12.8, 33.4], // 73 Bonus / chest
      [8.2, 33.8],  // 74 bridge -> 32 (3.8, 34.4)
    ],
    ["keys", "item", "heal"],
    "harbor",
    {
      startId: 72,
      isBridgeFlags: [true, true, true],
      baseY: 0.68,
    }
  );
  lagoonShortcut[2].next = [32];

  // 7) Samostatný Hřbitov mimo cestu (ID 75 -> 17)
  const graveyardTile = {
    id: GRAVEYARD_TILE_ID,
    x: 21.8,
    y: 0.64,
    z: -16.8,
    type: "graveyard",
    biome: "fortress",
    next: [17],
    branchLabels: null,
    cannonTarget: null,
    isBridge: false,
    isOffPath: true,
  };

  const all = [...tiles, ...pirateLoop, ...fortressLoop, ...centerHighway, ...templeLoop, ...lagoonShortcut, graveyardTile];

  // Křižovatky a děla
  all[4].next = [5, 34];
  all[4].branchLabels = ["⚓ Přímá cesta", "🏴‍☠️ Pirátský okruh"];
  all[8].next = [9, 54];
  all[8].branchLabels = ["🏰 Cesta na sever", "🌋 Středový most"];
  all[11].next = [12, 44];
  all[11].branchLabels = ["🔥 Podél hřebene", "💀 Okruh pevnosti"];
  all[21].next = [22, 60];
  all[21].branchLabels = ["💧 Kolem laguny", "🏛️ Chrámový ostrov"];
  all[27].next = [28, 72];
  all[27].branchLabels = ["🌊 Jižní zátoka", "🌉 Most přes lagunu"];

  for (const [idStr, target] of Object.entries(CANNON_TARGETS)) {
    all[Number(idStr)].cannonTarget = target;
  }

  return all;
})();

export const CHEST_SPOTS = BOARD_TILES
  .filter((t) => !["start", "graveyard", "branch", "cannon"].includes(t.type))
  .map((t) => t.id);

// 4 oddělené ostrovy + JV zátoka + Hřbitovní skalisko (oceán teče mezi nimi pod mosty, striktně oddělené výšky proti Z-fightingu!)
export const BOARD_ISLANDS = [
  { id: "main",     x: 1.5,   z: 8.5,   rx: 23.2, rz: 31.2, biome: "harbor",   topY: 0.16, sandTopY: -0.02, foamY: -1.16 },
  { id: "fortress", x: -13.0, z: -25.6, rx: 16.5, rz: 12.2, biome: "fortress", topY: 0.22, sandTopY: -0.08, foamY: -1.13 },
  { id: "temple",   x: 34.4,  z: 17.4,  rx: 14.5, rz: 13.8, biome: "jungle",   topY: 0.11, sandTopY: -0.14, foamY: -1.10 },
  { id: "pirate",   x: -32.2, z: 13.4,  rx: 13.8, rz: 14.2, biome: "harbor",   topY: 0.06, sandTopY: -0.20, foamY: -1.07 },
  { id: "cove",     x: 14.8,  z: 36.0,  rx: 11.4, rz: 6.8,  biome: "harbor",   topY: 0.02, sandTopY: -0.26, foamY: -1.04 },
  { id: "grave",    x: 23.2,  z: -18.0, rx: 5.4,  rz: 4.8,  biome: "fortress", topY: 0.09, sandTopY: -0.32, foamY: -1.01 },
];

// Dominanty v otevřených náměstích — všechny s ověřenou rezervou >= 2.5 od políček i cest!
export const BOARD_LANDMARKS = {
  volcano:  { x: 0.2,   z: -7.2,  radius: 7.2 },
  moat:     { x: 0.2,   z: -7.2,  radius: 8.8 },
  tavern:   { x: -32.0, z: 13.6,  radius: 3.8 },
  fortress: { x: -14.8, z: -25.0, radius: 3.8 },
  pyramid:  { x: 34.6,  z: 17.4,  radius: 4.6 },
  lagoon:   { x: 1.6,   z: 16.8,  radius: 4.2 },
  dock:     { x: -4.2,  z: 45.2,  radius: 4.0 },
  ship:     { x: -21.0, z: 42.5,  radius: 5.2 },
};

export function getTile(id) {
  return BOARD_TILES[id] || BOARD_TILES[0];
}

export function shortestPathTo(fromId, targetId) {
  if (fromId === targetId) return [fromId];
  const q = [[fromId]];
  const seen = new Set([fromId]);
  while (q.length > 0) {
    const path = q.shift();
    const cur = path[path.length - 1];
    const tile = getTile(cur);
    for (const nx of tile.next) {
      if (nx === targetId) return [...path, nx];
      if (!seen.has(nx)) {
        seen.add(nx);
        q.push([...path, nx]);
      }
    }
  }
  return [fromId];
}

export function findTileBefore(targetId) {
  const prev = BOARD_TILES.find((t) => t.next.includes(targetId));
  return prev ? prev.id : 0;
}

export function shortestDistTo(fromId, targetId) {
  const p = shortestPathTo(fromId, targetId);
  return p.length > 0 ? p.length - 1 : 999;
}

export function undirectedTileDist(fromId, toId) {
  if (fromId === toId) return 0;
  const adj = new Map();
  for (const t of BOARD_TILES) {
    if (!adj.has(t.id)) adj.set(t.id, []);
    for (const nx of t.next) {
      adj.get(t.id).push(nx);
      if (!adj.has(nx)) adj.set(nx, []);
      adj.get(nx).push(t.id);
    }
  }
  const q = [[fromId, 0]];
  const seen = new Set([fromId]);
  while (q.length > 0) {
    const [cur, d] = q.shift();
    for (const nx of adj.get(cur) || []) {
      if (nx === toId) return d + 1;
      if (!seen.has(nx)) {
        seen.add(nx);
        q.push([nx, d + 1]);
      }
    }
  }
  return 999;
}

export function getPrevTileIds(tileId) {
  return BOARD_TILES.filter((t) => t.next.includes(tileId)).map((t) => t.id);
}

export function getDirectionalTiles(fromId, firstStepId, range = 2) {
  if (fromId === firstStepId || range <= 0) return [];
  const startTile = getTile(fromId);
  const isForward = startTile.next.includes(firstStepId);
  const isBackward = !isForward && getTile(firstStepId).next.includes(fromId);
  if (!isForward && !isBackward) return [];

  const visited = new Set([fromId, firstStepId]);
  const result = [firstStepId];
  let frontier = [firstStepId];

  for (let step = 2; step <= range; step++) {
    const nextFrontier = [];
    for (const cur of frontier) {
      const neighbors = isForward
        ? getTile(cur).next
        : getPrevTileIds(cur).filter((id) => id !== GRAVEYARD_TILE_ID);
      for (const n of neighbors) {
        if (!visited.has(n)) {
          visited.add(n);
          result.push(n);
          nextFrontier.push(n);
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) break;
  }
  return result;
}

export function getMagnetDirections(fromId, range = 2) {
  const dirs = [];
  const seen = new Set();
  for (const nid of getTile(fromId).next) {
    if (nid === fromId || seen.has(nid)) continue;
    seen.add(nid);
    dirs.push({
      dirTileId: nid,
      forward: true,
      tileIds: getDirectionalTiles(fromId, nid, range),
    });
  }
  for (const pid of getPrevTileIds(fromId)) {
    if (pid === fromId || pid === GRAVEYARD_TILE_ID || seen.has(pid)) continue;
    seen.add(pid);
    dirs.push({
      dirTileId: pid,
      forward: false,
      tileIds: getDirectionalTiles(fromId, pid, range),
    });
  }
  return dirs;
}

export function getOffsetOnTile(tileId, indexInTile, totalInTile) {
  const tile = getTile(tileId);
  if (totalInTile <= 1) return { x: tile.x, y: tile.y, z: tile.z };
  const r = totalInTile <= 2 ? 0.56 : totalInTile <= 4 ? 0.72 : totalInTile <= 6 ? 0.96 : 1.15;
  const ang = (indexInTile / totalInTile) * Math.PI * 2 + 0.35;
  return {
    x: tile.x + Math.cos(ang) * r,
    y: tile.y,
    z: tile.z + Math.sin(ang) * r,
  };
}
