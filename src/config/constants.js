export const START_HP = 30;
export const MAX_HP = 30;
export const START_KEYS = 15;
export const GOBLET_COST = 40;
export const CANNON_COST = 8;
export const MAX_PLAYERS = 8;
export const MAX_INVENTORY = 6;
export const MINIGAME_REWARDS = [12, 8, 5, 3, 2, 2, 1, 1];

export const AVATARS = [
  { id: "olive_bun", name: "Drdol", emoji: "👓", color: 0x22c55e, hex: "#22c55e" },
  { id: "bangs_glasses", name: "Ofina", emoji: "🎀", color: 0xec4899, hex: "#ec4899" },
  { id: "cap_glasses", name: "Kšilt+Brýle", emoji: "🧢", color: 0xef4444, hex: "#ef4444" },
  { id: "grey_hoodie", name: "Mikina", emoji: "🧥", color: 0x3b82f6, hex: "#3b82f6" },
  { id: "cap_baker", name: "Váleček", emoji: "🥖", color: 0xf97316, hex: "#f97316" },
  { id: "officer", name: "Důstojník", emoji: "🎖️", color: 0x14b8a6, hex: "#14b8a6" },
  { id: "blonde_dots", name: "Puntíky", emoji: "💙", color: 0xa855f7, hex: "#a855f7" },
  { id: "beard_yellow", name: "Plnovous", emoji: "🧔", color: 0xeab308, hex: "#eab308" },
];

export const BOT_NAMES = [
  "Krakonoš",
  "Žíža",
  "Pepa Bot",
  "Míša",
  "Bramborák",
  "Karel 3000",
  "Zuzka",
  "Ramboš",
];

