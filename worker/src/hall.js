// Hall of Fame: one Durable Object (SQLite) holding every joined player, their rounds,
// the weekly boards, bans and the hashed IPs that limit joins. The logic is in hall-core.js.
import { DurableObject } from 'cloudflare:workers';
import { HallCore } from './hall-core.js';

export class Hall extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.core = new HallCore(ctx.storage.sql, env);
  }

  fetch(request) {
    return this.core.fetch(request);
  }
}
