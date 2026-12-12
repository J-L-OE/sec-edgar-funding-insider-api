import * as cheerio from 'cheerio';

const SEC_EFTS_URL = 'https://efts.sec.gov/LATEST/search-index';
const SEC_USER_AGENT = 'SECEdgarFundingIntelAPI/1.0 (contact: joos.leander@gmail.com)';

function isoDateDaysAgo(days) {
  return new Date(Date.now() - Math.max(0, days) * 86400000).toISOString().slice(0, 10);
}

function cleanCompanyName(raw) {
  return String(raw || '')
    .replace(/\s*\(CIK\s+\d+\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSecHit(hit) {
  const src = hit?._source || {};
  const cikRaw = Array.isArray(src.ciks) && src.ciks[0] ? String(src.ciks[0]) : '';
  const cikNum = cikRaw ? String(Number(cikRaw)) : '';
  const adsh = String(src.adsh || '');
  const adshNoDashes = adsh.replace(/-/g, '');
  const docPart = String(hit?._id || '').split(':')[1] || 'primary_doc.xml';

  const baseArchive =
    cikNum && adshNoDashes
      ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${adshNoDashes}`
      : null;

  return {
    adsh,
    cik: cikRaw || null,
    companyName: cleanCompanyName(src.display_names?.[0] || ''),
    form: src.form || null,
    fileDate: src.file_date || null,
    bizLocation: src.biz_locations?.[0] || null,
    bizState: src.biz_states?.[0] || null,
    incState: src.inc_states?.[0] || null,
    items: Array.isArray(src.items) ? src.items : [],
    filingIndexUrl: baseArchive ? `${baseArchive}/${adsh}-index.htm` : null,
    primaryDocUrl: baseArchive ? `${baseArchive}/${docPart}` : null,
  };
}

export function parseFormDXml(xml) {
  const $ = cheerio.load(xml || '', { xmlMode: true });

  const numOrNull = (val) => {
    const n = Number(String(val || '').replace(/[^0-9.-]/g, ''));
    return String(val || '').trim() !== '' && !Number.isNaN(n) ? n : null;
  };

  const industryGroup =
    $('industryGroupType').first().text().trim() ||
    $('industryGroup').first().children().first().text().trim() ||
    null;

  const totalOfferingAmount = numOrNull($('totalOfferingAmount').first().text());
  const totalAmountSold = numOrNull($('totalAmountSold').first().text());
  const minimumInvestment = numOrNull($('minimumInvestmentAccepted').first().text());
  const isEquityRaw = $('isEquityType').first().text().trim().toLowerCase();
  const isEquity = isEquityRaw ? isEquityRaw === 'true' : null;
  const phone = $('issuerPhoneNumber').first().text().trim() || null;
  const yearOfIncorporation = $('yearOfInc value').first().text().trim() || null;

  const relatedPersons = [];
  $('relatedPersonInfo').each((_, el) => {
    const first = $(el).find('firstName').first().text().trim();
    const last = $(el).find('lastName').first().text().trim();
    const rels = $(el)
      .find('relationship')
      .map((__, r) => $(r).text().trim())
      .get()
      .filter(Boolean);
    const fullName = [first, last].filter(Boolean).join(' ');
    if (fullName) {
      relatedPersons.push(rels.length > 0 ? `${fullName} (${rels.join(', ')})` : fullName);
    }
  });

  const enriched = Boolean(
    industryGroup || totalOfferingAmount !== null || totalAmountSold !== null || relatedPersons.length > 0
  );

  return {
    enriched,
    industryGroup,
    totalOfferingAmount,
    totalAmountSold,
    minimumInvestment,
    isEquity,
    phone,
    yearOfIncorporation,
    relatedPersons: relatedPersons.slice(0, 10),
  };
}

export async function enrichFormDRecord(item, timeoutMs = 12000) {
  if (!item.primaryDocUrl || !item.primaryDocUrl.endsWith('.xml')) {
    return item;
  }
  try {
    const res = await fetch(item.primaryDocUrl, {
      headers: { 'User-Agent': SEC_USER_AGENT, Accept: 'application/xml, text/xml' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return item;
    const xml = await res.text();
    const parsed = parseFormDXml(xml);
    return {
      ...item,
      ...parsed,
    };
  } catch {
    return item;
  }
}

export async function searchSecFilings(options = {}) {
  const {
    forms = ['D'],
    daysBack = 7,
    query = '',
    states = [],
    maxResults = 50,
    timeoutMs = 15000,
  } = options;

  const cleanForms = (Array.isArray(forms) ? forms : ['D']).map((f) => String(f).trim()).filter(Boolean);
  const cleanStates = (Array.isArray(states) ? states : []).map((s) => String(s).trim().toUpperCase()).filter(Boolean);
  const startdt = isoDateDaysAgo(daysBack);
  const enddt = isoDateDaysAgo(0);

  const collected = [];
  const pageSize = 100;

  for (let from = 0; collected.length < maxResults && from < 500; from += pageSize) {
    const params = new URLSearchParams({
      forms: cleanForms.join(','),
      dateRange: 'custom',
      startdt,
      enddt,
      from: String(from),
      size: String(pageSize),
    });
    if (query && String(query).trim()) {
      params.set('q', String(query).trim());
    }

    const res = await fetch(`${SEC_EFTS_URL}?${params.toString()}`, {
      headers: { 'User-Agent': SEC_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`SEC EFTS HTTP ${res.status}`);
    }

    const data = await res.json();
    const hits = Array.isArray(data.hits?.hits) ? data.hits.hits : [];
    if (hits.length === 0) break;

    for (const h of hits) {
      const norm = normalizeSecHit(h);
      if (cleanStates.length > 0 && !cleanStates.includes(String(norm.bizState || '').toUpperCase())) {
        continue;
      }
      collected.push(norm);
      if (collected.length >= maxResults) break;
    }

    if (hits.length < pageSize) break;
  }

  return collected;
}