export const ITEMS = {
  // Útočné zbraně
  punch: {
    id: "punch",
    name: "Boxerská rukavice",
    icon: "🥊",
    needsTarget: true,
    maxRange: 2,
    splashRadius: 1,
    desc: "Dosah 2 pol.! ZABÍJÍ (-30 HP) vybraného soupeře i všechny v okruhu 1 políčka!",
  },
  shotgun: {
    id: "shotgun",
    name: "Brokovnice",
    icon: "🔫",
    needsTarget: false,
    maxRange: 4,
    desc: "Dosah 4 políčka! Plošný zásah -7 HP všem soupeřům poblíž.",
  },
  wrecking_ball: {
    id: "wrecking_ball",
    name: "Bourací koule",
    icon: "⛓️",
    needsTarget: true,
    maxRange: null,
    splashRadius: 0,
    desc: "Celá mapa! Obří koule zasáhne jen 1 vybraného soupeře (-10 HP a vyrazí klíče).",
  },
  rocket: {
    id: "rocket",
    name: "Naváděná raketa",
    icon: "🚀",
    needsTarget: true,
    maxRange: null,
    splashRadius: 2,
    desc: "Celá mapa! Exploze zasáhne cíl i všechny soupeře do 2 políček (-10 HP).",
  },
  beehive: {
    id: "beehive",
    name: "Včelí úl",
    icon: "🐝",
    needsTarget: true,
    maxRange: 6,
    splashRadius: 2,
    desc: "Dosah 6 pol.! Roj nakazí cíl i soupeře do 2 políček (-4 HP na 3 tahy).",
  },
  bomb_aoe: {
    id: "bomb_aoe",
    name: "Kaktusová bomba",
    icon: "🌵",
    needsTarget: false,
    maxRange: null,
    desc: "Celá mapa! Ubije -6 HP všem ostatním hráčům (vyrazí klíče).",
  },
  // Pohyb a kostky
  custom_dice: {
    id: "custom_dice",
    name: "Speciální kostka",
    icon: "🎯",
    needsDiceChoice: true,
    consumesTurn: true,
    maxRange: null,
    desc: "Vybereš si přesné číslo 1–8, o které popojdeš.",
  },
  double_dice: {
    id: "double_dice",
    name: "Dvojitá kostka",
    icon: "🎲",
    consumesTurn: true,
    maxRange: null,
    desc: "Hodíš dvěma kostkami najednou (2–16 políček).",
  },
  triple_dice: {
    id: "triple_dice",
    name: "Trojitá kostka",
    icon: "🎰",
    consumesTurn: true,
    maxRange: null,
    desc: "Hodíš třemi kostkami najednou (3–24 políček)!",
  },
  swap: {
    id: "swap",
    name: "Výměna pozic",
    icon: "🌀",
    needsTarget: true,
    maxRange: null,
    desc: "Celá mapa! Prohodí tvou pozici s vybraným hráčem.",
  },
  portal_chest: {
    id: "portal_chest",
    name: "Teleport k truhle",
    icon: "✨",
    consumesTurn: true,
    maxRange: null,
    desc: "Přenese tě těsně před aktivní truhlu (ukončí tah).",
  },
  // Pasti a krádeže
  mine: {
    id: "mine",
    name: "Mina / Past",
    icon: "🪤",
    maxRange: null,
    desc: "Položí past na tvé políčko (-7 HP, vyrazí klíče a STOP).",
  },
  magnet: {
    id: "magnet",
    name: "Magnet na klíče",
    icon: "🧲",
    needsTarget: false,
    needsDirection: true,
    maxRange: 2,
    stealPct: 0.35,
    desc: "Plošně ve zvoleném směru (dosah 2 pol.)! Vysaje 35 % klíčů všem soupeřům v cestě.",
  },
  // Léčení a chaos
  medkit: {
    id: "medkit",
    name: "Lékárnička",
    icon: "🩹",
    maxRange: null,
    desc: "Vyléčí +15 HP.",
  },
  shield: {
    id: "shield",
    name: "Štít",
    icon: "🛡️",
    maxRange: null,
    desc: "Zablokuje příští útok nebo past.",
  },
  eggplant: {
    id: "eggplant",
    name: "Chaotický lilek",
    icon: "🍆",
    maxRange: null,
    desc: "Vyvolá nepředvídatelný chaos efekt!",
  },
  // Nové předměty
  lightning: {
    id: "lightning",
    name: "Blesk z nebe",
    icon: "⚡",
    needsTarget: false,
    maxRange: null,
    desc: "Celá mapa! Automaticky zasáhne vedoucího hráče (-11 HP a vyrazí klíče)!",
  },
  ufo_abduct: {
    id: "ufo_abduct",
    name: "Únos UFO",
    icon: "🛸",
    needsTarget: true,
    maxRange: null,
    splashRadius: 0,
    desc: "Celá mapa! UFO unese 1 vybraného soupeře co nejdál od truhly (-4 🔑 na zem).",
  },
  freeze_ray: {
    id: "freeze_ray",
    name: "Mrazivý paprsek",
    icon: "❄️",
    needsTarget: true,
    maxRange: 5,
    splashRadius: 0,
    desc: "Dosah 5 pol.! Zmrazí soupeře (-4 HP) a v dalším tahu hodí jen polovinu (1–4).",
  },
  banana: {
    id: "banana",
    name: "Banánová slupka",
    icon: "🍌",
    needsTarget: false,
    maxRange: null,
    desc: "Položí slupku na tvé políčko! Další soupeř uklouzne (-3 HP a odletí o 3 políčka zpět).",
  },
};

export const ITEM_IDS = Object.keys(ITEMS);

// 4 sílové úrovně předmětů pro odměny z miniher (Lékárnička je dostupná pro každé místo!)
export const ITEM_TIERS = [
  ["punch", "triple_dice", "portal_chest", "rocket", "lightning", "medkit"],     // 1. místo (Nejsilnější)
  ["wrecking_ball", "double_dice", "beehive", "custom_dice", "ufo_abduct", "medkit"], // 2. místo (Silné)
  ["shotgun", "bomb_aoe", "swap", "magnet", "freeze_ray", "medkit"],             // 3. místo (Střední)
  ["medkit", "shield", "mine", "eggplant", "banana"],                            // 4. místo (Základní)
];

