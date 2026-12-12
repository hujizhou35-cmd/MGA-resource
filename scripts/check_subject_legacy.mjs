// Replay the existing accepted v1 requests against a local service or check historical responses.
// node scripts/check_subject_legacy.mjs --archive   (local evidence under build/website-checks)
// node scripts/check_subject_legacy.mjs --origin http://127.0.0.1:8788 [--baseline path/to/raw-component-results.json]
// node scripts/check_subject_legacy.mjs --compare   (same local index, previous and current adapters)
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {isDeepStrictEqual, parseArgs} from 'node:util';

const {values} = parseArgs({options: {origin:{type:'string'}, baseline:{type:'string'}, archive:{type:'boolean'}, compare:{type:'boolean'}}});
assert.ok([values.origin,values.archive,values.compare].filter(Boolean).length<=1, 'Choose --origin, --compare or --archive.');
const file = values.baseline || 'build/component-resume-20261114/replay-43481252923/build/component-benchmark/43481252923-1/evidence/raw-component-results.json';
const report = JSON.parse(await readFile(new URL('../data/acceptance-reports/component-43481252923.json', import.meta.url), 'utf8'));
const raw = await readFile(file).catch(error=>{
  if (error.code==='ENOENT') throw Error('Set --baseline to the local raw-component-results.json from accepted replay 43481252923.');
  throw error;
});
const sha = createHash('sha256').update(raw).digest('hex');
assert.equal(sha, report.bindings.raw_results_sha256, 'Wrong baseline. Use the accepted replay 43481252923.');
const {queries} = JSON.parse(raw);
assert.equal(queries.length, 142);
assert.equal(new Set(queries.map(q=>q.query_id)).size, 142);
const baseline = {
  accepted_replay: 43481252923, raw_results_sha256: sha, queries: queries.length,
  category_queries: queries.filter(q=>Object.hasOwn(q.request.filters??{},'category')).length,
  unclassified_queries: queries.filter(q=>Object.hasOwn(q.request,'unclassified')).length,
  expected_nonempty: queries.filter(q=>q.exact_results.length).length,
  expected_results: queries.reduce((n,q)=>n+q.exact_results.length,0)
};

// Same fields as scripts/verify_website_api.py, including the review evidence.
const pick = (item, fields) => Object.fromEntries(fields.map(k=>[k,item[k]??null]));
function identity(row) {
  return {
    ...pick(row,['asset_id','family_id','variant_id']),
    file: pick(row.selected_file,['sha256','size_bytes','format','structure','archive','public_scope','text_content','scientific','scientific_review_evidence']),
    preview_sha256: row.preview.sha256,
    source: pick(row.selected_source,['source','source_id','attribution']),
    science: row.selected_science
  };
}

function localSource(origin) {
  const base = new URL(origin);
  assert.ok(base.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(base.hostname) &&
    !base.username && !base.password && !base.search && !base.hash && base.pathname==='/', 'Local HTTP origin required.');
  const url = new URL('/v1/search', base);
  return {
    mode:'local_replay', endpoint:url.href,
    async load(query) {
      const response = await fetch(url, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(30000),
        headers:{'Content-Type':'application/json'}, body:JSON.stringify(query.request)
      });
      return {status:response.status, body:await response.json().catch(()=>null)};
    }
  };
}

async function archiveSource() {
  const accepted = JSON.parse(await readFile(new URL('../data/acceptance-reports/website-20261114.json',import.meta.url),'utf8'));
  const rows = new Map();
  for (const [i,id] of accepted.live_api.runs.entries()) {
    const path = 'build/website-checks/api-evidence-'+id+'/';
    const receipt = JSON.parse(await readFile(path+'website-api-'+id+'.json','utf8'));
    assert.equal(receipt.raw_results_sha256,sha);
    const data = await readFile(path+'live-responses.jsonl');
    if (receipt.responses_sha256) assert.equal(createHash('sha256').update(data).digest('hex'),receipt.responses_sha256);
    const lines = data.toString().trim().split(/\r?\n/);
    assert.equal(lines.length,accepted.live_api.new_queries_per_run[i]);
    for (const line of lines) {
      const row = JSON.parse(line);
      assert.ok(!rows.has(row.query_id),'Duplicate archived response');
      rows.set(row.query_id,row);
    }
  }
  assert.equal(rows.size,queries.length);
  return {
    mode:'historical_responses_only', runs:accepted.live_api.runs,
    load(query) {
      const row = rows.get(query.query_id);
      assert.deepEqual(row.request,query.request);
      return {status:row.status,body:row.response};
    }
  };
}

