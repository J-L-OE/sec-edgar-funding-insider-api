import assert from 'node:assert/strict';
import {
  enrichFormDRecord,
  normalizeSecHit,
  parseFormDXml,
  searchSecFilings,
} from '../src/sec.js';

function runUnitTests() {
  console.log('--- Running Bet 5 Unit Tests ---');

  const norm = normalizeSecHit({
    _id: '0002169969-26-000001:primary_doc.xml',
    _source: {
      ciks: ['0002169969'],
      display_names: ['Acme AI Corp  (CIK 0002169969)'],
      form: 'D',
      file_date: '2026-12-11',
      biz_locations: ['San Francisco, CA'],
      biz_states: ['CA'],
      inc_states: ['DE'],
      adsh: '0002169969-26-000001',
      items: ['06B'],
    },
  });

  assert.equal(norm.companyName, 'Acme AI Corp');
  assert.equal(norm.bizState, 'CA');
  assert.equal(
    norm.primaryDocUrl,
    'https://www.sec.gov/Archives/edgar/data/2169969/000216996926000001/primary_doc.xml'
  );

  const sampleXml = `<?xml version="1.0"?>
  <edgarSubmission>
    <primaryIssuer>
      <issuerPhoneNumber>415-555-0199</issuerPhoneNumber>
      <yearOfInc><value>2024</value></yearOfInc>
    </primaryIssuer>
    <relatedPersonsList>
      <relatedPersonInfo>
        <relatedPersonName><firstName>Jane</firstName><lastName>Doe</lastName></relatedPersonName>
        <relatedPersonRelationshipList><relationship>Executive Officer</relationship><relationship>Director</relationship></relatedPersonRelationshipList>
      </relatedPersonInfo>
    </relatedPersonsList>
    <offeringData>
      <industryGroup><industryGroupType>Other Technology</industryGroupType></industryGroup>
      <typesOfSecuritiesOffered><isEquityType>true</isEquityType></typesOfSecuritiesOffered>
      <minimumInvestmentAccepted>25000</minimumInvestmentAccepted>
      <offeringSalesAmounts>
        <totalOfferingAmount>5000000</totalOfferingAmount>
        <totalAmountSold>3250000</totalAmountSold>
      </offeringSalesAmounts>
    </offeringData>
  </edgarSubmission>`;

  const parsed = parseFormDXml(sampleXml);
  assert.equal(parsed.enriched, true);
  assert.equal(parsed.industryGroup, 'Other Technology');
  assert.equal(parsed.totalOfferingAmount, 5000000);
  assert.equal(parsed.totalAmountSold, 3250000);
  assert.equal(parsed.isEquity, true);
  assert.deepEqual(parsed.relatedPersons, ['Jane Doe (Executive Officer, Director)']);

  console.log('Bet 5 unit tests passed!');
}

async function runLiveTests() {
  console.log('\n--- Running Bet 5 Live SEC EDGAR API Tests ---');
  const filings = await searchSecFilings({ forms: ['D'], daysBack: 10, maxResults: 3 });
  assert.ok(filings.length > 0, 'Expected live SEC Form D filings');
  const enriched = await enrichFormDRecord(filings[0]);
  assert.ok(enriched.companyName);
  assert.ok(enriched.filingIndexUrl?.startsWith('https://www.sec.gov/'));
  console.log('Sample enriched Form D:', JSON.stringify(enriched, null, 2));
  console.log('Live integration tests passed!');
}

runUnitTests();
await runLiveTests();