export const MINIGAMES = [
  {
    id: "hot_bomb",
    name: "Horká bomba",
    icon: "🔥",
    duration: 120,
    ctrlType: "action",
    actionLabel: "DASH",
    actionIcon: "⚡",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "Jeden hráč má tikající bombu (+15 % rychlost)! Dotykem ji předej soupeři — příjemce je na chvíli ochromen. Ranou můžeš soupeře odrazit!",
    ctrlHint: "Joystick • ⚡ DASH • 👊 RÁNA (E/Shift)",
  },
  {
    id: "ice_sumo",
    name: "Ledové sumo",
    icon: "🧊",
    duration: 42,
    ctrlType: "action",
    actionLabel: "DRŽ: NABÍT",
    actionIcon: "💨",
    desc: "Kluzká ledová kra se zmenšuje každých 10 s! Podržením tlačítka nabiješ silný náraz vpřed.",
    ctrlHint: "Joystick: pohyb • PODRŽ tlačítko: nabíjení nárazu",
  },
  {
    id: "falling_tiles",
    name: "Propadající se dlaždice",
    icon: "🧱",
    duration: 150,
    ctrlType: "action",
    actionLabel: "SKOK",
    actionIcon: "⬆️",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "4-patrová šestiúhelníková věž! Každá dlaždice po 0,72 s spadne. Ranou shodíš soupeře o patro níž!",
    ctrlHint: "Joystick • ⬆️ SKOK • 👊 RÁNA (E/Shift)",
  },
  {
    id: "coin_thieves",
    name: "Zloději mincí",
    icon: "💰",
    duration: 60,
    ctrlType: "action",
    actionLabel: "ÚTOK",
    actionIcon: "👊",
    desc: "Sbírej mince a pytle! Útokem omráčíš soupeře na 1 s a vypadne z něj 30 % jeho mincí.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ÚTOK",
  },
  {
    id: "laser_spin",
    name: "Laserová ruleta",
    icon: "⚡",
    duration: 45,
    ctrlType: "action",
    actionLabel: "SKOK",
    actionIcon: "⬆️",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "Přeskakuj rotující laserové paprsky! Přibývají další, zrychlují a soupeře můžeš ranou odrazit do laseru!",
    ctrlHint: "Joystick • ⬆️ SKOK • 👊 RÁNA (E/Shift)",
  },
  {
    id: "king_hill",
    name: "Král kopečku",
    icon: "⛰️",
    duration: 50,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "💥",
    desc: "Kruh se každých 10 s přesouvá a zmenšuje! Posledních 15 s platí dvojnásobek bodů (2×).",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "memory_mines",
    name: "Minové pole paměti",
    icon: "🧠",
    duration: 50,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "🤚",
    desc: "Na startu na 3 s problikne bezpečná cesta! Mina tě vrátí na start, ale zůstane odhalená.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "red_green_boom",
    name: "Červená, zelená... BUM!",
    icon: "🚦",
    duration: 120,
    ctrlType: "action",
    actionLabel: "KAMÍNEK",
    actionIcon: "🪨",
    desc: "Obří 96m maraton! Běž joystickem na zelenou a zastav na červenou — jakýkoliv pohyb na červenou tě vrátí zpět na START! Kamínek popostrčí soupeře (zásah kamínkem na start nevrací).",
    ctrlHint: "Joystick: pohyb • Tlačítko: 🪨 KAMÍNEK",
  },
  {
    id: "crowded_bunker",
    name: "Přeplněný bunkr",
    icon: "🛡️",
    duration: 120,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "👊",
    desc: "7 vln meteoritů! 4 bunkry s omezenou kapacitou — 1 až 3 z nich vždy zničí meteorit!",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "rocket_fingers",
    name: "Raketové prsty",
    icon: "🚀",
    duration: 45,
    ctrlType: "rocket",
    actionLabel: "PUMPUJ!",
    actionIcon: "🚀",
    desc: "Rychlým ťukáním natlakuj raketu na 100 %! Vyskakovací sabotáž ubere lídrovi 20 % tlaku.",
    ctrlHint: "Pouze ťukání + blesková sabotáž!",
  },
  // Sada 11–20
  {
    id: "neon_trails",
    name: "Neonové stopy",
    icon: "🌈",
    duration: 50,
    ctrlType: "action",
    actionLabel: "BOOST",
    actionIcon: "⚡",
    desc: "Neustálý pohyb vpřed se svítící stopou! Náraz do stěny nebo stopy znamená okamžité vyřazení.",
    ctrlHint: "Joystick: zatáčení • Tlačítko: BOOST",
  },
  {
    id: "bounce_dodgeball",
    name: "Odrazová vybíjená",
    icon: "🏐",
    duration: 55,
    ctrlType: "action",
    actionLabel: "HOD / ÚHYB",
    actionIcon: "🏐",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "Seber míč a házej ho! Odráží se až 3× od stěn. Ranou vyrazíš míč soupeři z ruky!",
    ctrlHint: "Joystick • 🏐 HOD/ÚHYB • 👊 RÁNA (E/Shift)",
  },
  {
    id: "crusher_escape",
    name: "Útěk před drtičem",
    icon: "🚜",
    duration: 90,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "👊",
    desc: "Uteč před drtičem! Zdi s průchody, zpomalující bažiny a zrychlovací šipky v cestě.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "dark_hunt",
    name: "Lov ve tmě",
    icon: "🔦",
    duration: 60,
    ctrlType: "action",
    actionLabel: "ZÁBLESK",
    actionIcon: "🔦",
    desc: "Vidíš jen malé kolečko a kužel baterky! Sbírej drahokamy (+1) a diamanty (+3).",
    ctrlHint: "Joystick: baterka • Tlačítko: ZÁBLESK (oslepí soupeře)",
  },
  {
    id: "crown_steal",
    name: "Krádež koruny",
    icon: "👑",
    duration: 60,
    ctrlType: "action",
    actionLabel: "VÝPAD",
    actionIcon: "⚡",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "Držitel koruny získává +1 b./s, ale je o 10 % pomalejší a září! Dotykem ji ukradneš, ranou odstrčíš dotěrné soupeře.",
    ctrlHint: "Joystick • ⚡ VÝPAD • 👊 RÁNA (E/Shift)",
  },
  {
    id: "meteor_rain",
    name: "Meteorický déšť",
    icon: "☄️",
    duration: 50,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "💥",
    desc: "Uhýbej červeným kruhům! Zásah meteoritem ubere 1 ze 3 HP a tlaková vlna tě odhodí.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "paint_chaos",
    name: "Malířský chaos",
    icon: "🖌️",
    duration: 45,
    ctrlType: "action",
    actionLabel: "BOMBA",
    actionIcon: "🎨",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "Mřížka 12×12: přebarvuj dlaždice na svou barvu! Barevná bomba (5 s) přebarví 3×3 a ranou odhodíš soupeře.",
    ctrlHint: "Joystick • 🎨 BOMBA • 👊 RÁNA (E/Shift)",
  },
  {
    id: "chain_flail",
    name: "Řetězový mlýn",
    icon: "⛓️",
    duration: 50,
    ctrlType: "action",
    actionLabel: "ŠVIH",
    actionIcon: "⚡",
    desc: "Kroužením roztoč ostnatou kouli na řetězu! Zásah ubere 1 ze 3 HP a silně odhodí.",
    ctrlHint: "Joystick: kroužení • Tlačítko: ŠVIH",
  },
  {
    id: "shooting_gallery",
    name: "Střelnice chaosu",
    icon: "🎯",
    duration: 45,
    ctrlType: "tap_board",
    actionLabel: "STŘÍLEJ",
    actionIcon: "🎯",
    desc: "Sdílená střelnice! Běžný terč (+1), malý zlatý (+3), bomba (-2). Kdo ťukne dřív, bere bod!",
    ctrlHint: "Pouze ťukání / klikání na terče!",
  },
  {
    id: "golden_notch",
    name: "Zlatý zásek",
    icon: "⏱️",
    duration: 45,
    ctrlType: "tap_anywhere",
    actionLabel: "STOP!",
    actionIcon: "⏱️",
    desc: "Trefuj zelenou zónu! Pozor na červenou PAST — tam nesmíš ťuknout (-2 body). První na 15 vyhrává!",
    ctrlHint: "Ťukni kamkoliv / Mezerník!",
  },
  // Bonusové minihry navíc
  {
    id: "bomb_arena",
    name: "Bombová aréna",
    icon: "💣",
    duration: 38,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "💥",
    desc: "Aréna se postupně drolí a prší na ni bomby! Uhýbej explozím a shazuj soupeře do lávy.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "meteor_coins",
    name: "Zlatý déšť",
    icon: "🪙",
    duration: 35,
    ctrlType: "action",
    actionLabel: "NÁRAZ",
    actionIcon: "💨",
    desc: "Sbírej klíče (+1) a rubíny (+3) a uhýbej meteoritům. Zásah ti shodí část lupu!",
    ctrlHint: "Joystick: pohyb • Tlačítko: NÁRAZ",
  },
  {
    id: "tug_timing",
    name: "Divoký výstřel",
    icon: "🤠",
    duration: 45,
    ctrlType: "reflex",
    actionLabel: "PAL!",
    actionIcon: "🔫",
    desc: "3 kola v pouštním ringu! Nenech se nachytat falešnými povely. Na zelené PAL! klepni první.",
    ctrlHint: "Jedno obří tlačítko — pozor na falešné povely!",
  },
  {
    id: "bluff_doors",
    name: "Past nebo poklad",
    icon: "🚪",
    duration: 48,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "🤚",
    desc: "4 kola kvízů a chamtivých truhel! Postav se na správnou plošinu A/B/C a klidně z ní shoď soupeře.",
    ctrlHint: "Joystick: výběr plošiny • Tlačítko: ŠŤOUCH",
  },
  {
    id: "color_rush",
    name: "Barevný chaos",
    icon: "🎨",
    duration: 42,
    ctrlType: "action",
    actionLabel: "ŠŤOUCH",
    actionIcon: "💥",
    desc: "Všude pod tebou se barvy propadnou! Rychle doběhni na bezpečnou barvu a klidně z ní shoď soupeře.",
    ctrlHint: "Joystick: pohyb • Tlačítko: ŠŤOUCH",
  },
  {
    id: "cannon_dodge",
    name: "Dělová palba",
    icon: "🏴‍☠️",
    duration: 38,
    ctrlType: "action",
    actionLabel: "ÚHYB",
    actionIcon: "⚡",
    altLabel: "RÁNA",
    altIcon: "👊",
    desc: "6 pirátských děl pálí napříč palubou! Uhýbej koulím, sbírej dublony (+5 b.) a ranou odraz soupeře do palby.",
    ctrlHint: "Joystick • ⚡ ÚHYB • 👊 RÁNA (E/Shift)",
  },
  // Dlouhé 3-minutové strategické / vytrvalostní minihry
  {
    id: "gold_maze",
    name: "Zlatý labyrint",
    icon: "🏛️",
    duration: 180,
    ctrlType: "action",
    actionLabel: "VÝPAD",
    actionIcon: "💥",
    desc: "3-minutový lov v 15×15 labyrintu! Portály, hlídkující golemové a zlatá relikvie (+10 b.) s paprskem do nebe. První na 60 b. vyhrává!",
    ctrlHint: "Joystick: pohyb • Tlačítko: VÝPAD / ŠŤOUCH",
  },
  {
    id: "tower_conquest",
    name: "Dobývání věží",
    icon: "🏰",
    duration: 180,
    ctrlType: "action",
    actionLabel: "VÝPAD",
    actionIcon: "⚔️",
    desc: "3-minutová bitka o 5 věží na velkém ostrově! Citadela uprostřed dává 2× body, poslední minuta je OVERDRIVE 2×! První na 100 b. vyhrává.",
    ctrlHint: "Joystick: pohyb • Tlačítko: VÝPAD (vyraž soupeře z kruhu)",
  },
  {
    id: "zombie_siege",
    name: "Pevnost přežití",
    icon: "🧟",
    duration: 60,
    ctrlType: "action",
    actionLabel: "VLNA",
    actionIcon: "✨",
    desc: "Minutové obléhání zombiemi a Boss Golemy! Každý má 5 HP. Rázová vlna ničí hordu (+2 b., Boss +10 b. a lékárnička) a odstrkuje soupeře.",
    ctrlHint: "Joystick: pohyb • Tlačítko: RÁZOVÁ VLNA",
  },
];

