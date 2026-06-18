# PDF Editor Design Spec

**Date:** 2026-06-18  
**Status:** Approved (auth option C)

## Goal

Windows desktop PDF editor packaged as `.exe` with cartoon-themed UI, login/sign-up, header and article navigation dropdowns, footer, and full persistence of user PDF edits.

## Auth (Option C — approved)

- **Now:** Local email/password accounts stored on this PC (bcrypt hashed, JSON in app userData).
- **Later:** `AuthProvider` interface + `CloudAuthProvider` stub; swap via `AUTH_PROVIDER=cloud` env var.

## Core Features

| Feature | v1 scope |
|---------|----------|
| Read PDF | Open, zoom via render scale, page navigation |
| Edit PDF | Highlight, text, freehand draw; undo; clear page |
| Save | Export annotated PDF; auto-save session state |
| Auth | Sign up, sign in, sign out, remember session |
| Theme | Original cartoon mascots, sky background, playful UI (no Disney IP) |
| Layout | Header nav dropdowns, article dropdowns, footer |
| Build | electron-builder → portable + NSIS `.exe` |

## Architecture

```
Electron main process
├── AuthProvider (interface)
│   └── LocalAuthProvider (bcrypt + user store)
├── DocumentStore (per-user annotation + file metadata)
└── IPC handlers

Renderer (vanilla JS modules)
├── auth.js — login/signup screen
├── app.js — PDF workspace, auto-save
└── pdfService.js — PDF.js + pdf-lib
```

## Persistence

- On annotation change: debounced auto-save (3s) to user document store.
- On PDF open: restore annotations if same file path + user.
- On manual Save: write flattened PDF via pdf-lib.
- Session token stored locally; cleared on sign out.

## UI Structure

1. **Auth screen** — sky gradient, floating clouds, mascot characters, login/sign-up tabs.
2. **App shell** — header (File/Edit/View/Help/User dropdowns), article bar, workspace, footer.
3. **Workspace** — sidebar + PDF viewer (existing).

## Non-Goals (v1)

- Cloud sync
- True in-place text editing of PDF content
- Disney trademarked characters
