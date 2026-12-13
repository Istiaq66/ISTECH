// Playground strings: English and Bangla. Text is only ever set with
// textContent / setAttribute, never innerHTML.

const cache = new Map();

export async function getStrings(lang) {
  if (!cache.has(lang)) {
    const url = new URL(`./i18n/${lang}.json`, import.meta.url);
    cache.set(lang, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`i18n ${lang}: ${r.status}`);
      return r.json();
    }));
  }
  try {
    return await cache.get(lang);
  } catch (err) {
    cache.delete(lang); // let a later call retry
    throw err;
  }
}

export async function loadLang(lang, root = document) {
  const dict = await getStrings(lang);
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) {
    const s = dict[el.dataset.i18n];
    if (typeof s === 'string') el.textContent = s;
  }
  for (const el of root.querySelectorAll('[data-i18n-label]')) {
    const s = dict[el.dataset.i18nLabel];
    if (typeof s === 'string') el.setAttribute('aria-label', s);
  }
  return dict;
}

// Door sign: season in the current language, the other language's name beside it.
export function seasonSign(id, current, other) {
  const key = `season.${id}`;
  return { main: current[key] ?? id, other: other[key] ?? '' };
}
