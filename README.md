# [![MGA-resource](docs/mga-resource.svg)](https://mga-resource-mainly-for-agent.pages.dev/)

**English** · [简体中文](docs/README.zh-CN.md)

**Website** · [https://mga-resource-mainly-for-agent.pages.dev/](https://mga-resource-mainly-for-agent.pages.dev/)

**Project author** · **Jizhou Hu** · China Medical University

**Medical illustrations for researchers and drawing agents.** Find a lung, a cell or a clinical scene, check the preview and keep the exact file with its credit. Search is free and needs no sign-in.

**[Open the library](https://mga-resource-mainly-for-agent.pages.dev/?lang=en)**  ·  **[Agent API](https://mga-resource-mainly-for-agent.pages.dev/agent?lang=en)**  ·  [Quick instructions](site/public/llms.txt)  ·  [OpenAPI](site/public/openapi.json)  ·  [Node example](site/public/agent-example.mjs)

**[Browse by subject](https://mga-resource-mainly-for-agent.pages.dev/?lang=en&category=cells)** · [All category checks](docs/SUBJECT-PAGES.zh-CN.md) · [Machine-readable results](data/diagnostics/subject-pages.json)

The library groups illustrations by the main subject. A cell, a cell culture procedure and a piece of lab equipment belong on separate pages. Choose a parent to browse its subcategories together, or expand the tree to narrow the result.

**Agent quick start** · [GET /v2/search?q=lung](https://mga-resource-mainly-for-agent.pages.dev/v2/search?q=lung) → `items[0].results` · [Checks and limitations](docs/SUBJECT-PREVIEW.md)

![Preview of the subject tree and the Health Icons collection](docs/subject-catalog-en.png)

## Find one illustration

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v2/search?q=lung'
```

Start at `items[0].results`. Check each item’s status, even on HTTP 200.

| Section | When searching for a lung |
| --- | --- |
| `results` | The lung is the subject. Inspect the view and condition in the preview. |
| `style_alternatives` | The subject matches. The style is different or unverified. Inspect the preview before deciding. |
| `related` | A lung function test is related context. Keep it separate from lung illustrations. |

Browse the subject tree in the library or read `GET /v2/catalog` for category IDs and parents. POST `{"filters":{"category":"organs"}}` to `/v2/search` for an organ-only browse.

## Choose a set for a graphical abstract

In the library, enter one object per line. For an agent, send a list in one call. Keep “pulmonary function test” together as one subject. If a specific subtype is missing, report the gap. A generic macrophage cannot establish an alveolar macrophage.

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v2/search' \
  -H 'Content-Type: application/json' \
  -d '{"items":[{"id":"1","query":"lung"},{"id":"2","query":"heart"}],"limit":3}'
```

1. Compare `style_suggestions`. Check how many objects each option covers and which IDs are missing. Related images never fill a gap.
2. Choose a style and keep the project seed. For line art, send `"mode":"design","project":{"style":{"style":"line"}}` with subsequent searches. Start a fresh project with a new seed to explore other eligible works.
3. Inspect `preview.url`, retrieve the selected `download.url`, verify `download.sha256` and retain `selected_source.provenance`. Check that exact variant’s license.

Send up to 8 items in 16 KiB. Each section defaults to 3 candidates and allows 1–12. For more, repeat the request with its seed and the appropriate section cursor. Keep adoption history local.

<details>
<summary>Run a reusable project with Node 22+</summary>

Run from the repository root or download just [agent-example.mjs](site/public/agent-example.mjs). The example uses the public website by default. Set `MGA_BASE_URL` to test a local or preview deployment.

```sh
node site/public/agent-example.mjs init project.json "Lung study"
node site/public/agent-example.mjs list project.json set.json "lung" "heart"
```

After comparing styles, choose one of `line`, `flat`, `silhouette` or `detailed`. Search again into a new file.

```sh
node site/public/agent-example.mjs style project.json line
node site/public/agent-example.mjs search project.json "lung" reviewed.json
```

Only after you inspect the previews and choose candidate 1, run `node site/public/agent-example.mjs adopt project.json reviewed.json 1 selected`. For a list, use the printed ID such as `2:results:1`. Add `--prior earlier.json` to the list command to rank equally suitable, unused candidates higher on your device.

</details>

## v1

```sh
curl -sS 'https://mga-resource-mainly-for-agent.pages.dev/v1/search?q=lung&limit=3&response_profile=compact'
```

Read the top-level `results` list. Use `/v1/browse` for categories, [v1 filter values](https://mga-resource-mainly-for-agent.pages.dev/catalog-info.json) and `search-v1` in the Node example. An empty match list differs from HTTP 503. Respect `Retry-After` when present.

## Sources and rights

To cite the software, see [CITATION.cff](CITATION.cff). Keep the original creator and license with each illustration you use.

The November 2026 release recorded **19,473 originals in 7,838 artwork families**. Sources include NIH BioArt, SciDraw, Health Icons, Reactome, Bioicons and DBCLS Togo. Files may have multiple source records. Historical Servier works distributed through Bioicons retain their own credits and licenses.

The [MIT license](LICENSE) covers code subject to [upstream notices](NOTICE). Check each artwork’s rights separately. SVG files may embed bitmaps. Edit a working copy and protect scale, labels, scientific meaning and attribution.

[Source directory](https://mga-resource-mainly-for-agent.pages.dev/sources?lang=en) · [Source records](docs/SOURCES.md) · [Project story](https://mga-resource-mainly-for-agent.pages.dev/about?lang=en)

<details>
<summary>Construction and historical checks</summary>

![Survey sources, collect in the cloud, preserve originals, index, validate and publish](site/public/workflow-en.svg)

The initial release used cloud runners to collect approved components, inspect actual files and preserve per-file provenance. Bulk artwork stays outside Git. These checks cover earlier versions. They do not establish v2 quality, availability or speed.

| Historical evidence | Recorded result |
| --- | --- |
| [Component retrieval](data/acceptance-reports/component-43481252923.json) | 120/120 task-language units |
| [Original benchmark](docs/CLOUD-QA-RECOVERY-20261107.md) | 102/120 on a different benchmark |
| [Initial website delivery](data/acceptance-reports/website-20261114.json) | 142 requests aligned and 38,748 original and preview objects checked |

[Architecture and maintenance](docs/WEBSITE-ARCHITECTURE.md)

</details>
