# Git-backed help center

A Japanese help-site prototype using Astro, Starlight and Pagefind. Markdown and images are the content source; the compiled site is fully static. All example content and artwork are synthetic, not official Backlog help or screenshots.

## Architecture

```mermaid
flowchart LR
  Git["Backlog Git / Markdown + images"] --> CI["CI: clone & build"]
  CI --> Astro["Astro + Starlight"]
  Astro --> Pagefind["Pagefind: index generated HTML"]
  Pagefind --> Static["dist/ (HTML, images, search index)"]
  Static --> CDN["Static hosting / CDN"]
  CDN --> Browser["Browser: pages + client-side text search"]
```

The site never contacts Git at request time. No search service, database or AI integration is required for this prototype.

## Local development

Requires Bun (see `packageManager` in package.json).

```sh
bun install --frozen-lockfile
bun --bun run dev
```

Build and preview production output (search is generated during the build):

```sh
bun --bun run build
bun --bun run preview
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

The Starlight schema validates the optional list; the article footer adds it to the indexed body (with lower ranking weight) during the static build, so Japanese word segmentation works. These phrases are indexed but not rendered as visible article text. Editors (or an AI assisting an editor) can add and review them in the same PR as the article. No AI inference, embedding, or typo correction runs at search time. This is keyword matching with curated aliases, not unrestricted semantic search.

Try `メールが来ない`, `スクショを貼りたい`, or `別の人に仕事を振りたい`. Search metadata is public in the generated index, so never add confidential phrases or private search-log entries.

## Backlog Git

The same repository layout can live in a Backlog Git repository instead of GitHub. For a real deployment, put the content and Astro application in the same repository, configure a CI job to check out the approved revision through its Git remote (for example over SSH using a dedicated read-only credential), then run:

```sh
bun install --frozen-lockfile
bun --bun run build
```

Publish only `dist/` to a static hosting provider. Keep the SSH key and repository credentials in CI; never embed them in the frontend. The static site and search index contain public content, so use a dedicated repository with no internal drafts or confidential assets. No real Backlog remote, credentials, CI deployment or external hosting is configured in this demo.

### Open design questions

- Whether CS edits Markdown directly or uses a Backlog Document editing/approval workflow.
- How an approved document snapshot becomes a reviewed Git PR.
- Redirects for existing article URLs, public-content review, and search quality/analytics before migration.