export const TRIVIA_QUESTIONS = [
  { q: "Kolik nohou má pavouk?", opts: ["6", "8", "10"], correct: 1 },
  { q: "Která planeta je nejblíže ke Slunci?", opts: ["Venuše", "Merkur", "Mars"], correct: 1 },
  { q: "Jaké je hlavní město Austrálie?", opts: ["Sydney", "Canberra", "Melbourne"], correct: 1 },
  { q: "Kolik má běžný člověk zubů (včetně moudráků)?", opts: ["28", "32", "36"], correct: 1 },
  { q: "Z čeho se vyrábí pravý marcipán?", opts: ["Mandle a cukr", "Kokos a mléko", "Oříšky a med"], correct: 0 },
  { q: "Jaká je chemická značka zlata?", opts: ["Ag", "Au", "Gd"], correct: 1 },
  { q: "Který oceán je největší na Zemi?", opts: ["Atlantský", "Indický", "Tichý"], correct: 2 },
  { q: "Kolik strun má klasická kytara?", opts: ["5", "6", "7"], correct: 1 },
  { q: "Jak se jmenuje nejvyšší hora Česka?", opts: ["Sněžka", "Praděd", "Lysá hora"], correct: 0 },
  { q: "Kolik barev má klasická duha?", opts: ["6", "7", "8"], correct: 1 },
  { q: "Které zvíře je nejrychlejší na souši?", opts: ["Lev", "Gepard", "Pštros"], correct: 1 },
  { q: "V jakém roce padla Berlínská zeď?", opts: ["1985", "1989", "1993"], correct: 1 },
  { q: "Jakou měnou se platí v Japonsku?", opts: ["Won", "Jüan", "Jen"], correct: 2 },
  { q: "Kolik minut trvá poločas ve fotbale?", opts: ["40", "45", "50"], correct: 1 },
  { q: "Který orgán pumpuje krev v těle?", opts: ["Plíce", "Srdce", "Játra"], correct: 1 },
  { q: "Co je to 'tučňák'?", opts: ["Savci", "Pták", "Ryba"], correct: 1 },
  { q: "Kolik políček má šachovnice?", opts: ["48", "64", "72"], correct: 1 },
  { q: "Který prvek je nezbytný pro dýchání?", opts: ["Dusík", "Kyslík", "Argon"], correct: 1 },
  { q: "Jaké ovoce má semínka na vnější straně?", opts: ["Malina", "Jahoda", "Borůvka"], correct: 1 },
  { q: "Kolik měsíců v roce má 31 dní?", opts: ["6", "7", "8"], correct: 1 },
  { q: "Kdo namaloval Monu Lisu?", opts: ["Picasso", "Da Vinci", "Van Gogh"], correct: 1 },
  { q: "Jaká je nejtvrdší přírodní látka?", opts: ["Diamant", "Křemen", "Žula"], correct: 0 },
  { q: "Jaké je hlavní město Kanady?", opts: ["Toronto", "Ottawa", "Vancouver"], correct: 1 },
  { q: "Kolik hráčů je z jednoho týmu na ledě v hokeji (včetně brankáře)?", opts: ["5", "6", "7"], correct: 1 },
  { q: "Která řeka protéká Prahou?", opts: ["Labe", "Vltava", "Morava"], correct: 1 },
  { q: "Kolik je 9 × 8?", opts: ["64", "72", "81"], correct: 1 },
  { q: "Která barva vznikne smícháním modré a žluté?", opts: ["Fialová", "Zelená", "Oranžová"], correct: 1 },
  { q: "Kolik srdcí má chobotnice?", opts: ["1", "2", "3"], correct: 2 },
  { q: "Z jaké země pochází pizza?", opts: ["Španělsko", "Itálie", "Řecko"], correct: 1 },
  { q: "Jak dlouho trvá jeden přestupný rok?", opts: ["365 dní", "366 dní", "367 dní"], correct: 1 },
  { q: "Které zvíře nese největší vejce?", opts: ["Pštros", "Albatros", "Krokodýl"], correct: 0 },
  { q: "Kolik gramů má jeden kilogram?", opts: ["100", "1000", "10000"], correct: 1 },
  { q: "Které město se přezdívá 'Město lásky'?", opts: ["Řím", "Paříž", "Benátky"], correct: 1 },
  { q: "Kolik smyslů se tradičně přisuzuje člověku?", opts: ["4", "5", "6"], correct: 1 },
  { q: "Jaké je nejmenší prvočíslo?", opts: ["1", "2", "3"], correct: 1 },
  { q: "Který plyn nadnáší pouťové balónky nejčastěji?", opts: ["Helium", "CO₂", "Metan"], correct: 0 },
  { q: "Kolik stran má šestiúhelník?", opts: ["5", "6", "8"], correct: 1 },
  { q: "V jakém státě stojí pyramidy v Gíze?", opts: ["Mexiko", "Egypt", "Peru"], correct: 1 },
];

export const FAKE_BAIT_PROMPTS = [
  "POZOR...",
  "JEŠTĚ NE!",
  "POČKEJ...",
  "KACHNA!",
  "PIZZAAA!",
  "SKORO!",
  "DRŽ SE!",
  "NEKLIKEJ!",
];

export function getAvatar(id) {
  return AVATARS.find((a) => a.id === id) || AVATARS[0];
}

export function randomRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function uid(prefix = "p") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Odstraní undefined hodnoty rekurzivně (Firebase RTDB vyhodí chybu při undefined).
 */
export function sanitizeForDb(value) {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return 0;
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForDb(item));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) out[k] = sanitizeForDb(v);
  }
  return out;
}

export function asArray(val) {
  if (Array.isArray(val)) return val;
  if (val && typeof val === "object") return Object.values(val);
  return [];
}
