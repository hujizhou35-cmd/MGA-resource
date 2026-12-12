import {$, $$, action, copy, L} from './common.js';

const queries = $('#queries'), style = $('#style'), command = $('#command');
const button = $('#send'), feedback = $('#feedback');
const example = {
  single:'lung',
  list:L('lung\nheart','肺\n心脏'),
  category:'organs'
};
const endpoint = new URL('/v2/search', location.origin);
const quote = text => "'" + text.replaceAll("'", "'\"'\"'") + "'";
let category = false, pending = null, current;
function request() {
  const names = queries.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!names.length || names.length > (category ? 1 : 8) || names.some(s => s.length > 512))
    throw Error(L('Supply a category ID or 1–8 subjects, each up to 512 characters.', '填写一个分类编号或 1 至 8 个对象，每项最多 512 个字符。'));
  if (names.length === 1 && !category && !style.value) {
    const url = new URL(endpoint);
    url.searchParams.set('q', names[0]);
    return {method:'GET', url, command:'curl -sS ' + quote(url.href)};
  }
  const data = category ? {filters:{category:names[0]}} : names.length === 1
    ? {query:names[0]} : {items:names.map((query,i) => ({id:String(i+1),query}))};
  if (style.value) Object.assign(data, {mode:'design', project:{style:{style:style.value}}});
  const body = JSON.stringify(data);
  if (new TextEncoder().encode(body).length > 16384)
    throw Error(L('Shorten the entries to fit 16 KiB.','请精简清单，使请求体不超过 16 KiB。'));
  return {method:'POST', url:endpoint, body, headers:{'Content-Type':'application/json'},
    command:'curl -sS ' + quote(endpoint.href) + ' \\\n  -H \'Content-Type: application/json\' \\\n  -d ' + quote(body)};
}
function refresh() {
  pending?.abort();
  pending = null;
  $('#output').hidden = true;
  $('#json').textContent = '';
  const mode = category ? 'category' : queries.value.trim().includes('\n') ? 'list' : 'single';
  for (const el of $$('[data-example]')) el.setAttribute('aria-pressed', String(mode === el.dataset.example));
  $('#query-label').textContent = category ? L('Category ID','分类编号') : L('Subject','检索对象');
  $('#query-help').textContent = category ? L('Use one ID from /v2/catalog.','填写 /v2/catalog 中的一个分类编号。') :
    L('One subject per line, up to 8. Keep compound terms together.','每行一个对象，最多 8 行。复合名称写在同一行。');
  try {
    current = request();
    $('#method').textContent = current.method;
    command.textContent = current.command;
    feedback.textContent = L('This demo requests JSON only.','本页仅请求 JSON 数据。');
    button.disabled = $('#copy').disabled = false;
  } catch (error) {
    current = null;
    button.disabled = $('#copy').disabled = true;
    command.textContent = '';
    feedback.textContent = error.message;
  }
}
for (const el of $$('[data-example]')) el.addEventListener('click', () => {
  category = el.dataset.example === 'category';
  queries.value = example[el.dataset.example];
  refresh();
});
queries.addEventListener('input', refresh);
style.addEventListener('change', refresh);
$('#copy').onclick = () => copy(command.textContent);
$('#copy-response').onclick = () => copy($('#json').textContent);
for (const el of $$('pre.example')) {
  el.textContent = el.textContent.replaceAll('https://mga-resource-mainly-for-agent.pages.dev', location.origin);
  el.after(action(L('Copy example','复制示例'), () => copy(el.textContent), 'quiet copy-example'));
}
button.addEventListener('click', async () => {
  if (!current || pending) return;
  const task = new AbortController();
  pending = task;
  button.disabled = true;
  $('#output').hidden = true;
  feedback.textContent = L('Waiting for response…','等待响应…');
  const timer = setTimeout(() => task.abort(), 30000);
  try {
    const {url,method,headers,body} = current;
    const response = await fetch(url, {method,headers,body,signal:task.signal, redirect:'error'});
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw Error(L('No JSON response. Check that this host serves v2.','未收到 JSON，请确认当前站点支持 v2。'));
    const data = await response.json();
    if (pending !== task) return;
    $('#http').textContent = 'HTTP ' + response.status;
    $('#json').textContent = JSON.stringify(data, null, 2);
    $('#output').hidden = false;
    const retry = response.headers.get('Retry-After');
    feedback.textContent = response.ok ? L('Response below. Check each item status.','响应见下方，请逐项检查状态。') :
      'HTTP ' + response.status + (retry ? ' · Retry-After ' + retry : ' · ' + (data.message || data.error || L('Request failed','请求失败')));
  } catch (error) {
    if (pending === task) feedback.textContent = task.signal.aborted ? L('Request timed out.','请求超时。') : error.message;
  } finally {
    clearTimeout(timer);
    if (pending === task) { pending = null; button.disabled = false; }
  }
});
refresh();
