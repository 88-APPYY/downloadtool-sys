const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const DownloadManager = require('./src/core/DownloadManager');

let mainWindow;
let downloadManager;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  mainWindow.loadFile('dist/index.html');
  mainWindow.webContents.openDevTools(); // 打开开发者工具
  downloadManager = new DownloadManager(mainWindow);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC 通信处理
ipcMain.handle('start-download', async (event, url, options) => {
  return await downloadManager.addTask(url, options);
});

ipcMain.handle('pause-download', async (event, taskId) => {
  return await downloadManager.pauseTask(taskId);
});

ipcMain.handle('resume-download', async (event, taskId) => {
  return await downloadManager.resumeTask(taskId);
});

ipcMain.handle('cancel-download', async (event, taskId) => {
  return await downloadManager.cancelTask(taskId);
});

ipcMain.handle('get-tasks', async () => {
  return await downloadManager.getAllTasks();
});

ipcMain.handle('get-statistics', async () => {
  return await downloadManager.getStatistics();
});
