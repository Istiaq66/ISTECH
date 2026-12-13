// The Reading Bar shelf, in order. Owner's rule: no Tagore, and no books whose
// stories turn on Hindu religion (removed: Gitanjali, The Crescent Moon, গল্পগুচ্ছ,
// The Jungle Book, Around the World in Eighty Days).
// Every book is public domain in the US and
// Bangladesh (published before 1930; author died 1965 or earlier).
// pg: source text id; ws: Bengali Wikisource page titles (one chapter each).

const ROMAN = '[IVXLC]+';

export const BOOKS = [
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
    id: 'treasure-island', title: 'Treasure Island', author: 'Robert Louis Stevenson', year: '1883', lang: 'en', spine: '#1f4f5a',
    pg: 120, heading: new RegExp(`^${ROMAN}\\n(?:.+(?:\\n|$))+`, 'm'),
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
