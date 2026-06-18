const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pdfEditor', {
  openPdf: () => ipcRenderer.invoke('dialog:openPdf'),
  savePdf: (defaultName) => ipcRenderer.invoke('dialog:savePdf', defaultName),
  writePdf: (filePath, base64Data) => ipcRenderer.invoke('file:writePdf', filePath, base64Data),

  signUp: (email, password, displayName) => {
    const payload =
      email && typeof email === 'object'
        ? email
        : { email, password, displayName };
    return ipcRenderer.invoke('auth:signUp', payload.email, payload.password, payload.displayName);
  },
  signIn: (email, password) => {
    const payload = email && typeof email === 'object' ? email : { email, password };
    return ipcRenderer.invoke('auth:signIn', payload.email, payload.password);
  },
  signOut: () => ipcRenderer.invoke('auth:signOut'),
  getSession: () => ipcRenderer.invoke('auth:getSession'),
  getAuthProviderType: () => ipcRenderer.invoke('auth:getProviderType'),

  saveDocumentSession: (userId, payload) =>
    ipcRenderer.invoke('storage:saveSession', userId, payload),
  loadDocumentSession: (userId, docId) =>
    ipcRenderer.invoke('storage:loadSession', userId, docId),
  listDocuments: (userId) => ipcRenderer.invoke('storage:listDocuments', userId),
  deleteDocument: (userId, docId) => ipcRenderer.invoke('storage:deleteDocument', userId, docId)
});
