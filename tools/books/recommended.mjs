// Builds the Reading Bar's "Recommended" shelf: books we suggest but cannot host
// (they are under copyright). For each one we look up its Open Library page
// (where it can be borrowed or found) and write
// playground/reading/recommended.json. Covers are drawn by the page itself
// (cloth binding with title and author), so no cover art is copied or fetched.
//
//   node tools/books/recommended.mjs
//
// Owner's rule applies here too: no Tagore, nothing built on Hindu religion.

import { writeFile } from 'node:fs/promises';

const OUT = new URL('../../playground/reading/', import.meta.url);
const UA = 'istech-reading-bar-build/1.0 (static site; one-time lookup)';

export const CATEGORIES = ['self-help', 'islamic', 'programming', 'mobile', 'business'];

export const PICKS = [
  // Self-help & personal development
  ['self-help', 'Atomic Habits', 'James Clear', 'Build good habits and break bad ones through small, steady improvements.'],
  ['self-help', 'The 7 Habits of Highly Effective People', 'Stephen R. Covey', 'Principles for effectiveness, leadership and personal growth.'],
  ['self-help', 'Deep Work', 'Cal Newport', 'Learn to focus without distraction and produce work that matters.'],
  ["self-help", "Can't Hurt Me", 'David Goggins', 'Mental toughness, resilience and pushing past your limits.'],
  ['self-help', 'Mindset', 'Carol S. Dweck', 'How a growth mindset changes learning, work and relationships.'],
  ['self-help', 'The Psychology of Money', 'Morgan Housel', 'Timeless lessons on wealth, greed and happiness.'],
  // Islamic
  ['islamic', 'The Sealed Nectar', 'Safiur Rahman al-Mubarakpuri', 'A complete biography of the Prophet Muhammad ﷺ.'],
  ['islamic', 'Riyad as-Salihin', 'Imam an-Nawawi', 'Hadith on worship, character and daily life, gathered by Imam an-Nawawi.'],
  ['islamic', 'Fortress of the Muslim', 'Said bin Ali bin Wahf al-Qahtani', 'Authentic supplications for everyday life (Hisnul Muslim).'],
  ['islamic', 'The Qur\'an: English Meanings', 'Saheeh International', 'A clear English rendering of the meanings of the Qur\'an.'],
  ['islamic', 'Al-Adab al-Mufrad', 'Imam al-Bukhari', 'Imam al-Bukhari on manners, family and good character.'],
  ['islamic', 'Purification of the Heart', 'Hamza Yusuf', 'The diseases of the heart and their cures.'],
  ['islamic', 'The Ideal Muslim', 'Muhammad Ali Al-Hashimi', 'Building Islamic character in every part of life.'],
  ["islamic", "Don't Be Sad", 'Aaidh ibn Abdullah al-Qarni', 'Reflections on patience, gratitude and hard times (La Tahzan).'],
  // Programming & software engineering
  ['programming', 'Clean Code', 'Robert C. Martin', 'Writing code that is readable, maintainable and easy to change.'],
  ['programming', 'The Pragmatic Programmer', 'David Thomas, Andrew Hunt', 'Practical habits and thinking for professional developers.'],
  ['programming', 'Design Patterns', 'Gamma, Helm, Johnson, Vlissides', 'The classic catalogue of reusable object-oriented designs.'],
  ['programming', 'Refactoring', 'Martin Fowler', 'Improving existing code without changing what it does.'],
  ['programming', 'Grokking Algorithms', 'Aditya Bhargava', 'An illustrated, friendly introduction to algorithms.'],
  ['programming', 'Cracking the Coding Interview', 'Gayle Laakmann McDowell', 'Preparation and problem-solving for coding interviews.'],
  ['programming', 'Computer Networking: A Top-Down Approach', 'James F. Kurose, Keith W. Ross', 'How the internet and its protocols work.'],
  ['programming', 'Introduction to Algorithms', 'Cormen, Leiserson, Rivest, Stein', 'The comprehensive reference on algorithms.'],
  // Flutter & mobile, design
  ['mobile', 'Flutter Apprentice', 'Mike Katz, Kevin D. Moore, Vincent Ngo', 'Build real Flutter apps step by step.'],
  ['mobile', 'Programming Flutter', 'Carmine Zaccagnino', 'Native, cross-platform apps with Flutter and Dart.'],
  ['mobile', 'Head First Design Patterns', 'Eric Freeman, Elisabeth Robson', 'Design patterns learned through practical examples.'],
  ['mobile', 'Domain-Driven Design', 'Eric Evans', 'Designing complex software around the business domain.'],
  // Business & entrepreneurship
  ['business', 'The Lean Startup', 'Eric Ries', 'Build, measure, learn: starting a business with less waste.'],
  ['business', 'Zero to One', 'Peter Thiel', 'Building companies that create something new.'],
  ['business', 'Start With Why', 'Simon Sinek', 'How great leaders inspire people to act.'],
  ['business', 'Rework', 'Jason Fried, David Heinemeier Hansson', 'A simpler, calmer way to run a business.'],
  ['business', 'The E-Myth Revisited', 'Michael E. Gerber', 'Why most small businesses struggle and what to do about it.'],
];

export const slug = (t) => t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function lookup(title, author) {
  const first = author.split(',')[0].replace(/^Imam /, '').trim();
  const q = new URLSearchParams({ title, author: first.split(' ').slice(-1)[0], fields: 'key,title,author_name,first_publish_year', limit: '5' });
  const res = await fetch(`https://openlibrary.org/search.json?${q}`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`search ${title}: HTTP ${res.status}`);
  const { docs } = await res.json();
  return docs[0] ?? null;
}

async function main() {
  const out = [];
  for (const [cat, title, author, desc] of PICKS) {
    const id = slug(title);
    const doc = await lookup(title, author);
    if (!doc) { console.warn(`not found: ${title}`); continue; }
    out.push({
      id, cat, title, author, desc,
      link: `https://openlibrary.org${doc.key}`,
    });
    console.log(`${cat.padEnd(12)} ${title} → ${doc.key} ${doc.first_publish_year ?? ''}`);
    await new Promise((r) => setTimeout(r, 400)); // be gentle with Open Library
  }
  await writeFile(new URL('recommended.json', OUT), JSON.stringify(out, null, 1) + '\n');
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) main();
