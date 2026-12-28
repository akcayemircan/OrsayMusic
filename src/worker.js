/* OrsayMusic Cloudflare Worker girişi */
import './engine.js';
import './router.js';

export default {
  async fetch(request, env, ctx) {
    return globalThis.ORSEN_ROUTER.handle(request, env, ctx);
  }
};
