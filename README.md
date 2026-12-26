# Git-backed help center

A Japanese help-site prototype using Astro, Starlight, Pagefind and optional local AI semantic search. Markdown and images are the content source; the compiled site is fully static. All example content and artwork are synthetic, not official Backlog help or screenshots.

## Architecture

```mermaid
flowchart LR
  Git["Backlog Git / Markdown + images"] --> CI["CI: clone & build"]
  CI --> Astro["Astro + Starlight"]
  Astro --> Pagefind["Pagefind: index generated HTML"]
  Astro --> Embedding["Ruri v3: encode article passages"]
  Embedding --> Static
  Pagefind --> Static["dist/ (HTML, images, search index)"]
  Static --> CDN["Static hosting / CDN"]
  CDN --> Browser["Browser: keyword / semantic search"]
```

The site never contacts Git at request time. No search service, vector database, model API, or inference server is required. The optional AI search runs on the visitor’s device.

## Local development

Requires Bun (see `packageManager` in package.json) and Node.js for build-time ONNX inference. The model and browser runtime are fetched on the first build and cached under ignored `public/semantic-model/`.

```sh
bun install --frozen-lockfile
bun run dev
```

Build and preview production output (search is generated during the build):

```sh
bun run build
bun run preview
```

Open the preview URL printed by Astro. Try searching for Japanese terms such as `担当者`, `課題の状態`, and `添付ファイル`.

## Content workflow

- Add or edit Markdown / MDX under `src/content/docs/`.
- Add images to `public/images/` and reference them using `/images/file.svg`. The sample image is an original illustration.
- Open a PR, review the content, and build/deploy only the approved main branch.
- Replace the placeholder content with approved public articles before any real publication.

### Search aliases

Add alternative words and natural-language questions to article frontmatter:

```yaml
---
title: 課題の担当者を変更する
searchAliases:
  - 担当を変えたい
  - 別の人に仕事を振りたい
  - タスクを引き継ぎたい
  - アサインを変更したい
---
```

The Starlight schema validates the optional list; the article footer adds it to the indexed body (with lower ranking weight) during the static build, so Japanese word segmentation works. These phrases are indexed but not rendered as visible article text. Editors (or an AI assisting an editor) can add and review them in the same PR as the article. No AI inference runs in the ordinary Pagefind search. This is keyword matching with curated aliases, separate from the optional AI semantic search.

Try `メールが来ない`, `スクショを貼りたい`, or `別の人に仕事を振りたい`. Search metadata is public in the generated index, so never add confidential phrases or private search-log entries.

### Local AI semantic search

Click **AIで意味検索** after entering a sentence. Ordinary keyword search stays instant and does not download the model.

- Build: Astro reads published Markdown/MDX entries, divides long text into overlapping passages, adds each article title and description, and creates normalized 256-dimensional embeddings with [Ruri v3 30m](https://huggingface.co/cl-nagoya/ruri-v3-30m) (Apache-2.0). Outputs: `dist/semantic-index.json` (article metadata and manifest) and `dist/semantic-vectors.bin` (contiguous little-endian Float32 vectors, 1,024 bytes per passage).
- Search: a Web Worker runs the same quantized model using [Transformers.js](https://huggingface.co/docs/transformers.js/en/index) and ONNX Runtime WASM on the visitor’s CPU. It embeds the query and ranks articles by cosine similarity, retaining the best passage per article.
- The [ONNX conversion](https://huggingface.co/onnx-community/ruri-v3-30m-ONNX) and original tokenizer are pinned to specific revisions in `scripts/prepare-semantic-model.mjs`. They and the matching WASM runtime are served from the same static host; search text is not sent to an AI API.
- The vector file and manifest share a SHA-256 checksum to detect mixed deployment versions. The browser keeps the vectors as a typed array, so no decimal-number JSON parsing is needed. The model weights are approximately 37 MB, but the tokenizer and WASM runtime add to the first download. Optimize cache headers for versioned model assets; the generated index must stay consistent with the model version. Pagefind is still available if AI search fails.
- AI results are related-article suggestions, not generated answers. This small demo has no calibrated irrelevant-result threshold. Large collections, mobile latency and search accuracy require separate testing.

Try `仕事を別の人に任せたい` or `画像をタスクに載せる方法`. Both ranked the intended article first in Chrome. No production quality claim is made.

### How much content can the static semantic index handle?

Each passage has a fixed-size vector: 256 × 4 bytes = 1,024 bytes. Long articles can produce multiple passages, so size the index by **passage count**, not article count. The model size does not grow with content. The initial AI download is still about 70 MB (model, tokenizer, WASM and JavaScript; browser/runtime choice and compression vary).

The actual nine-article demo index shrank from 52,938 bytes (JSON with numeric arrays) to 13,570 bytes (9,216 byte vectors + 4,354 byte metadata), about 74% smaller. All 2,304 float32 values were identical after conversion.

Synthetic benchmark, run with Bun 1.3.1 on an Apple M4 Pro Mac (48 GiB RAM). The script repeats the real demo vectors and excerpts with unique URLs to exercise the full exact-ranking path. Median of nine warmed ranking runs; three warm-ups. Sizes are uncompressed decimal MB; the time excludes model inference, decoding, network, browser initialization and rendering.

| Passages | Float32 vectors | Metadata JSON | Total index | Median ranking |
|---:|---:|---:|---:|---:|
| 1,000 | 1.02 MB | 0.46 MB | 1.49 MB | 0.76 ms |
| 5,000 | 5.12 MB | 2.32 MB | 7.44 MB | 2.59 ms |
| 10,000 | 10.24 MB | 4.63 MB | 14.87 MB | 5.23 ms |
| 50,000 | 51.20 MB | 23.21 MB | 74.41 MB | 29.99 ms |
| 100,000 | 102.40 MB | 46.42 MB | 148.82 MB | 65.86 ms |

Reproduce after building:

```sh
bun scripts/benchmark-semantic.ts
```

**Practical recommendation:** start with up to around 1,000–5,000 passages. Around 10,000 passages is worth testing for desktop browsers: ranking itself is cheap on the measured Mac, but initial index transfer and memory usage on phones may dominate. At 50,000+ passages, do not ship the entire exact-search index by default. Consider compact metadata, category shards, quantized vectors (measure ranking changes), or a separate hosted vector search if required. Pagefind remains the default low-cost search in every case.

These are planning estimates, not hard limits or end-to-end mobile/browser benchmarks. Before production, measure cold/warm load, inference latency, memory, slow-network behavior and held-out Japanese queries on the actual article collection. Serve the generated files from the same HTTPS origin at the site root (localhost is supported for development). Deploy the entire build as one version and revalidate both semantic index files; the manifest checksum rejects mixed versions. Versioned model weights may be cached separately.

## Backlog Git

The same repository layout can live in a Backlog Git repository instead of GitHub. For a real deployment, put the content and Astro application in the same repository, configure a CI job to check out the approved revision through its Git remote (for example over SSH using a dedicated read-only credential), then run:

```sh
bun install --frozen-lockfile
bun run build
```

Publish only `dist/` to a static hosting provider. Keep the SSH key and repository credentials in CI; never embed them in the frontend. The static site and search index contain public content, so use a dedicated repository with no internal drafts or confidential assets. No real Backlog remote, credentials, CI deployment or external hosting is configured in this demo.

### Open design questions

- Whether CS edits Markdown directly or uses a Backlog Document editing/approval workflow.
- How an approved document snapshot becomes a reviewed Git PR.
- Redirects for existing article URLs, public-content review, and search quality/analytics before migration.
