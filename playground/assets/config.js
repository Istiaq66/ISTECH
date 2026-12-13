// Where the Playground Worker lives. Set after `npx wrangler deploy`.
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
export const WORKER_ORIGIN = local ? 'http://localhost:8787' : '__SET_AFTER_DEPLOY__';
