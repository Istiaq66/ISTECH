// Hall of Fame: the page's side of the conversation with the Playground Worker.
// Every call settles within `timeout`: the JSON on success, { offline: true } when the
// Worker can't be reached, { error, status } when it says no, and { gone: true } when a
// signed-in player no longer exists (removed, or left on another device).

export function createHall({ base, fetch: doFetch = globalThis.fetch.bind(globalThis), timeout = 3000, getAuth, onGone }) {
  async function call(method, path, { body, signed = false } = {}) {
    const headers = {};
    if (signed) {
      const a = getAuth();
      if (!a) return { gone: true };
      headers.Authorization = `Bearer ${a.id}.${a.secret}`;
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await doFetch(`${base}/arcade${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal,
      });
      const data = await res.json().catch(() => null);
      if (res.ok) return data ?? {};
      if (res.status === 401 && signed) { onGone?.(); return { gone: true }; }
      if (res.status >= 500 && !data?.reason) return { offline: true };
      return { error: data?.reason ?? 'error', status: res.status };
    } catch {
      return { offline: true };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    join: (body) => call('POST', '/join', { body }),
    me: () => call('GET', '/me', { signed: true }),
    round: (game) => call('POST', '/round', { body: { game }, signed: true }),
    event: (body) => call('POST', '/event', { body, signed: true }),
    board: (tab, withMe = false) => call('GET', `/board?tab=${encodeURIComponent(tab)}${withMe ? '&me=1' : ''}`, { signed: withMe }),
    leave: () => call('DELETE', '/me', { signed: true }),
  };
}
