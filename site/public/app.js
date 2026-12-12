import {$,$$,node,action,webLink,fileLink,mediaURL,localGet,localSet,L,language,copy,save} from './common.js';
import {newProject,importProject,keyOf,fileIdentity,requestContext,prioritizeLocal} from './project.js';

const storeKey='mga-workbench-v1';
const names={source:['Source','来源'],color_mode:['Color','颜色'],format:['Format','格式'],structure:['File structure','文件结构'],representation:['Representation','表现方式'],detail:['Detail','细节'],realism:['Realism','写实程度'],series:['Style series','画风系列'],license:['License','许可'],species:['Species','物种'],state:['State','状态'],view:['View','视角'],role:['Role','用途'],depiction_kind:['Depiction','描绘对象类型'],content_type:['Content type','内容类型'],transparent:['Transparency','透明背景'],palette_traits:['Palette','配色特点']};
const labels={color:['Color','彩色'],black_white:['Black and white','黑白'],grayscale:['Grayscale','灰阶'],pure_vector:['Vector structure','纯矢量结构'],mixed:['Mixed SVG','混合 SVG'],embedded_raster:['Embedded raster','内嵌位图'],raster:['Raster','位图'],line_art:['Line art','线稿'],silhouette:['Silhouette','剪影'],flat_fill:['Flat fill','平面填色'],shaded:['Shaded','明暗塑形'],hand_drawn:['Hand drawn','手绘'],'3d_render':['3D render','三维渲染'],minimal:['Minimal','极简'],moderate:['Moderate','适中'],detailed:['Detailed','精细'],schematic:['Schematic','示意'],semi_realistic:['Semi-realistic','半写实'],realistic:['Realistic','写实'],true:['Yes','有'],false:['No','无']};
const styleKeys=['color_mode','representation','detail','realism','series'];
const modes={explore:['Explore','探索候选'],design:['Respect project style','使用项目画风'],exact:['Exact ranking','精确排序']};
const params=new URL(location.href).searchParams;
let info,category=params.get('category')||'',aborter=null,serial=0,comparison=new Map(),background=false,pendingRefresh=false;
const status=$('#status');
let projects=[],activeId='';
try{const data=JSON.parse(localGet(storeKey)||'null');projects=(data?.projects||[]).map(importProject);activeId=data?.activeId;}catch{status.textContent=L('Local project records could not be read.','无法读取本机项目记录。');}
if(!projects.length)projects=[newProject(L('My project','我的项目'))];
if(!projects.some(p=>p.id===activeId))activeId=projects[0].id;
const active=()=>projects.find(p=>p.id===activeId);
function persist(){if(!localSet(storeKey,JSON.stringify({projects,activeId})))$('#notice').textContent=L('Storage unavailable. Export your project to keep it.','无法写入本机存储，请导出项目以保存。');}
persist();
function label(key,value){const s=key==='source'&&info?.sources?.find(x=>x.id===value);return s?s.name:Object.hasOwn(labels,value)?L(...labels[value]):(key==='format'?value.toUpperCase():value);}
function selectFor(key,value='',id=key){
  const s=node('select');s.id=id;
  const any=node('option',L('Any','不限'));any.value='';s.append(any);
  for(const {value:v} of info.facets[key]||[]){const opt=node('option',label(key,v));opt.value=v;s.append(opt);}
  s.value=value;if(s.selectedIndex<0)s.value='';
  return s;
}
function field(key,value='',id=key){const wrap=node('label',L(...names[key]));wrap.htmlFor=id;wrap.append(selectFor(key,value,id));return wrap;}


