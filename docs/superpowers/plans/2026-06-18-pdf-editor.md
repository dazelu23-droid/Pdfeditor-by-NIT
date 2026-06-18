# PDF Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** Cartoon-themed Windows PDF editor with local auth (cloud-ready), full edit persistence, nav dropdowns, and `.exe` export.

**Architecture:** Extend existing Electron + vanilla JS app with AuthProvider/DocumentStore in main process, auth gate in renderer.

**Tech Stack:** Electron, PDF.js, pdf-lib, bcryptjs, JSON file storage in userData

---

### Task 1: Backend services (auth + document store)
- Create `electron/services/` with local auth and document persistence
- Extend `main.js` IPC and `preload.js` bridge

### Task 2: Cartoon UI shell
- Auth screen with sky + mascots
- Header nav dropdowns, article bar, footer
- Cartoon CSS theme

### Task 3: Integrate auth + auto-save in app.js
- Gate app behind login
- Auto-save/restore annotations per user per file

### Task 4: Verify + build
- `npm start` smoke test
- Commit all changes
