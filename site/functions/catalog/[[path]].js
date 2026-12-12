// The accepted immutable documents already exist. Keep this a browser
// redirect so nested requests never loop through the same Pages project.
export async function onRequest({request}){
  const path=new URL(request.url).pathname;
  if(!/^\/catalog\/[a-zA-Z0-9_-]{1,160}\.json$/.test(path))return new Response(null,{status:404});
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
  return new Response(null,{status:307,headers:{
    'Access-Control-Allow-Origin':'*','Cache-Control':'public, max-age=300',
    Location:'https://ab4c59ec.mga-resource-mainly-for-agent.pages.dev'+path
  }});
}
