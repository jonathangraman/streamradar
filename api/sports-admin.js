import {createHash, timingSafeEqual} from 'node:crypto';
import {nflFeedConfig, nflFeedStore} from '../lib/nfl-feed-store.js';
import {refreshNflFeeds} from '../lib/nfl-feed-loader.js';
import {collectSportsSchedule} from './sports.js';

const hash = value => createHash('sha256').update(value).digest();

export async function sportsAdmin(req, res, {refresh = false} = {}) {
 res.setHeader('Cache-Control', 'private, no-store');
 const secret = process.env.CRON_SECRET;
 if (!secret || !timingSafeEqual(hash(String(req.headers?.authorization || '')), hash('Bearer ' + secret))) {
  return res.status(401).json({error: 'Unauthorized'});
 }
 if (req.method !== 'GET') return res.status(405).json({error: 'Method not allowed'});
 try {
  const now = Date.now();
  const cache = nflFeedStore();
  if (refresh) {
   if (!cache.persistent) return res.status(503).json({error: 'Sports database credentials are missing'});
   const result = await refreshNflFeeds({config: nflFeedConfig(), cache, force: true, now});
   const checkedAt = new Date(now).toISOString();
   const health = {checkedAt, providers: result.health};
   await cache.set('refresh', {retrievedAt: checkedAt, feed: health});
   const failed = Object.values(result.health).some(provider => !['fresh', 'disabled'].includes(provider.status) || provider.cacheWriteFailed);
   return res.status(failed ? 503 : 200).json(health);
  }
  const [{payload, diagnostics}, lastRefresh] = await Promise.all([
   collectSportsSchedule(), cache.get('refresh').catch(() => null)
  ]);
  return res.status(200).json({
   persistent: cache.persistent, lastRefresh: lastRefresh?.feed ?? null,
   leagueStatus: payload.leagueStatus, ...diagnostics
  });
 } catch {
  return res.status(503).json({error: 'Sports health unavailable'});
 }
}

export default (req, res) => sportsAdmin(req, res);
