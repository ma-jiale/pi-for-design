# Copperplate

English | [中文](README.md)

Copperplate is an AI-assisted website prototyping tool for designers. It places real web pages inside an interactive design canvas so designers can select rendered elements, describe changes, review proposed operations, and safely synchronize approved edits to structured design state and React source code.

> The current release is a Phase 1 M0 technical validation and thin M1 prototype. Intent planning still uses deterministic rules; a real model-powered Agent is not connected yet.

## Core Capabilities

- Embed real desktop and mobile Vite pages side by side inside a tldraw canvas;
- map DOM elements, UIDR nodes, and canvas coordinates through stable `data-uidr` identifiers;
- select Hero sections, headings, body copy, and other elements directly in the preview;
- turn design instructions into reviewable atomic operations with per-operation approval;
- update UIDR first, then apply strictly local changes to generated TSX with ts-morph;
- enforce scope validation, stale-version protection, partial approval, and rollback on failure;
- validate desktop and 390px mobile layouts, including horizontal overflow;
- export a complete React, Vite, Tailwind, UIDR, and design-record source project.

## Workflow

```text
Rendered React preview
        ↓ selection bridge
Stable data-uidr mapping
        ↓
Reviewable design proposal
        ↓ user approval
UIDR transaction validation
        ↓
Local TSX source patch
        ↓
Vite HMR preview update
```

UIDR is the authoritative design state. Generated source and the runtime DOM are projections of that state. Every change declares a scope and base revision and requires user approval before execution.

## Quick Start

Requirements: Node.js `>=22.12.0` and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, then:

1. Select an element in either the desktop or mobile preview;
2. describe the intended design change in the bottom composer;
3. review the restatement, operation targets, and acceptance conditions;
4. choose which operations to approve and apply them.

The Demo modifies `src/preview/uidr.json` and `src/preview/GeneratedPage.tsx` for real. Restore the initial state with:

```bash
npm run reset:preview
```

## Development Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run TypeScript type checking |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build the production bundle |
| `npm run test:e2e:install` | Install Playwright Chromium |
| `npm run test:e2e` | Run Playwright end-to-end tests |
| `npm run reset:preview` | Restore the initial UIDR and generated source |

## Project Structure

```text
src/
├── canvas/       tldraw Page Frames and canvas integration
├── domain/       UIDR, transactions, scope, and intent planning
├── patcher/      local TSX edits powered by ts-morph
├── preview/      responsive sample page and iframe selection bridge
├── server/       Vite development API, transactions, and source export
└── App.tsx       Studio interface and review interactions
tests/e2e/        Playwright end-to-end validation
plans/            product, architecture, and phase implementation plans
```

## Current Scope

This release focuses on selection mapping, dual-breakpoint previews, reviewable transactions, and local source changes. It does not yet include:

- a Pi, OpenAI, or other model-powered Agent;
- screenshot-based visual diffs and automated visual regression decisions;
- complete version branching, comparison, and persisted snapshots;
- PostgreSQL, BullMQ, or isolated container execution;
- sticky notes, arrows, or real-time multiplayer collaboration.

## Documentation

- [Phase 1 implementation plan](plans/03-phase1-implementation.md)
- [M0 technical validation record](plans/04-m0-decision-record.md)
- [Plans index](plans/README.md)

