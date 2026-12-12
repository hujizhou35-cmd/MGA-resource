// Node 22+, no dependencies. Run without arguments for usage.
import {readFile, writeFile, mkdir, rename, rm} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {dirname, join} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {Transform, Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const SCHEMA = 'mga-project-v1';
const STYLES = ['flat', 'line', 'detailed', 'silhouette'];
const GROUPS = ['results', 'style_alternatives', 'related'];
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const save = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n', {flag: 'wx'});
const validId = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const seedOf = p => p.seed + '-' + p.round;
const fail = message => { throw new Error(message); };

function endpoint() {
  const u = new URL(process.env.MGA_BASE_URL || process.env.MGA_ENDPOINT ||
    'https://subject-search-preview.mga-resource-mainly-for-agent.pages.dev');
  const hosted = u.protocol === 'https:' && /^(?:[a-z0-9-]+\.)?mga-resource-mainly-for-agent\.pages\.dev$/.test(u.hostname);
  const loopback = ['http:', 'https:'].includes(u.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (!(hosted || loopback) || u.username || u.password || u.pathname !== '/' || u.search || u.hash) fail('Invalid MGA origin');
  return u;
}
async function load(file) {
  const p = await read(file);
  if (p?.schema !== SCHEMA || !validId(p.id) || !validId(p.seed) || !Number.isSafeInteger(p.round) || p.round < 0 ||
      p.round > 1e9 || !p.style || typeof p.style !== 'object' || Array.isArray(p.style) ||
      !['selected','saved','adopted'].every(k => Array.isArray(p[k]) && p[k].length <= 200)) fail('Invalid MGA project ' + file);
  if (Object.entries(p.style).some(([k,v]) =>
    !['style','color_mode','representation','detail','realism','series'].includes(k) || typeof v !== 'string' || !v ||
    v.length > 256 || (k === 'style' && !STYLES.includes(v)))) fail('Invalid project style');
  if ([...p.adopted, ...p.selected].some(x => !validId(x?.family_id) || !validId(x.asset_id) || !digest(x.file_sha256)))
    fail('Invalid project record');
  return p;
}
async function update(file, p) {
  const tmp = join(dirname(file), '.mga-' + randomUUID() + '.json');
  await save(tmp, p);
  try { await rename(tmp, file); } finally { await rm(tmp, {force:true}); }
}

// Per-project frequency stays on this machine. Never include earlier files in a request.
async function localOrder(p, files) {
  const counts = new Map(), seen = new Set([p.id]);
  for (const name of files) {
    const other = await load(name);
    if (seen.has(other.id)) continue;
    seen.add(other.id);
    for (const id of new Set(other.adopted.map(x => x.family_id))) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return rows => [...rows].sort((a,b) =>
    Number(!!b.pinned) - Number(!!a.pinned) || (b.rank_band ?? 0) - (a.rank_band ?? 0) ||
    (counts.get(a.family_id) || 0) - (counts.get(b.family_id) || 0));
}
function request(p, input, legacy) {
  if (legacy && p.style.style) fail('v1 cannot apply a v2 style. Use a v2 endpoint.');
  return {
    ...input, mode: Object.keys(p.style).length ? 'design' : 'explore', seed: seedOf(p),
    project: {style:p.style, selected:p.selected.map(({asset_id,family_id,file_sha256}) => ({asset_id,family_id,file_sha256}))},
    ...(legacy ? {limit:10, response_profile:'compact'} : {limit:3})
  };
}
function display(page) {
  for (const style of page.style_suggestions || [])
    console.log('Style', style.style, style.covered + '/' + style.total, 'missing', style.missing?.join(', ') || 'none');
  for (const item of page.items || [{id:'1', query:'v1', results:page.results}]) {
    console.log('\n', item.id, item.query, item.status || '');
    if (item.error) console.error(item.error);
    for (const key of GROUPS) {
      if (!item[key]) continue;
      console.log(key, item[key].length, item.cursors?.[key] ? '(more)' : '');
      for (const [i, r] of item[key].entries()) {
        const label = item.id + ':' + key + ':' + (i + 1);
        console.log(' ', label, r.title, r.style || '', r.reason || '', '\n   preview', r.preview.url);
      }
    }
  }
  console.log('Inspect the subject, view and license before adoption. Related images are context only.');
}
async function search(p, body, output, previous, legacy = false) {
  const reorder = await localOrder(p, previous);
  const data = JSON.stringify(body);
  if (Buffer.byteLength(data) > 16384) fail('Request exceeds 16 KiB. Split the list or use fewer pins.');
  const url = new URL(legacy ? '/v1/search' : '/v2/search', endpoint());
  const res = await fetch(url, {method:'POST', body:data, headers:{'Content-Type':'application/json'},
    redirect:'error', signal:AbortSignal.timeout(30000)});
  if (!res.ok) fail('Search HTTP ' + res.status + '. ' + (res.status === 503
    ? 'Retry-After ' + (res.headers.get('Retry-After') || 'not specified')
    : res.status === 404 ? 'Choose a v2 host or use search-v1 for one object.' : 'Check inputs, project and cursor.'));
  if (!res.headers.get('content-type')?.includes('application/json')) fail('Expected a JSON API. Check MGA_BASE_URL.');
  const page = await res.json();
  if (legacy) page.results = reorder(page.results);
  else {
    if (!Array.isArray(page.items) || !page.items.length) fail('Expected v2 items');
    for (const item of page.items) for (const key of GROUPS) if (Array.isArray(item[key])) item[key] = reorder(item[key]);
  }
  const input = body.items ? {items:body.items} : {query:body.query};
  await save(output, {project_id:p.id, seed:seedOf(p), style:p.style, input, page});
  display(page);
  if (page.items?.some(item => item.status === 'error')) process.exitCode = 2;
}
async function candidates(file, p) {
  const data = await read(file);
  if (data.project_id !== p.id || data.seed !== seedOf(p) ||
      (data.style && JSON.stringify(data.style) !== JSON.stringify(p.style)))
    fail('Candidate project, round or style differs. Search again.');
  return data;
}
async function next(p, [source, section, output, ...previous]) {
  const {input, page} = await candidates(source, p);
  const [id, key] = section.split(':');
  if (!input || !page.items || !GROUPS.includes(key) || section.split(':').length !== 2)
    fail('Supply a v2 candidate file and item:section, e.g. 1:results');
  const cursor = page.items.find(x => x.id === id)?.cursors?.[key];
  if (typeof cursor !== 'string' || !cursor) fail('No further page for this item and section');
  // Rebuild the request locally. Never forward the candidate file or history.
  const terms = Array.isArray(input.items)
    ? {items:input.items.map(({id,query}) => ({id,query}))} : {query:input.query};
  await search(p, {...request(p, terms), cursor}, output, previous);
}
function checkFile(r) {
  if (!validId(r?.asset_id) || !validId(r.family_id)) fail('Invalid asset identity');
  const {url, sha256, size_bytes, format} = r.download;
  const u = new URL(url), file = sha256 + '.' + format;
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash ||
      !digest(sha256) || (r.selected_file?.sha256 && r.selected_file.sha256 !== sha256) ||
      !['svg','png','jpg','jpeg'].includes(format) || !Number.isSafeInteger(size_bytes) ||
      size_bytes < 1 || size_bytes > 64 * 1024 * 1024 ||
      !((/^mga-resource-files-[012]\.pages\.dev$/.test(u.hostname) && u.pathname === '/objects/' + file) ||
        (u.hostname === 'github.com' && u.pathname === '/hujizhou35-cmd/MGA-resource/releases/download/website-files-v1/' + file)))
    fail('Invalid published download link or file identity');
  if (!r.selected_source?.provenance?.length) fail('Missing per-file credit. Check the source before adopting.');
  return file;
}
async function adopt(path, p, [source, index, out]) {
  const {page} = await candidates(source, p);
  const parts = index.split(':');
  const [id, group, number] = parts.length === 1 ? [page.items?.[0]?.id, 'results', index] : parts;
  if ((parts.length === 1 && page.items?.length > 1) || ![1,3].includes(parts.length) ||
      !['results','style_alternatives'].includes(group) || !/^[1-9]\d*$/.test(number)) fail('Choose an exact or alternate-style candidate by item:section:number');
  const item = page.items ? page.items.find(x => x.id === id) : page;
  const r = item?.[group]?.[Number(number) - 1];
  const file = checkFile(r);
  const entry = {family_id:r.family_id, asset_id:r.asset_id, file_sha256:r.download.sha256, title:r.title,
    download:r.download, preview:r.preview, metadata_url:r.metadata_url, selected_source:r.selected_source,
    text_content:r.text_content, selected_file:r.selected_file};
  const selected = p.selected.filter(x => x.family_id !== r.family_id);
  const used = p.adopted.some(x => x.family_id === r.family_id && x.file_sha256 === entry.file_sha256);
  if (selected.length >= 200 || (!used && p.adopted.length >= 200)) fail('Project has reached the 200-file limit');
  await mkdir(out, {recursive:true});
  const target = join(out, file), tmp = target + '.' + randomUUID() + '.part';
  try {
    const res = await fetch(r.download.url, {signal:AbortSignal.timeout(60000)});
    if (!res.ok || !res.body) fail('Download HTTP ' + res.status);
    const hash = createHash('sha256');
    let bytes = 0;
    const guard = new Transform({transform(chunk, enc, done) {
      bytes += chunk.length;
      if (bytes > r.download.size_bytes) return done(Error('Download exceeded the recorded file size'));
      hash.update(chunk);
      done(null, chunk);
    }});
    await pipeline(Readable.fromWeb(res.body), guard, createWriteStream(tmp, {flags:'wx'}));
    if (bytes !== r.download.size_bytes || hash.digest('hex') !== entry.file_sha256) fail('Size or SHA-256 mismatch');
    const {copyFile, constants} = await import('node:fs/promises');
    await copyFile(tmp, target, constants.COPYFILE_EXCL);
    await save(target + '.credit.json', {title:r.title, file_sha256:entry.file_sha256, source:r.selected_source, modifications:[]});
    p.selected = [...selected, entry];
    if (!used) p.adopted.push(entry);
    await update(path, p);
    console.log('Verified and recorded adoption', target);
  } finally { await rm(tmp, {force:true}); }
}
const [cmd, path, ...args] = process.argv.slice(2);
try {
  if (cmd === 'init' && path) {
    await save(path, {schema:SCHEMA, id:randomUUID(), seed:randomUUID(), round:0, name:args[0] || 'New project',
      style:{}, selected:[], saved:[], adopted:[]});
  } else if ((cmd === 'search' || cmd === 'search-v1') && path && args.length >= 2) {
    const p = await load(path), [query, output, ...previous] = args, legacy = cmd === 'search-v1';
    await search(p, request(p, {query}, legacy), output, previous, legacy);
  } else if (cmd === 'list' && path && args.length >= 2) {
    const p = await load(path), [output, ...values] = args;
    const sep = values.indexOf('--prior');
    const terms = sep < 0 ? values : values.slice(0, sep);
    if (!terms.length || terms.length > 8 || terms.some(x => !x.trim())) fail('Supply 1–8 non-empty object names');
    const items = terms.map((query, i) => ({id:String(i + 1), query}));
    await search(p, request(p, {items}), output, sep < 0 ? [] : values.slice(sep + 1));
  } else if (cmd === 'next' && path && args.length >= 3) {
    await next(await load(path), args);
  } else if (cmd === 'style' && path && args.length === 1) {
    if (![...STYLES,'clear'].includes(args[0])) fail('Style must be flat, line, detailed, silhouette or clear');
    const p = await load(path);
    p.style = args[0] === 'clear' ? {} : {style:args[0]};
    await update(path, p);
  } else if (cmd === 'rotate' && path && !args.length) {
    const p = await load(path);
    if (++p.round > 1e9) fail('Round limit reached');
    await update(path, p);
  } else if (cmd === 'adopt' && path && args.length === 3) {
    await adopt(path, await load(path), args);
  } else {
    console.log('node agent-example.mjs init project.json "Study"');
    console.log('node agent-example.mjs search project.json "lung" candidates.json [earlier-project.json ...]');
    console.log('node agent-example.mjs list project.json set.json "lung" "heart" [--prior earlier-project.json ...]');
    console.log('node agent-example.mjs next project.json set.json 1:results more.json [earlier-project.json ...]');
    console.log('node agent-example.mjs style project.json flat|line|detailed|silhouette|clear');
    console.log('node agent-example.mjs rotate project.json');
    console.log('node agent-example.mjs adopt project.json candidates.json 1 selected');
    console.log('node agent-example.mjs adopt project.json set.json 2:style_alternatives:1 selected');
    console.log('node agent-example.mjs search-v1 project.json "mouse" legacy.json');
    if (cmd) process.exitCode = 1;
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
