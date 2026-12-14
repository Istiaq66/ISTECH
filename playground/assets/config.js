// Where the Playground Worker lives (deployed with `cd worker && npx wrangler deploy`).
// Local pages use it too: the Worker accepts http://localhost origins.
export const WORKER_ORIGIN = 'https://istech-playground.ahmedboby66.workers.dev';

// Cloudflare Turnstile site key (public) for joining the Arcade Hall of Fame.
// Empty keeps the Hall of Fame hidden; the secret half lives only in the Worker.
export const TURNSTILE_SITEKEY = '0x4AAAAAAGvHobFNAuqv-nIl';
