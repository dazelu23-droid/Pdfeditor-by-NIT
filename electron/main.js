const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { createAuthProvider } = require('./services/authProvider');
const { StorageService } = require('./services/storageService');

let mainWindow;
const dataDir = path.join(app.getPath('userData'), 'skypdf-data');
const authProvider = createAuthProvider(dataDir);
const storageService = new StorageService(dataDir);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: 'SkyPDF — Cartoon PDF Editor',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
}

app.whenReady().then(async () => {
  if (authProvider.initializeStore) {
    await authProvider.initializeStore();
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

function toAuthPayload(arg1, arg2, arg3) {
  if (arg1 && typeof arg1 === 'object' && !Array.isArray(arg1)) {
    return {
      email: arg1.email,
      password: arg1.password,
      displayName: arg1.displayName
    };
  }

  return {
    email: arg1,
    password: arg2,
    displayName: arg3
  };
}

ipcMain.handle('auth:signUp', async (_event, arg1, arg2, arg3) => {
  return authProvider.signUp(toAuthPayload(arg1, arg2, arg3));
});

ipcMain.handle('auth:signIn', async (_event, arg1, arg2) => {
  return authProvider.signIn(toAuthPayload(arg1, arg2));
});

ipcMain.handle('auth:signOut', async () => {
  return authProvider.signOut();
});

ipcMain.handle('auth:getSession', async () => {
  return authProvider.getSession();
});

ipcMain.handle('auth:getProviderType', async () => {
  return authProvider.getProviderType();
});

ipcMain.handle('storage:saveSession', async (_event, userId, payload) => {
  return storageService.saveDocumentSession(userId, payload);
});

ipcMain.handle('storage:loadSession', async (_event, userId, docId) => {
  return storageService.loadDocumentSession(userId, docId);
});

ipcMain.handle('storage:listDocuments', async (_event, userId) => {
  return storageService.listDocuments(userId);
});

ipcMain.handle('storage:deleteDocument', async (_event, userId, docId) => {
  return storageService.deleteDocument(userId, docId);
});

ipcMain.handle('dialog:openPdf', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open PDF',
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  const filePath = result.filePaths[0];
  const data = await fs.readFile(filePath);
  return {
    filePath,
    data: data.toString('base64')
  };
});

ipcMain.handle('dialog:savePdf', async (_event, defaultName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save PDF',
    defaultPath: defaultName || 'edited-document.pdf',
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }]
  });

  if (result.canceled || !result.filePath) {
    return null;
  }

  return result.filePath;
});

ipcMain.handle('file:writePdf', async (_event, filePath, base64Data) => {
  const buffer = Buffer.from(base64Data, 'base64');
  await fs.writeFile(filePath, buffer);
  return true;
});
