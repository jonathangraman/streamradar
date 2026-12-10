import {NFL_SOURCES} from './nfl-broadcast-reconcile.js';
import {refreshNflFeeds, validateNflFeed} from './nfl-feed-loader.js';

const providerConfig = {coverage: 'COVERAGE', insider: 'INSIDER', awful: 'AWFUL'};
const memory = new Map();
let pending;

export function nflFeedConfig(env = process.env) {
 return Object.fromEntries(Object.entries(providerConfig).map(([id, name]) => {
  const prefix = 'NFL_' + name + '_FEED_';
  return [id, {authorized: env[prefix + 'AUTHORIZED'] === 'true',
   url: env[prefix + 'URL'], token: env[prefix + 'TOKEN']}];
 }));
}

export function nflFeedStore(env = process.env, fetcher = fetch) {
 const key = env.SPORTS_SUPABASE_SECRET_KEY;
 const base = env.SPORTS_SUPABASE_URL;
 const persistent = Boolean(key && base);
 const headers = {apikey: key, 'Content-Type': 'application/json'};
 if (key?.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
 async function request(path, body) {
  const url = new URL('/rest/v1/' + path, base);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') throw Error('Invalid Sports database URL');
  const response = await fetcher(url, {
   headers, redirect: 'error', signal: AbortSignal.timeout(2500),
   ...(body && {method: 'POST', body: JSON.stringify(body)})
  });
  if (!response.ok) throw Error('Sports database request failed');
  return response;
 }
 return {
  persistent,
  async get(id) {
   if (!persistent) return memory.get(id);
   try {
    const query = new URLSearchParams({source: 'eq.' + id, select: 'payload,retrieved_at',
     order: 'snapshot_at.desc', limit: '1'});
    const [row] = await (await request('sports_nfl_snapshots?' + query)).json();
    if (!row) return memory.get(id) ?? null;
    const latest = memory.get(id);
    if (latest && Date.parse(latest.feed.checkedAt) > Date.parse(row.payload.checkedAt)) return latest;
    return {feed: row.payload, retrievedAt: row.retrieved_at};
   } catch (error) {
    if (memory.has(id)) return memory.get(id);
    throw error;
   }
  },
  async set(id, value) {
   const current = memory.get(id);
   if (!current || Date.parse(value.feed.checkedAt) >= Date.parse(current.feed.checkedAt)) memory.set(id, value);
   if (persistent) await request('rpc/store_sports_nfl_snapshot', {
    p_source: id, p_snapshot_at: value.feed.checkedAt, p_retrieved_at: value.retrievedAt, p_payload: value.feed
   });
  }
 };
}

export function loadNflFeeds() {
 if (!pending) {
  const config = nflFeedConfig();
  const cache = nflFeedStore();
  pending = refreshNflFeeds({config, cache}).then(result => {
   try {
    const manual = JSON.parse(process.env.NFL_VERIFIED_FEEDS_JSON || '{}');
    for (const id of Object.keys(NFL_SOURCES)) {
     if (!result.feeds[id] && manual[id]?.authorized === true) {
      try { result.feeds[id] = validateNflFeed(manual[id]); } catch {}
     }
    }
   } catch {}
   return result;
  }).finally(() => { pending = undefined; });
 }
 return pending;
}
