// Assemble the compact site without downloading the catalog, originals or a SQL dump.
import {readFile,writeFile,cp,mkdir,readdir,stat} from 'node:fs/promises';
import {resolve,relative,join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {catalog} from '../site/lib/subject-search.mjs';

const hash=async path=>createHash('sha256').update(await readFile(path)).digest('hex');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const base='https://ab4c59ec.mga-resource-mainly-for-agent.pages.dev';
const out=resolve('build/subject-preview',sha,'public');
const report=JSON.parse(await readFile('data/diagnostics/subject-index.json'));
assert.equal(report.index_sha256,await hash('site/lib/subject-index.json'));
assert.equal(report.version,catalog.version);
assert.equal(catalog.catalog_sha256,report.catalog_sha256);
assert.equal(catalog.families,7838);
assert.equal(catalog.originals,19473);
const tracked=['site/public','site/functions','site/lib','site/wrangler.jsonc',
  'mga_resources/search-core.mjs','mga_resources/subject_catalog.py','mga_resources/subject_evidence.py'];
const files=execFileSync('git',['ls-files','--',...tracked],{encoding:'utf8'}).trim().split('\n');
const source={};
for(const path of files)source[path]=await hash(path);
const dirty=execFileSync('git',['status','--porcelain','--',...tracked],{encoding:'utf8'}).trim();
assert.ok(!dirty,'Commit the complete site and index before staging');
await mkdir(out,{recursive:true});
await cp('site/public',out,{recursive:true});
await writeFile(join(out,'catalog-info.json'),JSON.stringify(catalog));
await writeFile(join(out,'_redirects'),'/acceptance.json '+base+'/acceptance.json 302\n');
const version={commit:sha,catalog_sha256:catalog.catalog_sha256,subjects:catalog.version,
  project_author:{name:'Jizhou Hu',affiliation:'China Medical University'},
  website:'https://mga-resource-mainly-for-agent.pages.dev/',
  originals:catalog.originals,families:catalog.families,source,
  immutable_family_metadata:base+'/catalog/',previous_production:'ab4c59ec-ce85-488c-b9b8-d0f9d9803caf',
  original_acceptance_scope:'v1 scientific catalog only',database:'mga-resource-search-v13',writes:0};
await writeFile(join(out,'version.json'),JSON.stringify(version));
let size=0;
for(const name of await readdir(out)){const f=join(out,name);if((await stat(f)).isFile())size+=(await stat(f)).size;}
console.log({out:relative('.',out),staticBytes:size,indexGzip:gzipSync(await readFile('site/lib/subject-index.json')).length});