const styleLabels={flat:['Flat color','平涂'],line:['Line art','线稿'],silhouette:['Silhouette','剪影'],detailed:['Detailed','精细绘制']};
const groups={
  results:['Exact matches','精准匹配'],
  style_alternatives:['Closest styles','相近画风备选'],
  related:['Related only','相关素材']
};
const count=n=>Number(n).toLocaleString(language);
const styleName=s=>Object.hasOwn(styleLabels,s)?L(...styleLabels[s]):'';
const narrow=matchMedia('(max-width:760px)');
const asList=()=>$('#list-mode').getAttribute('aria-pressed')==='true';
const byCategory=id=>info.categories.find(x=>x.id===id);
const catTitle=x=>x?.[language]||x?.en||x?.id||'';
let currentStyle=Object.hasOwn(styleLabels,params.get('style'))?params.get('style'):active().style.style;
function configureInputs(list,focus=false){
  $('#single-mode').setAttribute('aria-pressed',String(!list));
  $('#list-mode').setAttribute('aria-pressed',String(list));
  $('#list-query').hidden=$('#list-note').hidden=!list;
  $('#list-query').setCustomValidity('');
  $('#query').hidden=list;
  const field=list?$('#list-query'):$('#query');
  $('.skip').href='#'+field.id;
  if(focus)field.focus();
}
function selectedFilters(){
  const f={};
  for(const k of Object.keys(names))if($('#'+k)?.value)f[k]=$('#'+k).value;
  if(category)f.category=category;
  return f;
}
function currentRequest(){
  const query=$('#query').value.trim(), lines=$('#list-query').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(asList()&&(!lines.length||lines.length>8||lines.some(s=>s.length>512))){
    const field=$('#list-query');
    field.setCustomValidity(L('Enter 1–8 items, one per line, up to 512 characters each.','请每行输入一项，共 1–8 项，每项不超过 512 个字符。'));
    field.reportValidity();field.focus();return;
  }
  const {mode,seed,project}=requestContext(active(),projects,$('#mode').value);
  const style={...project.style};
  if(mode==='design'&&currentStyle)style.style=currentStyle;
  else delete style.style;
  const payload={mode,seed,project:{style,selected:project.selected},filters:selectedFilters(),limit:asList()?3:12};
  if(asList())payload.items=lines.map((query,i)=>({id:String(i+1),query}));
  else payload.query=query;
  return payload;
}
function publicURL(payload){
  const url=new URL('/',location.origin);
  const p=url.searchParams;
  p.set('lang',language);
  if(payload.items)p.set('items',payload.items.map(x=>x.query).join('\n'));
  else if(payload.query)p.set('q',payload.query);
  for(const [k,v] of Object.entries(payload.filters))p.set(k,v);
  p.set('mode',payload.mode);
  if(payload.project.style.style)p.set('style',payload.project.style.style);
  return url;
}
function errorHint(error){
  if(error.status===503)return L('Search is temporarily unavailable. Saved download links still work.','检索暂时不可用。已保存的下载链接仍可访问。');
  if([400,413,422].includes(error.status))return L('Check the filters and request size. ','请检查筛选条件和请求大小。')+error.message;
  if(error.status===429)return L('Too many searches. Try again shortly.','请求频繁，请稍后再试。');
  return L('Could not load results. Check the connection.','无法加载结果，请检查网络连接。');
}
function statusText(text,retry){
  status.replaceChildren(document.createTextNode(text));
  if(retry)status.append(' ',action(L('Retry','重试'),retry));
}
function setOrder(mode){
  $('#mode').value=mode;
  $('#rotate').disabled=mode==='exact';
}
async function request(payload,signal){
  const response=await fetch('/v2/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!Array.isArray(data.items))throw Object.assign(new Error(data.message||data.error||''),{status:response.status});
  return data;
}
async function search(){
  if(!info)return;
  $('#clear').hidden=!Object.keys(selectedFilters()).length;
  showExtra(!$('#extra').hidden);
  const payload=currentRequest();
  if(!payload)return;
  const attempt=++serial;
  aborter?.abort();aborter=new AbortController();
  pendingRefresh=false;
  history.replaceState(null,'',publicURL(payload));
  const results=$('#results');
  results.replaceChildren();
  results.setAttribute('aria-busy','true');
  $('#style-set').hidden=true;
  showPath();
  statusText(L('Searching…','正在查找…'));
  try{
    const data=await request(payload,aborter.signal);
    if(attempt!==serial)return;
    renderStyles(data.style_suggestions||[],payload);
    statusText('');
    if(payload.items)renderJumps(data.items);
    data.items.forEach((item,i)=>renderItem(item,i,payload,attempt));
    if(!data.items.length)statusText(L('No results. Try a different term or remove a filter.','没有匹配素材。试试换个关键词或清除筛选。'));
  }catch(e){
    if(attempt===serial&&e.name!=='AbortError')statusText(errorHint(e),search);
  }finally{
    if(attempt===serial)results.removeAttribute('aria-busy');
  }
}
function renderStyles(suggestions,payload){
  const wrap=$('#style-set'),current=payload.project.style.style;
  const options=suggestions.filter(s=>styleName(s.style));
  if(!options.length&&!current)return;
  const heading=node('div',null,'row');
  heading.append(node('h2',L('Suggested styles','推荐画风')));
  if(payload.items)heading.append(node('span',L('Coverage across your list','按清单覆盖项数推荐'),'subtle'));
  if(current)heading.append(action(L('Clear style','取消画风'),()=>chooseStyle(''),'linklike'));
  const row=node('div',null,'swatches');
  if(current&&!options.some(s=>s.style===current))options.unshift({style:current});
  for(const s of options){
    const b=action('',()=>chooseStyle(s.style),'swatch');
    b.setAttribute('aria-pressed',String(current===s.style));
    const sample=node('span',null,'sample '+s.style);
    sample.setAttribute('aria-hidden','true');
    b.append(sample,node('strong',styleName(s.style)));
    if(s.total>0&&(payload.items||!s.covered)){
      const coverage=payload.items?s.covered+'/'+s.total:L('No match','暂无');
      b.append(node('span',coverage,'coverage'));
    }
    if(s.missing?.length)b.title=L('Not covered · ','缺少该画风的条目 · ')+s.missing.map(id=>payload.items?.find(x=>x.id===String(id))?.query||payload.query||id).join(', ');
    row.append(b);
  }
  wrap.replaceChildren(heading,row);wrap.hidden=false;
}
function chooseStyle(value){
  currentStyle=value;
  if(value)active().style.style=value;
  else delete active().style.style;
  setOrder(value?'design':'explore');
  persist();void search();
}
function renderJumps(items){
  const nav=node('nav',null,'jumps');
  nav.setAttribute('aria-label',L('List results','清单结果'));
  items.forEach((item,i)=>{
    const a=webLink((i+1)+'. '+item.query,'#item-'+i);
    const n=item.counts?.results??item.results?.length??0;
    const alternatives=item.counts?.style_alternatives??0;
    let summary=count(n)+L(' exact',' 精准');
    if(alternatives)summary+=' · '+count(alternatives)+L(' alternatives',' 备选');
    a.append(node('span',item.status==='error'?L('Error','失败'):summary));
    nav.append(a);
  });
  $('#results').append(nav);
}
function renderItem(item,i,payload,attempt){
  const section=node('section',null,'result-item');
  section.id='item-'+i;section.tabIndex=-1;
  if(payload.items)section.append(node('h2',(i+1)+'. '+item.query));
  $('#results').append(section);
  if(item.status==='error'){
    section.append(node('p',L('This item could not be searched. Check the wording and try again.','这项检索失败，请检查内容并重试。'),'empty'));
    return;
  }
  const browsing=!payload.items&&!payload.query;
  for(const key of Object.keys(groups)){
    const entries=item[key]||[];
    if(!entries.length&&key!=='results')continue;
    const group=node('section',null,'result-group '+key);
    const title=key==='results'&&browsing?L('Browse illustrations','浏览插图'):L(...groups[key]);
    const heading=node(payload.items?'h3':'h2',title);
    heading.append(node('span',count(item.counts?.[key]??entries.length),'number'));
    group.append(heading);
    section.append(group);
    if(!entries.length){
      group.append(node('p',key==='results'&&item.style_alternatives?.length
        ?L('No exact match in the chosen style. Review the alternatives below.','指定画风没有精准匹配，请查看下方备选。')
        :L('No matches. Try a different term or remove a filter.','没有匹配素材。试试换个关键词或取消部分筛选。'),'empty'));
      continue;
    }
    if(key!=='results')group.append(node('p',key==='related'
      ?L('These works share context and may depict another subject.','仅上下文相关，画面主体可能不同。')
      :L('Same subject with a different or unverified style. Check the preview before choosing.','主体相同，画风近似或待核实。请查看预览后选用。'),'subtle'));
    const grid=node('div',null,'grid');
    group.append(grid);
    const seen=new Set();
    function add(rows){
      const sorted=payload.mode==='exact'?rows:prioritizeLocal(rows,active(),projects);
      for(const row of sorted){
        if(seen.has(row.family_id))continue;
        seen.add(row.family_id);
        grid.append(card(row,key));
      }
    }
    add(entries);
    let cursor=item.cursors?.[key];
    if(!cursor)continue;
    const note=node('p',null,'subtle');
    note.setAttribute('role','status');
    const more=action(L('Show more','加载更多')+' · '+title,async()=>{
      more.disabled=true;note.textContent=L('Loading…','正在加载…');
      try{
        const next=await request({...payload,cursor},aborter.signal);
        if(attempt!==serial)return;
        const page=next.items.find(x=>x.id===item.id)||next.items[0];
        if(!page||page.status==='error'||!Array.isArray(page[key]))throw Error();
        const first=grid.children.length;
        add(page[key]);
        const nextCursor=page.cursors?.[key];
        more.hidden=!nextCursor||cursor===nextCursor;
        cursor=nextCursor;note.textContent='';
        grid.children[first]?.querySelector('button')?.focus();
      }catch(e){if(attempt===serial)note.textContent=errorHint(e);}
      finally{more.disabled=false;}
    },'quiet more');
    group.append(note,more);
  }
}

function attribution(x){const p=x.selected_source?.provenance||[];return p.length?p.map(r=>[r.attribution,r.license,r.source_url].filter(Boolean).join(' · ')).join('\n'):(x.selected_source?.attribution||L('Attribution unavailable','署名未确认'));}
function badges(x){return [x.download?.format?.toUpperCase(),label('structure',x.selected_file?.structure||L('Unconfirmed structure','结构未确认')),x.text_content?.status==='present'?L('Labels present','含文字标签'):null].filter(Boolean).join(' · ');}


function picture(x,klass='preview'){
  const img=node('img');
  img.alt=x.title||'';img.loading='lazy';img.decoding='async';
  const src=mediaURL(x.preview?.url);
  const box=node('div',null,klass+(background?' checker':''));
  const missing=()=>box.replaceChildren(node('span',L('No preview · view details','暂无预览 · 查看详情'),'subtle'));
  if(src){img.onerror=missing;img.src=src;box.append(img);}
  else missing();
  return box;
}
function card(row,key){
  const x=fileIdentity(row);
  const title=L(x.title,row.zh||x.title);
  const el=node('article',null,'card');
  const open=action('',()=>openDetail(x),'preview-button');
  open.setAttribute('aria-label',L('View ','查看 ')+title);
  open.append(picture(x));el.append(open);
  const body=node('div',null,'card-body');
  const meta=node('div',null,'meta');
  meta.append(node('span',x.download?.format?.toUpperCase()));
  if(styleName(row.style))meta.append(node('span',styleName(row.style)));
  if(row.pinned)meta.append(node('strong',L('Selected','已选用')));
  const h=node('h4',title);h.title=x.title;
  body.append(meta,h);
  if(title!==x.title)body.append(node('p',x.title,'original-title'));
  body.append(node('p',label('source',x.selected_source?.source||''),'subtle'));
  const reason=L(row.reason,row.reason_zh||row.reason);
  if(key!=='results'&&typeof reason==='string')body.append(node('p',reason,'reason'));
  const actions=node('div',null,'row');
  const compare=action(L('Compare','比较'),()=>toggleCompare(x),'linklike');
  compare.dataset.compare=keyOf(x);
  compare.setAttribute('aria-pressed',String(comparison.has(keyOf(x))));
  const save=action('',()=>projectAction('saved',x),'quiet');
  save.dataset.save=keyOf(x);
  saveLabel(save,active().saved.some(a=>keyOf(a)===keyOf(x)));
  actions.append(fileLink(L('Original ↗','原件 ↗'),x.download?.url),compare,save);
  body.append(actions);el.append(body);
  return el;
}
function saveLabel(button,saved){
  button.textContent=saved?L('Saved','已收藏'):L('Save','收藏');
  button.disabled=saved;
}
function pathTo(id){
  const path=[];
  let x=byCategory(id);
  while(x&&!path.includes(x)){
    path.unshift(x);
    x=x.parent?byCategory(x.parent):null;
  }
  return path;
}
function chooseCategory(id){
  category=id;
  renderCategories();
  if(narrow.matches)$('#category-panel').open=false;
  void search();
}
function showPath(){
  const trail=$('#trail');trail.replaceChildren();
  if(!category)return;
  const path=pathTo(category);
  trail.append(action(L('All subjects','全部主体'),()=>chooseCategory(''),'linklike'));
  if(!path.length&&Object.hasOwn(info.aliases||{},category)){
    const ids=info.aliases[category];
    trail.append(' / '+ids.map(id=>catTitle(byCategory(id))).join(' + '));
  }
  for(const x of path){
    trail.append(' / ');
    if(x.id===category)trail.append(node('strong',catTitle(x)));
    else trail.append(action(catTitle(x),()=>chooseCategory(x.id),'linklike'));
  }
}
const expanded=new Set();
function renderCategories(){
  const list=$('#categories');
  list.replaceChildren();
  const all={id:'',en:'All subjects',zh:'全部主体',families:info.families};
  const path=pathTo(category);
  for(const x of path)expanded.add(x.id);
  function draw(x,target){
    const line=node('div',null,'branch');
    const btn=action('',()=>chooseCategory(x.id),'category');
    btn.setAttribute('aria-pressed',String(category===x.id));
    btn.append(node('span',catTitle(x)),node('span',count(x.families)));
    const children=x.id?info.categories.filter(a=>a.parent===x.id):[];
    line.append(btn);target.append(line);
    if(!children.length)return;
    const branch=node('div',null,'subtree');
    branch.hidden=!expanded.has(x.id);
    const toggle=action('',()=>{
      branch.hidden=!branch.hidden;
      if(branch.hidden)expanded.delete(x.id);else expanded.add(x.id);
      toggle.setAttribute('aria-expanded',String(!branch.hidden));
    },'tree-toggle');
    toggle.setAttribute('aria-expanded',String(!branch.hidden));
    toggle.setAttribute('aria-label',L('Subcategories for ','子分类 · ')+catTitle(x));
    line.prepend(toggle);target.append(branch);
    for(const child of children)draw(child,branch);
  }
  draw(all,list);
  for(const x of info.categories.filter(x=>!x.parent))draw(x,list);
}

function openSafeDialog(sel){const dialog=$(sel);if(!dialog.open){dialog.append(notice);dialog.showModal();}}
function projectAction(kind,x){
  const p=active(),array=p[kind],key=keyOf(x);
  if(array.some(a=>keyOf(a)===key)){if(kind==='saved')$('#notice').textContent=L('Already saved','已在收藏中');return;}
  if(array.length>=200){$('#notice').textContent=L('This list holds up to 200 files.','这个列表最多保存 200 件。');return;}
  if(kind==='selected')p.selected=p.selected.filter(a=>a.family_id!==x.family_id);
  p[kind].push(x);persist();if(kind!=='saved')pendingRefresh=true;
  if(kind==='saved')for(const b of $$('[data-save]'))if(b.dataset.save===key)saveLabel(b,true);
  $('#notice').textContent={saved:L('Saved to this project','已收藏到本项目'),selected:L('Selected for this project','已选为本项目素材'),adopted:L('Recorded as adopted','已记录实际采用')}[kind];
}
function renderDetail(x){
  const box=$('#detail-body');box.replaceChildren();const title=node('h2',x.title);title.id='detail-title';box.append(title,picture(x,'large-image'),node('p',badges(x)));
  const actions=node('div',null,'row');
  actions.append(fileLink(L('Open original ↗','打开原件 ↗'),x.download?.url),action(L('Copy link','复制原件链接'),()=>{const u=mediaURL(x.download?.url);if(u)void copy(u);}),action(L('Save to project','收藏到项目'),()=>projectAction('saved',x)),action(L('Select for project','设为项目选用'),()=>projectAction('selected',x)),action(L('Compare','比较'),()=>toggleCompare(x)),action(L('Toggle background','切换透明背景'),()=>{background=!background;renderDetail(x);}));
  box.append(actions);
  const variants=action(L('Other versions of this work','查看同家族版本'),async()=>{
    variants.disabled=true;
    try{
      const res=await fetch('/catalog/'+encodeURIComponent(x.asset_id)+'.json');if(!res.ok)throw Error();const family=await res.json();
      const list=node('div',null,'row');
      for(const f of family.files){
        const other={...x,file_sha256:f.sha256,download:{url:f.download_url,sha256:f.sha256,size_bytes:f.size_bytes,format:f.format},preview:{url:f.preview_url,sha256:f.preview?.sha256},selected_file:f,text_content:f.text_content,selected_source:{provenance:f.provenance,source:f.provenance?.[0]?.source}};
        const b=action([f.format.toUpperCase(),f.dimensions?.width&&f.dimensions?.height?f.dimensions.width+'×'+f.dimensions.height:null,f.sha256.slice(0,8)].filter(Boolean).join(' · '),()=>renderDetail(other));
        b.setAttribute('aria-pressed',String(f.sha256===x.file_sha256));list.append(b);
      }
      variants.replaceWith(list);
    }catch{variants.disabled=false;$('#notice').textContent=L('Could not load versions','无法加载家族版本');}
  });
  box.append(variants,node('h3',L('Source and attribution','来源与署名')),node('pre',attribution(x)),action(L('Copy attribution','复制署名'),()=>void copy(attribution(x))));
  const textStatus={present:L('Labels recorded','已确认含文字'),absent:L('No labels recorded','已确认无文字'),unknown:L('Unconfirmed','未确认')};
  box.append(node('p',L('Text: ','文字：')+(textStatus[x.text_content?.status]||textStatus.unknown)),node('pre',x.file_sha256),webLink(L('Family metadata','完整家族元数据'),'/catalog/'+encodeURIComponent(x.asset_id)+'.json'));
}
function openDetail(x){renderDetail(x);openSafeDialog('#asset-detail');}
function toggleCompare(x){
  const key=keyOf(x);
  if(comparison.has(key))comparison.delete(key);
  else if(comparison.size<4)comparison.set(key,x);
  else $('#notice').textContent=L('Compare up to four files.','最多并排比较四件。');
  renderTray();
}
function renderTray(){
  for(const b of $$('[data-compare]'))b.setAttribute('aria-pressed',String(comparison.has(b.dataset.compare)));
  const tray=$('#compare-tray');tray.hidden=!comparison.size;tray.replaceChildren(node('span',L('Compare '+comparison.size+'/4','比较 '+comparison.size+'/4')),action(L('Open comparison','打开对比'),openCompare),action(L('Clear','清空'),()=>{comparison.clear();renderTray();}));
}
function openCompare(){
  const box=$('#compare-body');const h=node('h2',L('Compare selected files','比较候选文件'));h.id='compare-title';const grid=node('div',null,'compare-grid');
  for(const x of comparison.values()){
    const col=node('article');col.append(picture(x),node('h3',x.title),node('p',badges(x)),fileLink(L('Open original ↗','打开原件 ↗'),x.download?.url),action(L('Remove','移除'),()=>{toggleCompare(x);openCompare();}));grid.append(col);
  }
  box.replaceChildren(h,action(L('Toggle background','切换透明背景'),()=>{background=!background;openCompare();}),grid);openSafeDialog('#compare');
}
function projectLabel(){$('#project-open').textContent=L('Project: ','项目：')+(active().name||L('Untitled','未命名'));}
function syncProject(){
  persist();projectLabel();pendingRefresh=true;
  currentStyle=active().style.style;
  setOrder(Object.keys(active().style).length?'design':'explore');
  renderProjects();
}
function renderProjects(){
  const p=active(),box=$('#project-body'),h=node('h2',L('Projects on this device','本机项目'));h.id='projects-title';box.replaceChildren(h);
  const select=node('select');select.setAttribute('aria-label',L('Switch project','切换项目'));
  for(const item of projects){const op=node('option',item.name||L('Untitled','未命名'));op.value=item.id;select.append(op);}select.value=p.id;
  select.onchange=()=>{activeId=select.value;syncProject();};
  const name=node('input');name.value=p.name;name.maxLength=80;name.setAttribute('aria-label',L('Project name','项目名称'));
  name.onchange=()=>{p.name=name.value.trim();persist();projectLabel();renderProjects();};
  const row=node('div',null,'row');row.append(select,name,action(L('New project','新建项目'),()=>{const fresh=newProject(L('Project ','项目 ')+(projects.length+1));projects.push(fresh);activeId=fresh.id;syncProject();}));box.append(row);
  box.append(node('p',L('Each project has its own seed. Confirmed uses from other projects are downranked on this device only.','每个项目单独推荐。本机选材历史仅在此浏览器用于降低其他项目已采用作品的排序。'),'subtle'));
  const seed=node('details');seed.append(node('summary',L('Seed and round','种子与探索轮次')),node('code',p.seed+'-'+p.round));box.append(seed);
  const style=node('div',null,'filters');
  const wrap=node('label',L('Drawing style','画风'));
  const preset=node('select');
  for(const value of ['',...Object.keys(styleLabels)]){
    const option=node('option',styleName(value)||L('Any','不限'));
    option.value=value;preset.append(option);
  }
  preset.value=p.style.style||'';
  preset.onchange=()=>{
    currentStyle=preset.value;
    if(currentStyle)p.style.style=currentStyle;else delete p.style.style;
    persist();setOrder('design');pendingRefresh=true;
  };
  wrap.append(preset);style.append(wrap);
  for(const k of styleKeys){if(!info.facets[k]?.length)continue;const el=field(k,p.style[k],'project-'+k);$('select',el).onchange=e=>{if(e.target.value)p.style[k]=e.target.value;else delete p.style[k];persist();setOrder('design');pendingRefresh=true;};style.append(el);}
  box.append(node('h3',L('Project style (used in design mode)','项目画风（在项目画风模式中使用）')),style);
  const files=[...new Map([...p.selected,...p.adopted].map(x=>[keyOf(x),x])).values()];
  const exportRow=node('div',null,'row');
  exportRow.append(action(L('Export project','导出项目'),()=>save('mga-project.json',JSON.stringify(p,null,2))),
    action(L('Download list','导出下载清单'),()=>save('mga-downloads.json',JSON.stringify(files.map(x=>({title:x.title,...x.download})),null,2))),
    action(L('Attribution list','导出署名清单'),()=>save('mga-attribution.txt',files.map(attribution).join('\n\n'),'text/plain')));
  const imp=node('input');imp.type='file';imp.accept='.json,application/json';imp.hidden=true;
  imp.onchange=async()=>{try{const file=imp.files[0];if(!file||file.size>8*1024*1024)throw Error();const imported=importProject(JSON.parse(await file.text()));
    if(projects.some(x=>x.id===imported.id)&&!window.confirm(L('Replace the local copy of this project?','替换本机已有的同一项目？')))return;
    projects=projects.filter(x=>x.id!==imported.id);projects.push(imported);activeId=imported.id;syncProject();
  }catch{$('#notice').textContent=L('Invalid project import','无法导入：项目格式无效');}finally{imp.value='';}};
  exportRow.append(action(L('Import project','导入项目'),()=>imp.click()),imp);box.append(exportRow);
  for(const [kind,title] of [['saved',L('Saved candidates','收藏候选')],['selected',L('Selected files','已选用')],['adopted',L('Confirmed adoption','确认实际采用')]]){
    box.append(node('h3',title+' · '+p[kind].length));
    for(const x of p[kind]){
      const item=node('div',null,'project-item row');item.append(node('span',x.title),fileLink(L('Original ↗','原件 ↗'),x.download?.url));
      if(kind==='saved')item.append(action(L('Select','选用'),()=>{projectAction('selected',x);renderProjects();}));
      if(kind==='selected')item.append(action(L('Confirm adoption','确认实际采用'),()=>{projectAction('adopted',x);renderProjects();}));
      item.append(action(L('Remove','移除'),()=>{p[kind]=p[kind].filter(a=>keyOf(a)!==keyOf(x));persist();pendingRefresh||=kind!=='saved';renderProjects();}));box.append(item);
    }
  }
}


$('#search-form').onsubmit=e=>{e.preventDefault();void search();};
$('#single-mode').onclick=()=>configureInputs(false,true);
$('#list-mode').onclick=()=>{
  if(!$('#list-query').value)$('#list-query').value=$('#query').value;
  configureInputs(true,true);
};
$('#list-query').oninput=e=>e.target.setCustomValidity('');
$('#list-query').onkeydown=e=>{
  if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&!e.isComposing){
    e.preventDefault();$('#search-form').requestSubmit();
  }
};
function showExtra(show){
  $('#extra').hidden=!show;
  $('#basic').hidden=narrow.matches&&!show;
  const toggle=$('#advanced');
  toggle.setAttribute('aria-expanded',String(show));
  toggle.setAttribute('aria-controls',narrow.matches?'basic extra':'extra');
  const n=$$('#search-form select').filter(s=>s.value).length;
  const closed=narrow.matches?L('Filters','筛选')+(n?' · '+n:''):L('More filters','更多筛选');
  toggle.textContent=show?L('Fewer filters','收起筛选'):closed;
}
$('#advanced').onclick=()=>showExtra($('#extra').hidden);
$('#clear').onclick=()=>{
  for(const s of $$('#search-form select'))s.value='';
  showExtra(false);chooseCategory('');
};
$('#rotate').onclick=()=>{active().round++;persist();void search();};
$('#mode').onchange=e=>{setOrder(e.target.value);void search();};
$('#share').onclick=()=>{
  const payload=currentRequest();
  if(payload)void copy(publicURL(payload).href);
};
$('#agent-copy').onclick=()=>{
  const payload=currentRequest();
  if(!payload)return;
  const body=JSON.stringify(payload).replace(/'/g,"'\"'\"'");
  void copy("curl -sS '"+location.origin+"/v2/search' -H 'Content-Type: application/json' --data-binary '"+body+"'");
};
$('#project-open').onclick=()=>{if(info){renderProjects();openSafeDialog('#projects');}};
$('#projects').addEventListener('close',()=>{
  if(pendingRefresh)void search();
  else for(const button of $$('[data-save]'))saveLabel(button,active().saved.some(x=>keyOf(x)===button.dataset.save));
});
$('#asset-detail').addEventListener('close',()=>{if(pendingRefresh)void search();});
const notice=$('#notice');
let noticeTimer;
new MutationObserver(()=>{
  if(!notice.textContent)return;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>notice.replaceChildren(),3600);
}).observe(notice,{childList:true});
for(const dialog of $$('dialog')){
  dialog.addEventListener('close',()=>document.body.append(notice));
}
async function start(){
  document.title=L('Medical illustration library','医学插图素材库')+' · MGA-resource';
  projectLabel();
  for(const [key,name] of Object.entries(modes)){
    const opt=node('option',L(...name));opt.value=key;$('#mode').append(opt);
  }
  setOrder(Object.hasOwn(modes,params.get('mode'))?params.get('mode'):currentStyle?'design':'explore');
  $('#query').value=(params.get('q')||'').slice(0,512);
  $('#query').placeholder=L('Try lung or astrocyte','例如肺、星形胶质细胞');
  $('#list-query').value=params.get('items')||'';
  $('#list-query').placeholder=L('Lung\nAstrocyte\nMouse','肺\n星形胶质细胞\n小鼠');
  $('#list-note').textContent=L('One subject per line, up to 8. Press Ctrl + Enter or ⌘ + Enter to search.','每行一个主体，最多 8 项。按 Ctrl + Enter 或 ⌘ + Enter 检索。');
  configureInputs(params.has('items'));
  const panel=$('#category-panel');
  panel.open=!narrow.matches;
  showExtra(false);
  narrow.addEventListener('change',()=>{
    panel.open=!narrow.matches;
    showExtra(!$('#extra').hidden);
  });
  statusText(L('Loading the catalog…','正在加载目录…'));
  try{
    const response=await fetch('/v2/catalog');
    if(!response.ok)throw Error();
    info=await response.json();
    if(!Array.isArray(info.categories)||!info.facets)throw Error();
  }catch{
    info=null;
    $('#results').removeAttribute('aria-busy');
    statusText(L('Could not load the catalog.','无法加载素材目录。'),()=>location.reload());return;
  }
  $('#catalogue-total').textContent=count(info.families)+L(' unique works',' 件作品');
  for(const k of Object.keys(names)){
    if(!info.facets[k]?.length)continue;
    const basic=['source','color_mode','format','structure'].includes(k);
    const f=field(k,params.get(k)||'');
    if(basic){
      const title=L(...names[k]);
      f.firstChild.replaceWith(node('span',title,'visually-hidden'));
      $('select',f).firstChild.textContent=title+L(' · Any',' · 不限');
      $('select',f).title=title;
    }
    $('select',f).onchange=()=>void search();
    $(basic?'#basic':'#extra').append(f);
    if(!basic&&$('select',f).value)showExtra(true);
  }
  renderCategories();
  $('#project-open').disabled=$('#run-search').disabled=false;
  if(category&&!byCategory(category)&&!Object.hasOwn(info.aliases||{},category)){
    $('#clear').hidden=false;
    $('#results').removeAttribute('aria-busy');
    statusText(L('Unknown category. Choose a subject or clear filters.','无法识别该分类，请选择主体或清除筛选。'));return;
  }
  void search();
}
void start();
