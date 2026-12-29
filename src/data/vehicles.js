/**
 * The Indian vehicle spectrum — bullock cart to rocket.
 *
 * Every entry is a real machine that has been, or is, used on Indian roads,
 * rails, water or sky. The roster is stored compactly (brand + model list) and
 * expanded at load time so the file stays readable.
 *
 * Each record carries:
 *   cat   – category id (see CATEGORIES)
 *   kind  – silhouette recipe in vehicleModels.js
 *   tier  – 1..5, scales performance within the kind's envelope
 *   seat  – how many people it can carry
 *
 * Performance is NOT stored per vehicle. It is derived from `kind` (the
 * envelope) and `tier` (where this machine sits inside that envelope), so a
 * Lamborghini and a Maruti 800 both get the right feel without hand-tuning
 * 1,071 rows.
 */

export const CATEGORIES = [
  { id: 'animal', name: 'Animal & Hand Drawn', hi: 'Bail gadi se thela', icon: '🐂' },
  { id: 'bicycle', name: 'Bicycle', hi: 'Cycle', icon: '🚲' },
  { id: 'motorcycle', name: 'Motorcycle & Scooter', hi: 'Bike aur scooter', icon: '🏍️' },
  { id: 'auto', name: 'Auto-rickshaw & 3-Wheeler', hi: 'Auto aur tri', icon: '🛺' },
  { id: 'car', name: 'Car', hi: 'Gaadi', icon: '🚗' },
  { id: 'bus', name: 'Bus', hi: 'Bus', icon: '🚌' },
  { id: 'truck', name: 'Truck & Goods Carrier', hi: 'Truck', icon: '🚚' },
  { id: 'tractor', name: 'Tractor & Farm', hi: 'Tractor', icon: '🚜' },
  { id: 'construction', name: 'Construction & Earthmoving', hi: 'JCB aur machine', icon: '🚧' },
  { id: 'train', name: 'Train', hi: 'Rail', icon: '🚆' },
  { id: 'water', name: 'Water Transport', hi: 'Naav aur jahaj', icon: '⛴️' },
  { id: 'airplane', name: 'Airplane', hi: 'Havaai jahaz', icon: '✈️' },
  { id: 'helicopter', name: 'Helicopter', hi: 'Helicopter', icon: '🚁' },
  { id: 'rocket', name: 'Rocket & Spacecraft', hi: 'Rocket', icon: '🚀' },
];

/**
 * [cat, brand, origin, kind, tier, ...models]
 *
 * origin: 'IN' = made in India (or the Indian-built version of a foreign
 *         design), 'JP'/'DE'/'US'/'KR'/'IT'/'GB'/'FR'/'SE'/'CZ'/'SK' = imported.
 */
