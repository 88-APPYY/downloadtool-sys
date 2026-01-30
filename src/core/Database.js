const path = require('path');
const os = require('os');
const fs = require('fs');

class DownloadDatabase {
  constructor() {
    const dbPath = path.join(os.homedir(), '.advanced-downloader');
    if (!fs.existsSync(dbPath)) {
      fs.mkdirSync(dbPath, { recursive: true });
    }
    
    this.dbFile = path.join(dbPath, 'downloads.json');
    this.data = this.loadData();
  }

  loadData() {
    try {
      if (fs.existsSync(this.dbFile)) {
        const content = fs.readFileSync(this.dbFile, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.error('Failed to load database:', error);
    }
    
    return {
      tasks: [],
      speedHistory: []
    };
  }

  saveData() {
    try {
      fs.writeFileSync(this.dbFile, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('Failed to save database:', error);
    }
  }

  insertTask(task) {
    this.data.tasks.push(task);
    this.saveData();
    return task;
  }

  updateTaskProgress(taskId, downloaded, speed) {
    const task = this.data.tasks.find(t => t.id === taskId);
    if (task) {
      task.downloaded = downloaded;
      task.speed = speed;
      this.saveData();
    }
    
    // 记录速度历史
    this.data.speedHistory.push({
      taskId,
      speed,
      timestamp: Date.now()
    });
    
    // 只保留最近1000条记录
    if (this.data.speedHistory.length > 1000) {
      this.data.speedHistory = this.data.speedHistory.slice(-1000);
    }
  }

  updateTaskStatus(taskId, status) {
    const task = this.data.tasks.find(t => t.id === taskId);
    if (task) {
      task.status = status;
      if (status === 'completed') {
        task.completedAt = Date.now();
      }
      this.saveData();
    }
  }

  getAllTasks() {
    return this.data.tasks.sort((a, b) => b.createdAt - a.createdAt);
  }

  getTaskById(taskId) {
    return this.data.tasks.find(t => t.id === taskId);
  }

  getDailyStats(days = 7) {
    const startTime = Date.now() - (days * 24 * 60 * 60 * 1000);
    const completedTasks = this.data.tasks.filter(
      t => t.status === 'completed' && t.createdAt >= startTime
    );
    
    const statsByDate = {};
    completedTasks.forEach(task => {
      const date = new Date(task.createdAt).toISOString().split('T')[0];
      if (!statsByDate[date]) {
        statsByDate[date] = { date, count: 0, totalSize: 0 };
      }
      statsByDate[date].count++;
      statsByDate[date].totalSize += task.fileSize || 0;
    });
    
    return Object.values(statsByDate).sort((a, b) => 
      a.date.localeCompare(b.date)
    );
  }

  close() {
    this.saveData();
  }
}

module.exports = DownloadDatabase;
