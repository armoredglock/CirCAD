const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('circuitCAD', {
  isDesktop: true,
  getDefaultProjectsDir: () => ipcRenderer.invoke('cad:getDefaultProjectsDir'),
  pickDirectory: () => ipcRenderer.invoke('cad:pickDirectory'),
  createProjectFolder: (args) => ipcRenderer.invoke('cad:createProjectFolder', args),
  openProjectFolder: (folderPath) => ipcRenderer.invoke('cad:openProjectFolder', folderPath),
  saveProjectToFolder: (args) => ipcRenderer.invoke('cad:saveProjectToFolder', args),
  exportGerbersToFolder: (args) => ipcRenderer.invoke('cad:exportGerbersToFolder', args),
  exportProjectPdf: (args) => ipcRenderer.invoke('cad:exportProjectPdf', args),
  getRecentProjects: () => ipcRenderer.invoke('cad:getRecentProjects'),
  removeRecentProject: (folderPath) => ipcRenderer.invoke('cad:removeRecentProject', folderPath),
  showItemInFolder: (targetPath) => ipcRenderer.invoke('cad:showItemInFolder', targetPath),
  checkForUpdates: (repoSlug) => ipcRenderer.invoke('cad:checkForUpdates', repoSlug),
  downloadAndInstallUpdate: (downloadUrl) => ipcRenderer.invoke('cad:downloadAndInstallUpdate', downloadUrl),
  onUpdateProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('cad:update-progress', handler);
    return () => ipcRenderer.removeListener('cad:update-progress', handler);
  },
  openExternal: (url) => ipcRenderer.invoke('cad:openExternal', url),
  onRequestClose: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('cad:request-close', handler);
    return () => ipcRenderer.removeListener('cad:request-close', handler);
  },
  confirmClose: () => ipcRenderer.send('cad:confirm-close'),
});
