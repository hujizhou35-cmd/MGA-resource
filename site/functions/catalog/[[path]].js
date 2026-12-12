// Keep immutable family documents from the accepted catalog. Serve JSON via
// this origin so the workbench's connect-src policy remains effective.
export async function onRequest({request}){
  const path=new URL(request.url).pathname;
  if(!/^\/catalog\/[a-zA-Z0-9_-]{1,160}\.json$/.test(path))return new Response(null,{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  const headers={'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'};
  try{
    const res=await fetch('https://ab4c59ec.mga-resource-mainly-for-agent.pages.dev'+path,
      {method:request.method,redirect:'error'});
    if(res.status===404)return new Response(null,{status:404,headers});
    if(!res.ok||!res.headers.get('Content-Type')?.includes('application/json'))throw Error('Unavailable metadata');
    return new Response(res.body,{headers:{...headers,'Content-Type':'application/json','Cache-Control':'public, max-age=86400'}});
  }catch{
    return Response.json({error:'catalog_unavailable',retryable:true},{status:503,headers:{...headers,'Retry-After':'60'}});
  }
}
