---
name: Backlog of You Design System
description: Location, slug, tokens, and consumption rules for the extracted design system.
---

# Backlog of You Design System

**Package:** `@workspace/backlog-ds`  
**Artifact dir:** `artifacts/backlog-ds/`  
**Preview path:** `/backlog-ds/`  
**Slug:** `backlog-ds`

## Token values (source of truth: `artifacts/backlog-ds/tokens.json`)

- Primary: `#d38c45` (warm amber) — same in light and dark
- Background light: `#f5f1eb` (warm paper) / dark: `#2c2521`
- Foreground light: `#3d3a38` (faded ink) / dark: `#f5f1eb`
- Radius base: `0.75rem`
- Sans: DM Sans / Serif: Fraunces / Mono: Spline Sans Mono

## Consumption rule

Before applying to any app screen, read `artifacts/backlog-ds/docs/consuming-web.md` (and migrating-web.md if replacing an existing theme). Never copy token values into the consuming app — import `@workspace/backlog-ds` as a workspace dep.

**Why:** The user asked to extract first, then be asked before any screens are changed.
