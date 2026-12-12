// Local or CI metadata regression. Uses existing bounded inputs and makes no network requests.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {DB} from './subject-preview.mjs';
import {catalog} from '../site/lib/subject-search.mjs';
import index from '../site/lib/subject-index.json' with {type:'json'};
import report from '../data/diagnostics/subject-index.json' with {type:'json'};
import {onRequest as v1} from '../site/functions/v1/[[path]].js';
import {onRequest as v2} from '../site/functions/v2/[[path]].js';

const evidence={index:report.index_sha256,version:catalog.version,source:'local historical facet snapshot joined to immutable release identities',
  scope:'Code, membership, paging, identity and compatibility checks only. No new visual or scientific acceptance.',pages:[]};
const endpoint=async(path,body)=>{
  const request=new Request('https://local.test'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const response=await (path.startsWith('/v1')?v1:v2)({request,env:{DB}});
  const data=await response.json();
  assert.equal(response.status,200,path+' '+JSON.stringify(body)+' '+data.message);
  return data;
};
const cases=[];
for(const kind of ['science','applied'])cases.push(...JSON.parse(await readFile('data/benchmarks/subject-boundaries-'+kind+'.json')));
for(const c of catalog.categories){
  const input={filters:{category:c.id},limit:12,seed:'catalog-audit'};
  const allowed=new Set((index.postings['c'+c.id]||[]).map(n=>index.groups[n][0]));
  const seen=new Set();
  const page=(await endpoint('/v2/search',input)).items[0];
  assert.equal(page.counts.results,c.families,c.id);
  const sample=p=>{
    for(const x of p.results){
      assert(allowed.has(x.family_id)&&!seen.has(x.family_id),c.id);
      assert.equal(x.selected_file.sha256,x.download.sha256);
      assert(x.preview.sha256&&x.preview.url&&x.metadata_url&&x.selected_source.license.length);
      seen.add(x.family_id);
    }
    assert.equal(p.related.length+p.style_alternatives.length,0);
  };
  sample(page);
  if(page.cursors.results)sample((await endpoint('/v2/search',{...input,cursor:page.cursors.results})).items[0]);
  const legacy=await endpoint('/v1/browse',{...input,response_profile:'compact'});
  assert.equal(legacy.diagnostics.qualified_families,c.families,c.id);
  assert.deepEqual(legacy.results.map(x=>x.variant_id),page.results.map(x=>x.variant_id));
  assert.equal(seen.size,Math.min(24,allowed.size));
  evidence.pages.push({category:c.id,works:c.families,checked:seen.size,legacy_first_page:'same'});
}
const records=await endpoint('/v2/search',{items:[{id:'a',query:'lung'},{id:'b',query:'heart'}],mode:'design',project:{style:{style:'line'}}});
assert(records.items.every(i=>i.results.length&&i.results.every(x=>x.style==='line')));
const sha=records.items[0].results[0].download.sha256;
const changed=sha.slice(0,-1)+(sha.endsWith('a')?'b':'a');
for(const [hash,count] of [[sha,1],[changed,0]]){
  assert.equal((await endpoint('/v2/search',{query:'lung',filters:{file_sha256:hash}})).items[0].counts.results,count);
}
const roots=catalog.categories.filter(x=>!x.parent);
evidence.roots=roots.length;
evidence.checked_cards_including_parent_and_child=evidence.pages.reduce((total,x)=>total+x.checked,0);
evidence.boundary_cases=cases.length;
const summary=[
  '# 全库分类页检查',
  '',
  '本次目录包含 '+roots.length+' 个一级分类和 '+catalog.categories.length+' 个节点，共 '+catalog.families.toLocaleString('en-US')+' 组作品。每组只进入一条目录路径。同一个主题出现在背景中时，可以通过相关区找到。',
  '',
  '新旧两版的收录范围不同。旧目录允许一组作品进入多类，旧分类合计可能超过全库总量。表中“新增分类”表示旧版没有可直接比较的同名分类。原“临床组件”入口合并显示临床检查、医疗器械与防护、样本、临床与健康。',
  '',
  '| 一级分类 | 原组数 | 现组数 | 移出 | 新纳入 | 收录示例 | 不应误入的例子 |',
  '| --- | ---: | ---: | ---: | ---: | --- | --- |',
  ...roots.map(c=>{
    const x=report.family_changes[c.id];
    const first=cases.find(e=>e.root===c.id);
    const second=cases.find(e=>e.forbidden.includes(c.id));
    const link='https://subject-search-preview.mga-resource-mainly-for-agent.pages.dev/?lang=zh&category='+c.id;
    return '| ['+c.zh+']('+link+') | '+(x.before||'新增分类')+' | '+c.families+' | '+(x.before?x.removed:'—')+' | '+(x.before?x.added:'—')+' | '+first.title+' | '+(second?.title||'见下表')+' |';
  }),
  '',
  '## 各类收录边界',
  '',
  '根据来源标题、说明、截图和已有审阅挑选 '+cases.length+' 个例子。它们用于检查误收和漏收。下表不代表对全库进行过逐图复核。',
  '',
  '| 原题名 | 应归入 | 不应归入 | 判断依据 |',
  '| --- | --- | --- | --- |',
  ...cases.map(x=>{const name=k=>roots.find(c=>c.id===k)?.zh||k;return '| '+x.title+' | '+name(x.root)+' | '+x.forbidden.map(name).join('、')+' | '+x.reason+' |';}),
  '',
  '## 检查范围',
  '',
  '逐项核对各目录的前两页或全部可用结果，共 '+evidence.checked_cards_including_parent_and_child+' 张卡片，包含父子分类重复展示的同一作品。各节点第一屏与新版兼容接口核对。测试使用本机已有的旧版字段快照与已发布文件清单，未调取整库原件。完整记录见[页面检查](../data/diagnostics/subject-pages.json)、[版本统计](../data/diagnostics/subject-index.json)和[看图抽检](../data/diagnostics/subject-visual-check.json)。',
  ''
];
await writeFile('data/diagnostics/subject-pages.json',JSON.stringify(evidence,null,2)+'\n');
await writeFile('docs/SUBJECT-PAGES.zh-CN.md',summary.join('\n'));
console.log(catalog.version,roots.length,evidence.pages.length,evidence.checked_cards_including_parent_and_child,cases.length);
