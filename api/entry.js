import worker from '../src/worker.mjs';
import { vercelDatabase } from '../src/vercel-db.mjs';
import { withClientAddress } from './_client-ip.js';

let db;
export default {
  async fetch(request) {
    try {
      db ??= vercelDatabase();
      const url = new URL(request.url);
      const route = url.searchParams.get('__ptillion_route');
      if (route) {
        url.searchParams.delete('__ptillion_route');
        url.pathname = route === 'home' ? '/' : route === 'api' ? `/api/${url.searchParams.get('__ptillion_path') || ''}` : `/${route}`;
        url.searchParams.delete('__ptillion_path');
      }
      // The rate limiter keys on the address, so it is always the one Vercel reports.
      return worker.fetch(withClientAddress(request, url), {
        DB: db,
        BUCKET: null,
        REFERENCE_SYNC: process.env.REFERENCE_SYNC || 'false',
        LOCAL_DEVELOPMENT: 'false',
        ADMIN_TOKEN: process.env.ADMIN_TOKEN,
        GA4_ID: process.env.GA4_ID,
        CLARITY_ID: process.env.CLARITY_ID,
        BING_VERIFY: process.env.BING_VERIFY,
        GSC_VERIFY: process.env.GSC_VERIFY,
      });
    } catch (error) {
      console.error('Vercel adapter failed:', error.message);
      return Response.json({ error: 'Game storage is not configured.' }, { status: 503 });
    }
  },
};
