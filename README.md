# PDF Editor (Windows)

Desktop PDF reader and editor built with Electron. Open PDFs, add highlights, text, and freehand drawings, then save a new PDF or build a Windows `.exe`.

## Features

- Open and read PDF files
- Page navigation
- Highlight regions
- Add text annotations
- Freehand drawing
- Save edited PDF with annotations baked in
- Export as Windows portable `.exe` or installer

## Requirements

- Node.js 18+
- Windows 10/11 (for building the `.exe`)

## Development

```bash
npm install
npm start
```

## Build Windows executable

```bash
npm run build:win
```

If the build fails with a symbolic-link permission error on Windows, either enable **Developer Mode** in Windows Settings, or the project already sets `"signAndEditExecutable": false` to avoid that step.

Output appears in `dist/`:

- `PDF-Editor-Portable.exe` — single portable executable
- `PDF-Editor-Setup.exe` — NSIS installer

## Usage

1. Click **Open PDF** and choose a file.
2. Pick a tool: **Highlight**, **Text**, or **Draw**.
3. Navigate pages with **Previous** / **Next**.
4. Click **Save PDF** to export your annotated document.

## Tech stack

- [Electron](https://www.electronjs.org/) — desktop shell
- [PDF.js](https://mozilla.github.io/pdf.js/) — PDF rendering
- [pdf-lib](https://pdf-lib.js.org/) — PDF export with annotations
- [electron-builder](https://www.electron.build/) — Windows packaging
