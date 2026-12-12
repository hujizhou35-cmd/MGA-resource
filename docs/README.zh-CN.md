# [![MGA-resource](mga-resource.svg)](https://mga-resource-mainly-for-agent.pages.dev/?lang=zh)

[English](../README.md) · **简体中文**

**官方网站** · [https://mga-resource-mainly-for-agent.pages.dev/](https://mga-resource-mainly-for-agent.pages.dev/)

**项目作者** · **Jizhou Hu** · China Medical University

**给科研绘图者和 Agent 使用的免费医学素材库。** 找到器官、细胞或临床场景后，先看预览，再把选中的文件与署名一起带走。无需登录。

**[打开素材库](https://mga-resource-mainly-for-agent.pages.dev/?lang=zh)**  ·  **[Agent API](https://mga-resource-mainly-for-agent.pages.dev/agent?lang=zh)**  ·  [机器可读说明](../site/public/llms.txt)  ·  [OpenAPI](../site/public/openapi.json)  ·  [Node 示例](../site/public/agent-example.mjs)

**[按画面主体浏览](https://mga-resource-mainly-for-agent.pages.dev/?lang=zh&category=cells)** · [全库分类变更与正反例](SUBJECT-PAGES.zh-CN.md) · [逐页检查记录](../data/diagnostics/subject-pages.json)

19 个一级分类共用一套规则。单个细胞、细胞培养操作、培养用的器材分开收录。点上级查看全部下级作品，展开目录可以继续缩小范围。

**Agent 快速开始** · [GET /v2/search?q=lung](https://mga-resource-mainly-for-agent.pages.dev/v2/search?q=lung) → `items[0].results` · [新版验收记录与限制](SUBJECT-PREVIEW.md)

![分类树与 Health Icons 素材预览](subject-catalog-zh.png)

## 查找一张插图

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v2/search?q=lung'
```

先读 `items[0].results`。即使收到 HTTP 200，也要逐项核对状态。

| 返回分区 | 以检索“肺”为例 |
| --- | --- |
| `results` | 肺是画面主体，查看预览核对视角和病理状态。 |
| `style_alternatives` | 对象符合，画风不同或待核实。看过预览再决定是否采用。 |
| `related` | 肺功能检查是相关场景，不能当作肺的插图。 |

在素材库展开分类树，或用 `GET /v2/catalog` 读取分类编号和上下级关系。只看器官时，向 `/v2/search` 提交 `{"filters":{"category":"organs"}}`。

## 为一张图像摘要搭配素材

网页中每行输入一个对象。Agent 可以一次提交整份清单。“肺功能检查”这样的复合名称应写在同一项。缺少指定亚型时，应说明缺口。普通巨噬细胞不能代替已确认的肺泡巨噬细胞。

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v2/search' \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"id":"1","query":"肺"},{"id":"2","query":"心脏"}],"limit":3}'
```

1. 比较 `style_suggestions` 的覆盖数量和缺项编号。相关图不能算作补齐缺项。
2. 选定画风后沿用本项目的种子。选择线稿时，后续请求带上 `"mode":"design","project":{"style":{"style":"line"}}`。新项目使用新种子，让其他合适的作品也有机会出现。
3. 查看 `preview.url`，只取选中项的 `download.url`，核对 `download.sha256`，保存 `selected_source.provenance` 并核对该版本的许可。

每次最多 8 项，请求体上限为 16 KiB。每个分区默认返回 3 项，可设为 1 至 12。翻页时沿用原请求和种子，并附上目标分区的游标。采用历史保留在本机。

<details>
<summary>用 Node 22+ 管理可复用的项目</summary>

在仓库根目录运行，或单独下载 [agent-example.mjs](../site/public/agent-example.mjs)。示例默认访问正式站。需要测试本机或预览环境时，可设置 `MGA_BASE_URL`。

```sh
node site/public/agent-example.mjs init project.json "Lung study"
node site/public/agent-example.mjs list project.json set.json "lung" "heart"
```

比较后从 `line`、`flat`、`silhouette`、`detailed` 中选一种，重新检索并保存为新文件。

```sh
node site/public/agent-example.mjs style project.json line
node site/public/agent-example.mjs search project.json "lung" reviewed.json
```

仅当看过预览并选定第 1 项后，才运行 `node site/public/agent-example.mjs adopt project.json reviewed.json 1 selected`。清单采用界面显示的编号，例如 `2:results:1`。给清单命令加上 `--prior earlier.json`，可在本机优先展示同等合适、此前较少采用的素材。

</details>

## v1

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v1/search?q=lung&limit=3&response_profile=compact'
```

读取顶层 `results` 列表。分类浏览用 `/v1/browse` 和 [v1 筛选值](https://mga-resource-mainly-for-agent.pages.dev/catalog-info.json)，Node 示例可用 `search-v1`。空结果和 HTTP 503 要分别处理，服务暂时不可用时按 `Retry-After` 等待。

## 来源与许可

引用本项目时可使用 [CITATION.cff](../CITATION.cff) 中的作者和单位信息。使用插图时，请同时保留对应作品的原作者和许可。

2026 年 11 月发布时记录了 **19,473 件原件、7,838 个素材家族**。来源包括 NIH BioArt、SciDraw、Health Icons、Reactome、Bioicons 和 DBCLS Togo。同一文件可能有多条来源记录。通过 Bioicons 提供的历史版 Servier 作品保留各自的署名与许可。

代码使用 [MIT 许可](../LICENSE)，上游组件另见 [NOTICE](../NOTICE)。图片许可逐件核对。SVG 可能内嵌位图。修改工作副本，保留比例尺、标注、科学含义和署名。

[在线来源表](https://mga-resource-mainly-for-agent.pages.dev/sources?lang=zh) · [来源记录](SOURCES.md) · [项目介绍](https://mga-resource-mainly-for-agent.pages.dev/about?lang=zh)

<details>
<summary>构建过程与历史验收记录</summary>

![调查来源、云端采集、保留原件、建立索引、核查与发布](../site/public/workflow-zh.svg)

首版在云端收集素材、检查文件并保留逐件来源。批量图片保存在 Git 之外。下列记录对应早期版本，不能据此推断 v2 的质量、上线状态或速度。

| 历史证据 | 记录结果 |
| --- | --- |
| [组件检索](../data/acceptance-reports/component-43481252923.json) | 120/120 个指定任务与语言组合 |
| [原始基准](CLOUD-QA-RECOVERY-20261107.md) | 102/120，另一套任务 |
| [首版交付](../data/acceptance-reports/website-20261114.json) | 142 条请求一致，核对 38,748 个原件及预览对象 |

[技术与维护记录](WEBSITE-ARCHITECTURE.md)

</details>
