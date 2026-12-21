# Osprey CMS

A content management system whose only database is a git repository, written in TypeScript-flavor Osprey on the [Express port](https://github.com/Nimblesite/osprey/tree/main/src/osprey/packages/express). A developer builds a site with any generator (Eleventy, Next.js, Astro, plain HTML) and hands the repository over. Editors then change only what the site exposes, Markdown pages and media, in a browser. **Save is a git commit; Publish is a git push**, and the site's own pipeline deploys what was pushed. The contract is [GitCms.md](../../../../docs/specs/GitCms.md).

The editor is an Osprey Native app. Pages open in a Word-style **Formatted** mode, where each block edits in place and a ribbon styles it (Body, H1–H3, bold, italic, code, list, quote, link, image), or in **Markdown** mode beside a live preview. The ribbon acts on the selection, and pressing a tool again turns it off. Enter starts a new paragraph. Unsaved words are never dropped silently: choosing another file asks first, and Delete asks for confirmation.

```sh
make test ONLY=cms   # compiles under GC and ARC, runs the @osprey/prop path security suite and the 2,594-assertion API journey
```

To run it on your own site, point `CMS_REPO` at a git working tree with an upstream (publishing pushes to it):

```sh
make build ONLY=cms
CMS_REPO=/path/to/site CMS_ROOTS=content,media target/examples/cms.gc
open http://127.0.0.1:4321/
```

| Folder | What it holds |
| --- | --- |
| [`src/`](src) | The server: path safety, git, the tree, chunked uploads and the routes |
| [`editor/`](https://github.com/Nimblesite/osprey-native/tree/main/src/osprey/examples/cms/editor) | The Osprey Native back-office editor, built for the browser host |
| [`site/`](site) | The sample Eleventy site the tests hand over |
| [`test/`](test) | `@osprey/prop` property tests for `[CMS-PATH-SAFE]` and `[CMS-KINDS]`, paired with [`proofs/CmsPaths.lean`](../../../../proofs/CmsPaths.lean) |
| [`tests/`](tests) | The API suite (`make test ONLY=cms`) and the Chromium journeys run in Osprey Native's CI |
