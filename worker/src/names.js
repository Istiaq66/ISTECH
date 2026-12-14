// Nicknames for the Hall of Fame (and later the Coffee Room): what may be shown in public.
// nickKey() folds look-alikes together (case, spacing, punctuation, leetspeak, repeated
// letters), so "Ali", "A l i" and "@li" are one name, and the word lists match through tricks.

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };

export function nickKey(name) {
  const s = String(name ?? '').normalize('NFKC').toLowerCase();
  let out = '';
  for (const ch of s) {
    const c = LEET[ch] ?? ch;
    if (/[\p{L}\p{M}\p{N}]/u.test(c)) out += c;
  }
  return out.replace(/(.)\1+/gu, '$1');
}

// Rude in any spelling: STEMS match anywhere in a key; WORDS only as a whole name or a whole
// part of one (so "Scunthorpe", "Classic" and "Shital" stay fine). Keys are folded, so the
// lists are written folded too (no double letters).
const STEMS = [
  'fuck', 'fuk', 'fck', 'bitch', 'biatch', 'motherf', 'nigr', 'fagot', 'whore', 'pusy',
  'chudi', 'choda', 'chodna', 'madarchod', 'bokachod', 'khanki', 'harami', 'kuta', 'shuorer', 'gandu',
  'চোদ', 'চুদ', 'খানকি', 'মাগী', 'হারামি', 'হারামজাদা', 'শুয়োরের', 'বোকাচোদা',
];
const WORDS = [
  'shit', 'cunt', 'dick', 'cock', 'cok', 'ass', 'asshole', 'bastard', 'slut', 'rape', 'sex', 'porn', 'penis', 'tits',
  'niga', 'nigaz', 'nigas', // whole words only: "Nigar" is a common name
  'chod', 'magi', 'boka', 'gu', 'luchi', 'kutar', 'sala', 'shala', 'haram',
  'মাগি', 'বাল', 'শালা', 'কুত্তা', 'গু',
].map(nickKey);
// Reserved at the start or end of a name ("Admin99", "Rafi Admin"), not inside ("Badminton").
const RESERVED_EDGE = ['istech', 'admin', 'moderator', 'official'].map(nickKey);
const RESERVED_EXACT = ['mod', 'support', 'staff', 'owner', 'system'].map(nickKey);

const ALLOWED = /^[A-Za-z0-9ঀ-৿ _.\-]+$/;
const LINK = /(https?|www)|\.[a-z]{2,}(\s|$|\.)/i;

function rude(name) {
  const parts = [name, ...name.split(/[ _.\-]+/)].map(nickKey).filter(Boolean);
  return parts.some((k) => WORDS.includes(k) || STEMS.some((s) => k.includes(nickKey(s))));
}

export function checkNickname(input) {
  if (typeof input !== 'string') return { ok: false, reason: 'length' };
  const name = input.trim().replace(/\s+/g, ' ');
  const len = [...name].length;
  if (len < 2 || len > 16) return { ok: false, reason: 'length' };
  if (!ALLOWED.test(name)) return { ok: false, reason: 'chars' };
  if (LINK.test(name)) return { ok: false, reason: 'link' };
  if ((name.match(/\p{Nd}/gu) || []).length >= 7) return { ok: false, reason: 'phone' };
  const key = nickKey(name);
  if (key.length < 2) return { ok: false, reason: 'length' };
  if (RESERVED_EXACT.includes(key) || RESERVED_EDGE.some((r) => key.startsWith(r) || key.endsWith(r))) return { ok: false, reason: 'reserved' };
  if (rude(name)) return { ok: false, reason: 'rude' };
  return { ok: true, name };
}