// Execute both v1 adapters in memory with exactly the same SQLite snapshot and delivery map.
// This isolates adapter changes. It cannot establish parity with a different production index.
async function compareAdapters() {
  const revision = 'c6afe44f15cca343a7e9142fd155d694e137d10c';
  const gitFile = path=>execFileSync('git',['show',revision+':'+path],{encoding:'utf8'}).replaceAll('\r\n','\n');
  let adapter = gitFile('site/functions/v1/[[path]].js');
  for (const [specifier,path] of [
    ['../../../mga_resources/search-core.mjs','mga_resources/search-core.mjs'],
    ['../../lib/sql-adapter.mjs','site/lib/sql-adapter.mjs']
  ]) {
    const url = new URL('../'+path,import.meta.url);
    assert.equal((await readFile(url,'utf8')).replaceAll('\r\n','\n'),gitFile(path),'Shared dependency changed: '+path);
    adapter = adapter.replace(specifier,url.href);
  }
  const {onRequest:before} = await import('data:text/javascript;base64,'+Buffer.from(adapter).toString('base64'));
  const {onRequest:after} = await import('../site/functions/v1/[[path]].js');
  const {DB} = await import('./subject-preview.mjs');
  const index = await DB.prepare('SELECT key,value FROM index_metadata').all();
  const metadata = Object.fromEntries(index.results.map(row=>[row.key,row.value]));
  const run = async (handler, payload)=>{
    const request = new Request('http://127.0.0.1/v1/search',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
    });
    const response = await handler({request,env:{DB},waitUntil(){}});
    return {status:response.status,body:await response.json()};
  };
  const totals = {checked:0, both_http_200:0, nonempty:0, results:0, identical:0, failures:[]};
  for (const query of queries) {
    const previous = await run(before,query.request);
    const current = await run(after,query.request);
    totals.checked++;
    const ok = previous.status===200 && current.status===200;
    if (ok) totals.both_http_200++;
    totals.nonempty+=Number(current.body.results?.length>0);
    totals.results+=current.body.results?.length||0;
    if (ok && isDeepStrictEqual(previous.body,current.body)) totals.identical++;
    else totals.failures.push({query_id:query.query_id, before:previous.status, after:current.status});
  }
  console.log(JSON.stringify({...baseline,mode:'same_local_index',revision,ranking_version:metadata.ranking_version,
    catalog_version:metadata.catalog_version,...totals},null,2));
  if (totals.identical!==queries.length) process.exitCode=1;
}

async function check({load,...source}) {
  const totals = {checked:0, nonempty:0, results:0, same_family_order:0, same_file_order:0, passed:0, failures:[]};
  for (const query of queries) {
    const {status,body} = await load(query);
    totals.checked++;
    if (status!==200 || !Array.isArray(body?.results)) {
      totals.failures.push({query_id:query.query_id,status,error:body?.error || 'Missing result array'});
      continue;
    }
    totals.nonempty+=Number(body.results.length>0);
    totals.results+=body.results.length;
    const families = rows=>rows.map(r=>r.family_id);
    const files = rows=>rows.map(r=>r.selected_file?.sha256);
    totals.same_family_order+=Number(isDeepStrictEqual(families(body.results),families(query.exact_results)));
    totals.same_file_order+=Number(isDeepStrictEqual(files(body.results),files(query.exact_results)));
    const match = {
      identity_order:isDeepStrictEqual(body.results.map(identity),query.exact_results.map(identity)),
      bindings:isDeepStrictEqual(body.bindings,query.search_bindings),
      cursor:body.next_cursor===query.next_cursor
    };
    if (Object.values(match).every(Boolean)) totals.passed++;
    else totals.failures.push({query_id:query.query_id,...match});
  }
  console.log(JSON.stringify({...baseline,...source,...totals},null,2));
  if (totals.passed!==queries.length) process.exitCode=1;
}
if (values.origin) await check(localSource(values.origin));
else if (values.compare) await compareAdapters();
else if (values.archive) await check(await archiveSource());
else console.log(JSON.stringify({...baseline,checked:0,reason:'Baseline verified only. Use --origin for local HTTP, --compare for adapter changes or --archive for historical checks.'},null,2));
