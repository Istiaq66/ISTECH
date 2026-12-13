// The Reading Bar shelf, in order. Owner's rule: no Tagore, and no books whose
// stories turn on Hindu religion (removed: Gitanjali, The Crescent Moon, গল্পগুচ্ছ,
// The Jungle Book, Around the World in Eighty Days).
// Every book is public domain in the US and
// Bangladesh (published before 1930; author died 1965 or earlier).
// pg: source text id; ws: Bengali Wikisource page titles (one chapter each).
// cat: 'islamic' | 'self-help' | 'stories' (the panel's filter).
// startAfter / endBefore cut front and back matter; titles overrides chapter names.

const ROMAN = '[IVXLC]+';

export const BOOKS = [
  {
    id: 'confessions-ghazzali', short: 'Al-Ghazali', title: 'The Confessions of al-Ghazzali', author: 'Imam al-Ghazali · tr. Claud Field', year: '1909', lang: 'en', cat: 'islamic', spine: '#2f5e4a',
    pg: 58977, startAfter: /^NORTHBROOK SOCIETY.*$/m, endBefore: /^FOOTNOTES$/m,
    heading: /^(?:INTRODUCTION|GHAZZALI’S SEARCH FOR TRUTH|THE SUBTERFUGES OF THE SOPHISTS|THE DIFFERENT KINDS OF SEEKERS AFTER TRUTH|THE AIM OF SCHOLASTIC THEOLOGY AND ITS RESULTS|DIVISIONS OF THE PHILOSOPHIC SCIENCES|SUFISM|THE REALITY OF INSPIRATION: ITS IMPORTANCE FOR THE HUMAN RACE)$/m,
  },
  {
    id: 'as-a-man-thinketh', short: 'As a Man Thinketh', title: 'As a Man Thinketh', author: 'James Allen', year: '1903', lang: 'en', cat: 'self-help', spine: '#7a5a2e',
    pg: 4507, startAfter: /^FOREWORD$/m,
    heading: /^(?:THOUGHT AND CHARACTER|EFFECT OF THOUGHT ON CIRCUMSTANCES|EFFECT OF THOUGHT ON HEALTH AND THE BODY|THOUGHT AND PURPOSE|THE THOUGHT-FACTOR IN ACHIEVEMENT|VISIONS AND IDEALS|SERENITY)$/m,
  },
  {
    id: 'twenty-four-hours', short: '24 Hours a Day', title: 'How to Live on 24 Hours a Day', author: 'Arnold Bennett', year: '1908', lang: 'en', cat: 'self-help', spine: '#35506b',
    pg: 2274, startAfter: /^PREFACE$/m, heading: new RegExp(`^${ROMAN}\\n\\n.+$`, 'm'),
  },
  {
    id: 'self-help', short: 'Self-Help', title: 'Self-Help', author: 'Samuel Smiles', year: '1859', lang: 'en', cat: 'self-help', spine: '#5a3a24',
    pg: 935, heading: /^CHAPTER [IVXL]+\.$/m, endBefore: /^FOOTNOTES$/m,
    titles: ['Self-Help: National and Individual', 'Leaders of Industry: Inventors and Producers', 'Three Great Potters: Palissy, Böttgher, Wedgwood',
      'Application and Perseverance', 'Helps and Opportunities: Scientific Pursuits', 'Workers in Art', 'Industry and the Peerage', 'Energy and Courage',
      'Men of Business', 'Money: Its Use and Abuse', 'Self-Culture: Facilities and Difficulties', 'Example: Models', 'Character: The True Gentleman'],
  },
  {
    id: 'meditations', short: 'Meditations', title: 'Meditations', author: 'Marcus Aurelius · tr. George Long', year: '1862', lang: 'en', cat: 'self-help', spine: '#6b6b5a',
    pg: 2680, startAfter: /^HIS FIRST BOOK$/m, endBefore: /^APPENDIX$/m,
    heading: /^THE (?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|ELEVENTH|TWELFTH) BOOK$/m,
  },
  {
    id: 'franklin', short: 'Franklin', title: 'The Autobiography of Benjamin Franklin', author: 'Benjamin Franklin', year: '1791', lang: 'en', cat: 'self-help', spine: '#4a5e2f',
    pg: 20203, heading: new RegExp(`^${ROMAN}\\n\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'art-of-war', short: 'The Art of War', title: 'The Art of War', author: 'Sun Tzu · tr. Lionel Giles', year: '1910', lang: 'en', cat: 'self-help', spine: '#7a2f2f',
    pg: 132, heading: /^Chapter [IVXL]+\. [A-ZŒ ]+$/m,
  },
  {
    id: 'acres-of-diamonds', short: 'Acres of Diamonds', title: 'Acres of Diamonds', author: 'Russell H. Conwell', year: '1890', lang: 'en', cat: 'self-help', spine: '#2f6b6b',
    pg: 368, startAfter: /^AN APPRECIATION$/m,
    titles: ['Before the Lecture', 'Acres of Diamonds', 'His Life: The Story of the Sword', 'The Beginning at Old Lexington', 'Story of the Fifty-Seven Cents',
      'His Power as Orator and Preacher', 'Gift for Inspiring Others', 'Millions of Hearers', 'How a University Was Founded', 'His Splendid Efficiency',
      'The Story of Acres of Diamonds', 'Fifty Years on the Lecture Platform'],
    heading: /^(?:ACRES OF DIAMONDS|HIS LIFE AND ACHIEVEMENTS|[IVX]+\. [A-Z][A-Z ,'.-]+|FIFTY YEARS ON THE LECTURE PLATFORM)$/m,
  },
  {
    id: 'hajabarala', short: 'হ য ব র ল', title: 'হ য ব র ল', author: 'সুকুমার রায়', year: '১৯২১', lang: 'bn', cat: 'stories', spine: '#3f6b3a',
    // The text starts at the story; the 1952 printing's publisher page is left out.
    ws: [{ page: 'হ য ব র ল', title: 'হ য ব র ল', startAt: 'বেজায় গরম' }], splitLong: 3200,
  },
  {
    id: 'alice', short: 'Alice', title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', year: '1865', lang: 'en', cat: 'stories', spine: '#b5532f',
    pg: 11, heading: new RegExp(`^CHAPTER ${ROMAN}\\.\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'wind-willows', short: 'The Willows', title: 'The Wind in the Willows', author: 'Kenneth Grahame', year: '1908', lang: 'en', cat: 'stories', spine: '#4d6b2f',
    pg: 289, heading: new RegExp(`^${ROMAN}\\.\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'secret-garden', short: 'Secret Garden', title: 'The Secret Garden', author: 'Frances Hodgson Burnett', year: '1911', lang: 'en', cat: 'stories', spine: '#5e7f4f',
    pg: 113, heading: new RegExp(`^CHAPTER ${ROMAN}\\.?\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'treasure-island', short: 'Treasure Island', title: 'Treasure Island', author: 'Robert Louis Stevenson', year: '1883', lang: 'en', cat: 'stories', spine: '#1f4f5a',
    pg: 120, heading: new RegExp(`^${ROMAN}\\n(?:.+(?:\\n|$))+`, 'm'),
  },
  {
    id: 'sherlock', short: 'Sherlock Holmes', title: 'The Adventures of Sherlock Holmes', author: 'Arthur Conan Doyle', year: '1892', lang: 'en', cat: 'stories', spine: '#2b2f3a',
    pg: 1661, heading: new RegExp(`^${ROMAN}\\. [A-Z][A-Z’'. -]+$`, 'm'),
  },
  {
    id: 'aesop', short: 'Aesop', title: 'The Aesop for Children', author: 'Aesop · pictures by Milo Winter', year: '1919', lang: 'en', cat: 'stories', spine: '#a33b3b',
    pg: 19994, startAfter: /^A LIST OF THE FABLES$/m, heading: /^[A-Z][A-Z ,'’.-]{3,}$/m, chunk: 10,
  },
];
