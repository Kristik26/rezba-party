# Řežba Party — 3D Párty Hra do Prohlížeče

Stylizovaná mobilní 3D párty hra inspirovaná *Pummel Party*, navržená pro hraní v prohlížeči až pro **8 hráčů na telefonech i PC** (každý hráč vidí živou 3D mapu i 3D arény miniher s tribunami a diváky, připojení přes 4-místný kód nebo odkaz).

Funguje **bez build kroku** (čisté ES moduly + přibalený Three.js r170 + procedurální Web Audio zvuky a tichá adaptivní hudba) a je nasazená na **GitHub Pages + Firebase Realtime Database**: https://kristik26.github.io/rezba-party/

## Co hra obsahuje
- **Lobby pro 2–8 hráčů + 8 vlastních postaviček + READY brána + Volba cíle**:
  - 8 stylizovaných postav (*Klárka, Kika, Lukáš, Dominik, Tomáš, Kristián, Kika, Jirka*) s 3D modely i 2D SVG portréty.
  - V režimu *🏝️ Mapa + Minihry* se volí buď **počet kol (10 / 15 / 20)**, nebo **cíl pohárů (2 / 3 / 5 / 7 🏆)** + zap/vyp falešných **👹 Mimic truhel**.
  - V režimu *🏆 Turnaj miniher* lze hrát náhodný mix všech 29 miniher nebo trénovat libovolnou vybranou minihru.
  - Hru lze spustit až ve chvíli, kdy všichni hráči kliknou **✅ JSEM READY** (boti jsou připraveni automaticky).
  - Po každé minihře se před startem čeká na **READY** bránu a **pořadí tahů od 2. kola dál se vždy řídí umístěním z právě odehrané minihry (1. → poslední)**.
- **Asymetrická 3D mapa „Souostroví Lebek“ (4 ostrovy, 76 políček, 3 volitelné okruhy + středový most)**:
  - **Nejen kruh — 4 oddělené ostrovy propojené mosty:** hlavní ostrov se sopkou a Smaragdovou lagunou, volitelný **JZ Pirátský poloostrov** (okruh kolem hospody), **SZ Ostrov pevnosti** (okruh kolem hradní věže), **Východní Chrámový ostrov** (okruh kolem Mayské pyramidy), **středový most napříč mapou pod sopkou**, most přes lagunu a samostatné **Hřbitovní skalisko (`75`)**.
  - **Volná kamera na mapě:** tažením prstem/myší se po mapě volně posouváš, pinch/kolečko zoomuje, pravé tlačítko / **`↻`** otáčí (na PC i `WASD` / `Q` / `E`), tlačítka **`＋`/`－`** a **`🎯`** tě vrátí na aktivního hráče.
  - **Truhla s pohárem (`40 🔑`)**: jediná věc, za kterou se utrácejí klíče — postava u ní vždy zastaví (při průchodu, startu na ní i přesném dopadu na bonusové políčko) a po koupi se truhla okamžitě teleportuje jinam (`14` pozic napříč všemi ostrovy). Navíc **3 páry placených 🚀 Děl (`-8 🔑`)**, **💀 Smrtka**, **⚔️ Souboje** a **⚡ 2× zrychlení tahů botů**.
  - **Barevné klíče & 🪦 3D Hřbitov**: při zásahu vypadnou z oběti klíče v její barvě přímo na políčko (při smrti `0 HP` vypadne min. `8 🔑` nebo `50 %` klíčů, duše odletí na samostatný **Hřbitov** mimo hlavní cestu a příští tah hráč pokračuje přímo odtamtud s plnými `30 HP`).
- **20 unikátních předmětů s vlastními 3D animacemi (max. 1 za tah, rozdělené do 4 sílových úrovní)**:
  - *Útočné:* 🥊 Boxerská rukavice (smrtící -30 HP, plošně), 🔫 Brokovnice, ⛓️ Bourací koule (jen 1 cíl), 🚀 Naváděná raketa (plošně), 🐝 Včelí úl (plošně), 🌵 Kaktusová bomba, ⚡ Blesk z nebe (na lídra).
  - *Pohyb, sabotáže & pasti:* 🎯 Speciální kostka, 🎲 Dvojitá kostka, 🎰 Trojitá kostka, 🌀 Výměna pozic, ✨ Teleport k truhle, 🛸 Únos UFO, ❄️ Mrazivý paprsek, 🪤 Mina, 🍌 Banánová slupka, 🧲 Magnet na klíče (plošně ve směru na 2 pol., 35 % klíčů).
  - *Obrana & chaos:* 🩹 Lékárnička (dostupná na všech úrovních odměn), 🛡️ Štít, 🍆 Chaotický lilek.
- **29 unikátních miniher s 3rd-person kamerami, ochromením proti spamování, diváky a adaptivní hudbou**:
  - **Sada 1–10:** 1. Horká bomba (`2:00`), 2. Ledové sumo, 3. Propadající se dlaždice (4 patra, `2:30`), 4. Zloději mincí, 5. Laserová ruleta, 6. Král kopečku, 7. Minové pole paměti, 8. Červená, zelená... BUM! (96 m maraton, `2:00`), 9. Přeplněný bunkr (7 vln, `2:00`), 10. Raketové prsty.
  - **Sada 11–20:** 11. Neonové stopy, 12. Odrazová vybíjená, 13. Útěk před drtičem (`1:30`), 14. Lov ve tmě, 15. Krádež koruny, 16. Meteorický déšť, 17. Malířský chaos, 18. Řetězový mlýn, 19. Střelnice chaosu *(bez joysticku)*, 20. Zlatý zásek *(bez joysticku)*.
  - **Dlouhé strategické / survival minihry (3):** Zlatý labyrint (`3:00`), Dobývání věží (`3:00`, cíl `100 b.`), Pevnost přežití (`1:00`).
  - **Bonusové navíc (6):** Bombová aréna, Zlatý déšť, Divoký výstřel, Past nebo poklad, Barevný chaos, Dělová palba.

---

## 1. Okamžité lokální spuštění (bez Firebase)
Stačí dvakrát kliknout na **`start-local.bat`** (využívá Python 3).
- Na PC otevři: `http://localhost:8080`
- Na mobilu (stejná Wi-Fi) otevři IP adresu vypsanou v okně.
- V **Lokálním režimu** můžeš hned hrát sólo s boty nebo otestovat více hráčů otevřením více záložek prohlížeče se stejným kódem místnosti.

## 2. Zapnutí Online multiplayeru přes Firebase Realtime Database (zdarma)
1. Jdi na [Firebase Console](https://console.firebase.google.com/) a vytvoř projekt (plán *Spark* zdarma).
2. V menu **Build → Realtime Database → Create Database** vyber region např. **Belgium (`europe-west1`)**.
3. V záložce **Rules** vlož obsah `database.rules.json` a klikni **Publish**.
4. V **Project settings → Your apps → Web `</>`** zkopíruj `firebaseConfig` (včetně `databaseURL`) do **`src/config/firebase-config.js`** (nebo přímo ve hře přes **⚙️ Nastavení Firebase**).

## 3. Nasazení zdarma na GitHub Pages
1. Vytvoř veřejný repozitář na [GitHub.com](https://github.com/new) a nahraj soubory této složky.
2. V **Settings → Pages** nastav **Branch:** `main` / `/ (root)` a ulož.
