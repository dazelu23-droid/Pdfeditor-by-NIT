const fs = require('fs');
const path = require('path');

const source = path.join(
  __dirname,
  '..',
  'node_modules',
  'pdfjs-dist',
  'build',
  'pdf.worker.min.mjs'
);
const targetDir = path.join(__dirname, '..', 'src', 'vendor');
const target = path.join(targetDir, 'pdf.worker.min.mjs');

if (!fs.existsSync(source)) {
  console.warn('pdf.worker.min.mjs not found yet. Run npm install first.');
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, target);
console.log('Copied PDF.js worker to src/vendor/');
