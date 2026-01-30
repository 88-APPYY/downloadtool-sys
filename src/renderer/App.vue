<template>
  <div id="app">
    <div class="sidebar">
      <div class="logo">
        <h2>⚡ 下载器</h2>
      </div>
      <nav class="nav-menu">
        <div class="nav-item" :class="{active: currentView === 'downloading'}" @click="currentView = 'downloading'">
          <span class="icon">📥</span>
          <span>正在下载</span>
          <span class="badge" v-if="downloadingCount">{{ downloadingCount }}</span>
        </div>
        <div class="nav-item" :class="{active: currentView === 'completed'}" @click="currentView = 'completed'">
          <span class="icon">✅</span>
          <span>已完成</span>
        </div>
        <div class="nav-item" :class="{active: currentView === 'dashboard'}" @click="currentView = 'dashboard'">
          <span class="icon">📊</span>
          <span>数据中心</span>
        </div>
      </nav>
    </div>

    <div class="main-content">
      <div class="header">
        <div class="add-download">
          <input 
            v-model="newUrl" 
            type="text" 
            placeholder="输入下载链接..."
            @keyup.enter="addDownload"
          >
          <button @click="addDownload">开始下载</button>
        </div>
      </div>

      <!-- 正在下载视图 -->
      <div v-if="currentView === 'downloading'" class="task-list">
        <div v-if="downloadingTasks.length === 0" class="empty-state">
          <p>暂无下载任务</p>
          <p>在上方输入框中粘贴下载链接开始下载</p>
        </div>
        <div v-for="task in downloadingTasks" :key="task.id" class="task-card">
          <div class="task-info">
            <div class="task-name">{{ task.fileName }}</div>
            <div class="task-meta">
              <span>{{ formatSize(task.downloaded) }} / {{ formatSize(task.fileSize) }}</span>
              <span>{{ formatSpeed(task.speed) }}</span>
            </div>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" :style="{width: task.progress + '%'}"></div>
          </div>
          <div class="task-actions">
            <button @click="pauseTask(task.id)" v-if="task.status === 'downloading'">⏸️ 暂停</button>
            <button @click="resumeTask(task.id)" v-if="task.status === 'paused'">▶️ 继续</button>
            <button @click="cancelTask(task.id)">❌ 取消</button>
          </div>
        </div>
      </div>

      <!-- 已完成视图 -->
      <div v-if="currentView === 'completed'" class="task-list">
        <div v-if="completedTasks.length === 0" class="empty-state">
          <p>暂无已完成的任务</p>
        </div>
        <div v-for="task in completedTasks" :key="task.id" class="task-card completed">
          <div class="task-info">
            <div class="task-name">{{ task.fileName }}</div>
            <div class="task-meta">
              <span>{{ formatSize(task.fileSize) }}</span>
              <span>{{ formatDate(task.completedAt) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 数据中心视图 -->
      <div v-if="currentView === 'dashboard'" class="dashboard">
        <div class="stats-cards">
          <div class="stat-card">
            <div class="stat-value">{{ statistics.totalTasks }}</div>
            <div class="stat-label">总任务数</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ statistics.completedTasks }}</div>
            <div class="stat-label">已完成</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">{{ formatSize(statistics.totalDownloaded) }}</div>
            <div class="stat-label">总下载量</div>
          </div>
        </div>

        <div class="charts-grid">
          <div class="chart-container">
            <h3>实时速率</h3>
            <div id="speedChart" style="width: 100%; height: 300px;"></div>
          </div>
          <div class="chart-container">
            <h3>文件类型分布</h3>
            <div id="categoryChart" style="width: 100%; height: 300px;"></div>
          </div>
          <div class="chart-container full-width">
            <h3>下载趋势</h3>
            <div id="trendChart" style="width: 100%; height: 300px;"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import * as echarts from 'echarts';

