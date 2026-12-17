/** Reference data for seeding and for the simulator (new arrivals draw from the same pools). */

export const CITIES_INBOUND = [
  'Shanghai, CN',
  'Ningbo, CN',
  'Shenzhen, CN',
  'Singapore, SG',
  'Jebel Ali, AE',
  'Rotterdam, NL',
  'Hamburg, DE',
  'Antwerp, BE',
  'Busan, KR',
  'Colombo, LK',
  'Mumbai (Nhava Sheva), IN',
  'Karachi, PK',
  'Port Qasim, PK',
  'Gwadar, PK',
  'Istanbul, TR',
];

export const CITIES_OUTBOUND = [
  'Lahore, PK',
  'Islamabad, PK',
  'Faisalabad, PK',
  'Multan, PK',
  'Peshawar, PK',
  'Sialkot, PK',
  'Quetta, PK',
  'Kabul, AF',
  'Dubai, AE',
  'Riyadh, SA',
  'Doha, QA',
  'Almaty, KZ',
  'Tashkent, UZ',
  'Muscat, OM',
];

export const CUSTOMERS = [
  'Indus Textile Mills',
  'Crescent Auto Parts',
  'Margalla Foods',
  'Ravi Ceramics',
  'Northstar Electronics',
  'Bolan Pharma',
  'Sialkot Sports Co.',
  'Karakoram Retail',
  'Lotus Home & Living',
  'Seven Seas Seafood',
  'Punjab Agro Exports',
  'Harbor Medical Supply',
];

export const CONTENTS = {
  dry: [
    'Cotton yarn bales',
    'Denim fabric rolls',
    'Auto parts: brake assemblies',
    'Ceramic floor tiles',
    'LED panel lights',
    'Flat-pack furniture',
    'Basmati rice, 25 kg bags',
    'Football & cricket gear',
    'Surgical instruments',
    'Industrial pumps & spares',
    'Kraft paper rolls',
    'Solar inverters',
  ],
  reefer: [
    'Frozen chicken, -18 °C',
    'Chaunsa mangoes, +12 °C',
    'Kinnow mandarins, +5 °C',
    'Vaccines, +2…+8 °C',
    'Frozen shrimp, -20 °C',
    'Dairy: cheese & butter, +4 °C',
  ],
  pallet: [
    'Packaged snacks',
    'Bottled water (24-packs)',
    'Detergent cartons',
    'Medical consumables',
    'Mobile accessories',
    'Tea (loose leaf) cartons',
    'Cooking oil tins',
    'School stationery',
  ],
  bonded: [
    'Imported machinery parts (in bond)',
    'Electronics: laptops & tablets',
    'Industrial chemicals, non-hazardous',
    'Branded apparel for re-export',
    'Medical imaging equipment',
    'Car spare parts (CKD kits)',
    'Polyester staple fibre',
  ],
  empty: ['Empty, clean', 'Empty, awaiting repair', 'Empty, cleared for export', 'Empty, food-grade'],
  hazmat: [
    'Sulphuric acid, UN1830 (Class 8)',
    'Paint & solvents, UN1263 (Class 3)',
    'Lithium-ion batteries, UN3480 (Class 9)',
    'LPG cylinders, UN1075 (Class 2.1)',
    'Sodium hypochlorite, UN1791 (Class 8)',
    'Aerosols, UN1950 (Class 2.1)',
  ],
  pharma: [
    'Insulin pens, +2…+8 °C',
    'Vaccines (EPI), +2…+8 °C',
    'Antibiotics, +15…+25 °C',
    'Blood test reagents, +2…+8 °C',
    'Oncology drugs, +2…+8 °C',
    'Eye drops, +2…+8 °C',
  ],
  parcels: [
    'E-commerce parcels, Lahore North',
    'E-commerce parcels, Rawalpindi',
    'Mixed parcels, Islamabad sectors F & G',
    'Returns for sorting',
    'Same-day parcels, DHA',
    'Marketplace orders, Gulberg',
  ],
  bulk: ['Wheat, 12.5 % moisture', 'Basmati rice (paddy)', 'Refined sugar', 'Maize (yellow corn)', 'Chickpeas (chana)', 'Rice, IRRI-6'],
};

export const COMPANIES = [
  { name: 'Northline Freight', prefix: 'NTL' },
  { name: 'Harbor Express Logistics', prefix: 'HBX' },
  { name: 'Atlas Haulage', prefix: 'ATL' },
  { name: 'Meridian Cargo', prefix: 'MRD' },
  { name: 'Polar Cold Chain', prefix: 'PCC' },
  { name: 'Swift Crossdock Lines', prefix: 'SCL' },
  { name: 'Karakoram Logistics', prefix: 'KRL' },
  { name: 'SafeChem Transport', prefix: 'SCT' },
  { name: 'MedLine Logistics', prefix: 'MDL' },
  { name: 'CityDrop Couriers', prefix: 'CDC' },
  { name: 'Punjab Grain Carriers', prefix: 'PGC' },
];

