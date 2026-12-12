// Run with node --test tests/agent-example.test.mjs. Every response is synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID, createHash} from 'node:crypto';
import {importProject, prioritizeLocal} from '../site/public/project.js';
const cli = new URL('../site/public/agent-example.mjs', import.meta.url);
const read = async name => JSON.parse(await readFile(name,'utf8'));
const content = 'synthetic candidate';
const sha = createHash('sha256').update(content).digest('hex');
const candidate = (family_id, rank_band = 1, pinned = false) => ({
  family_id, asset_id:family_id, rank_band, pinned, title:family_id, preview:{url:'https://example.invalid/preview'},
  selected_file:{sha256:sha,format:'svg'}, selected_source:{provenance:[{license:'synthetic'}]},
  download:{sha256:sha,size_bytes:content.length,format:'svg',url:'https://mga-resource-files-0.pages.dev/objects/'+sha+'.svg'}
});

test('single, list, style, private prioritization, verified adoption and legacy reads', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mga-example-test-'));
  const file = name => join(dir, name);
  const old = {argv:process.argv, log:console.log, error:console.error, request:global.fetch,
    base:process.env.MGA_BASE_URL, code:process.exitCode};
  t.after(async () => {
    process.argv = old.argv;
    console.log = old.log;
    console.error = old.error;
    process.exitCode = old.code;
    global.fetch = old.request;
    if (old.base === undefined) delete process.env.MGA_BASE_URL;
    else process.env.MGA_BASE_URL = old.base;
    assert.equal(dirname(dir),tmpdir());
    await rm(dir,{recursive:true, force:true});
  });
  process.env.MGA_BASE_URL = 'http://127.0.0.1:9031';
  let lastError = '', downloads = 0;
  console.log = () => {};
  console.error = value => {lastError = String(value);};
  const rows = [candidate('old'), candidate('fresh'), candidate('pinned',0,true), candidate('high',2)];
  const requests = [];
  global.fetch = async (url, options) => {
    const u = new URL(url);
    if (u.hostname === 'mga-resource-files-0.pages.dev') {
      downloads++;
      return new Response(content);
    }
    assert.equal(u.origin,process.env.MGA_BASE_URL);
    const body = JSON.parse(options.body);
    requests.push(body);
    if (u.pathname === '/v1/search') return Response.json({results:rows});
    assert.equal(u.pathname,'/v2/search');
    const items = body.items || [{id:'1', query:body.query}];
    return Response.json({version:'test',seed:body.seed,style_suggestions:[],
      items:items.map(({id,query}) => ({id,query,status:'ok',results:rows,
        style_alternatives:[candidate('alt')],related:[candidate('context')],counts:{},
        cursors:{results:body.cursor ? null : 'test-cursor-'+id}}))});
  };
  const run = async (code,...args) => {
    lastError = '';
    process.exitCode = 0;
    process.argv = ['node', cli.pathname,...args];
    await import(cli.href + '?' + randomUUID());
    const actual = process.exitCode;
    process.exitCode = 0;
    assert.equal(actual,code,lastError);
  };
  const project=file('project.json'), prior=file('prior.json');
  await run(0,'init',project,'private name');
  await run(0,'init',prior);
  const p=await read(project), before=await read(prior);
  assert.notEqual(p.seed,before.seed);
  before.adopted=[{family_id:'old',asset_id:'old',file_sha256:sha}];
  await writeFile(prior,JSON.stringify(before));
  await run(0,'search',project,'肺',file('single.json'),prior);
  assert.equal(requests[0].query,'肺');
  assert.equal(requests[0].seed,p.seed+'-0');
  assert.doesNotMatch(JSON.stringify(requests),/private name|history|adopted|old/);
  assert.deepEqual((await read(file('single.json'))).page.items[0].results,prioritizeLocal(rows,p,[before]));
  await run(0,'search-v1',project,'lung',file('legacy.json'));
  assert.equal((await read(file('legacy.json'))).page.results.length,4);
  await run(0,'style',project,'line');
  const set=file('set.json');
  await run(0,'list',project,set,'肺','macrophage','--prior',prior);
  assert.equal(requests.at(-1).items.length,2);
  assert.equal(requests.at(-1).project.style.style,'line');
  assert.equal(requests.at(-1).mode,'design');
  assert.equal(requests.at(-1).history,undefined);
  const more = file('more.json');
  await run(0,'next',project,set,'2:results',more,prior);
  assert.equal(requests.at(-1).cursor,'test-cursor-2');
  assert.equal(requests.at(-1).items.length,2);
  assert.equal(requests.at(-1).history,undefined);
  const count = requests.length;
  await run(1,'next',project,more,'2:results',file('none.json'));
  assert.equal(requests.length,count);
  await run(1,'list',project,file('too-many.json'),...Array(9).fill('lung'));
  await run(1,'adopt',project,set,'1:related:1',dir);
  await run(1,'adopt',project,set,'1',dir);
  await run(1,'adopt',project,file('single.json'),'1',dir);
  assert.equal(downloads,0);
  await run(0,'adopt',project,set,'2:style_alternatives:1',dir);
  assert.equal(downloads,1);
  const roundtrip=importProject(await read(project));
  assert.equal(roundtrip.adopted[0].family_id,'alt');
  assert.equal(roundtrip.style.style,'line');
  assert.equal((await read(file(sha+'.svg.credit.json'))).file_sha256,sha);
  await run(0,'rotate',project);
  assert.equal((await read(project)).round,1);
  await run(1,'adopt',project,set,'1:results:1',dir);
  assert.equal(downloads,1);
});

test('project credit and public links agree across the site, repository and API', async () => {
  const origin='https://mga-resource-mainly-for-agent.pages.dev';
  const load=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
  for(const path of ['README.md','docs/README.zh-CN.md','site/public/llms.txt']){
    const text=await load(path);
    assert.ok(text.includes(origin+'/'),path);
    assert.ok(text.includes('Jizhou Hu')&&text.includes('China Medical University'),path);
    assert.ok(!text.includes('subject-search-preview.'),path);
  }
  for(const page of ['index','agent','sources','about','404']){
    const html=await load('site/public/'+page+'.html');
    assert.ok(html.includes('<meta name="author" content="Jizhou Hu">'),page);
    assert.match(html,/class="project-credit"[^>]*>.*Jizhou Hu.*China Medical University/);
  }
  const api=JSON.parse(await load('site/public/openapi.json'));
  assert.equal(api.info.contact.url,origin+'/about#author');
  assert.ok((await load('site/public/about.html')).includes('id="author"'));
  assert.ok((await load('site/public/agent-example.mjs')).includes("'"+origin+"'"));
});

test('v1 remains documented and v2 distinguishes all three sections', async () => {
  const doc=await read(new URL('../site/public/openapi.json',import.meta.url));
  for (const path of ['/v1/search','/v1/browse','/v2/search','/v2/catalog']) assert.ok(doc.paths[path].get);
  assert.ok(doc.paths['/v2/search'].post);
  for (const key of ['results','related','style_alternatives']) assert.ok(doc.components.schemas.CandidateGroup.properties[key]);
  for(const match of JSON.stringify(doc).matchAll(/"\$ref":"#\/components\/schemas\/(\w+)"/g))
    assert.ok(doc.components.schemas[match[1]],match[1]);
});