export default {
  name: 'App',
  data() {
    return {
      currentView: 'downloading',
      newUrl: '',
      tasks: [],
      statistics: {
        totalTasks: 0,
        completedTasks: 0,
        totalDownloaded: 0,
        categoryStats: {},
        dailyStats: [],
        speedHistory: []
      }
    };
  },
  
  computed: {
    downloadingTasks() {
      return this.tasks.filter(t => 
        t.status === 'downloading' || t.status === 'paused' || t.status === 'pending'
      );
    },
    
    completedTasks() {
      return this.tasks.filter(t => t.status === 'completed');
    },
    
    downloadingCount() {
      return this.downloadingTasks.length;
    }
  },
  
  methods: {
    async addDownload() {
      if (!this.newUrl.trim()) return;
      
      try {
        await window.electronAPI.startDownload(this.newUrl, {
          threads: 4
        });
        this.newUrl = '';
        await this.loadTasks();
      } catch (error) {
        console.error('下载失败:', error);
        alert('下载失败: ' + error.message);
      }
    },
    
    async pauseTask(taskId) {
      await window.electronAPI.pauseDownload(taskId);
      await this.loadTasks();
    },
    
    async resumeTask(taskId) {
      await window.electronAPI.resumeDownload(taskId);
      await this.loadTasks();
    },
    
    async cancelTask(taskId) {
      await window.electronAPI.cancelDownload(taskId);
      await this.loadTasks();
    },
    
    async loadTasks() {
      try {
        this.tasks = await window.electronAPI.getTasks();
      } catch (error) {
        console.error('加载任务失败:', error);
      }
    },
    
    async loadStatistics() {
      try {
        this.statistics = await window.electronAPI.getStatistics();
        this.$nextTick(() => {
          this.updateCharts();
        });
      } catch (error) {
        console.error('加载统计失败:', error);
      }
    },
    
    formatSize(bytes) {
      if (!bytes) return '0 B';
      const k = 1024;
      const sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + sizes[i];
    },
    
    formatSpeed(bytesPerSecond) {
      return this.formatSize(bytesPerSecond) + '/s';
    },
    
    formatDate(timestamp) {
      if (!timestamp) return '';
      const date = new Date(timestamp);
      return date.toLocaleString('zh-CN');
    },
    
    updateCharts() {
      if (this.currentView === 'dashboard') {
        this.updateSpeedChart();
        this.updateCategoryChart();
        this.updateTrendChart();
      }
    },
    
    updateSpeedChart() {
      const chartEl = document.getElementById('speedChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl);
      const data = this.statistics.speedHistory.slice(-60).map(item => ({
        time: new Date(item.timestamp).toLocaleTimeString(),
        speed: (item.speed / 1024 / 1024).toFixed(2)
      }));
      
      chart.setOption({
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'category',
          data: data.map(d => d.time),
          boundaryGap: false
        },
        yAxis: {
          type: 'value',
          name: 'MB/s'
        },
        series: [{
          data: data.map(d => d.speed),
          type: 'line',
          smooth: true,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(102, 126, 234, 0.5)' },
              { offset: 1, color: 'rgba(102, 126, 234, 0.1)' }
            ])
          },
          lineStyle: { color: '#667eea' }
        }]
      });
    },
    
    updateCategoryChart() {
      const chartEl = document.getElementById('categoryChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl);
      const categories = this.statistics.categoryStats;
      const data = Object.entries(categories).map(([name, value]) => ({
        name: this.getCategoryName(name),
        value
      })).filter(item => item.value > 0);
      
      if (data.length === 0) {
        data.push({ name: '暂无数据', value: 1 });
      }
      
      chart.setOption({
        tooltip: {
          trigger: 'item',
          formatter: (params) => {
            return `${params.name}: ${this.formatSize(params.value)} (${params.percent}%)`;
          }
        },
        series: [{
          type: 'pie',
          radius: ['40%', '70%'],
          data,
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowOffsetX: 0,
              shadowColor: 'rgba(0, 0, 0, 0.5)'
            }
          }
        }]
      });
    },
    
    updateTrendChart() {
      const chartEl = document.getElementById('trendChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl);
      const data = this.statistics.dailyStats;
      
      chart.setOption({
        tooltip: { trigger: 'axis' },
        xAxis: {
          type: 'category',
          data: data.map(d => d.date)
        },
        yAxis: [
          {
            type: 'value',
            name: '任务数'
          },
          {
            type: 'value',
            name: '下载量 (MB)'
          }
        ],
        series: [
          {
            name: '任务数',
            type: 'bar',
            data: data.map(d => d.count),
            itemStyle: { color: '#667eea' }
          },
          {
            name: '下载量',
            type: 'line',
            yAxisIndex: 1,
            data: data.map(d => (d.totalSize / 1024 / 1024).toFixed(2)),
            itemStyle: { color: '#764ba2' }
          }
        ]
      });
    },
    
    getCategoryName(category) {
      const names = {
        video: '视频',
        audio: '音频',
        document: '文档',
        image: '图片',
        archive: '压缩包',
        other: '其他'
      };
      return names[category] || category;
    }
  },
  
  mounted() {
    console.log('Vue app mounted');
    console.log('electronAPI available:', !!window.electronAPI);
    
    if (!window.electronAPI) {
      console.error('electronAPI not found!');
      return;
    }
    
    this.loadTasks();
    this.loadStatistics();
    
    // 监听下载进度
    window.electronAPI.onDownloadProgress((data) => {
      const task = this.tasks.find(t => t.id === data.taskId);
      if (task) {
        Object.assign(task, data);
      }
    });
    
    // 监听下载完成
    window.electronAPI.onDownloadComplete(async () => {
      await this.loadTasks();
      await this.loadStatistics();
    });
    
    // 监听下载错误
    window.electronAPI.onDownloadError((data) => {
      alert(`下载失败: ${data.error}`);
      this.loadTasks();
    });
    
    // 定时刷新统计数据
    setInterval(() => {
      if (this.currentView === 'dashboard') {
        this.loadStatistics();
      }
    }, 2000);
  }
};
</script>

<style scoped>
.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: rgba(255, 255, 255, 0.7);
}

.empty-state p {
  margin: 10px 0;
  font-size: 16px;
}
</style>
