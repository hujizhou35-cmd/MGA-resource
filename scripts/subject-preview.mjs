// Loopback-only integration harness. A historical SQLite snapshot supplies facets,
// never production measurements. Only authenticated release identities may be shown.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {onRequest as v1} from '../site/functions/v1/[[path]].js';

const root=resolve('site/public');
const db=new DatabaseSync(process.env.MGA_LOCAL_INDEX || 'build/search-filter-3.4.3/catalog.sqlite',{readOnly:true});
const manifest=JSON.parse(readFileSync(process.env.MGA_MANIFEST || 'build/component-resume-20261114/update-43479028418/science-update-43479028418.publish_manifest.json'));
const files=new Map(manifest.files.map(f=>[f.sha256,f]));
const url=f=>(f.size_bytes>=25*1024*1024?'https://github.com/hujizhou35-cmd/MGA-resource/releases/download/website-files-v1/':
  'https://mga-resource-files-'+parseInt(f.sha256.slice(0,8),16)%3+'.pages.dev/objects/')+f.sha256+'.'+f.format;
function delivery(row){
  if(row.metadata){
    const v=JSON.parse(row.metadata), f=files.get(v.file.sha256);
    if(!f || !f.asset_ids.includes(v.asset_id))throw Error('Unpublished variant');
    v._delivery={original_url:url(f),preview_url:url(f.preview),file_sha256:f.sha256,preview_sha256:f.preview.sha256,
      size_bytes:f.size_bytes,text_content:f.text_content,provenance:f.provenance,
      metadata_url:'https://mga-resource-mainly-for-agent.pages.dev/catalog/'+v.asset_id+'.json'};
    row.metadata=JSON.stringify(v);
  }
  return row;
}
export const DB={
  prepare(sql){
    const stmt=db.prepare(sql);
    // The optimized count query skips bind numbers that are still used in the window.
    // D1 accepts that positional gap. Node's SQLite binding needs the remaining names.
    const numbered = new Set(sql.match(/\?\d+/g) || []);
    return {bind(...args){this.args=args;return this;},async all(){
      const params=this.args||[];
      const rows=numbered.size
        ? stmt.all(Object.fromEntries([...numbered].map(key=>[key,params[Number(key.slice(1))-1]])))
        : stmt.all(...params);
      return {results:rows.map(delivery),meta:{rows_read:rows.length,rows_written:0}};
    }};
  },
  async batch(q){return Promise.all(q.map(s=>s.all()));}
};
globalThis.caches={default:{async match(){},async put(){}}};
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
const port=Number(process.env.PORT||8792);
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://127.0.0.1:'+port);
    if(u.pathname.startsWith('/v1/')||u.pathname.startsWith('/v2/')){
      const chunks=[];for await(const c of req)chunks.push(c);
      const request=new Request(u,{method:req.method,headers:req.headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});
      const handler=u.pathname.startsWith('/v1/')?v1:(await import('../site/functions/v2/[[path]].js')).onRequest;
      const r=await handler({request,env:{DB},waitUntil(){}});
      res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
    }
    const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
    const file=resolve(root,name+(extname(name)?'':'.html'));
    if(!file.startsWith(root+sep)||!existsSync(file)){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':(mime[extname(file)]||'text/plain')+'; charset=utf-8'});res.end(readFileSync(file));
  }catch(e){console.error(e);res.writeHead(500);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Preview http://127.0.0.1:'+port));