const ROSTER = [
  // ── 1. Animal & hand drawn ──────────────────────────────────────────────
  ['animal', 'Bullock', 'IN', 'cartAnimal', 1, 'Bullock Cart', 'Bailgadi', 'Bullock Cart (Deccan)'],
  ['animal', 'Camel', 'IN', 'cartCamel', 1, 'Camel Cart', 'Untgadi'],
  ['animal', 'Tonga', 'IN', 'tonga', 1, 'Tonga', 'Horse Tonga', 'Tikka Tonga'],
  ['animal', 'Thela', 'IN', 'thela', 1, 'Thela', 'Handcart', 'Sabzi Thela'],
  ['animal', 'Rehri', 'IN', 'thela', 1, 'Rehri', 'Fruit Rehri'],
  ['animal', 'Rickshaw', 'IN', 'rickshawHand', 1, 'Hand Rickshaw'],
  ['animal', 'Cycle Rickshaw', 'IN', 'rickshawCycle', 1, 'Cycle Rickshaw', 'Hansela Rickshaw'],
  ['animal', 'E-Rickshaw', 'IN', 'rickshawE', 1, 'E-Rickshaw', 'Toto E-Rickshaw'],
  ['animal', 'Mount', 'IN', 'mountAnimal', 1, 'Elephant', 'Horse', 'Camel Mount', 'Mule'],

  // ── 2. Bicycle ─────────────────────────────────────────────────────────
  ['bicycle', 'Roadster', 'IN', 'bicycle', 1, 'Roadster', 'Hero Roadster', 'Atlas Cycle', 'BSA Roadster'],
  ['bicycle', 'Mountain', 'IN', 'bicycleMt', 2, 'Mountain Bike', 'Hero Sprint', 'Firefox Bikes'],
  ['bicycle', 'City', 'IN', 'bicycleCity', 1, 'City Cycle', 'Ladybird', 'Hercules City'],
  ['bicycle', 'Folding', 'IN', 'bicycleFold', 2, 'Folding Cycle', 'Btwin Tilt'],
  ['bicycle', 'Cargo', 'IN', 'bicycleCargo', 2, 'Cargo Cycle', 'Long John'],
  ['bicycle', 'Tandem', 'IN', 'bicycleTandem', 3, 'Tandem Cycle'],
  ['bicycle', 'Kids', 'IN', 'bicycleKids', 1, 'Kids Cycle', 'Tricycle (kid)'],
  ['bicycle', 'Tricycle', 'IN', 'bicycleTri', 1, 'Adult Tricycle', 'Cycle Rickshaw Trike'],
  ['bicycle', 'E-Bicycle', 'IN', 'bicycleE', 3, 'E-Bicycle', 'E-Cycle', 'Hero Lectro'],
  ['bicycle', 'Fixed Gear', 'IN', 'bicycleFixie', 3, 'Fixed Gear', 'Track Cycle'],

  // ── 3. Motorcycle & scooter ────────────────────────────────────────────
  ['motorcycle', 'Hero', 'IN', 'motoStandard', 2, 'Splendor Plus', 'HF Deluxe', 'Passion Pro', 'Glamour', 'Super Splendor', 'Splendor iSmart', 'Impulse', 'Achiever', 'HX24', 'CBZ Xtreme'],
  ['motorcycle', 'Hero', 'IN', 'motoSport', 3, 'Xtreme 160R', 'Xtreme 200R', 'Karizma XMR', 'Karizma ZMR', 'Xoom 110'],
  ['motorcycle', 'Hero', 'IN', 'motoCruiser', 3, 'Mavrick 440'],
  ['motorcycle', 'Hero', 'IN', 'scooter', 2, 'Destini 125', 'Pleasure Plus', 'Maestro Edge', 'Duet'],
  ['motorcycle', 'Honda', 'IN', 'motoStandard', 2, 'Shine', 'SP 125', 'Livo', 'Unicorn', 'Dream Yuga', 'CBF Stunner', 'Navi', 'Aviator'],
  ['motorcycle', 'Honda', 'IN', 'motoStandard', 3, 'CB350 H\'ness', 'CB350 RS'],
  ['motorcycle', 'Honda', 'IN', 'motoSport', 3, 'Hornet 2.0', 'X-Blade', 'CBR150R', 'CBR250R'],
  ['motorcycle', 'Honda', 'IN', 'scooter', 2, 'Activa 6G', 'Activa 125', 'Dio', 'Grazia', 'E-Clutch Activa'],
  ['motorcycle', 'Honda', 'IN', 'scooterMax', 3, 'PCX 160'],
  ['motorcycle', 'Bajaj', 'IN', 'motoStandard', 2, 'Platina 100', 'Platina 110', 'CT 100', 'CT 110', 'Boxer', 'Discover 125', 'Discover 150'],
  ['motorcycle', 'Bajaj', 'IN', 'motoSport', 3, 'Pulsar 125', 'Pulsar 150', 'Pulsar 160 NS', 'Pulsar 180', 'Pulsar 200 NS', 'Pulsar 220F', 'Pulsar N160', 'Pulsar N250', 'Pulsar F250', 'Pulsar RS200', 'Pulsar NS200'],
  ['motorcycle', 'Bajaj', 'IN', 'motoCruiser', 3, 'Avenger 160', 'Avenger 220', 'Avenger Cruise'],
  ['motorcycle', 'Bajaj', 'IN', 'motoAdventure', 4, 'Dominar 250', 'Dominar 400'],
  ['motorcycle', 'Bajaj', 'IN', 'scooter', 3, 'Chetak', 'Chetak Urbane'],
  ['motorcycle', 'TVS', 'IN', 'motoStandard', 2, 'Radeon', 'Sport', 'Star City Plus'],
  ['motorcycle', 'TVS', 'IN', 'motoSport', 3, 'Apache RTR 160', 'Apache RTR 160 4V', 'Apache RTR 180', 'Apache RTR 200 4V', 'Raider 125'],
  ['motorcycle', 'TVS', 'IN', 'motoAdventure', 4, 'Apache RR310', 'Ronin'],
  ['motorcycle', 'TVS', 'IN', 'scooter', 2, 'Jupiter', 'Jupiter 125', 'Wego', 'Zest 110', 'Scooty Pep+', 'Scooty Zest'],
  ['motorcycle', 'TVS', 'IN', 'scooterSport', 3, 'Ntorq 125'],
  ['motorcycle', 'TVS', 'IN', 'scooterE', 3, 'iQube', 'iQube ST'],
  ['motorcycle', 'Royal Enfield', 'IN', 'motoCruiser', 3, 'Classic 350', 'Bullet 350', 'Meteor 350', 'Hunter 350', 'Electra', 'Standard 350', 'Bullet Electra', 'Classic 500', 'Thunderbird 350'],
  ['motorcycle', 'Royal Enfield', 'IN', 'motoAdventure', 4, 'Himalayan', 'Himalayan 450', 'Scram 411', 'Guerrilla 450'],
  ['motorcycle', 'Royal Enfield', 'IN', 'motoCruiser', 4, 'Continental GT 350', 'Continental GT 650', 'Interceptor 650', 'Super Meteor 650', 'Shotgun 650', 'Bear 650'],
  ['motorcycle', 'Yamaha', 'JP', 'motoStandard', 2, 'FZ-S', 'FZ25', 'Fazer 25', 'Saluto', 'SZ', 'FZ FI'],
  ['motorcycle', 'Yamaha', 'JP', 'motoSport', 4, 'MT-15', 'MT-03', 'R15', 'R15M', 'R3', 'R6', 'R1', 'YZF R15 V3'],
  ['motorcycle', 'Yamaha', 'JP', 'motoAdventure', 3, 'XSR155'],
  ['motorcycle', 'Yamaha', 'JP', 'scooter', 2, 'Fascino 125', 'RayZR 125', 'Ray 125', 'Alpha'],
  ['motorcycle', 'Yamaha', 'JP', 'scooterSport', 3, 'Aerox 155'],
  ['motorcycle', 'Suzuki', 'JP', 'motoStandard', 2, 'Gixxer', 'Gixxer SF', 'Intruder 150', 'Hayate'],
  ['motorcycle', 'Suzuki', 'JP', 'motoAdventure', 4, 'Gixxer 250', 'V-Strom SX', 'Katana', 'Hayabusa'],
  ['motorcycle', 'Suzuki', 'JP', 'scooter', 2, 'Access 125', 'Burgman Street', 'Avenis 125', 'Let\'s', 'Zeus'],
  ['motorcycle', 'Suzuki', 'JP', 'scooterMax', 3, 'Burgman 400'],
  ['motorcycle', 'KTM', 'AT', 'motoSport', 4, 'Duke 125', 'Duke 200', 'Duke 250', 'Duke 390', 'RC 125', 'RC 200', 'RC 390', 'Super Duke 390'],
  ['motorcycle', 'KTM', 'AT', 'motoAdventure', 5, 'Adventure 250', 'Adventure 390'],
  ['motorcycle', 'Vespa', 'IT', 'scooter', 3, 'Vespa SXL', 'Vespa VXL', 'Vespa Elegante', 'Vespa Primavera', 'Vespa Sprint'],
  ['motorcycle', 'Aprilia', 'IT', 'motoSport', 5, 'RS 660', 'Tuono 660'],
  ['motorcycle', 'Aprilia', 'IT', 'scooterSport', 4, 'SR 125', 'SR 160', 'SRV 850'],
  ['motorcycle', 'Harley-Davidson', 'US', 'motoCruiser', 5, 'Street 750', 'Iron 883', 'Fat Boy', 'Road King', 'Sportster'],
  ['motorcycle', 'Triumph', 'GB', 'motoCruiser', 5, 'Bonneville T120', 'Speed Twin', 'Thruxton', 'Scrambler 900'],
  ['motorcycle', 'Triumph', 'GB', 'motoSport', 5, 'Street Triple', 'Trident 660', 'Tiger 900', 'Rocket 3'],
  ['motorcycle', 'Ducati', 'IT', 'motoSport', 5, 'Monster', 'Panigale V4', 'Scrambler', 'Multistrada'],
  ['motorcycle', 'BMW Motorrad', 'DE', 'motoAdventure', 5, 'G 310 R', 'G 310 GS', 'R 1250 GS', 'S 1000 RR', 'F 900 R'],
  ['motorcycle', 'Ola Electric', 'IN', 'scooterE', 3, 'S1', 'S1 Pro', 'S1 X', 'S1 Air', 'Roadster X'],
  ['motorcycle', 'Ather', 'IN', 'scooterE', 3, '450X', '450S', '450 Apex', 'Rizta'],
  ['motorcycle', 'Ultraviolette', 'IN', 'motoSport', 4, 'F77', 'F77 Mach 2'],
  ['motorcycle', 'Revolt', 'IN', 'motoStandard', 2, 'RV400', 'RV400 BRZ'],
  ['motorcycle', 'Hero Electric', 'IN', 'scooterE', 1, 'Optima', 'Optima CX', 'Nyx', 'Flash', 'S-Ped'],
  ['motorcycle', 'Ampere', 'IN', 'scooterE', 1, 'Magnus', 'Zeal', 'Vayu', 'Prima'],
  ['motorcycle', 'Okinawa', 'IN', 'scooterE', 1, 'Ridge', 'Praise', 'Lite', 'iPraise'],
  ['motorcycle', 'Simple Energy', 'IN', 'scooterE', 3, 'Simple One'],
  ['motorcycle', 'River', 'IN', 'motoStandard', 3, 'Indie'],
  ['motorcycle', 'Benling', 'IN', 'scooterE', 1, 'Arya', 'Bella', 'Super Quiet'],
  ['motorcycle', 'Pure EV', 'IN', 'scooterE', 1, 'EPluto', 'ETrance+'],
  ['motorcycle', 'Joy e-bike', 'IN', 'scooterE', 1, 'Monster', 'Winner', 'Gen X'],
  ['motorcycle', 'EeVe', 'IN', 'scooterE', 1, 'Eden', 'Marko', 'Solin'],
  ['motorcycle', 'Kawasaki', 'JP', 'motoSport', 5, 'Ninja 300', 'Ninja 650', 'Z650', 'Versys 650', 'Vulcan S'],
  ['motorcycle', 'Jawa', 'IN', 'motoCruiser', 3, 'Jawa', 'Jawa Forty Two', 'Jawa Perak', 'Yezdi', 'Yezdi Scrambler', 'Yezdi Roadster'],
  ['motorcycle', 'Mahindra', 'IN', 'motoStandard', 2, 'Centuro', 'Gustap 250', 'Mojo', 'Pantero'],
  ['motorcycle', 'LML', 'IN', 'scooter', 2, 'Freedom', 'Energy', 'NVX'],
  ['motorcycle', 'Kinetic', 'IN', 'scooter', 1, 'Kinetic Honda', 'Zoom', 'Zing', 'Blaze'],
  ['motorcycle', 'Lambretta', 'IN', 'scooter', 3, 'G350', 'X300', 'V220'],
  ['motorcycle', 'Keeway', 'IN', 'motoStandard', 3, 'K-Light 202', 'V103C', 'Superlight 300'],
  ['motorcycle', 'Zontes', 'CN', 'motoStandard', 3, 'M310', 'G310', 'V310'],
  ['motorcycle', 'Moto Guzzi', 'IT', 'motoCruiser', 5, 'V7', 'California', 'Audace'],
  ['motorcycle', 'Indian', 'US', 'motoCruiser', 5, 'Scout', 'Chief', 'Chieftain', 'FTR'],
  ['motorcycle', 'Norton', 'GB', 'motoSport', 5, 'Commando 961', 'V4SV'],
  ['motorcycle', 'MV Agusta', 'IT', 'motoSport', 5, 'Superveloce', 'Brutale', 'Rush'],
  ['motorcycle', 'Husqvarna', 'SE', 'motoAdventure', 5, 'Svartpilen 401', 'Vitpilen 401', 'Norden 901'],
  ['motorcycle', 'Benelli', 'IT', 'motoStandard', 3, 'Imperiale 400', 'TRK 251', 'Leoncino 500'],
  ['motorcycle', 'Keeway', 'IN', 'motoStandard', 2, 'K-Light 125'],

  // ── 4. Auto-rickshaw & 3-wheeler ───────────────────────────────────────
  ['auto', 'Bajaj', 'IN', 'autoRickshaw', 1, 'Bajaj RE', 'Bajaj RE Compact', 'Bajaj RE E-TEC', 'Bajaj Maxima ZR', 'Bajaj G436'],
  ['auto', 'Piaggio', 'IN', 'autoCargo', 1, 'Ape Mini', 'Ape City', 'Ape E-City', 'Ape Xtra'],
  ['auto', 'TVS', 'IN', 'autoRickshaw', 1, 'TVS King', 'TVS King Duramax', 'TVS King Star'],
  ['auto', 'Mahindra', 'IN', 'autoCargo', 1, 'Alfa', 'Alfa Plus', 'Alfa Load'],
  ['auto', 'Force', 'IN', 'autoCargo', 1, 'Chota Hathi', 'Chota Hathi Cargo'],
  ['auto', 'Kia', 'IN', 'autoRickshaw', 1, 'Kia 3-Wheeler'],
  ['auto', 'Melex', 'IN', 'autoRickshaw', 1, 'Melex 395', 'Melex 395 Plus'],
  ['auto', 'Lohia', 'IN', 'autoCargo', 1, 'Lohia Auto', 'Lohia Comfort', 'Lohia Humsafar'],
  ['auto', 'Yamaha', 'IN', 'autoRickshaw', 1, 'Yamaha E-Rickshaw'],
  ['auto', 'Terra', 'IN', 'autoCargo', 1, 'Terra Motors E-Rickshaw'],
  ['auto', 'Saera', 'IN', 'autoRickshaw', 1, 'Saera Electric Auto'],
  ['auto', 'Montra', 'IN', 'autoCargo', 1, 'Montra Electric Auto'],
  ['auto', 'E-Rickshaw', 'IN', 'rickshawE', 1, 'E-Rickshaw (Cargo)', 'E-Rickshaw (Passenger)', 'E-Rickshaw Loader'],
  ['auto', 'Atul', 'IN', 'autoCargo', 1, 'Atul Auto', 'Atul Smart', 'Atul Gem'],
  ['auto', 'Bajaj', 'IN', 'autoCargo', 1, 'Bajaj G415 Cargo'],

  // ── 5. Car ─────────────────────────────────────────────────────────────
  ['car', 'Maruti Suzuki', 'IN', 'hatchback', 2, 'Alto 800', 'Alto K10', 'S-Presso', 'Celerio', 'WagonR', 'Swift', 'Baleno', 'Dzire', 'Ciaz', 'Ignis', 'Eeco', 'Tour S', 'Celerio X', 'WagonR Stingray'],
  ['car', 'Maruti Suzuki', 'IN', 'suv', 3, 'Brezza', 'Grand Vitara', 'Fronx', 'Jimny', 'XL6', 'Ertiga', 'Invicto', 'S-Cross', 'Vitara Brezza', 'SX4 S-Cross'],
  ['car', 'Tata', 'IN', 'hatchback', 2, 'Tiago', 'Tigor', 'Altroz', 'Tiago EV', 'Tigor EV'],
  ['car', 'Tata', 'IN', 'suv', 3, 'Punch', 'Nexon', 'Harrier', 'Safari', 'Curvv', 'Nexon EV', 'Punch EV', 'Harrier EV', 'Curvv EV', 'Safari Storme', 'Sumo', 'Sumo Gold', 'Venture', 'Xenon', 'Zest'],
  ['car', 'Mahindra', 'IN', 'suv', 4, 'Scorpio N', 'Scorpio Classic', 'XUV700', 'XUV300', 'XUV400 EV', 'Thar', 'Thar Roxx', 'Bolero', 'Bolero Neo', 'Marazzo', 'Alturas G4', 'TUV300', 'KUV100', 'Xylo', 'Quanto', 'Verito', 'e2o', 'eVerito', 'BE 6', 'XEV 9e', 'XUV500', 'Armada', 'Marshal', 'Goa'],
  ['car', 'Hyundai', 'KR', 'hatchback', 2, 'Grand i10', 'i10', 'i20', 'i20 N Line', 'Aura', 'Exter', 'Santro', 'Getz', 'Accent', 'Aveo', 'U-VA', 'Spark', 'Beat', 'Eon'],
  ['car', 'Hyundai', 'KR', 'sedan', 3, 'Verna', 'Verna Facelift', 'Elantra', 'Xcent'],
  ['car', 'Hyundai', 'KR', 'suv', 3, 'Creta', 'Venue', 'Alcazar', 'Tucson', 'Santa Fe', 'Ioniq 5', 'Kona Electric', 'Terracan', 'Palisade'],
  ['car', 'Toyota', 'JP', 'mpv', 3, 'Innova Crysta', 'Innova Hycross', 'Rumion'],
  ['car', 'Toyota', 'JP', 'suv', 4, 'Fortuner', 'Hilux', 'Urban Cruiser Hyryder', 'Land Cruiser 300', 'Land Cruiser Prado'],
  ['car', 'Toyota', 'JP', 'sedan', 3, 'Glanza', 'Camry', 'Corolla Altis', 'Yaris', 'Vellfire', 'Corolla'],
  ['car', 'Honda', 'JP', 'sedan', 3, 'City', 'Amaze', 'Civic', 'Accord', 'WR-V', 'Elevate', 'Jazz', 'CR-V', 'BR-V', 'Mobilio', 'Brio'],
  ['car', 'Kia', 'KR', 'suv', 3, 'Seltos', 'Sonet', 'Carens', 'Syros', 'EV6', 'EV9'],
  ['car', 'Kia', 'KR', 'mpv', 3, 'Carnival'],
  ['car', 'Skoda', 'CZ', 'suv', 3, 'Kushaq', 'Kodiaq', 'Karoq', 'Yeti'],
  ['car', 'Skoda', 'CZ', 'sedan', 3, 'Slavia', 'Octavia', 'Superb', 'Rapid', 'Fabia', 'Laura', 'Octavia RS'],
  ['car', 'Volkswagen', 'DE', 'suv', 3, 'Taigun', 'Tiguan', 'T-Roc', 'Touareg'],
  ['car', 'Volkswagen', 'DE', 'sedan', 3, 'Virtus', 'Vento', 'Passat', 'Polo', 'Beetle', 'Jetta', 'Ameo'],
  ['car', 'MG', 'GB', 'suv', 3, 'Hector', 'Hector Plus', 'Astor', 'Gloster', 'ZS EV', 'Windsor EV', 'Comet EV', 'Cyberster', 'Windsor'],
  ['car', 'Renault', 'FR', 'hatchback', 2, 'Kwid', 'Kiger', 'Triber', 'Scala'],
  ['car', 'Renault', 'FR', 'suv', 3, 'Duster', 'Captur', 'Fluence', 'Pulse', 'Lodgy'],
  ['car', 'Nissan', 'JP', 'suv', 3, 'Magnite', 'Kicks', 'Terrano', 'X-Trail', 'Sunny', 'Micra'],
  ['car', 'Citroen', 'FR', 'hatchback', 2, 'C3', 'eC3', 'C3 Aircross'],
  ['car', 'Citroen', 'FR', 'suv', 3, 'C5 Aircross'],
  ['car', 'Jeep', 'US', 'suv', 4, 'Compass', 'Meridian', 'Wrangler', 'Grand Cherokee', 'Cherokee'],
  ['car', 'Force', 'IN', 'jeep', 3, 'Gurkha', 'Gurkha 5-Door', 'Force One', 'Trax Cruiser'],
  ['car', 'Mercedes-Benz', 'DE', 'luxurySedan', 5, 'A-Class', 'C-Class', 'E-Class', 'S-Class', 'CLA', 'CLS', 'E-Class All-Terrain', 'EQS', 'EQE', 'AMG GT', 'E 300', 'S 500'],
  ['car', 'Mercedes-Benz', 'DE', 'suv', 5, 'GLA', 'GLB', 'GLC', 'GLE', 'GLS', 'G-Class', 'GLS Maybach', 'S-Class Maybach', 'EQC', 'EQS SUV', 'GLC Coupe', 'V-Class', 'Vito'],
  ['car', 'BMW', 'DE', 'luxurySedan', 5, '2 Series', '3 Series', '5 Series', '7 Series', '8 Series', 'i4', 'i7', 'M3', 'M4', 'M5', 'M2'],
  ['car', 'BMW', 'DE', 'suv', 5, 'X1', 'X3', 'X4', 'X5', 'X6', 'X7', 'iX', 'iX1', 'XM', 'Z4'],
  ['car', 'Audi', 'DE', 'luxurySedan', 5, 'A4', 'A6', 'A8', 'A5', 'S5', 'RS5', 'RS6', 'e-tron GT'],
  ['car', 'Audi', 'DE', 'suv', 5, 'Q2', 'Q3', 'Q5', 'Q7', 'Q8', 'e-tron', 'RS Q8', 'SQ5'],
  ['car', 'Porsche', 'DE', 'sportsCar', 5, '911', 'Cayenne', 'Macan', 'Panamera', '718 Cayman', '718 Boxster', 'Taycan'],
  ['car', 'Volvo', 'SE', 'suv', 5, 'XC40', 'XC60', 'XC90', 'EX30', 'EX90', 'C40'],
  ['car', 'Volvo', 'SE', 'luxurySedan', 5, 'S60', 'S90', 'V90', 'V60', 'V40', 'XC70'],
  ['car', 'Land Rover', 'GB', 'suv', 5, 'Range Rover', 'Range Rover Sport', 'Range Rover Velar', 'Range Rover Evoque', 'Defender', 'Discovery', 'Discovery Sport', 'Freelander'],
  ['car', 'Jaguar', 'GB', 'luxurySedan', 5, 'XE', 'XF', 'XJ', 'F-Type', 'E-Pace', 'F-Pace', 'I-Pace'],
  ['car', 'Lexus', 'JP', 'luxurySedan', 5, 'ES', 'LS', 'LC', 'LM', 'NX', 'RX', 'LX', 'UX'],
  ['car', 'Rolls-Royce', 'GB', 'luxurySedan', 5, 'Phantom', 'Ghost', 'Wraith', 'Dawn', 'Cullinan', 'Spectre'],
  ['car', 'Bentley', 'GB', 'luxurySedan', 5, 'Continental GT', 'Flying Spur', 'Bentayga', 'Azure', 'Mulsanne'],
  ['car', 'Ferrari', 'IT', 'hypercar', 5, '296 GTB', 'Roma', 'Roma Spider', 'Portofino', 'SF90', 'F8', '812', 'Purosangue'],
  ['car', 'Lamborghini', 'IT', 'hypercar', 5, 'Huracán', 'Aventador', 'Urus', 'Revuelto', 'Sián', 'Countach'],
  ['car', 'McLaren', 'GB', 'hypercar', 5, '720S', 'Artura', 'GT', '570S', 'P1'],
  ['car', 'Aston Martin', 'GB', 'hypercar', 5, 'Vantage', 'DB11', 'DB12', 'DBX', 'Rapide'],
  ['car', 'Maserati', 'IT', 'luxurySedan', 5, 'Ghibli', 'Quattroporte', 'Levante', 'Grecale', 'GranTurismo', 'MC20'],
  ['car', 'Lotus', 'GB', 'sportsCar', 5, 'Evora', 'Emira', 'Elise', 'Eletre', 'Exige'],
  ['car', 'Tesla', 'US', 'sedan', 5, 'Model 3', 'Model Y', 'Model S', 'Model X'],
  ['car', 'Heritage', 'IN', 'hatchback', 1, 'Maruti 800', 'Maruti Omni', 'Maruti Gypsy', 'Maruti 1000', 'Maruti Esteem', 'Maruti Zen', 'Maruti Baleno (Old)', 'Maruti Esteem Diesel', 'Maruti WagonR (Old)', 'Maruti Alto (Old)'],
  ['car', 'Heritage', 'IN', 'sedan', 1, 'Hindustan Ambassador', 'Ambassador Avigo', 'Ambassador Mark X', 'Ambassador Classic', 'Premier Padmini', 'Premier 118NE', 'Hindustan Contessa', 'Standard Herald', 'Tata Sierra', 'Tata Estate', 'Tata Sumo (Old)', 'Mahindra Armada', 'Mahindra Jeep', 'Mahindra Major', 'Mahindra Classic', 'Mahindra Loadboy'],
  ['car', 'Heritage', 'IN', 'suv', 1, 'Mahindra Thar (Old)', 'Mahindra Bolero (Old)', 'Tata Sumo Victa', 'Mahindra Armada (Old)', 'Mahindra Voyager'],

  // ── 6. Bus ─────────────────────────────────────────────────────────────
  ['bus', 'DTC', 'IN', 'busCity', 2, 'DTC Bus', 'DTC Low Floor Bus', 'DTC AC Bus', 'DTC Electric Bus', 'DTC Cluster Bus'],
  ['bus', 'BEST', 'IN', 'busCity', 2, 'BEST Bus', 'BEST AC Bus', 'BEST Electric Bus', 'BEST Double Decker'],
  ['bus', 'BMTC', 'IN', 'busCity', 2, 'BMTC Bus', 'BMTC Vayu Vajra', 'BMTC Electric Bus'],
  ['bus', 'MTS', 'IN', 'busCity', 2, 'MTS Bus', 'MTS Electric Bus'],
  ['bus', 'TSRTC', 'IN', 'busCity', 2, 'TSRTC Bus', 'TSRTC Metro Express'],
  ['bus', 'APSRTC', 'IN', 'busCity', 2, 'APSRTC Bus', 'APSRTC Garuda Plus'],
  ['bus', 'KSRTC', 'IN', 'busCity', 2, 'KSRTC Bus', 'KSRTC Airavat', 'KSRTC Rajahamsa'],
  ['bus', 'MSRTC', 'IN', 'busCity', 2, 'MSRTC Bus', 'MSRTC Shivneri', 'MSRTC Ashwamedh'],
  ['bus', 'Gujarat', 'IN', 'busCity', 2, 'GSRTC Bus', 'AMTS Bus', 'BRTS Bus'],
  ['bus', 'Kolkata', 'IN', 'busCity', 2, 'WBTC Bus', 'CSTC Bus', 'Kolkata Double Decker'],
  ['bus', 'Chennai', 'IN', 'busCity', 2, 'MTC Chennai Bus', 'Chennai Electric Bus'],
  ['bus', 'Volvo', 'SE', 'busCoach', 4, 'Volvo 9400', 'Volvo 9400 XL', 'Volvo 9700', 'Volvo B11R', 'Volvo 8400', 'Volvo 8500'],
  ['bus', 'Scania', 'SE', 'busCoach', 4, 'Scania Metrolink', 'Scania Tourister', 'Scania K113', 'Scania K124'],
  ['bus', 'Mercedes-Benz', 'DE', 'busCoach', 4, 'Mercedes Intouro', 'Mercedes OF 1318', 'Mercedes OF 917', 'Mercedes 915'],
  ['bus', 'Ashok Leyland', 'IN', 'busCoach', 3, 'Ashok Leyland Viking', 'Ashok Leyland Falcon', 'Ashok Leyland Lynx', 'Ashok Leyland Cheetah', 'Ashok Leyland Stag'],
  ['bus', 'Tata', 'IN', 'busCoach', 3, 'Tata Starbus', 'Tata Magna', 'Tata Ultra Bus', 'Tata LPO', 'Tata Marcopolo'],
  ['bus', 'Eicher', 'IN', 'busCoach', 3, 'Eicher Skyline', 'Eicher Pro Bus', 'Eicher 11.10 Bus', 'Eicher 20.16 Bus'],
  ['bus', 'JBM', 'IN', 'busElectric', 3, 'JBM Electric Bus', 'JBM EcroLIFE', 'JBM City Bus'],
  ['bus', 'Olectra', 'IN', 'busElectric', 3, 'Olectra Electric Bus', 'Olectra BYD K9'],
  ['bus', 'PMI', 'IN', 'busElectric', 3, 'PMI Electric Bus'],
  ['bus', 'Goldstone', 'IN', 'busElectric', 3, 'Goldstone Electric Bus'],
  ['bus', 'Kinitech', 'IN', 'busElectric', 3, 'Kinitech Electric Bus'],
  ['bus', 'BYD', 'CN', 'busElectric', 3, 'BYD K9', 'BYD K7', 'BYD B12'],
  ['bus', 'Yutong', 'CN', 'busElectric', 3, 'Yutong E12', 'Yutong E10'],
  ['bus', 'Tata', 'IN', 'busSleeper', 3, 'Tata Sleeper Coach', 'Tata Volvo Sleeper'],
  ['bus', 'Ashok Leyland', 'IN', 'busSleeper', 3, 'Ashok Leyland Sleeper Coach'],
  ['bus', 'Volvo', 'SE', 'busSleeper', 4, 'Volvo Sleeper Coach', 'Volvo Multi-Axle Sleeper'],
  ['bus', 'Scania', 'SE', 'busSleeper', 4, 'Scania Sleeper Coach'],
  ['bus', 'School', 'IN', 'schoolBus', 2, 'School Bus', 'Private School Bus', 'School Van'],
  ['bus', 'Mini', 'IN', 'miniBus', 2, 'Mini Bus', 'Tata Magic', 'Force Traveller', 'Force Cruiser', 'Mahindra Supro', 'Maruti Eeco Bus', 'Toyota Hiace'],
  ['bus', 'Vintage', 'IN', 'busVintage', 1, 'Leyland Tiger', 'Tata LP 909', 'Leyland Comet', 'DTC Vintage Bus', 'BEST Vintage Bus'],

  // ── 7. Truck & goods carrier ───────────────────────────────────────────
  ['truck', 'Tata', 'IN', 'truckLight', 2, 'Tata Ace', 'Tata Ace Gold', 'Tata Ace Zip', 'Tata Ace EV', 'Tata Intra', 'Tata Super Ace', 'Tata 407', 'Tata 407 Gold', 'Tata 1109', 'Tata 1512', 'Tata 1613', 'Tata 1212'],
  ['truck', 'Tata', 'IN', 'truckHeavy', 4, 'Tata Prima', 'Tata Prima 4028', 'Tata Signa', 'Tata Signa 5530', 'Tata Ultra', 'Tata LPT', 'Tata 1618', 'Tata 4923', 'Tata 2518', 'Tata 3123', 'Tata 4030'],
  ['truck', 'Tata', 'IN', 'truckTipper', 4, 'Tata Tipper', 'Tata Prima Tipper', 'Tata Signa Tipper', 'Tata 1613 Tipper', 'Tata 713 Tipper'],
  ['truck', 'Ashok Leyland', 'IN', 'truckLight', 2, 'Ashok Leyland Dost', 'Ashok Leyland Bada Dost', 'Ashok Leyland Partner', 'Ashok Leyland MiTR', 'Ashok Leyland Ecomet', 'Ashok Leyland 4S'],
  ['truck', 'Ashok Leyland', 'IN', 'truckHeavy', 4, 'Ashok Leyland 2518', 'Ashok Leyland 3118', 'Ashok Leyland 3520', 'Ashok Leyland 4020', 'Ashok Leyland 4220', 'Ashok Leyland 4825', 'Ashok Leyland Captain', 'Ashok Leyland AVTR', 'Ashok Leyland U-Truck', 'Ashok Leyland Comet'],
  ['truck', 'Ashok Leyland', 'IN', 'truckTipper', 4, 'Ashok Leyland Tipper', 'Ashok Leyland 2820 Tipper', 'Ashok Leyland Haulage'],
  ['truck', 'Eicher', 'IN', 'truckHeavy', 4, 'Eicher Pro 2049', 'Eicher Pro 3015', 'Eicher Pro 3019', 'Eicher Pro 8035', 'Eicher Pro 3014', 'Eicher Pro 6025', 'Eicher Pro 11049', 'Eicher 11.10', 'Eicher 20.16'],
  ['truck', 'Eicher', 'IN', 'truckLight', 2, 'Eicher Pro 2049 Light', 'Eicher Skyline Light'],
  ['truck', 'Mahindra', 'IN', 'truckLight', 2, 'Mahindra Jeeto', 'Mahindra Alfa Load', 'Mahindra Bolero Pik-Up', 'Mahindra Supro', 'Mahindra Furio'],
  ['truck', 'Mahindra', 'IN', 'truckHeavy', 4, 'Mahindra Blazo', 'Mahindra Blazo X', 'Mahindra Blazo X 35', 'Mahindra Furio 12', 'Mahindra Furio 17', 'Mahindra Loadking', 'Mahindra Truxo'],
  ['truck', 'BharatBenz', 'IN', 'truckHeavy', 4, 'BharatBenz 1217C', 'BharatBenz 1617R', 'BharatBenz 2523C', 'BharatBenz 2823C', 'BharatBenz 4023T', 'BharatBenz 4428R', 'BharatBenz 4828R'],
  ['truck', 'Force', 'IN', 'truckLight', 2, 'Force Matador', 'Force Traveller Cargo', 'Force Cargo Van', 'Force Trax Cruiser Cargo'],
  ['truck', 'AMW', 'IN', 'truckHeavy', 4, 'AMW 2518', 'AMW 4923', 'AMW 5530'],
  ['truck', 'Volvo', 'SE', 'truckHeavy', 5, 'Volvo FH', 'Volvo FM', 'Volvo FMX', 'Volvo VNL', 'Volvo B9R'],
  ['truck', 'Scania', 'SE', 'truckHeavy', 5, 'Scania R-Series', 'Scania S-Series', 'Scania G-Series', 'Scania P-Series'],
  ['truck', 'Mercedes-Benz', 'DE', 'truckHeavy', 5, 'Mercedes Actros', 'Mercedes Axor', 'Mercedes 3118', 'Mercedes 2523'],
  ['truck', 'DAF', 'NL', 'truckHeavy', 5, 'DAF XF', 'DAF CF', 'DAF LF'],
  ['truck', 'MAN', 'DE', 'truckHeavy', 5, 'MAN TGX', 'MAN TGS', 'MAN CLA'],
  ['truck', 'Tata', 'IN', 'truckTanker', 4, 'Tata Fuel Tanker', 'Tata Water Tanker', 'Tata Chemical Tanker', 'Tata LPG Tanker', 'Tata Milk Tanker'],
  ['truck', 'Ashok Leyland', 'IN', 'truckTanker', 4, 'Ashok Leyland Fuel Tanker', 'Ashok Leyland Water Tanker', 'Ashok Leyland LPG Tanker'],
  ['truck', 'Eicher', 'IN', 'truckTanker', 4, 'Eicher Fuel Tanker', 'Eicher Water Tanker'],
  ['truck', 'Tata', 'IN', 'truckTrailer', 4, 'Tata Trailer', 'Tata Container Trailer', 'Tata Flatbed Trailer', 'Tata Lowbed Trailer', 'Tata Bulk Cement Trailer'],
  ['truck', 'Ashok Leyland', 'IN', 'truckTrailer', 4, 'Ashok Leyland Trailer', 'Ashok Leyland Container Trailer', 'Ashok Leyland Flatbed'],
  ['truck', 'Eicher', 'IN', 'truckTrailer', 4, 'Eicher Trailer', 'Eicher Container Trailer'],
  ['truck', 'Tata', 'IN', 'truckDumper', 4, 'Tata Dumper', 'Tata 2523 Dumper', 'Tata 3535 Dumper', 'Tata 4923 Dumper'],
  ['truck', 'Ashok Leyland', 'IN', 'truckDumper', 4, 'Ashok Leyland Dumper', 'Ashok Leyland 3535 Dumper'],
  ['truck', 'BEML', 'IN', 'truckDumper', 5, 'BEML Dump Truck', 'BEML BH60', 'BEML BH100'],
  ['truck', 'Heritage', 'IN', 'truckVintage', 1, 'Tata 709', 'Tata 1109 (Old)', 'Leyland Comet (Old)', 'Tata LPS 401', 'Ashok Leyland 404'],

  // ── 8. Tractor & farm ──────────────────────────────────────────────────
  ['tractor', 'Mahindra', 'IN', 'tractor', 3, 'Mahindra 275 DI', 'Mahindra 575 DI', 'Mahindra 585 DI', 'Mahindra Arjun', 'Mahindra Yuvraj', 'Mahindra Yuvo', 'Mahindra Novo', 'Mahindra JIVO', 'Mahindra Bhoomiputra', 'Mahindra Swaraj'],
  ['tractor', 'Swaraj', 'IN', 'tractor', 3, 'Swaraj 735 FE', 'Swaraj 744 FE', 'Swaraj 855 FE', 'Swaraj 963 FE', 'Swaraj 735 XM', 'Swaraj 917'],
  ['tractor', 'Sonalika', 'IN', 'tractor', 3, 'Sonalika DI 35', 'Sonalika DI 47', 'Sonalika DI 60', 'Sonalika Worldtrac', 'Sonalika Tiger', 'Sonalika MM'],
  ['tractor', 'John Deere', 'US', 'tractor', 4, 'John Deere 5050D', 'John Deere 5105', 'John Deere 5310', 'John Deere 5315', 'John Deere 6110', 'John Deere W70'],
  ['tractor', 'New Holland', 'IT', 'tractor', 4, 'New Holland 3630', 'New Holland 4010', 'New Holland 4510', 'New Holland 5010', 'New Holland 5500'],
  ['tractor', 'Massey Ferguson', 'US', 'tractor', 4, 'Massey Ferguson 1035', 'Massey Ferguson 241', 'Massey Ferguson 245', 'Massey Ferguson 9500', 'Massey Ferguson 1038'],
  ['tractor', 'Escorts', 'IN', 'tractor', 3, 'Farmtrac 60', 'Farmtrac 45', 'Powertrac 439', 'Powertrac Euro', 'Escorts 355'],
  ['tractor', 'Eicher', 'IN', 'tractor', 3, 'Eicher 333', 'Eicher 380', 'Eicher 551', 'Eicher 380 Super'],
  ['tractor', 'Tafe', 'IN', 'tractor', 3, 'TAFE 5900', 'TAFE 8515', 'TAFE 45 DI', 'Eicher Tafe'],
  ['tractor', 'Mini', 'IN', 'tractorMini', 2, 'Mini Tractor', 'Kubota Mini', 'Mahindra Mini Yuvraj', 'Sonalika Mini', 'Farmtrac Mini'],
  ['tractor', 'Power Tiller', 'IN', 'powerTiller', 2, 'Power Tiller', 'Kamal Power Tiller', 'VST Power Tiller', 'Shaktimaan'],
  ['tractor', 'Harvest', 'IN', 'harvester', 4, 'Combine Harvester', 'Preethi Combine', 'Kubota Combine', 'John Deere Combine', 'Mahindra Combine', 'Sonalika Combine', 'Claas Combine'],
  ['tractor', 'Implements', 'IN', 'farmImplement', 1, 'Rotavator', 'Cultivator', 'Seed Drill', 'Paddy Thresher', 'Sugarcane Crusher', 'Chaff Cutter', 'Potato Digger', 'Laser Leveller', 'Baler', 'Sprayer (Tractor)', 'Plough', 'Harrow', 'Trolley (Bullock)', 'Cart (Tractor)'],
  ['tractor', 'EV', 'IN', 'tractorE', 3, 'Monarch Tractor', 'Kubota EV Tractor', 'Sonalika EV'],

  // ── 9. Construction & earthmoving ──────────────────────────────────────
  ['construction', 'JCB', 'IN', 'jcb', 4, 'JCB 3DX', 'JCB 4DX', 'JCB NXT 3DX', 'JCB 3DX Plus', 'JCB 205', 'JCB 140'],
  ['construction', 'Escorts', 'IN', 'jcb', 4, 'Escorts HD 206', 'Escorts Farmtrac 3DX', 'Escorts Ecosmart'],
  ['construction', 'Tata', 'IN', 'jcb', 4, 'Tata Hitachi EX', 'Tata 3DX', 'Tata Construction'],
  ['construction', 'ACE', 'IN', 'jcb', 4, 'ACE 3DX', 'ACE Crux', 'ACE Backhoe'],
  ['construction', 'Action', 'IN', 'jcb', 4, 'Action 3DX', 'Action Construction'],
  ['construction', 'Caterpillar', 'US', 'jcb', 5, 'Caterpillar 424', 'Caterpillar 420', 'Caterpillar 430'],
  ['construction', 'Komatsu', 'JP', 'excavator', 5, 'Komatsu PC200', 'Komatsu PC210', 'Komatsu PC300', 'Komatsu PC400', 'Komatsu PC1250'],
  ['construction', 'Caterpillar', 'US', 'excavator', 5, 'Caterpillar 320', 'Caterpillar 323', 'Caterpillar 336', 'Caterpillar 390'],
  ['construction', 'JCB', 'IN', 'excavator', 4, 'JCB JS130', 'JCB JS200', 'JCB JS220'],
  ['construction', 'Volvo', 'SE', 'excavator', 5, 'Volvo EC210', 'Volvo EC300', 'Volvo EC480'],
  ['construction', 'Hyundai', 'KR', 'excavator', 5, 'Hyundai R215', 'Hyundai R220', 'Hyundai R350'],
  ['construction', 'Caterpillar', 'US', 'bulldozer', 5, 'Caterpillar D6', 'Caterpillar D8', 'Caterpillar D9', 'Caterpillar D11'],
  ['construction', 'Komatsu', 'JP', 'bulldozer', 5, 'Komatsu D65', 'Komatsu D155', 'Komatsu D375'],
  ['construction', 'BEML', 'IN', 'bulldozer', 4, 'BEML Bulldozer', 'BEML D65', 'BEML D355'],
  ['construction', 'Caterpillar', 'US', 'loader', 5, 'Caterpillar 950', 'Caterpillar 966', 'Caterpillar 980'],
  ['construction', 'JCB', 'IN', 'loader', 4, 'JCB 457', 'JCB 455', 'JCB Wheel Loader'],
  ['construction', 'Tata', 'IN', 'loader', 4, 'Tata Wheel Loader', 'Tata 456'],
  ['construction', 'Escorts', 'IN', 'pickNCarry', 3, 'Escorts Pick-N-Carry', 'Escorts F240', 'Escorts Crane'],
  ['construction', 'Tata', 'IN', 'pickNCarry', 3, 'Tata Pick-N-Carry', 'Tata 15 Crane', 'Tata 20 Crane'],
  ['construction', 'ACE', 'IN', 'pickNCarry', 3, 'ACE Pick-N-Carry', 'ACE 15 Crane'],
  ['construction', 'Mobile Crane', 'IN', 'crane', 4, 'Mobile Crane 50T', 'Mobile Crane 100T', 'Mobile Crane 200T', 'Crawler Crane', 'Tower Crane', 'Rough Terrain Crane', 'All Terrain Crane'],
  ['construction', 'Tata', 'IN', 'crane', 4, 'Tata Crane 20T', 'Tata Crane 50T', 'Tata Crane 100T'],
  ['construction', 'Escorts', 'IN', 'crane', 4, 'Escorts Crane 50T', 'Escorts Crane 100T'],
  ['construction', 'Road Roller', 'IN', 'roadRoller', 3, 'Road Roller', 'Vibratory Roller', 'Tandem Roller', 'Sheepsfoot Roller', 'Pneumatic Roller'],
  ['construction', 'JCB', 'IN', 'roadRoller', 4, 'JCB Roller', 'JCB Tandem Roller', 'JCB Vibratory Roller'],
  ['construction', 'Paver', 'IN', 'paver', 3, 'Road Paver', 'Asphalt Paver', 'Bitumen Paver', 'Vogele Paver'],
  ['construction', 'Concrete', 'IN', 'concreteMixer', 3, 'Concrete Mixer', 'Transit Mixer', 'Concrete Pump', 'Batching Plant'],
  ['construction', 'Tata', 'IN', 'concreteMixer', 4, 'Tata Transit Mixer', 'Tata Concrete Pump'],
  ['construction', 'Ashok Leyland', 'IN', 'concreteMixer', 4, 'Ashok Leyland Transit Mixer', 'Ashok Leyland Concrete Mixer'],
  ['construction', 'Forklift', 'IN', 'forklift', 3, 'Forklift 3T', 'Forklift 5T', 'Reach Truck', 'Pallet Truck'],
  ['construction', 'Telehandler', 'IN', 'telehandler', 4, 'Telehandler', 'JCB Telehandler', 'Manitou Telehandler'],
  ['construction', 'Skid Steer', 'IN', 'skidSteer', 3, 'Skid Steer Loader', 'Bobcat', 'Mini Loader'],
  ['construction', 'Compactor', 'IN', 'compactor', 3, 'Plate Compactor', 'Soil Compactor', 'Trench Compactor'],
  ['construction', 'Piling', 'IN', 'pilingRig', 4, 'Piling Rig', 'Bore Pile Rig', 'Rotary Rig'],

  // ── 10. Train ──────────────────────────────────────────────────────────
  ['train', 'Indian Railways', 'IN', 'trainElectric', 5, 'WAP-5', 'WAP-7', 'WAP-4', 'WAG-9', 'WAG-9H', 'WAG-12', 'WAG-7', 'WAP-1'],
  ['train', 'Indian Railways', 'IN', 'trainDiesel', 4, 'WDM-3A', 'WDM-2', 'WDM-3D', 'WDP-4', 'WDP-4B', 'WDP-4D', 'WDS-6', 'WDG-3A', 'WDM-2G'],
  ['train', 'Indian Railways', 'IN', 'trainHighSpeed', 5, 'Vande Bharat Express', 'Vande Bharat Sleeper', 'Train 18', 'Tejas Express', 'Humsafar Express', 'Gatimaan Express', 'Rajdhani Express', 'Shatabdi Express', 'Duronto Express'],
  ['train', 'Metro', 'IN', 'metro', 4, 'Delhi Metro', 'DMRC RS10', 'Mumbai Metro', 'Metro Line 3', 'Bengaluru Metro', 'Chennai Metro', 'Kolkata Metro', 'Hyderabad Metro', 'Jaipur Metro', 'Kochi Metro', 'Ahmedabad Metro', 'Pune Metro', 'Nagpur Metro', 'Lucknow Metro', 'Kanpur Metro'],
  ['train', 'Tram', 'IN', 'tram', 2, 'Kolkata Tram', 'Vintage Tram'],
  ['train', 'Toy Train', 'IN', 'toyTrain', 1, 'Darjeeling Himalayan Railway', 'Nilgiri Mountain Railway', 'Kalka Shimla Railway', 'Matheran Hill Railway', 'Kangra Valley Railway'],
  ['train', 'Heritage', 'IN', 'trainVintage', 2, 'Fairy Queen', 'Palace on Wheels', 'Deccan Odyssey', 'Golden Chariot', 'Royal Rajasthan on Wheels', 'Maharajas\' Express'],
  ['train', 'Freight', 'IN', 'trainFreight', 4, 'BOXN Rake', 'BOXNHL Rake', 'BTPN Rake', 'BCN Rake', 'BRN Rake', 'BLC Rake', 'Container Rake'],
  ['train', 'Coach', 'IN', 'trainCoach', 3, 'LHB Coach', 'ICF Coach', 'Sleeper Coach', 'AC 3-Tier Coach', 'AC 2-Tier Coach', 'AC First Class Coach', 'General Coach', 'Chair Car Coach', 'Pantry Car', 'LHB Pantry'],
  ['train', 'Rail', 'IN', 'trainMono', 2, 'Monorail', 'Mumbai Monorail', 'Chennai Monorail'],
  ['train', 'Rail', 'IN', 'trainMaglev', 5, 'Maglev Train', 'Hyperloop Pod'],
  ['train', 'Rail', 'IN', 'trainSteam', 1, 'Steam Locomotive', 'WP Locomotive', 'WG Locomotive', 'YL Locomotive'],

  // ── 11. Water transport ────────────────────────────────────────────────
  ['water', 'Country Boat', 'IN', 'boat', 1, 'Country Boat', 'Dinghy', 'Rowboat', 'Shikara', 'Kashmir Shikara', 'DongBang'],
  ['water', 'Ferry', 'IN', 'ferry', 3, 'Passenger Ferry', 'Ro-Ro Ferry', 'Kochi Ferry', 'Goa Ferry', 'Sunderbans Ferry', 'River Ferry'],
  ['water', 'Catamaran', 'IN', 'catamaran', 4, 'Catamaran', 'Catamaran (Kerala)', 'Catamaran (Goa)', 'Catamaran (Andaman)'],
  ['water', 'Houseboat', 'IN', 'houseboat', 2, 'Houseboat', 'Kerala Houseboat', 'Kettuvallom', 'Dalc Lake Houseboat'],
  ['water', 'Trawler', 'IN', 'trawler', 3, 'Fishing Trawler', 'Mechanised Trawler', 'Gill Netter', 'Sona Boat'],
  ['water', 'Cargo', 'IN', 'shipCargo', 5, 'Cargo Ship', 'Container Ship', 'Bulk Carrier', 'Oil Tanker', 'LPG Carrier', 'Ro-Ro Vessel', 'Feeder Vessel'],
  ['water', 'Cruise', 'IN', 'cruiseShip', 5, 'Cruise Ship', 'Cruise Liner', 'Cordelia Cruise', 'Cruise Ferry'],
  ['water', 'Navy', 'IN', 'navalVessel', 5, 'INS Vikrant', 'INS Vikramaditya', 'INS Kolkata', 'INS Delhi', 'INS Chennai', 'INS Visakhapatnam', 'INS Mormugao', 'INS Kolkata Class', 'INS Arihant', 'INS Arighaat', 'INS Kalvari', 'INS Khanderi', 'INS Karanj', 'INS Vela'],
  ['water', 'Coast Guard', 'IN', 'coastGuard', 4, 'Coast Guard Ship', 'ICGS Vikram', 'ICGS Samarth', 'ICGS Sarathi', 'Interceptor Boat'],
  ['water', 'Kayak', 'IN', 'kayak', 2, 'Kayak', 'Canoe', 'Raft', 'Whitewater Raft'],
  ['water', 'Jet Ski', 'IN', 'jetSki', 4, 'Jet Ski', 'Personal Watercraft'],
  ['water', 'Hovercraft', 'IN', 'hovercraft', 4, 'Hovercraft', 'Sunderbans Hovercraft'],
  ['water', 'Yacht', 'IN', 'yacht', 5, 'Yacht', 'Sailing Yacht', 'Motor Yacht', 'Superyacht'],

  // ── 12. Airplane ───────────────────────────────────────────────────────
  ['airplane', 'Cessna', 'US', 'planeSmall', 3, 'Cessna 172', 'Cessna 152', 'Cessna 208 Caravan'],
  ['airplane', 'Piper', 'US', 'planeSmall', 3, 'Piper PA-28', 'Piper Cherokee', 'Piper Seneca'],
  ['airplane', 'Beechcraft', 'US', 'planeSmall', 3, 'Beechcraft King Air', 'Beechcraft Baron'],
  ['airplane', 'ATR', 'FR', 'planeRegional', 4, 'ATR 42', 'ATR 72'],
  ['airplane', 'Bombardier', 'CA', 'planeRegional', 4, 'Bombardier Q400', 'Bombardier CRJ200', 'Bombardier CRJ700'],
  ['airplane', 'Airbus', 'FR', 'planeAirliner', 5, 'Airbus A320', 'Airbus A320neo', 'Airbus A321', 'Airbus A321neo', 'Airbus A319', 'Airbus A330', 'Airbus A350', 'Airbus A380', 'Airbus A220'],
  ['airplane', 'Boeing', 'US', 'planeAirliner', 5, 'Boeing 737', 'Boeing 737 MAX', 'Boeing 747', 'Boeing 777', 'Boeing 787', 'Boeing 767', 'Boeing 757'],
  ['airplane', 'Business Jet', 'IN', 'planeJet', 5, 'Cessna Citation', 'Gulfstream G650', 'Bombardier Global', 'Embraer Phenom', 'Dassault Falcon', 'HondaJet', 'Learjet 45', 'Challenger 300'],
  ['airplane', 'Cargo', 'IN', 'planeCargo', 5, 'Cargo Aircraft', 'Boeing 737 F', 'Airbus A321F', 'C-17 Globemaster', 'C-130J Super Hercules', 'Il-76'],
  ['airplane', 'Fighter', 'IN', 'planeFighter', 5, 'HAL Tejas', 'HAL Tejas Mk1A', 'Su-30 MKI', 'MiG-21', 'MiG-29', 'Mirage 2000', 'Jaguar', 'Rafale', 'MiG-27', 'HAL HF-24 Marut'],
  ['airplane', 'Transport', 'IN', 'planeTransport', 5, 'C-130J', 'C-17', 'An-32', 'HS 748', 'Dornier 228', 'C-295'],
  ['airplane', 'Trainer', 'IN', 'planeTrainer', 3, 'HAL HJT-36', 'Pilatus PC-7', 'Hawk 132', 'Kiran'],
  ['airplane', 'Drone', 'IN', 'drone', 3, 'Drone', 'Quadcopter', 'Fixed Wing Drone', 'Delivery Drone', 'Agri Drone', 'Rustom', 'TAPAS', 'Switch1'],
  ['airplane', 'Glider', 'IN', 'glider', 2, 'Glider', 'Sailplane', 'Hang Glider', 'Paraglider', 'Paramotor'],
  ['airplane', 'Vintage', 'IN', 'planeVintage', 2, 'de Havilland Tiger Moth', 'Dakota DC-3', 'Boeing 707', 'HAL Pushpak', 'Hawker Hurricane'],
  ['airplane', 'Hot Air', 'IN', 'hotAirBalloon', 1, 'Hot Air Balloon', 'Gas Balloon', 'Airship', 'Blimp'],

  // ── 13. Helicopter ─────────────────────────────────────────────────────
  ['helicopter', 'Bell', 'US', 'heliLight', 3, 'Bell 206', 'Bell 407', 'Bell 407GXi', 'Bell 429', 'Bell 505'],
  ['helicopter', 'Robinson', 'US', 'heliLight', 2, 'Robinson R22', 'Robinson R44', 'Robinson R66'],
  ['helicopter', 'Airbus', 'FR', 'heliUtility', 4, 'Airbus H125', 'Airbus H130', 'Airbus H145', 'Airbus H160', 'Airbus H225', 'Airbus AS350', 'Airbus EC130'],
  ['helicopter', 'HAL', 'IN', 'heliUtility', 4, 'HAL Dhruv', 'HAL Rudra', 'HAL Lancer', 'HAL Prachand', 'HAL Chetak', 'HAL Cheetah', 'HAL LCH', 'HAL LUH'],
  ['helicopter', 'Mil', 'RU', 'heliHeavy', 5, 'Mi-17', 'Mi-17V5', 'Mi-8', 'Mi-26', 'Mi-24', 'Mi-35'],
  ['helicopter', 'Sikorsky', 'US', 'heliHeavy', 5, 'Sikorsky S-92', 'Sikorsky UH-60', 'Sikorsky CH-53', 'Sikorsky S-76'],
  ['helicopter', 'Boeing', 'US', 'heliAttack', 5, 'Apache AH-64', 'AH-64E', 'CH-47 Chinook', 'MH-139', 'AH-6'],
  ['helicopter', 'Leonardo', 'IT', 'heliUtility', 4, 'Leonardo AW139', 'Leonardo AW169', 'Leonardo AW109', 'Leonardo AW101'],
  ['helicopter', 'Kaman', 'US', 'heliUtility', 4, 'Kaman K-MAX'],
  ['helicopter', 'Russian', 'RU', 'heliUtility', 4, 'Ka-226', 'Ka-31', 'Ka-226T'],
  ['helicopter', 'Vintage', 'IN', 'heliVintage', 2, 'HAL Chetak (Vintage)', 'Alouette III', 'Bell 47', 'Sikorsky S-55'],

  // ── 14. Rocket & spacecraft ────────────────────────────────────────────
  ['rocket', 'ISRO', 'IN', 'rocketSmall', 4, 'SLV-3', 'SLV-3 Rohini', 'ASLV', 'ASLV-D2', 'ASLV-D3'],
  ['rocket', 'ISRO', 'IN', 'rocketMedium', 5, 'PSLV', 'PSLV-CA', 'PSLV-XL', 'PSLV-DL', 'PSLV-QL', 'PSLV-C37', 'PSLV-C45', 'PSLV-C49', 'PSLV-C53', 'PSLV-C57'],
  ['rocket', 'ISRO', 'IN', 'rocketHeavy', 5, 'GSLV Mk II', 'GSLV Mk III', 'LVM3', 'LVM3-M1', 'LVM3-M2', 'LVM3-M3', 'LVM3-M4', 'Gaganyaan', 'NGLV'],
  ['rocket', 'ISRO', 'IN', 'rocketLight', 4, 'SSLV', 'SSLV-D1', 'SSLV-D2', 'SSLV-D3'],
  ['rocket', 'ISRO', 'IN', 'rocketTest', 3, 'RLV-TD', 'RLV-TD HEX', 'RLV-TD LEX', 'Pushpak'],
  ['rocket', 'ISRO', 'IN', 'spacecraft', 5, 'Chandrayaan-1', 'Chandrayaan-2', 'Chandrayaan-3', 'Mangalyaan', 'MOM', 'Gaganyaan Crew Module', 'Astrosat', 'CARTOSAT', 'RISAT', 'Oceansat', 'INSAT', 'GSAT', 'NISAR', 'Aditya-L1', 'XPoSat', 'TRISHNA'],
  ['rocket', 'ISRO', 'IN', 'lunarRover', 3, 'Pragyan Rover', 'Chandrayaan-2 Rover', 'Chandrayaan-3 Lander', 'Vikram Lander'],
  ['rocket', 'ISRO', 'IN', 'rocketMissile', 5, 'Agni-I', 'Agni-II', 'Agni-III', 'Agni-IV', 'Agni-V', 'Prithvi-I', 'Prithvi-II', 'Akash', 'BrahMos', 'Astra', 'Shaurya', 'Sagarika', 'K-15', 'K-4', 'Nirbhay', 'Prahaar'],
  ['rocket', 'Other', 'IN', 'rocketSat', 4, 'Small Satellite', 'CubeSat', 'Nanosat', 'Microsat', 'Balloon Satellite'],
  ['rocket', 'Other', 'IN', 'rocketSound', 2, 'Sounding Rocket', 'RH-75', 'RH-200', 'RH-300', 'RH-560'],
  ['rocket', 'Other', 'IN', 'rocketLaunch', 5, 'Launch Vehicle', 'Reusable Launch Vehicle', 'Scramjet Engine', 'Cryogenic Engine', 'Vikas Engine', 'CE-20 Engine'],
];

