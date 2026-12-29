# Openworld

**Poora India, ek game me.** 3,214 km thar se Sikkim tak, 2,933 km Gujarat se Arunachal
tak. Himalaya asli height par hai, Thar sach me sookha hai, aur Western Ghats monsoon ko
jaise asli me karta hai waise hi todte hain. Browser me chalta hai — Android Chrome,
desktop, kabhi bhi. Koi model file nahi, koi texture download nahi, koi server nahi.

![assets](https://img.shields.io/badge/assets-0%20files-ffd166) ![bundle](https://img.shields.io/badge/bundle-199%20kB%20gzip-4ade80) ![tests](https://img.shields.io/badge/tests-66%20passing-4ade80)

---

## Khel kaisa hai

Tum **Taj Mahal, Agra** se shuru karte ho. Taj ke paas se Leh tak 1,600 km, Leh se
Kanyakumari tak 3,200 km — walking 4 din ki baat hai, isliye **fast travel** hai.
Paas karo, chado, crystal jama karo, objectives poore karo.

**Controls**

| Kaam | Desktop | Phone |
|---|---|---|
| Chalna | `W A S D` | baayin ungli (joystick) |
| Dekhna | Mouse (click = pointer lock) | daayin ungli se ghoomao |
| Sprint | `Shift` | 🏃 button |
| Jump | `Space` | ⤒ button |
| **Naksha** | `M` | 🗺 button |
| Settings | `Esc` | ⚙ button |

**Objectives:** 7 authored quests (crystal, pahad ki choti, safar, kinara, speed runner),
uske baad **endless** procedural tier — duniya ke saath saath objectives bhi badhte hain.

**Naksha (M / 🗺):** poore India ka relief map, 33 states, 84 shahar, 30 landmarks.
Jagah tap karo → "Yahan jao". Woh jagah travel karne ke liye pehle wahan pahunchna hoga —
map sirf un jagahon ko unlock karta hai jo tumne khud dekhi hain. Kanyakumari se Kashmir
tak ek tap.

---

## Chalane ka tarika

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm test           # 50 unit tests  (noise, India terrain, map + fast travel)
npm run test:headless   # 16 headless tests (poora game loop, 900 frames)
npm run test:all   # dono
npm run build      # production bundle
```

`npm test` me **46 real jagahon ki elevation check hoti hai** — Agra 171 m, Anamudi
2,695 m, Guru Shikhar 1,722 m, Cherrapunji 1,484 m. Koi bhi jagah 350 m se zyada galat
hui to test fail. Mean error abhi **173 m**.

---

## Android APK kaise banega

Is sandbox me **signed APK banana possible nahi hai** — Android SDK, Gradle aur JDK
`dl.google.com` se aate hain jo yahan blocked hai. Lekin game puri tarah mobile-ready hai,
toh APK banana sirf 3 command ka kaam hai **tumhare apne PC par**:

```bash
# 1. is repo ko clone karo
npm install && npm run build

# 2. Capacitor install karo
npm i -D @capacitor/cli @capacitor/core @capacitor/android
npx cap init "Openworld" com.ultrahackertyagi.openworld --web-dir=dist
npx cap add android
npx cap sync

# 3. Android Studio me kholo aur build karo
npx cap open android
```

Android Studio me: **Build → Generate Signed Bundle / APK** → AAB do (Play Store ke liye
AAB chahiye, APK nahi). `minSdkVersion` 26 rakho, `targetSdkVersion` 35.

Pehle se ye cheezein mobile ke liye lagu hain:

- `viewport-fit=cover` + `env(safe-area-inset-*)` — notch aur gesture bar ke neeche kuch nahi jaata
- `touch-action: none` — scroll/zoom gesture game ko nahi cheenta
- Landscape aur portrait dono — portrait me FOV apne aap 64° se 74° ho jaata hai
- Pointer Events (multi-touch) — joystick aur look-dono ek saath, alag ungliyon se
- 154 kB gzipped — 3G par bhi 1 second se kam

---

## Architecture

```
src/
├── main.js              game loop, renderer, boot sequence, quality manager
├── style.css            HUD styling (DOM, not canvas — text crisp rehta hai)
├── core/
│   ├── noise.js         deterministic hash + value noise + fbm + ridged
│   ├── geo.js           lon/lat <-> world metres, PolyField, PolygonSet
│   ├── terrain.js       India ki zameen: heightAt / colorAt / biomeAt / regionAt
│   ├── map.js           national map screen + fast travel
│   ├── props.js         shared low-poly geometry (ped, patthar, ghaas, crystal)
│   ├── world.js         chunk streaming, LOD, instancing, crystal pickup
│   ├── player.js        character + terrain physics + orbit camera
│   ├── npc.js           wander AI wale log
│   ├── sky.js           day/night cycle, sun, moon, stars, fog
│   ├── input.js         keyboard + mouse + touch (ek hi state object)
│   ├── quests.js        objective chain + endless tier
│   ├── hud.js           objective, compass, minimap, map button, toasts, settings
│   └── perf.js          fps monitor + automatic quality scaling
├── data/
│   ├── outline.js       asli India ki coastline + 22 islands (real boundary data)
│   └── india.js         84 shahar, 30 landmarks, 34 nadiya, 16 pahad, 6 ghatsiyan
└── tools/
    ├── extract-india.py boundary se outline nikalta hai (raster + marching squares)
    └── extract-coast.py coastline ko border se alag karta hai
tests/
├── world.test.mjs       16 unit tests — noise aur terrain math
├── india.test.mjs       18 tests — 46 real jagahon ki elevation, monsoon, projection
├── map.test.mjs         16 tests — map projection, distance, fast travel rules
└── headless.test.mjs    16 tests — poora game loop 900 frames simulate karke
```

### Duniya kaise banti hai

**1 unit = 1 metre.** Origin Agra ke paas. Har sample ek lon/lat banata hai aur uske
baad ye pipeline chalta hai:

```
1. zameen ya samundar?    PolygonSet se asli outline ke against exact test
2. base elevation         rolling fbm, 160 + 300 m
3. region override        Gangetic plain, Thar, Deccan, Tibet, NE hills, delta, Rann
4. pahad                  rangeField: sabse paas wali ridge jeet-ti hai (jod-ta nahi)
5. ghatsiyan              floor laga deta hai — Leh 3,500 m par, Kashmir 1,585 m par
6. nadiya                 riverField: channel ke neeche zameen kaat-ti hai
7. kinara                 coastline ke 45 km andar samundar ki taraf jhaad
8. detail                 chaar octave, relief se scaled
```

**Pahad kaise sahi hote hain:** har range ke vertices ke saath unki asli height hoti hai
(Ladakh crest 5,700 m, Anamudi 2,695 m, Guru Shikhar 1,722 m). Ridge ka contribution
`exp(-(d/falloff)^4 × 4)` hai — chautha power isliye kyunki quadratic falloff Leh ko
5.3 km par rakh deta tha, jabki woh 3.5 km par hai aur crest se 17 km door hai.

**Monsoon:** `moistureAt()` me maritime air + Western Ghats ka orographic effect hai.
Konkan 0.93 par gila hai, lehward Mysuru 0.38 par — yeh rain shadow hai, decoration nahi.
Thar 0.00, Cherrapunji 0.99 (Khasi hills monsoon ko 1,500 m par chhed-ti hain).

**Kyunki generation deterministic hai**, do log ek hi coordinate par ek hi pahad dekhte
hain — aur kuch bhi store karne ki zarurat nahi. Chunks 64×64 m ke hote hain, player ke
aas-paas load hote hain aur door jaane par **dispose** ho jaate hain. Memory flat rehti hai,
chahe tum 100 km door chali jao.

### Data kahan se aaya

- **India ki outline:** [udit-001/india-maps-data](https://github.com/udit-001/india-maps-data)
  — district-level polygons, 760 features, 36 states/UTs. Rasterise → marching squares →
  RDP simplify (0.0025° ≈ 275 m) → **31 kB gzipped**, 4 MB nahi.
- **Shahar, nadiya, pahad:** haath se likhe gaye, asli coordinates aur heights ke saath.
  Har elevation `tests/india.test.mjs` me verify hoti hai.
- **Coastline:** outline ke segments ko classify karke nikala gaya — 10 km bahar point
  padosi country me gire to border, samundar me gire to coastline. Isse distance-to-sea
  sahi aata hai, jo monsoon ka base hai.
- **Sadakें (roads):** [OpenStreetMap](https://www.openstreetmap.org/) ka national
  highway network — 11,679 major + 1,507 primary + 978 secondary polylines,
  84,763 points. RDP se simplify karke **415 kB gzipped**. Har 64 m chunk ek 1 km-cell
  index se poochta hai ki kaunsi sadak usse guzarti hai, aur uspar ribbon bitha deta hai.
- **Jheelें (lakes):** 46 asli jheel aur reservoir — Dal, Wular, Pangong Tso, Chilika,
  Hussain Sagar... Terrain me unke liye **bowl carve** hota hai aur surface unke asli
  elevation par rakha jaata hai (clamp ke saath, taaki koi jheel plateau ke upar na taare).
- **Building:** poore India ke real footprints gigabytes ke hote hain, isliye har **79
  asli shahar** ke location par ek deterministic cluster banta hai — density centre se
  door ghat-ti hai, aur size shahar ke tier par depend karta hai. Wahi shahar har baar
  waisa hi dikhta hai.
- **Tapore (islands):** Lakshadweep ke 12 atoll aur Nicobar ke 11 chhote tapu asli
  coordinates par banaye gaye. Pehle Lakshadweep sirf 1×1 km ke placeholder dots the,
  jisse uski rajdhani Kavaratti Arabian Sea me 800 m neeche thi. Ab coral atoll flat
  rakhe jaate hain (2-20 m) jabki bade Andaman/Nicobar ke tapu apni pahadiyon wale
  relief me bane rehte hain.

Map screen par bhi wahi sadakें aur jheelें draw hoti hain — jo map par neela hai, wahi
jheel tum paas jaakar dekh sakte ho.

### Performance budget (budget Android phone, 30 fps)

| Cheez | Karishma |
|---|---|
| Draw calls | ~200 (medium) — har prop type ka **ek hi** InstancedMesh per chunk |
| Material | `MeshLambertMaterial`, PBR nahi — per-pixel mehenga math nahi |
| Shadows | Real shadow map nahi — **blob shadow** (ek quad) |
| Lighting | Baked-style: 1 hemisphere + 1 directional, koi realtime GI nahi |
| Terrain | Uniform 24×24 grid per chunk — LOD seams khatam, koi crack nahi |
| Map screen | 40,000 sample ki relief pass ek baar, phir cached — kholta hi ready |
| Sky | 1 shader, ~10 ALU op/pixel — cubemap lookup nahi |
| Pixel ratio | `min(devicePixelRatio, 1.0)` — phone ki 3x resolution waste nahi |
| Physics | Koi physics engine nahi — sirf `heightAt()` ek call |
| Auto quality | fps < 24 → chunk radius, grass aur resolution apne aap ghat jaate hain |

---

## Gaadiyan: bullock cart se rocket tak

India ka poora transport spectrum game me hai — **1,511 asli machine**, 14 category me.
Har entry me asli brand aur model ka naam hai, aur har category ka apna 3D silhouette.

| Category | Kitne | Kya kya |
|---|---|---|
| Animal & hand drawn | 22 | Bullock cart, camel cart, tonga, thela, rehri, hand rickshaw, cycle rickshaw, e-rickshaw, elephant/horse/mule |
| Bicycle | 24 | Roadster, mountain, city, folding, cargo, tandem, kids, tricycle, e-bicycle, fixed gear |
| Motorcycle & scooter | 268 | Splendor, Pulsar, Apache, Bullet, Himalayan, Activa, Jupiter, Vespa, Hayabusa, Harley, Ducati, BMW, KTM, Triumph, Ola, Ather |
| Auto-rickshaw & 3-wheeler | 34 | Bajaj RE, Piaggio Ape, TVS King, Mahindra Alfa, Chota Hathi, cargo tri, e-rickshaw |
| Car | 371 | Maruti, Tata, Mahindra, Hyundai, Toyota, Honda, Kia, Skoda, VW, MG, Mercedes, BMW, Audi, Porsche, Rolls-Royce, Ferrari, Lamborghini, Ambassador, Padmini |
| Bus | 94 | DTC, BEST, BMTC, Volvo, Scania, Mercedes, sleeper coach, school bus, mini bus, electric bus |
| Truck & goods carrier | 137 | Tata Ace/407/Prima/Signa, Ashok Leyland, Eicher, BharatBenz, Mahindra Blazo, tipper, tanker, dumper, trailer |
| Tractor & farm | 84 | 2WD, 4WD, mini tractor, power tiller, combine harvester, rotavator, plough |
| Construction | 112 | JCB, excavator, bulldozer, wheel loader, pick-n-carry, crane, road roller, paver, concrete mixer, forklift, telehandler |
| Train | 80 | WAP-5, WAP-7, WAG-9, WAG-12, WDM-3A, LHB coach, Vande Bharat, Tejas, Humsafar, metro, tram, toy train, steam |
| Water | 66 | Country boat, ferry, catamaran, houseboat, trawler, cargo ship, cruise ship, naval vessel, jet ski, yacht |
| Airplane | 85 | Cessna, Piper, ATR, A320, B737, business jet, cargo plane, Tejas, Su-30, Rafale, drone, glider, hot air balloon |
| Helicopter | 50 | Bell 407, Robinson R44, HAL Dhruv, Apache, Chinook, Mi-17, Chetak, Leonardo |
| Rocket & spacecraft | 84 | SLV, ASLV, PSLV, GSLV Mk II, LVM3, SSLV, RLV-TD, Gaganyaan, Chandrayaan, Mangalyaan, satellite, rover |

**Kaise banaya gaya hai**

- `src/data/vehicles.js` — poora roster. Compact format (brand + model list) jo load
  par expand hota hai, taaki 1,511 entries ek readable file me rahein.
- `src/core/vehicleModels.js` — **123 silhouette recipes**. Ek recipe ek shape family
  hai: ek hatchback recipe 371 cars ko serve karti hai, ek motorcycle recipe 268 bikes ko.
  Har recipe merged geometry + baked vertex colours emit karti hai, yaani **ek vehicle =
  ek draw call**, koi texture nahi.
- `src/core/vehicle.js` — physics. Har kind ek *domain* me hai (ground / air / water /
  rail / display) aur ek performance envelope me. Envelope `tier` se scale hota hai,
  isliye roster me nayi gaadi add karne par uska sahi behaviour free me mil jaata hai.
- `roadFactorAt()` — asli OSM highway network par gaadi tez chalta hai, khet me dheemi.

**Kaise chalate hain**

`E` dabao — paas ki gaadi me jao. `W/S` speed, `A/D` mud. `Space` brake (hawa me
ooncha), `Shift` hawa me neeche. `E` dobara — bahar aao. Fuel khatam ho jaye to gaadi
ruk jaati hai; shahar me automatic bhar jaati hai. Phone par 🔑 button.

## Abhi kya hai, kya baaki

**Ho gaya:** poora India (3,214 × 2,933 km) asli outline aur elevation ke saath, 79 shahar,
29 landmarks, 33 nadiya, 16 pahad ki ranges, 7 ghatsiyan, 46 jheel, 22 islands
(Andaman + Lakshadweep, saare 33 tapu dry land par), **asli OSM sadakें
(14,164 polylines)**, **79 shaharों par buildings**, national map + fast travel,
region naam HUD me, 8 biomes (Thar desert,
Ladakh cold desert, Meghalaya rainforest, Gangetic plain, Deccan, Western Ghats, Himalaya,
ocean), day/night cycle, third-person movement + sprint + jump + stamina + swimming,
steep-slope sliding, 12 NPC villagers, crystal collection, 7-quest chain + endless mode,
minimap, compass with crystal bearing, settings panel, touch controls, auto quality scaling,
**1,511 asli gaadiyan (bullock cart se rocket tak, 14 category)**, 97 automated tests.

**Agle steps (priority order):**

1. **State-level boundaries** — naksha par 36 states/UTs ke naam aur borders
2. **Weather** — baarish + fog banks, aur monsoon ka asli season (moisture data already hai)
3. **Animals** — Computer-controlled deer/birds, NPC system ko reuse karke
4. **Crafting + inventory** — crystal se cheezein banao
5. **Save/load** — `localStorage` me collected crystals + position
6. **Sound** — procedural WebAudio (koi mp3 download nahi)
7. **Unity/Godot port** — agar visuals ka next level chahiye, toh yehi architecture
   (chunk streaming + `heightAt` + instancing) wahi rahegi

---

## License

MIT — jo chahe karo.
