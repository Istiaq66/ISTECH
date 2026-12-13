// The Reading Bar shelf, in order. Every book is public domain in the US and
// Bangladesh (published before 1930; author died 1965 or earlier).
// pg: source text id; ws: Bengali Wikisource page titles (one chapter each).

const ROMAN = '[IVXLC]+';

export const BOOKS = [
  {
    id: 'gitanjali', title: 'Gitanjali', author: 'Rabindranath Tagore', year: '1912', lang: 'en', spine: '#7a2e2e',
    pg: 7164, custom: 'gitanjali',
  },
  {
    id: 'crescent-moon', title: 'The Crescent Moon', author: 'Rabindranath Tagore', year: '1913', lang: 'en', spine: '#2f4a6b',
    pg: 6520, heading: /^[A-Z][A-Z'. ,-]+$/m, skip: ['TO T. STURGE MOORE', 'THE END'], chunk: 8,
  },
  {
    id: 'galpaguchchha', title: 'গল্পগুচ্ছ (নির্বাচিত)', author: 'রবীন্দ্রনাথ ঠাকুর', year: '১৮৯১–১৮৯৩', lang: 'bn', spine: '#8a5a1e',
    // Wikisource page title, then the title shown (modern spelling) when it differs.
    ws: [['কাবুলিওয়ালা'], ['পোস্ট্‌মাস্টার', 'পোস্টমাস্টার'], ['ছুটি'], ['সুভা'], ['খোকাবাবুর প্রত্যাবর্তন'], ['রামকানাইয়ের নির্বুদ্ধিতা']]
      .map(([t, shown]) => ({ page: `গল্পগুচ্ছ (প্রথম খণ্ড)/${t}`, match: t, title: shown ?? t })),
  },
  {
    id: 'hajabarala', title: 'হ য ব র ল', author: 'সুকুমার রায়', year: '১৯২১', lang: 'bn', spine: '#3f6b3a',
    // The text starts at the story; the 1952 printing's publisher page is left out.
    ws: [{ page: 'হ য ব র ল', title: 'হ য ব র ল', startAt: 'বেজায় গরম' }], splitLong: 3200,
  },
  {
    id: 'alice', title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', year: '1865', lang: 'en', spine: '#b5532f',
    pg: 11, heading: new RegExp(`^CHAPTER ${ROMAN}\\.\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'wind-willows', title: 'The Wind in the Willows', author: 'Kenneth Grahame', year: '1908', lang: 'en', spine: '#4d6b2f',
    pg: 289, heading: new RegExp(`^${ROMAN}\\.\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'secret-garden', title: 'The Secret Garden', author: 'Frances Hodgson Burnett', year: '1911', lang: 'en', spine: '#5e7f4f',
    pg: 113, heading: new RegExp(`^CHAPTER ${ROMAN}\\.?\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'jungle-book', title: 'The Jungle Book', author: 'Rudyard Kipling', year: '1894', lang: 'en', spine: '#9a6b2a',
    pg: 236,
    heading: /^(?:Mowgli’s Brothers|Kaa’s Hunting|“Tiger! Tiger!”|The White Seal|“Rikki-Tikki-Tavi”|Toomai of the Elephants|Her Majesty’s Servants)$/m,
  },
  {
    id: 'treasure-island', title: 'Treasure Island', author: 'Robert Louis Stevenson', year: '1883', lang: 'en', spine: '#1f4f5a',
    pg: 120, heading: new RegExp(`^${ROMAN}\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'eighty-days', title: 'Around the World in Eighty Days', author: 'Jules Verne', year: '1873', lang: 'en', spine: '#6b3f5e',
    pg: 103, heading: new RegExp(`^CHAPTER ${ROMAN}\\.\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'sherlock', title: 'The Adventures of Sherlock Holmes', author: 'Arthur Conan Doyle', year: '1892', lang: 'en', spine: '#2b2f3a',
    pg: 1661, heading: new RegExp(`^${ROMAN}\\. [A-Z][A-Z’'. -]+$`, 'm'),
  },
  {
    id: 'aesop', title: 'The Aesop for Children', author: 'Aesop · pictures by Milo Winter', year: '1919', lang: 'en', spine: '#a33b3b',
    pg: 19994, startAfter: /^A LIST OF THE FABLES$/m, heading: /^[A-Z][A-Z ,'’.-]{3,}$/m, chunk: 10,
  },
];
