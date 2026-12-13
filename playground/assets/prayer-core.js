// Prayer Room logic with no DOM access, so it runs in Node tests:
// Qibla, prayer times, tasbih and Quran text/audio helpers.

const rad = Math.PI / 180;
const DAY = 864e5;

export const KAABA = { lat: 21.4225, lon: 39.8262 };

// Initial great-circle bearing to the Kaaba, degrees clockwise from true north.
export function qiblaBearing(lat, lon) {
  const phi = lat * rad;
  const dLon = (KAABA.lon - lon) * rad;
  const y = Math.sin(dLon);
  const x = Math.cos(phi) * Math.tan(KAABA.lat * rad) - Math.sin(phi) * Math.cos(dLon);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

// Where the Qibla is on screen when the phone points `heading` degrees.
export function needleAngle(bearing, heading) {
  return (((bearing - heading) % 360) + 360) % 360;
}

// Aladhan calculation method and Asr school (0 standard, 1 Hanafi) by country.
const METHOD = {
  BD: 1, PK: 1, IN: 1, AF: 1, TR: 13, SA: 4, AE: 8, OM: 8, BH: 8, KW: 9, QA: 10,
  SG: 11, FR: 12, RU: 14, GB: 15, MY: 17, TN: 18, DZ: 19, ID: 20, MA: 21, JO: 23,
  EG: 5, IR: 7, US: 2, CA: 2,
};
const HANAFI = new Set(['BD', 'PK', 'IN', 'AF', 'TR']);

export function prayerParams(country) {
  return { method: METHOD[country] ?? 3, school: HANAFI.has(country) ? 1 : 0 };
}

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const SHOWN = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// Aladhan `timings` (iso8601=true) → the day's list; `clock` is the place's local time.
export function parseTimings(timings) {
  return SHOWN.filter((name) => typeof timings[name] === 'string').map((name) => ({
    name,
    at: new Date(timings[name]),
    clock: timings[name].slice(11, 16),
  }));
}

export function nextPrayer(list, now) {
  const prayers = list.filter((p) => PRAYERS.includes(p.name));
  const next = prayers.find((p) => p.at > now);
  if (next) return { name: next.name, at: next.at, tomorrow: false };
  const fajr = prayers.find((p) => p.name === 'Fajr');
  return { name: 'Fajr', at: new Date(fajr.at.getTime() + DAY), tomorrow: true };
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

export function tasbihTap({ count, target, total }) {
  const state = { count: count + 1, target, total: total + 1 };
  return { state, completed: state.count % target === 0 };
}

export function ayahAudioUrl(edition, globalAyah) {
  return `https://cdn.islamic.network/quran/audio/128/${edition}/${globalAyah}.mp3`;
}

const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

// quran-uthmani puts the Bismillah inside ayah 1 of every surah but 1 and 9.
export function splitBismillah(surah, text) {
  const clean = text.replace(/^\ufeff/, '');
  // Compare canonically: the API orders some marks differently (shadda/fatha).
  const head = clean.slice(0, BISMILLAH.length);
  if (surah !== 1 && surah !== 9 && clean[BISMILLAH.length] === ' '
    && head.normalize('NFC') === BISMILLAH.normalize('NFC')) {
    return { bismillah: true, text: clean.slice(BISMILLAH.length + 1) };
  }
  return { bismillah: false, text: clean };
}

// /v1/surah/{n}/editions/quran-uthmani,{translation} → paired ayahs.
export function mergeEditions(payload, surah) {
  const [arabic, translation] = payload.data;
  let bismillah = false;
  const ayahs = arabic.ayahs.map((a, i) => {
    let ar = a.text;
    if (a.numberInSurah === 1) {
      const split = splitBismillah(surah, ar);
      bismillah = split.bismillah;
      ar = split.text;
    }
    return { n: a.numberInSurah, global: a.number, ar, tr: translation.ayahs[i]?.text ?? '' };
  });
  return { ayahs, bismillah };
}

export function roundCoord(x) {
  return Math.round(x * 100) / 100;
}

export const RECITERS = [
  { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy' },
  { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary' },
  { id: 'ar.minshawi', name: 'Mohamed Siddiq Al-Minshawi' },
];

export const TRANSLATIONS = {
  en: [{ id: 'en.sahih', name: 'Saheeh International' }],
  bn: [{ id: 'bn.bengali', name: 'Muhiuddin Khan' }, { id: 'bn.hoque', name: 'Zohurul Hoque' }],
};

export const CITIES = [
  { id: 'dhaka', en: 'Dhaka', bn: 'ঢাকা', lat: 23.81, lon: 90.41, country: 'BD' },
  { id: 'chattogram', en: 'Chattogram', bn: 'চট্টগ্রাম', lat: 22.36, lon: 91.78, country: 'BD' },
  { id: 'sylhet', en: 'Sylhet', bn: 'সিলেট', lat: 24.89, lon: 91.87, country: 'BD' },
  { id: 'rajshahi', en: 'Rajshahi', bn: 'রাজশাহী', lat: 24.37, lon: 88.6, country: 'BD' },
  { id: 'khulna', en: 'Khulna', bn: 'খুলনা', lat: 22.85, lon: 89.54, country: 'BD' },
  { id: 'makkah', en: 'Makkah', bn: 'মক্কা', lat: 21.42, lon: 39.83, country: 'SA' },
  { id: 'madinah', en: 'Madinah', bn: 'মদিনা', lat: 24.47, lon: 39.61, country: 'SA' },
  { id: 'riyadh', en: 'Riyadh', bn: 'রিয়াদ', lat: 24.71, lon: 46.68, country: 'SA' },
  { id: 'dubai', en: 'Dubai', bn: 'দুবাই', lat: 25.2, lon: 55.27, country: 'AE' },
  { id: 'kuala-lumpur', en: 'Kuala Lumpur', bn: 'কুয়ালালামপুর', lat: 3.14, lon: 101.69, country: 'MY' },
  { id: 'jakarta', en: 'Jakarta', bn: 'জাকার্তা', lat: -6.21, lon: 106.85, country: 'ID' },
  { id: 'istanbul', en: 'Istanbul', bn: 'ইস্তানবুল', lat: 41.01, lon: 28.98, country: 'TR' },
  { id: 'cairo', en: 'Cairo', bn: 'কায়রো', lat: 30.04, lon: 31.24, country: 'EG' },
  { id: 'karachi', en: 'Karachi', bn: 'করাচি', lat: 24.86, lon: 67.0, country: 'PK' },
  { id: 'kolkata', en: 'Kolkata', bn: 'কলকাতা', lat: 22.57, lon: 88.36, country: 'IN' },
  { id: 'singapore', en: 'Singapore', bn: 'সিঙ্গাপুর', lat: 1.35, lon: 103.82, country: 'SG' },
  { id: 'london', en: 'London', bn: 'লন্ডন', lat: 51.51, lon: -0.13, country: 'GB' },
  { id: 'new-york', en: 'New York', bn: 'নিউ ইয়র্ক', lat: 40.71, lon: -74.01, country: 'US' },
  { id: 'toronto', en: 'Toronto', bn: 'টরন্টো', lat: 43.65, lon: -79.38, country: 'CA' },
  { id: 'sydney', en: 'Sydney', bn: 'সিডনি', lat: -33.87, lon: 151.21, country: 'AU' },
];

// Loose spelling key: "Yasin", "Ya-Sin" and "Yaseen" all become "ysn".
function spellKey(text) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '').replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
}

// Surah picker search: number, any name as typed, or a loose English spelling.
export function surahMatches(surah, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (/^\d+$/.test(q)) return surah.n === Number(q);
  const names = `${surah.en} ${surah.meaning} ${surah.bn} ${surah.ar}`.toLowerCase();
  if (names.includes(q)) return true;
  const key = spellKey(q);
  return key.length > 0 && spellKey(`${surah.en} ${surah.meaning}`).includes(key);
}