export const DRIVERS = [
  { name: 'Imran Qureshi', phone: '+92 300 512 4471' },
  { name: 'Ayesha Siddiqui', phone: '+92 321 448 9012' },
  { name: 'Bilal Ahmed', phone: '+92 333 207 6634' },
  { name: 'Daniel Okafor', phone: '+971 50 381 2204' },
  { name: 'Hamza Rafiq', phone: '+92 345 990 1187' },
  { name: 'Sofia Marin', phone: '+90 532 611 4870' },
  { name: 'Usman Tariq', phone: '+92 301 774 2398' },
  { name: 'Mehwish Khan', phone: '+92 312 653 0045' },
  { name: 'Arjun Mehta', phone: '+971 55 902 7713' },
  { name: 'Zainab Hussain', phone: '+92 336 118 5520' },
  { name: 'Asad Mahmood', phone: '+92 300 845 1129' },
  { name: 'Farah Naz', phone: '+92 322 671 3380' },
  { name: 'Waqar Younis Malik', phone: '+92 334 502 8816' },
  { name: 'Tariq Jamil', phone: '+92 301 239 6604' },
  { name: 'Sana Butt', phone: '+92 315 448 7721' },
  { name: 'Omar Farooq', phone: '+92 345 120 9937' },
  { name: 'Kiran Abbasi', phone: '+92 331 707 2245' },
  { name: 'Yusuf Baig', phone: '+92 302 915 4483' },
];

/** The rest of the fleet: [company, truck type, departments it serves, how many]. */
export const FLEET: [string, 'CONTAINER_CHASSIS' | 'BOX_TRUCK' | 'VAN' | 'TIPPER', string[], number][] = [
  ['Atlas Haulage', 'CONTAINER_CHASSIS', ['dry', 'empty'], 2],
  ['Northline Freight', 'CONTAINER_CHASSIS', ['dry', 'empty'], 2],
  ['Meridian Cargo', 'CONTAINER_CHASSIS', ['dry', 'empty'], 2],
  ['Harbor Express Logistics', 'CONTAINER_CHASSIS', ['dry'], 1],
  ['Polar Cold Chain', 'CONTAINER_CHASSIS', ['cold'], 2],
  ['Karakoram Logistics', 'CONTAINER_CHASSIS', ['bonded'], 2],
  ['Swift Crossdock Lines', 'BOX_TRUCK', ['xdock'], 3],
  ['SafeChem Transport', 'BOX_TRUCK', ['hazmat'], 2],
  ['MedLine Logistics', 'BOX_TRUCK', ['pharma'], 2],
  ['CityDrop Couriers', 'VAN', ['parcels'], 3],
  ['Punjab Grain Carriers', 'TIPPER', ['grain'], 2],
];
export const FLEET_DRIVER_FIRST = ['Ali', 'Hassan', 'Shoaib', 'Nadeem', 'Rizwan', 'Kashif', 'Junaid', 'Fahad', 'Saima', 'Atif', 'Naveed', 'Sohail', 'Rashid', 'Zeeshan', 'Iqra', 'Mohsin', 'Adnan', 'Haris', 'Talha', 'Noor', 'Shahzad', 'Babar', 'Wasim'];
export const FLEET_DRIVER_LAST = ['Khan', 'Raza', 'Akhtar', 'Chaudhry', 'Malik', 'Hashmi', 'Awan', 'Bhatti', 'Gill', 'Sheikh', 'Mirza', 'Anwar', 'Durrani', 'Qazi', 'Lodhi', 'Niazi', 'Siddiqui', 'Javed', 'Rana', 'Abbasi', 'Kazmi', 'Dar', 'Jatoi'];

export const OPERATORS = [
  'Kamran Ali',
  'Nadia Shah',
  'Faisal Iqbal',
  'Rabia Noor',
  'Saad Javed',
  'Hina Aslam',
  'Adeel Khan',
  'Maryam Riaz',
  'Shahid Afridi Khan',
  'Noman Ashraf',
  'Ayesha Gul',
  'Bilal Sheikh',
  'Zara Hameed',
];

/** ISO 6346 owner codes (invented) */
export const OWNER_CODES = ['YRL', 'NTL', 'ATL', 'MRD', 'PCC', 'CSQ', 'IND'];

const LETTER_VALUES: Record<string, number> = (() => {
  const out: Record<string, number> = {};
  let v = 10;
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (v % 11 === 0) v++;
    out[ch] = v++;
  }
  return out;
})();

/** Container number with a valid ISO 6346 check digit, e.g. "MRDU 482910-7". */
export function isoContainerNumber(owner: string, serial: number) {
  const code = `${owner}U${String(serial).padStart(6, '0')}`;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = code[i];
    const value = /\d/.test(ch) ? Number(ch) : LETTER_VALUES[ch];
    sum += value * 2 ** i;
  }
  const check = (sum % 11) % 10;
  return `${code.slice(0, 4)} ${code.slice(4)}-${check}`;
}

/** Small deterministic RNG so every fresh seed produces the same yard. */
export function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(min + next() * (max - min + 1)),
    pick: <T,>(arr: readonly T[]) => arr[Math.floor(next() * arr.length)],
  };
}

export type Rng = ReturnType<typeof rng>;

export function plate(r: Rng, prefix: string) {
  return `${prefix}-${r.int(1000, 9899)}`;
}

export function licenseId(r: Rng) {
  return `LTV-${r.int(10, 99)}-${r.int(100000, 999999)}`;
}
