import {readInput,projection} from '../v1/[[path]].js';
import {catalog,selectPage,hydrate} from '../../lib/subject-search.mjs';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type','Access-Control-Expose-Headers':'Retry-After, Server-Timing',
  'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{...cors,...headers}});
export async function onRequest({request,env}){
  const url=new URL(request.url);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
  if(url.pathname==='/v2/catalog'&&request.method==='GET')return json(catalog,200,{'Cache-Control':'public, max-age=60, must-revalidate'});
  if(url.pathname!=='/v2/search')return json({error:'not_found',documentation:'/agent'},404);
  if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405);
  let page;
  const start=performance.now();
  try{page=await selectPage(await readInput(request,url),{db:env.DB});}
  catch(error){
    if(/D1_|database|SQLITE/i.test(error.message))return json({error:'delivery_unavailable',retryable:true},503,{'Retry-After':'60'});
    return json({error:'invalid_request',message:error.message},400);
  }
  try{
    const matched=performance.now();
    const read=await hydrate(page,env.DB,projection);
    return json({...page,service:{catalog_sha256:catalog.catalog_sha256,d1_rows_read:read,d1_rows_written:0}},200,
      {'Server-Timing':'match;dur='+(matched-start).toFixed(1)+', details;dur='+(performance.now()-matched).toFixed(1)});
  }catch(error){
    console.error('Subject delivery failed',String(error.message).slice(0,120));
    return json({error:'delivery_unavailable',retryable:true,message:'Delivery temporarily unavailable. Retry later.'},503,{'Retry-After':'60'});
  }
}
