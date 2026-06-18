const { execSync } = require('child_process');

try {
  require('electron');
} catch {
  console.log('Installing Electron binary...');
  execSync('npx electron --version', { stdio: 'inherit' });
}
