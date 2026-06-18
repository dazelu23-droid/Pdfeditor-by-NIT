const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pdfEditor', {
  openPdf: () => ipcRenderer.invoke('dialog:openPdf'),
  savePdf: (defaultName) => ipcRenderer.invoke('dialog:savePdf', defaultName),
  writePdf: (filePath, base64Data) => ipcRenderer.invoke('file:writePdf', filePath, base64Data)
});
