// Visit counting with Cloudflare Web Analytics: no cookies, no local storage and no
// fingerprinting, so no consent banner is needed. It stays off until TOKEN is set: create the
// site in the Cloudflare dashboard (Analytics & Logs > Web Analytics > Add a site) and paste
// the token it shows here. The token is public; it only says which site the counts are for.
export const TOKEN = '';

// The beacon to load, or null while analytics is off.
export function beacon(token) {
  if (!token) return null;
  return { src: 'https://static.cloudflareinsights.com/beacon.min.js', config: JSON.stringify({ token }) };
}

const b = typeof document === 'undefined' ? null : beacon(TOKEN);
if (b) {
  const s = document.createElement('script');
  s.defer = true;
  s.src = b.src;
  s.dataset.cfBeacon = b.config;
  document.head.append(s);
}
