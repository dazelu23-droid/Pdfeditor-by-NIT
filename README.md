# SkyPDF — Cartoon PDF Editor

A Windows desktop PDF reader and editor with a fun cartoon sky theme, login/sign-up, auto-save, and `.exe` packaging.

## Features

- **PDF viewing & editing** — highlight, text, freehand draw, page navigation, zoom
- **Cartoon theme** — sky background, animated clouds, original mascot characters
- **Login / sign-up** — local accounts (Option C: cloud-ready architecture for later)
- **Auto-save** — every edit is persisted per user so you never lose work
- **Navigation** — header dropdowns (File, Edit, View, Help), article dropdowns, footer
- **Windows `.exe`** — portable and installer builds via electron-builder

## Quick start

```bash
npm install
npm start
```

## Build Windows executable

```bash
npm run build:win
```

Outputs in `dist/`:
- `Cartoon-PDF-Editor-Portable.exe`
- `Cartoon-PDF-Editor-Setup.exe`

## Auth

Accounts are stored locally under Electron's user data folder. To switch to cloud auth later, set `AUTH_PROVIDER=cloud` and implement `CloudAuthProvider` in `electron/services/authProvider.js`.

## Tech stack

- Electron 34
- PDF.js (rendering)
- pdf-lib (export with annotations)
- bcryptjs (password hashing)
