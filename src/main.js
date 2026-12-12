import { Actor, log } from 'apify';
import { enrichFormDRecord, searchSecFilings } from './sec.js';

async function safeCharge(eventName, count) {
  if (!count || count <= 0) return false;
  try {
    const res = await Actor.charge({ eventName, count });
    return Boolean(res?.eventChargeLimitReached);
  } catch (err) {
    log.debug(`Charge skipped (${eventName}): ${err.message}`);
    return false;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await Actor.init();

const input = (await Actor.getInput()) ?? {};
const forms = Array.isArray(input.forms) && input.forms.length > 0 ? input.forms : ['D'];
const daysBack = Math.max(1, Math.min(365, Number(input.daysBack) || 7));
const query = typeof input.query === 'string' ? input.query.trim() : '';
const states = Array.isArray(input.states) ? input.states : [];
const enrichFormDXml = input.enrichFormDXml !== false;
const maxResults = Math.max(1, Math.min(500, Number(input.maxResults) || 50));

log.info('Querying official SEC EDGAR EFTS API...', { forms, daysBack, query, states, enrichFormDXml, maxResults });

const filings = await searchSecFilings({ forms, daysBack, query, states, maxResults });
log.info(`Found ${filings.length} matching SEC filing(s).`);

const finalRows = [];
for (const item of filings) {
  let row = item;
  if (enrichFormDXml && (item.form === 'D' || item.form === 'D/A')) {
    row = await enrichFormDRecord(item);
    // Respect SEC fair-access rate limit (<= 10 req/sec; 150ms keeps us well under)
    await sleep(150);
  }
  finalRows.push(row);
}

if (finalRows.length > 0) {
  await Actor.pushData(finalRows);
  const stop = await safeCharge('filing-returned', finalRows.length);
  if (!stop && enrichFormDXml) {
    const enrichedCount = finalRows.filter((r) => r.enriched === true).length;
    if (enrichedCount > 0) {
      await safeCharge('form-d-xml-enriched', enrichedCount);
    }
  }
}

log.info(`Done. Returned ${finalRows.length} SEC filing(s).`);
await Actor.exit();
