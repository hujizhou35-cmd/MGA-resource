# 网站架构与运行记录

## 2026 年 12 月 12 日发布

[MGA-resource 正式站](https://mga-resource-mainly-for-agent.pages.dev/) · 项目作者 **Jizhou Hu** · China Medical University

工作台与 [Agent 入口](https://mga-resource-mainly-for-agent.pages.dev/agent)共用 v2 目录与检索接口。现在按主体进入 [19 个一级分类、86 个目录节点](SUBJECT-PAGES.zh-CN.md)。保留 v1 单项调用、旧分类映射和原文件地址。项目作者署名和单件插图署名分别管理。

从已提交的版本在仓库根目录运行 `node scripts/stage-subject-site.mjs`，校验索引并生成站点目录。发布使用脚本输出的目录和 `site/wrangler.jsonc`，由 `site` 目录中的 Wrangler 打包对应版本的 Pages Functions。正式分支为 `main`。通过 [version.json](https://mga-resource-mainly-for-agent.pages.dev/version.json) 核对实际提交和目录摘要。旧版静态说明文件继续由固定部署 `ab4c59ec` 提供，保留该部署。旧构建流程和下方运行记录仅供历史核对。

## 工作台升级

站点继续使用同一 Free Pages 项目和 D1 v13。工作台首页、项目故事、来源目录及 Agent 指南独立；中英界面共享同一数据。/catalog-info.json 由冻结发布清单与部署 SQL 派生。`/v1/browse`、精简响应和本机项目交换均不修改目录、原件或科学属性。

Cloudflare 适配层将数据库计数与排名分开，通过 IN 子查询复用词项集合，并先从 FTS 命中取变体。适配版本独立于排名版本；同一已验收输入继续绑定相同目录、排名和分页游标。实际计数和请求缓存分别记录。项目发给 API 的只有种子、筛选和匹配所需的文件标识；名称和选材备注由使用者自己管理。参考 [Workers 实践](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) 与 [D1 查询额度](https://developers.cloudflare.com/d1/platform/pricing/)。

部署工作流仅从既有云端制品生成站点，预览通过冻结请求和独立控制项后才允许同一提交转生产。旧生产部署 `018c9845-7a2f-4c03-8637-8b9ba21b59be` 保留为回退目标。新工作流不含重导入数据库和上传图片站的路径。

2026-11-14 工作台升级已上线：生产代码 **22db826**，部署 **43545339000**，预览 **43545041622**。冻结 142 条请求与原验收结果、来源和游标一致；该证据来自 **43543510193**，12 类浏览来自 **43544313664**。两次部分失败保留，预览只补跑未通过控制项。冻结请求实测读取 **591,361** 行，较首次交付的 **4,753,118** 已记读取上界少 **87.6%**；136 个整页缓存未命中响应 P95 **0.413 秒**。生产只做必要的浏览和检索抽查，不重跑基准。无查询的宽类别仍可能用掉约十万读行，不能以关键词基准推断容量。临时部署凭据已删除。

实际浏览确认桌面详情、比较、固定选用和采用确认，390 像素窄屏无横向溢出。独立 Agent 示例下载一件原件、核对哈希和署名，再将项目导回网页。更新没有修改 19,473 个原件和 7,838 个家族，也没有写入生产数据库。见 [机器可读报告](../data/diagnostics/workbench-upgrade-20261114.json) 和 [持久证据包](https://github.com/hujizhou35-cmd/MGA-resource/releases/download/acceptance-20261107/workbench-20261114.evidence.tar.gz)。

## 首次交付方案与历史实测

组件正式报告 `component-43481252923.json` 和独立网站交付报告 `website-20261114.json` 均已通过。线上API142条原请求一致，38748对象实际HTTP字节／哈希全部通过。人工页和Agent入口已实际查看。

主站 `mga-resource-mainly-for-agent.pages.dev` 使用 Pages Functions + D1，直接导入已验收的 `search-core.mjs`。当前 OAuth 已有 Pages/D1 权限；无需额外 Workers 权限。Agent 可通过 JSON 搜索接口获得选中文件的直接预览、原件、SHA-256、许可、来源及用途不确定性。结构化过滤、分页、种子与项目选用记录保留同一检索规则。

原件和预览按内容哈希分布到三个独立 Pages 静态站点。单件达到25 MiB时使用 GitHub Release 中的独立原件，不要求 Agent 解压整包。完整来源元数据按家族作为主站静态JSON发布。云端准备SQL和静态文件，本地只保留代码与有界验收证据。

2026-11-14核对的官方约束：Pages Free每站20,000文件、单件25 MiB；Functions共用Workers Free的100,000请求/日和10ms CPU；D1每库500MB、账户5GB、5百万读行/日及10万写行/日。使用Free计划，不添加付费产品，不升级额度；超限报错或等待重置。静态图片请求不走检索函数。SQL仅保留用于同一排名的逐文件变体和FTS，省去重复家族表及无用索引；必须核实际导入写行数和线上消耗。

官方依据：[Pages限制](https://developers.cloudflare.com/pages/platform/limits/)、[Workers限制](https://developers.cloudflare.com/workers/platform/limits/)、[D1限制](https://developers.cloudflare.com/d1/platform/limits/)、[D1价格](https://developers.cloudflare.com/d1/platform/pricing/)。

人类页采用医学素材抽屉布局：上方检索、左侧少量真实过滤、右侧大图与署名。蓝灰底 `#edf3f7`、白色样本区 `#ffffff`、深蓝字 `#17364a`、青色操作 `#087c8a`、琥珀提示 `#956016`。标题使用系统衬线Georgia，正文系统无衬线，API样例等宽。视觉重点是可查看的医学对象，而非大幅营销图；同一结果可以切换素材图与Agent JSON。无装饰动画，支持键盘与窄屏。

部署通过条件：同一请求选中文件/来源/顺序与已验收原始结果一致；静态发布文件清单与19473原件、38748对象一致；直接下载实际字节及哈希通过；排除项不出现在搜索、目录、下载中；实际浏览和Agent完整查询-预览-下载操作通过。组件验收或CI不能替代这些条件。

实际资源：主站7838个家族JSON；三文件站分别12782、13009、12954对象（另各有少量配置文件）；3个超过25MiB的原件走GitHub Release独立URL，其实际下载哈希已核对，但没有通配CORS，不适合第三方浏览器脚本跨域fetch。Agent的服务器端直接下载和浏览器原件链接可使用它们。D1导入40271写行、占196653056字节，不能为验收重复导入。

实际免费读预算：142条线上适配验证累计读取上界4753118行；前两段达到脚本预算后停止，仅接着验证未查项。宽泛的patient查询单次可读取数十万行，当前不应称为无限容量服务。相同请求边缘缓存5分钟；超免费额度时检索返回503，静态原件、预览及家族JSON继续可用。优化此消耗需要保持已验收排名与文件身份，不在交付时偷偷缩小候选或放宽条件。

部署凭据已清理：GitHub Actions中的短期 `CLOUDFLARE_DEPLOY_TOKEN` 已删除，refresh token从未上传。今后确需部署时按现有授权流程提供短期凭据，不能因缺凭据重建或清空现有D1。
