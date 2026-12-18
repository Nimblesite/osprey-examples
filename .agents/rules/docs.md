---
trigger: glob
description: "Documentation"
globs: "docs/**, **/*.md"
paths:
  - "docs/**"
  - "**/*.md"
---

# Documentation

- Spec IDs are hierarchical slugs (`[GROUP-TOPIC]`), never numbers. A plan holds only what is left
- Every relative link resolves (`scripts/check-links.mjs`); osprey's specs by full URL
- Root README in HTML; mermaid for diagrams, no ASCII art
