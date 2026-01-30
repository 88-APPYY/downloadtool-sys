const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  startDownload: (url, options) => ipcRenderer.invoke('start-download', url, options),
  pauseDownload: (taskId) => ipcRenderer.invoke('pause-download', taskId),
  resumeDownload: (taskId) => ipcRenderer.invoke('resume-download', taskId),
  cancelDownload: (taskId) => ipcRenderer.invoke('cancel-download', taskId),
  getTasks: () => ipcRenderer.invoke('get-tasks'),
  getStatistics: () => ipcRenderer.invoke('get-statistics'),
  
  onDownloadProgress: (callback) => {
    ipcRenderer.on('download-progress', (event, data) => callback(data));
  },
  
  onDownloadComplete: (callback) => {
    ipcRenderer.on('download-complete', (event, data) => callback(data));
  },
  
  onDownloadError: (callback) => {
    ipcRenderer.on('download-error', (event, data) => callback(data));
  }
});
