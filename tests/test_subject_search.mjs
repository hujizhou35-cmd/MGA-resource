import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {catalog,selectPage} from '../site/lib/subject-search.mjs';
import index from '../site/lib/subject-index.json' with {type:'json'};
import report from '../data/diagnostics/subject-index.json' with {type:'json'};
import queries from '../data/benchmarks/subject-bilingual.json' with {type:'json'};
import {onRequest} from '../site/functions/v2/[[path]].js';
import {onRequest as legacy} from '../site/functions/v1/[[path]].js';

const search=async input=>(await selectPage(input)).items[0];
const family=row=>index.groups[row.n][0];
const subject=row=>index.groups[row.n][3];
const titles=rows=>rows.map(x=>index.groups[x.n][2]);
const folder=key=>new Set(index.postings['c'+key]||[]);
test('all catalog pages use the same strict family set, including bilingual root names',async()=>{
  const roots=catalog.categories.filter(x=>!x.parent);
  const assigned=new Set();
  for(const c of catalog.categories){
    const allowed=folder(c.id);
    const item=await search({filters:{category:c.id},seed:'catalog-check',limit:12});
    assert.equal(item.counts.results,c.families,c.id);
    assert.equal(item.related.length+item.style_alternatives.length,0,c.id);
    assert(item.results.every(x=>allowed.has(x.n)),c.id);
    if(c.parent)continue;
    for(const id of new Set([...allowed].map(n=>index.groups[n][0]))){
      assert(!assigned.has(id),id);
      assigned.add(id);
    }
    for(const query of [c.zh,c.en]){
      const result=await search({query});
      assert.equal(result.counts.results,c.families,query);
      assert(result.results.every(x=>allowed.has(x.n)),query);
    }
  }
  assert.equal(assigned.size,catalog.families);
  console.log(roots.length,'roots and',catalog.categories.length,'browse nodes');
});
test('cross-category boundaries from original titles and source descriptions',async()=>{
  const examples=[];
  for(const kind of ['science','applied']){
    examples.push(...JSON.parse(await readFile(new URL('../data/benchmarks/subject-boundaries-'+kind+'.json',import.meta.url))));
  }
  const failures=[];
  for(const {title,root,forbidden,reason} of examples){
    // Arcadia names the rendering variant after the em dash.
    const key=title.replace(/ — tricolor-stroke$/,'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    const rows=(index.postings['t'+key]||[]).filter(n=>index.groups[n][2]===key);
    const allowed=folder(root);
    if(!rows.length||!reason||!forbidden.length||rows.some(n=>!allowed.has(n)||forbidden.some(f=>folder(f).has(n)))){
      failures.push([title,root,rows.map(n=>index.groups[n][5])]);
    }
  }
  console.log('source-based boundary examples',examples.length);
  assert.deepEqual(failures,[]);
  for(const root of catalog.categories.filter(c=>!c.parent)){
    assert(examples.filter(x=>x.root===root.id).length>=2,root.id);
  }
});
test('all public identities, leaf categories and parent counts are coherent',async()=>{
  assert.equal(createHash('sha256').update(await readFile('site/lib/subject-index.json')).digest('hex'),report.index_sha256);
  const ids=new Set(),leaves=new Map(),hashes=new Set(),variants=new Set();
  for(const [asset,family,,,,cat,,,versions] of index.groups){
    const id=family||asset;
    if(leaves.has(id))assert.equal(leaves.get(id),cat,'Family split: '+id);
    leaves.set(id,cat);
    for(const [hash,i] of versions){hashes.add(hash);variants.add([id,hash,i].join(':'));}
  }
  assert.equal(leaves.size,catalog.families);
  assert.equal(hashes.size,catalog.originals);
  assert.equal(variants.size,report.variants);
  for(const c of catalog.categories){
    assert(!ids.has(c.id));ids.add(c.id);
    const ns=folder(c.id);
    assert.equal(new Set([...ns].map(n=>index.groups[n][0])).size,c.families,c.id);
    if(c.parent){const parent=folder(c.parent);for(const n of ns)assert(parent.has(n));}
  }
});
test('screenshot regressions include and exclude specific original subjects',async()=>{
  const organs=folder('organs');
  for(const [title,root] of Object.entries({'pulmonary function test child':'clinical_exams',
    'defibrillator':'medical_devices','astrocyte':'cells','dying neutrophil':'cells','urine sample':'samples',
    'lung':'organs','thyroid cancer head':'organs'})){
    const rows=index.groups.flatMap((g,n)=>g[2]===title?[n]:[]);
    assert.ok(rows.length,title);
    for(const n of rows){
      assert.equal(organs.has(n),root==='organs',title);
      assert(folder(root).has(n),title);
    }
    const item=await search({query:title,filters:{category:root},limit:12});
    assert(titles(item.results).includes(title),title);
  }
  const lung=await search({query:'肺',limit:12});
  assert(titles(lung.related).includes('pulmonary function test child'));
  assert(!titles(lung.results).includes('pulmonary function test child'));
  const mice=await search({query:'mouse',limit:12});
  assert(mice.results.every(x=>subject(x)==='mouse'));
  for(const n of index.postings.tmouse)if(/mouse cage|spectral lago/.test(index.groups[n][2]))assert.notEqual(index.groups[n][3],'mouse');
});
test('fixed bilingual subject checks and separate absence cases',async()=>{
  let hit=0,correct=0,returned=0,negative=0;
  for(const q of queries)for(const query of [q.zh,q.en]){
    const item=await search({query,limit:5,seed:'fixed-sample'});
    if(!q.object){assert.equal(item.results.length,0,query);negative++;continue;}
    if(item.results.some(x=>subject(x)===q.object))hit++;
    correct+=item.results.filter(x=>subject(x)===q.object).length;
    returned+=item.results.length;
    assert(!item.related.some(x=>item.results.map(family).includes(family(x))));
  }
  console.log({hit,correct,returned,negative});
  assert(hit>=57&&correct/returned>=0.98&&negative===20);
  for(const query of ['肺泡巨噬细胞','alveolar macrophage','lung fibroblast'])assert.equal((await search({query})).results.length,0,query);
});
test('coverage, nearest same-subject alternatives and item errors stay separate',async()=>{
  const items=[{id:'a',query:'lung'},{id:'b',query:'心脏'},{id:'c',query:''}];
  const p=await selectPage({items,mode:'design',project:{style:{style:'line'}}});
  assert.equal(p.items[2].status,'error');
  assert(p.style_suggestions.filter(x=>x.covered===2).length>=2);
  for(const [i,x] of p.items.slice(0,2).entries()){
    assert(x.results.length&&x.results.every(r=>r.v[3]==='line'));
    assert(x.style_alternatives.every(r=>subject(r)===['lung','heart'][i]&&r.v[3]!=='line'));
  }
  const unavailable=await search({query:'macrophage',mode:'design',project:{style:{style:'line'}}});
  assert.equal(unavailable.status,'alternatives_only');
  assert(unavailable.style_alternatives.every(r=>subject(r)==='macrophage'));
  const f=await search({query:'lung',filters:{format:'svg',species:'human'}});
  for(const x of [...f.results,...f.related]){
    assert(index.facets[x.v[2]].species.includes('human'));
    assert(index.facets[x.v[2]].format.includes('svg'));
  }
});
test('pages have no repeats and cannot cross filters, projects or versions',async()=>{
  const request={filters:{category:'organs'},seed:'demo',limit:12};
  let page=await search(request),total=page.counts.results;
  const seen=new Set();
  await assert.rejects(search({...request,cursor:page.cursors.results,seed:'next'}));
  await assert.rejects(search({...request,cursor:page.cursors.results,filters:{category:'cells'}}));
  while(true){
    for(const row of page.results){assert(!seen.has(family(row)));seen.add(family(row));}
    if(!page.cursors.results)break;
    page=await search({...request,cursor:page.cursors.results});
  }
  assert.equal(seen.size,total);
  assert.equal(total,report.family_changes.organs.after);
  const first=await selectPage({query:'lung',limit:1});
  const next=await selectPage({query:'lung',limit:1,cursor:first.items[0].cursors.related});
  assert.equal(next.seed,first.seed);assert.equal(next.items[0].results.length,0);
  assert.notEqual(family(next.items[0].related[0]),family(first.items[0].related[0]));
});
test('variety among equally ranked subjects and categories with confirmed line art',async()=>{
  for(const key of ['brain','lung','mouse','macrophage','heart','organs','medical_devices','people','clinical_exams','clinical_care']){
    const input=key in catalog.aliases?{filters:{category:key},mode:'design',project:{style:{style:'line'}}}:{query:key};
    const run=async seed=>{const x=await search({...input,limit:5,seed});assert(x.counts.results>=10,key);return x.results.map(family);};
    const samples=await Promise.all(Array.from({length:10},(_,i)=>run('project-'+i)));
    let same=0;
    for(let i=0;i<10;i++)for(const b of samples.slice(i+1))same+=b.filter(id=>samples[i].includes(id)).length;
    const first=new Set(samples.map(x=>x[0])).size;
    console.log(key,first,(same/225).toFixed(3));
    assert(first>=4&&same/225<=0.6,key);assert.deepEqual(samples[0],await run('project-0'));
  }
});
test('bounded input, no-history protocol, stale requests and real service errors',async()=>{
  for(const body of [{filters:{category:'bad'}},{limit:13},{items:Array(9).fill({id:'x',query:'肺'})},{history:{adopted:[]}},{cursor:'expired'},{query:'lung',items:[]}]){
    await assert.rejects(selectPage(body));
  }
  const ctx=path=>({request:new Request('https://local.test'+path),env:{DB:{prepare(sql){
    assert(sql.startsWith('SELECT'));throw Error('test missing delivery');}}}});
  assert.equal((await onRequest(ctx('/v2/search?q=lung'))).status,503);
  assert.equal((await legacy(ctx('/v1/browse?filters='+encodeURIComponent('{"category":"organs"}')))).status,503);
  assert.equal((await onRequest(ctx('/v2/search?q=unknown-573-nothing'))).status,200);
  assert.equal((await onRequest({request:new Request('https://local.test/v2/search',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({query:'a'.repeat(16384)})}),env:{}})).status,400);
});
