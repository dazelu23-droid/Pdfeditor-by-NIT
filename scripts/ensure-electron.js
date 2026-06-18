const fs = require('fs');
const path = require('path');
const { downloadArtifact } = require('@electron/get');
const extract = require('extract-zip');

async function ensureElectronBinary() {
  const electronDir = path.join(__dirname, '..', 'node_modules', 'electron');
  const pathFile = path.join(electronDir, 'path.txt');
  const electronExe = path.join(electronDir, 'dist', 'electron.exe');

  if (fs.existsSync(electronExe) && fs.existsSync(pathFile)) {
    const storedPath = fs.readFileSync(pathFile, 'utf8').trim();
    if (storedPath === 'electron.exe') {
      return;
    }
  }

  const { version } = require(path.join(electronDir, 'package.json'));
  const zipPath = await downloadArtifact({
    version,
    artifactName: 'electron',
    platform: process.platform,
    arch: process.arch,
    checksums: require(path.join(electronDir, 'checksums.json'))
  });

  const distPath = path.join(electronDir, 'dist');
  fs.mkdirSync(distPath, { recursive: true });
  await extract(zipPath, { dir: path.resolve(distPath) });
  fs.writeFileSync(pathFile, 'electron.exe');
  console.log('Electron binary ready.');
}

ensureElectronBinary().catch((error) => {
  console.warn('Electron binary setup skipped:', error.message);
});