/** Every vehicle, flattened. `name` is what the player sees. */
export const VEHICLES = [];
/** id -> record, for lookups. */
export const VEHICLE_BY_ID = new Map();
/** cat -> records. */
export const VEHICLES_BY_CAT = {};

let uid = 0;
for (const row of ROSTER) {
  const [cat, brand, origin, kind, tier, ...models] = row;
  if (!VEHICLES_BY_CAT[cat]) VEHICLES_BY_CAT[cat] = [];
  for (const model of models) {
    const id = `v${uid++}`;
    const rec = {
      id,
      cat,
      brand,
      origin,
      kind,
      tier,
      model,
      name: brand === 'Indian Railways' || brand === 'ISRO' ? model : `${brand} ${model}`,
      seat: seatFor(kind),
    };
    VEHICLES.push(rec);
    VEHICLE_BY_ID.set(id, rec);
    VEHICLES_BY_CAT[cat].push(rec);
  }
}

function seatFor(kind) {
  if (kind === 'cartAnimal' || kind === 'cartCamel' || kind === 'thela') return 1;
  if (kind === 'tonga') return 3;
  if (kind === 'rickshawHand' || kind === 'rickshawCycle' || kind === 'rickshawE') return 3;
  if (kind === 'mountAnimal') return 1;
  if (kind.startsWith('bicycle')) return 1;
  if (kind === 'scooterMax' || kind === 'scooterSport' || kind === 'scooterE') return 2;
  if (kind.startsWith('moto')) return 2;
  if (kind === 'autoRickshaw') return 4;
  if (kind === 'autoCargo') return 2;
  if (kind === 'hatchback' || kind === 'sedan' || kind === 'suv' || kind === 'jeep') return 5;
  if (kind === 'mpv' || kind === 'microvan' || kind === 'van') return 7;
  if (kind === 'pickup') return 2;
  if (kind === 'luxurySedan') return 4;
  if (kind === 'sportsCar' || kind === 'hypercar') return 2;
  if (kind === 'limousine') return 8;
  if (kind === 'miniBus') return 12;
  if (kind === 'busCity' || kind === 'busElectric') return 40;
  if (kind === 'busCoach' || kind === 'busSleeper' || kind === 'busVintage') return 45;
  if (kind === 'schoolBus') return 30;
  if (kind === 'truckLight') return 2;
  if (kind === 'truckHeavy' || kind === 'truckTipper' || kind === 'truckTanker' ||
      kind === 'truckTrailer' || kind === 'truckDumper') return 2;
  if (kind === 'truckVintage') return 2;
  if (kind === 'tractor' || kind === 'tractorMini' || kind === 'tractorE') return 2;
  if (kind === 'powerTiller' || kind === 'harvester' || kind === 'farmImplement') return 1;
  if (kind === 'jcb' || kind === 'excavator' || kind === 'bulldozer' ||
      kind === 'loader' || kind === 'crane' || kind === 'pickNCarry') return 1;
  if (kind === 'roadRoller' || kind === 'paver' || kind === 'concreteMixer' ||
      kind === 'forklift' || kind === 'telehandler' || kind === 'skidSteer' ||
      kind === 'compactor' || kind === 'pilingRig') return 1;
  if (kind === 'trainElectric' || kind === 'trainDiesel' || kind === 'trainHighSpeed' ||
      kind === 'trainFreight' || kind === 'trainSteam' || kind === 'trainMono' ||
      kind === 'trainMaglev') return 2;
  if (kind === 'metro') return 300;
  if (kind === 'tram') return 80;
  if (kind === 'toyTrain') return 40;
  if (kind === 'trainCoach' || kind === 'trainVintage') return 60;
  if (kind === 'boat' || kind === 'kayak') return 2;
  if (kind === 'ferry' || kind === 'catamaran') return 120;
  if (kind === 'houseboat') return 6;
  if (kind === 'trawler') return 8;
  if (kind === 'shipCargo' || kind === 'cruiseShip' || kind === 'navalVessel' || kind === 'coastGuard') return 30;
  if (kind === 'jetSki') return 2;
  if (kind === 'hovercraft') return 12;
  if (kind === 'yacht') return 8;
  if (kind === 'planeSmall' || kind === 'planeTrainer') return 4;
  if (kind === 'planeRegional') return 70;
  if (kind === 'planeAirliner') return 180;
  if (kind === 'planeJet') return 10;
  if (kind === 'planeCargo') return 4;
  if (kind === 'planeFighter') return 1;
  if (kind === 'planeTransport') return 90;
  if (kind === 'drone' || kind === 'glider' || kind === 'hotAirBalloon') return 1;
  if (kind === 'planeVintage') return 30;
  if (kind === 'heliLight') return 4;
  if (kind === 'heliUtility') return 8;
  if (kind === 'heliAttack') return 2;
  if (kind === 'heliHeavy') return 24;
  if (kind === 'heliVintage') return 6;
  if (kind === 'rocketSmall' || kind === 'rocketLight') return 0;
  if (kind === 'rocketMedium') return 0;
  if (kind === 'rocketHeavy') return 3;
  if (kind === 'rocketTest') return 0;
  if (kind === 'spacecraft' || kind === 'lunarRover') return 0;
  if (kind === 'rocketMissile') return 0;
  if (kind === 'rocketSat' || kind === 'rocketSound' || kind === 'rocketLaunch') return 0;
  return 2;
}

/** Category totals, for the HUD and the docs. */
export const CATEGORY_COUNTS = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, (VEHICLES_BY_CAT[c.id] || []).length]),
);

export const TOTAL_VEHICLES = VEHICLES.length;

export function vehiclesFor(cat) {
  return VEHICLES_BY_CAT[cat] || [];
}

export function vehicleById(id) {
  return VEHICLE_BY_ID.get(id) || null;
}
