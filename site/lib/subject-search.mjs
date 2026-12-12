import index from './subject-index.json' with {type:'json'};
import {buildQueryPlan,stableStringify,materializeResult} from '../../mga_resources/search-core.mjs';

export const catalog=index.catalog;
const {groups,facets,postings}=index;
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const styles=['line','flat','silhouette','detailed'];
const zones=['results','related','style_alternatives'];
const ids=new Set(catalog.categories.map(x=>x.id));
const everything=groups.map((_,i)=>i);
const home=new Map(), homeStyles=new Set();
for(const n of everything){
  const g=groups[n],family=g[1]||g[0];
  if(!home.has(family))home.set(family,n);
  for(const v of g[8])if(v[3]!=='unknown')homeStyles.add(v[3]);
}
const homeRows=[...home.values()].sort((a,b)=>tokenHashForOrder(groups[a][0])-tokenHashForOrder(groups[b][0]));
function tokenHashForOrder(id){return parseInt(id.slice(-8),16)||0;}
function homePage(seed,mode,start,limit){
  const at=mode==='exact'?0:tokenHash(seed)%homeRows.length;
  return Array.from({length:Math.min(limit,homeRows.length-start)},(_,i)=>{
    const n=homeRows[(at+i+start)%homeRows.length];
    return {n,v:groups[n][8][0],band:1,pinned:false};
  });
}
const terms=new Map();
const cats=new Map();
for(const c of catalog.categories)for(const name of [c.en,c.zh,c.id])cats.set(norm(name),c.id);
// Subject names take precedence over broader topic navigation.
for(const [id,words] of Object.entries({
  animals:['animal'],plants:['plant','plants','植物'],people:['person','人物形象'],
  organs:['organ','器官解剖'],tissues_vessels:['组织','tissues','tissues and vessels','身体部位'],
  cells:['cell'],organelles:['organelle','organelles','细胞器'],molecules:['molecule'],
  microbes:['微生物','microbe','microbes'],processes:['生理过程','发育过程'],
  lab_equipment:['laboratory equipment','实验器材','实验设备','耗材'],
  experimental_actions:['实验动作','lab procedures'],clinical_exams:['临床检查场景','clinical exams'],
  medical_devices:['医疗器械','medical device'],samples:['生物样本','specimen','sample','samples'],
  clinical_care:['临床护理'],omics_data:['组学','omics','omics and data components'],
  illustration:['图示','diagrams'],unclassified:['未分类','unclassified']
}))for(const word of words)cats.set(norm(word),id);
for(const [name,variants] of Object.entries({...index.synonyms,
  lung:[...index.synonyms.lung,'肺部','pulmonary'], 'alveolar macrophage':['肺泡巨噬细胞','alveolar macrophages'],
  'thyroid cancer':['甲状腺癌'],'lung cancer':['肺癌'],'bone':['骨','骨骼','bones'],
  'cartilage':['软骨'],'arm':['手臂','胳膊'],'horseshoe crab':['鲎'],'nematode':['线虫','nematodes'],
  'histone octamer':['组蛋白八聚体'],'computer monitor':['计算机显示器','显示器'],
  'blood pressure monitor':['血压监测仪'],'dying neutrophil':['凋亡中性粒细胞','死亡中的中性粒细胞'],
  'pulmonary function test child':['儿童肺功能检查','小儿肺功能检查']
}))for(const alias of [name,...variants])terms.set(norm(alias),norm(name));
const canonical=s=>terms.get(norm(s))||norm(s);
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const assert=(ok,msg)=>{if(!ok)throw new TypeError(msg);};
const listed=x=>Array.isArray(x)?x:[x];
const get=(key)=>postings[key]||[];
const inside=(phrase,part)=>(' '+phrase+' ').includes(' '+part+' ');
const tokenHash=(s,h=2166136261)=>{
  for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
};
async function digest(x){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableStringify(x)));
  return Array.from(new Uint8Array(bytes).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
}
function encode(x){return btoa(encodeURIComponent(JSON.stringify(x))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
function decode(s){
  try{assert(typeof s==='string'&&s.length<=4096);return JSON.parse(decodeURIComponent(atob(s.replaceAll('-','+').replaceAll('_','/'))));}
  catch{throw new TypeError('Invalid cursor');}
}
function expandCategory(raw){
  return listed(raw).flatMap(key=>{
    if(key==='mga_unclassified')return ['unclassified'];
    if(ids.has(key))return [key];
    assert(Object.hasOwn(catalog.aliases,key),'Unknown category: '+key);
    return catalog.aliases[key];
  });
}
function parse(query,filters,project,mode){
  const format=query.match(/(?:^|\s|(?<=[\u3400-\u9fff]))(svg|png|jpg|jpeg|webp)\s*$/i);
  if(format){
    const value=format[1].toLowerCase();
    assert(!filters.format||listed(filters.format).includes(value),'Conflicting file formats');
    filters={...filters,format:value};
    query=query.slice(0,format.index).trim();
  }
  const raw=norm(query);
  assert(!query.trim()||raw,'Enter a medical subject');
  const {category,object,...rest}=filters;
  const {style,...legacy}=project.style||{};
  const simple=terms.has(raw)||cats.has(raw);
  const plan=buildQueryPlan(simple?'':query,rest,{mode,project:{style:legacy}});
  const {object:inferred,...requirements}=plan.requirements;
  const categoryIds=category!=null?expandCategory(category):null;
  const explicit=object?listed(object).map(canonical):null;
  let subject=canonical(raw), branch;
  // Resolve an entire phrase before considering its individual words.
  if(raw&&cats.has(raw)&&(!terms.has(raw)||Object.hasOwn(catalog.aliases,cats.get(raw))))branch=cats.get(raw);
  const full=terms.has(raw)||get('t'+raw).some(n=>groups[n][2]===raw||groups[n][3]===raw);
  if(full||branch){
    // Do not read "mouse" inside a device name as an implicit species constraint.
    const own=buildQueryPlan('',rest,{mode,project:{style:legacy}});
    for(const key of Object.keys(requirements))if(!own.requirements[key]&&key==='species'&&
      !/^(human|mouse|rat|fruit fly|zebrafish|rabbit|pig|monkey|macaque|mosquito)$/.test(subject))delete requirements[key];
  }else if(raw){
    const parts=(plan.terms||[]).map(a=>a.map(canonical));
    const main=parts.filter(group=>!group.some(v=>['human','human body','人体','人类','mouse','rat'].includes(v)));
    if(main.length===1&&parts.length&&parts.length-main.length<=1){
      const concept=main[0].find(x=>terms.has(x)||get('t'+x).length);
      if(concept&&(inferred||Object.keys(requirements).length))subject=concept;
    }
  }
  const checks=Object.entries(requirements);
  const must=Object.entries(plan.all_requirements||{});
  const valid=(g,v)=>{
    const attrs=facets[v[2]];
    const values=k=>k==='asset_id'?[g[0]]:k==='family_id'?[g[1]||g[0]]:attrs[k]||[];
    return checks.every(([key,a])=>key==='file_sha256'?a.some(sha=>/^[a-f0-9]{64}$/.test(sha)&&sha.startsWith(v[0])):
      a.some(x=>values(key).includes(x))) && must.every(([k,a])=>a.every(x=>values(k).includes(x)));
  };
  const pool=categoryIds?new Set(categoryIds.flatMap(id=>get('c'+id))):null;
  let candidates=branch?get('c'+branch):pool||everything;
  if(subject&&!branch){
    const words=subject.split(' ');
    const fewest=words.map(w=>get('t'+w)).sort((a,b)=>a.length-b.length)[0];
    candidates=new Set([...get('t'+subject),...get('t'+raw),...get('r'+subject),...fewest]);
  }
  const resolve=n=>{
    const g=groups[n];
    if(pool&&!pool.has(n)||explicit&&!explicit.includes(g[3])||plan.empty)return 0;
    if(!subject||branch)return 2;
    if(g[3]===subject||g[2]===subject||g[2]===raw||g[4]===raw)return 2;
    if(g[6].includes(subject)||inside(g[2],subject)||inside(g[3],subject))return 1;
    return 0;
  };
  return {subject,candidates,resolve,valid:checks.length||must.length?valid:null,requirements,
    wanted:mode==='design'?style:null};
}
const closest={
  flat:['line','detailed','silhouette'],line:['flat','silhouette','detailed'],
  silhouette:['line','flat','detailed'],detailed:['flat','line','silhouette']
};
function better(a,b){
  return b.level-a.level||Number(b.pinned)-Number(a.pinned)||b.band-a.band||b.rotate-a.rotate||a.n-b.n;
}
function rank(query,filters,project,mode,seed,pins){
  const {subject,candidates,resolve,valid,wanted,requirements}=parse(query,filters,project,mode);
  const chosen=new Map(),available=new Set();
  const salt=tokenHash(seed);
  for(const n of candidates){
    const group=groups[n], family=group[1]||group[0], pin=pins.get(family);
    const level=resolve(n);if(!level)continue;
    let pick=chosen.get(family);
    if(pick&&pick.level>level)continue;
    const rotate=mode==='exact'?0:tokenHash(family,salt);
    for(const v of group[8]){
      if(valid&&!valid(group,v))continue;
      const style=v[3],known=style!=='unknown';
      if(level===2&&known)available.add(style);
      const pinned=!!(pin&&pin.file_sha256.startsWith(v[0])&&(!pin.asset_id||pin.asset_id===group[0]));
      const band=!wanted?1:style===wanted?5:!known?0:3-closest[wanted].indexOf(style);
      const option={n,v,pinned,band,level,rotate,subject,requirements,pin};
      if(!pick||better(option,pick)<0)pick=option;
    }
    if(pick)chosen.set(family,pick);
  }
  const parts={results:[],related:[],style_alternatives:[]};
  for(const x of chosen.values()){
    const zone=x.level===1?'related':wanted&&x.band!==5?'style_alternatives':'results';
    parts[zone].push(x);
  }
  for(const rows of Object.values(parts)){
    rows.sort(better);
    if(!query.trim()&&mode!=='exact'){
      const seen=new Map();
      for(const row of rows){
        const subject=groups[row.n][3];
        row.repeat=seen.get(subject)||0;
        seen.set(subject,row.repeat+1);
      }
      rows.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.band-a.band||a.repeat-b.repeat);
    }
  }
  return {parts,available};
}
export async function selectPage(input,{legacy=false,db}={}){
  assert(isRecord(input),'Expected a JSON object');
  const fields=['query','items','cursor','filters','mode','seed','project','limit'];
  for(const key in input)assert(fields.includes(key),'Unsupported field: '+key);
  const {project={},filters={},limit=3,mode='explore',cursor}=input;
  assert(['exact','explore','design'].includes(mode),'Invalid mode');
  assert(Number.isInteger(limit)&&limit>=1&&limit<=(legacy?20:12),'Invalid limit');
  assert(isRecord(project)&&isRecord(filters)&&isRecord(project.style||{}),'Invalid project or filters');
  assert(Object.keys(project).every(k=>['style','selected'].includes(k)),'Unknown project field');
  assert(Object.keys(project.style||{}).every(k=>['style','color_mode','detail','representation','realism','series'].includes(k)),'Invalid style field');
  assert(!project.style?.style||styles.includes(project.style.style),'Invalid drawing style');
  assert(Array.isArray(project.selected||[])&&(project.selected||[]).length<=200,'Invalid selected list');
  const pins=new Map();
  for(const x of project.selected||[]){
    assert(/^[a-zA-Z0-9_-]{1,160}$/.test(x?.family_id||'')&&/^[a-f0-9]{64}$/.test(x.file_sha256)&&!pins.has(x.family_id),'Invalid project selection');
    pins.set(x.family_id,x);
  }
  for(const [key,val] of Object.entries(filters)){
    assert(listed(val).length>0&&listed(val).every(x=>typeof x==='string'&&x.trim()||key==='transparent'&&typeof x==='boolean'),'Invalid filter: '+key);
  }
  assert(!(input.items!==undefined&&input.query!==undefined),'Use query or items, not both');
  const list=input.items===undefined?[{id:'1',query:input.query??''}]:input.items;
  assert(Array.isArray(list)&&list.length&&list.length<=8,'Use 1–8 items');
  assert(list.every(x=>isRecord(x)&&typeof x.id==='string'&&x.id.trim()&&x.id.length<=80)&&new Set(list.map(x=>x.id)).size===list.length,'Unique item IDs required');
  const marker=cursor!=null?decode(cursor):null;
  const seed=input.seed??marker?.seed??(mode==='exact'?'exact':crypto.randomUUID());
  assert(typeof seed==='string'&&seed.length>=1&&seed.length<=256,'Invalid seed');
  const version=catalog.version+'.r3';
  const fingerprint=await digest({version,list,seed,mode,project,filters,limit});
  if(cursor!=null)assert(marker?.fingerprint===fingerprint&&zones.includes(marker.zone)&&list.some(x=>x.id===marker.id)&&
    Number.isSafeInteger(marker.offset)&&marker.offset>0&&marker.offset%limit===0,'Stale or mismatched cursor');
  const items=[],coverage=new Map(styles.map(x=>[x,[]]));
  if(filters.category!=null)expandCategory(filters.category);
  buildQueryPlan('',Object.fromEntries(Object.entries(filters).filter(([k])=>k!=='object')));
  let verifiedFilters=filters;
  if(filters.file_sha256!=null){
    const hashes=listed(filters.file_sha256);
    assert(hashes.length<=12&&hashes.every(x=>/^[a-f0-9]{64}$/.test(x)),'Invalid file SHA-256');
    const byPrefix=new Set(hashes.map(x=>x.slice(0,14)));
    const keys=new Set();
    for(const g of groups)for(const v of g[8])if(byPrefix.has(v[0])){
      for(const hash of hashes)if(hash.startsWith(v[0]))keys.add(g[0]+':'+hash+':');
    }
    const verified=keys.size?await db.prepare('SELECT v.file_sha256 '+lookup).bind(JSON.stringify([...keys])).all():null;
    verifiedFilters={...filters,file_sha256:verified?.results.length?verified.results.map(x=>x.file_sha256):['absent']};
  }
  for(const x of list){
    const {id,query}=x;
    if(marker&&marker.id!==id)continue;
    const item={id,query:typeof query==='string'?query:'',counts:{},cursors:{},results:[],related:[],style_alternatives:[]};
    items.push(item);
    try{
      assert(Object.keys(x).every(k=>['query','id'].includes(k))&&typeof query==='string'&&query.length<=512&&(!input.items||query.trim()),'Expected one query per item, up to 512 characters');
      const fast=!query&&Object.keys(filters).length===0&&!pins.size&&(!project.style||!Object.keys(project.style).length);
      const {parts,available}=fast?{parts:{results:homeRows,related:[],style_alternatives:[]},available:homeStyles}:
        rank(query,verifiedFilters,project,mode,seed,pins);
      for(const style of available)coverage.get(style).push(id);
      item.status=parts.results.length?'ok':parts.style_alternatives.length?'alternatives_only':'no_match';
      for(const zone of zones){
        const rows=parts[zone];item.counts[zone]=rows.length;item.cursors[zone]=null;
        if((marker&&zone!==marker.zone)||(legacy&&zone!=='results'))continue;
        const start=marker?.offset||0;
        assert(!marker||start<rows.length,'Invalid page offset');
        item[zone]=fast&&zone==='results'?homePage(seed,mode,start,limit):rows.slice(start,start+limit);
        if(rows.length>start+limit)item.cursors[zone]=encode({id,zone,seed,fingerprint,offset:start+limit});
      }
    }catch(error){
      if(!(error instanceof TypeError||error.constructor===Error)||marker||!input.items)throw error;
      item.status='error';item.error=error.message;
      for(const zone of zones){item.counts[zone]=0;item.cursors[zone]=null;}
    }
  }
  const style_suggestions=marker?[]:[...coverage].filter(([,a])=>a.length).map(([style,a])=>({
    style,covered:a.length,total:list.length,missing:list.filter(x=>!a.includes(x.id)).map(x=>x.id)
  })).sort((a,b)=>b.covered-a.covered);
  return {version,seed,style_suggestions,items};
}

const keyOf=({n,v})=>groups[n][0]+':'+v[0];
function deliver(row,v,zone,compact){
  const [asset,family,,subject,zh,category,,basis]=groups[row.n],d=v._delivery;
  const item=materializeResult({...row,pinned:row.pinned&&d.file_sha256===row.pin.file_sha256},v);
  if(!v.eligible||asset!==v.asset_id||(family||asset)!==v.family_id||
    d.file_sha256!==item.selected_file.sha256||d.preview_sha256!==item.preview.sha256||
    !d.file_sha256.startsWith(row.v[0])||!v.variant_id.endsWith(':'+row.v[1]))throw Error('Identity mismatch');
  const style=row.v[3];
  const reason=zone==='related'?['Related context only','仅背景或主题相关']:
    zone==='style_alternatives'?(style==='unknown'?['Same subject, style unverified','主体一致，画风待核实']:['Same subject, alternative style','主体一致，画风相近']):
      ['Primary subject','画面主体'];
  const result={...item,
    selected_source:{...item.selected_source,author:v.author,license:v.values.license,provenance:d.provenance},
    preview:{...item.preview,url:d.preview_url},
    download:{url:d.original_url,sha256:d.file_sha256,size_bytes:d.size_bytes,format:item.selected_file.format},
    metadata_url:d.metadata_url,text_content:d.text_content};
  return {...(compact?compact(result):result),zh,style,category,subject,basis,rank_band:row.band,
    reason:reason[0]+' · '+subject,reason_zh:reason[1]+' · '+(zh||subject)};
}
// Keep the small JSON key array on the outside of an indexed range join.
// A compound query per key fails on D1 when a page contains more than five keys.
const lookup='FROM json_each(?) k CROSS JOIN file_variants v WHERE v.eligible=1 AND v.variant_id>=k.value AND v.variant_id<(k.value||char(126))';
export async function hydrate(page,db,compact){
  const rows=page.items.flatMap(item=>zones.flatMap(zone=>item[zone]));
  const keys=[...new Set(rows.map(keyOf))];
  const details=new Map();
  let read=0;
  // Bounded primary-key range lookups. No full catalog scans, writes or client-supplied SQL.
  for(let i=0;i<keys.length;i+=36){
    const chunk=keys.slice(i,i+36);
    const run=await db.prepare('SELECT v.variant_id,v.metadata '+lookup).bind(JSON.stringify(chunk)).all();
    if(run.meta?.rows_written)throw Error('Unexpected database mutation');
    read+=run.meta?.rows_read||0;
    for(const {variant_id:id,metadata} of run.results){
      const [asset,sha,,sourceIndex]=id.split(':');
      details.set(asset+':'+sha.slice(0,14)+':'+sourceIndex,metadata);
    }
  }
  for(const item of page.items)for(const zone of zones)item[zone]=item[zone].map(row=>{
    const value=details.get(keyOf(row)+':'+row.v[1]);
    if(!value)throw Error('Missing delivery');
    return deliver(row,JSON.parse(value),zone,compact);
  });
  return read;
}
