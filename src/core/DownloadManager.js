const DownloadTask = require('./DownloadTask');
const Database = require('./Database');
const path = require('path');
const os = require('os');

class DownloadManager {
  constructor(mainWindow) {
    this.mainWindow = mainWindow;
    this.tasks = new Map();
    this.db = new Database();
    this.maxConcurrent = 3;
    this.downloadPath = path.join(os.homedir(), 'Downloads', 'AdvancedDownloader');
    this.speedHistory = [];
    this.speedHistoryLimit = 60; // 保留60秒的速度数据
  }

  async addTask(url, options = {}) {
    const taskId = Date.now().toString();
    const task = new DownloadTask({
      id: taskId,
      url,
      savePath: options.savePath || this.downloadPath,
      threads: options.threads || 4,
      speedLimit: options.speedLimit || 0
    });

    this.tasks.set(taskId, task);
    
    // 保存到数据库
    await this.db.insertTask({
      id: taskId,
      url,
      fileName: task.fileName,
      fileSize: 0,
      status: 'pending',
      createdAt: Date.now()
    });

    // 监听任务事件
    task.on('progress', (data) => {
      this.handleProgress(taskId, data);
    });

    task.on('complete', (data) => {
      this.handleComplete(taskId, data);
    });

    task.on('error', (error) => {
      this.handleError(taskId, error);
    });

    // 开始下载
    await task.start();
    
    return { taskId, status: 'started' };
  }

  async pauseTask(taskId) {
    const task = this.tasks.get(taskId);
    if (task) {
      await task.pause();
      await this.db.updateTaskStatus(taskId, 'paused');
      return { success: true };
    }
    return { success: false, error: 'Task not found' };
  }

  async resumeTask(taskId) {
    const task = this.tasks.get(taskId);
    if (task) {
      await task.resume();
      await this.db.updateTaskStatus(taskId, 'downloading');
      return { success: true };
    }
    return { success: false, error: 'Task not found' };
  }

  async cancelTask(taskId) {
    const task = this.tasks.get(taskId);
    if (task) {
      await task.cancel();
      this.tasks.delete(taskId);
      await this.db.updateTaskStatus(taskId, 'cancelled');
      return { success: true };
    }
    return { success: false, error: 'Task not found' };
  }

  async getAllTasks() {
    return await this.db.getAllTasks();
  }

  handleProgress(taskId, data) {
    // 更新数据库
    this.db.updateTaskProgress(taskId, data.downloaded, data.speed);
    
    // 记录速度历史
    this.speedHistory.push({
      timestamp: Date.now(),
      speed: data.speed
    });
    
    if (this.speedHistory.length > this.speedHistoryLimit) {
      this.speedHistory.shift();
    }
    
    // 发送到渲染进程
    this.mainWindow.webContents.send('download-progress', {
      taskId,
      ...data
    });
  }

  handleComplete(taskId, data) {
    this.db.updateTaskStatus(taskId, 'completed');
    this.mainWindow.webContents.send('download-complete', {
      taskId,
      ...data
    });
  }

  handleError(taskId, error) {
    this.db.updateTaskStatus(taskId, 'error');
    this.mainWindow.webContents.send('download-error', {
      taskId,
      error: error.message || '下载失败'
    });
  }

  async getStatistics() {
    const tasks = await this.db.getAllTasks();
    const completed = tasks.filter(t => t.status === 'completed');
    
    // 计算统计数据
    const totalDownloaded = completed.reduce((sum, t) => sum + t.fileSize, 0);
    const categoryStats = this.calculateCategoryStats(completed);
    const dailyStats = await this.db.getDailyStats(7);
    
    return {
      totalTasks: tasks.length,
      completedTasks: completed.length,
      totalDownloaded,
      categoryStats,
      dailyStats,
      speedHistory: this.speedHistory
    };
  }

  calculateCategoryStats(tasks) {
    const categories = {
      video: 0,
      audio: 0,
      document: 0,
      image: 0,
      archive: 0,
      other: 0
    };

    const extensions = {
      video: ['.mp4', '.avi', '.mkv', '.mov', '.flv'],
      audio: ['.mp3', '.wav', '.flac', '.aac'],
      document: ['.pdf', '.doc', '.docx', '.txt', '.xlsx'],
      image: ['.jpg', '.png', '.gif', '.bmp', '.svg'],
      archive: ['.zip', '.rar', '.7z', '.tar', '.gz']
    };

    tasks.forEach(task => {
      const ext = path.extname(task.fileName).toLowerCase();
      let categorized = false;
      
      for (const [category, exts] of Object.entries(extensions)) {
        if (exts.includes(ext)) {
          categories[category] += task.fileSize;
          categorized = true;
          break;
        }
      }
      
      if (!categorized) {
        categories.other += task.fileSize;
      }
    });

    return categories;
  }
}

module.exports = DownloadManager;
