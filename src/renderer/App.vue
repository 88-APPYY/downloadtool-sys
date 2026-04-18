<template>
  <div id="app">
    <div class="sidebar">
      <div class="logo">
        <h2>⚡ 下载器</h2>
        <div class="theme-toggle" @click="toggleTheme" :title="isDark ? '切换到日间模式' : '切换到夜间模式'">
          <span class="theme-icon sun">☀️</span>
          <span class="theme-icon moon">🌙</span>
        </div>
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
      isDark: false,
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
    },
    
    chartTheme() {
      return this.isDark ? 'dark' : 'light';
    }
  },
  
  watch: {
    isDark() {
      this.updateChartTheme();
    },
    
    currentView() {
      this.$nextTick(() => {
        this.updateCharts();
      });
    }
  },
  
  methods: {
    toggleTheme() {
      this.isDark = !this.isDark;
      this.applyTheme();
      this.saveThemePreference();
    },
    
    applyTheme() {
      if (this.isDark) {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.setAttribute('data-theme', 'light');
      }
    },
    
    saveThemePreference() {
      try {
        localStorage.setItem('theme-preference', this.isDark ? 'dark' : 'light');
      } catch (e) {
        console.warn('无法保存主题偏好:', e);
      }
    },
    
    loadThemePreference() {
      try {
        const savedTheme = localStorage.getItem('theme-preference');
        if (savedTheme) {
          this.isDark = savedTheme === 'dark';
        } else {
          this.isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
        this.applyTheme();
      } catch (e) {
        console.warn('无法加载主题偏好:', e);
      }
    },
    
    updateChartTheme() {
      if (this.currentView === 'dashboard') {
        this.updateCharts();
      }
    },
    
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
    
    getTextColor() {
      return this.isDark ? '#b0b0c8' : '#4a4a6a';
    },
    
    getLineColor() {
      return this.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)';
    },
    
    updateSpeedChart() {
      const chartEl = document.getElementById('speedChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl, this.chartTheme);
      const data = this.statistics.speedHistory.slice(-60).map(item => ({
        time: new Date(item.timestamp).toLocaleTimeString(),
        speed: (item.speed / 1024 / 1024).toFixed(2)
      }));
      
      const gradientColors = this.isDark 
        ? [{ offset: 0, color: 'rgba(124, 143, 255, 0.4)' }, { offset: 1, color: 'rgba(124, 143, 255, 0.05)' }]
        : [{ offset: 0, color: 'rgba(102, 126, 234, 0.5)' }, { offset: 1, color: 'rgba(102, 126, 234, 0.1)' }];
      
      const lineColor = this.isDark ? '#7c8fff' : '#667eea';
      
      chart.setOption({
        backgroundColor: 'transparent',
        tooltip: { 
          trigger: 'axis',
          backgroundColor: this.isDark ? 'rgba(26, 26, 46, 0.9)' : 'rgba(255, 255, 255, 0.9)',
          borderColor: this.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
          textStyle: {
            color: this.getTextColor()
          }
        },
        xAxis: {
          type: 'category',
          data: data.map(d => d.time),
          boundaryGap: false,
          axisLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          },
          axisLabel: {
            color: this.getTextColor()
          },
          splitLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          }
        },
        yAxis: {
          type: 'value',
          name: 'MB/s',
          nameTextStyle: {
            color: this.getTextColor()
          },
          axisLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          },
          axisLabel: {
            color: this.getTextColor()
          },
          splitLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          }
        },
        series: [{
          data: data.map(d => d.speed),
          type: 'line',
          smooth: true,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, gradientColors)
          },
          lineStyle: { 
            color: lineColor,
            width: 2
          },
          itemStyle: {
            color: lineColor
          }
        }]
      });
    },
    
    updateCategoryChart() {
      const chartEl = document.getElementById('categoryChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl, this.chartTheme);
      const categories = this.statistics.categoryStats;
      const data = Object.entries(categories).map(([name, value]) => ({
        name: this.getCategoryName(name),
        value
      })).filter(item => item.value > 0);
      
      if (data.length === 0) {
        data.push({ name: '暂无数据', value: 1 });
      }
      
      chart.setOption({
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'item',
          backgroundColor: this.isDark ? 'rgba(26, 26, 46, 0.9)' : 'rgba(255, 255, 255, 0.9)',
          borderColor: this.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
          textStyle: {
            color: this.getTextColor()
          },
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
              shadowColor: this.isDark ? 'rgba(124, 143, 255, 0.3)' : 'rgba(102, 126, 234, 0.3)'
            }
          },
          itemStyle: {
            borderRadius: 8,
            borderColor: this.isDark ? '#1a1a2e' : '#fff',
            borderWidth: 2
          },
          label: {
            color: this.getTextColor()
          },
          labelLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          }
        }]
      });
    },
    
    updateTrendChart() {
      const chartEl = document.getElementById('trendChart');
      if (!chartEl) return;
      
      const chart = echarts.init(chartEl, this.chartTheme);
      const data = this.statistics.dailyStats;
      
      const barColor = this.isDark ? '#7c8fff' : '#667eea';
      const lineColor = this.isDark ? '#a88fff' : '#764ba2';
      
      chart.setOption({
        backgroundColor: 'transparent',
        tooltip: { 
          trigger: 'axis',
          backgroundColor: this.isDark ? 'rgba(26, 26, 46, 0.9)' : 'rgba(255, 255, 255, 0.9)',
          borderColor: this.isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
          textStyle: {
            color: this.getTextColor()
          }
        },
        xAxis: {
          type: 'category',
          data: data.map(d => d.date),
          axisLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          },
          axisLabel: {
            color: this.getTextColor()
          },
          splitLine: {
            lineStyle: {
              color: this.getLineColor()
            }
          }
        },
        yAxis: [
          {
            type: 'value',
            name: '任务数',
            nameTextStyle: {
              color: this.getTextColor()
            },
            axisLine: {
              lineStyle: {
                color: this.getLineColor()
              }
            },
            axisLabel: {
              color: this.getTextColor()
            },
            splitLine: {
              lineStyle: {
                color: this.getLineColor()
              }
            }
          },
          {
            type: 'value',
            name: '下载量 (MB)',
            nameTextStyle: {
              color: this.getTextColor()
            },
            axisLine: {
              lineStyle: {
                color: this.getLineColor()
              }
            },
            axisLabel: {
              color: this.getTextColor()
            },
            splitLine: {
              lineStyle: {
                color: this.getLineColor()
              }
            }
          }
        ],
        series: [
          {
            name: '任务数',
            type: 'bar',
            data: data.map(d => d.count),
            itemStyle: { 
              color: barColor,
              borderRadius: [4, 4, 0, 0]
            }
          },
          {
            name: '下载量',
            type: 'line',
            yAxisIndex: 1,
            data: data.map(d => (d.totalSize / 1024 / 1024).toFixed(2)),
            itemStyle: { color: lineColor },
            lineStyle: {
              width: 2
            }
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
    
    this.loadThemePreference();
    
    const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    if (darkModeMediaQuery.addEventListener) {
      darkModeMediaQuery.addEventListener('change', (e) => {
        if (!localStorage.getItem('theme-preference')) {
          this.isDark = e.matches;
          this.applyTheme();
        }
      });
    }
    
    if (!window.electronAPI) {
      console.error('electronAPI not found!');
      return;
    }
    
    this.loadTasks();
    this.loadStatistics();
    
    window.electronAPI.onDownloadProgress((data) => {
      const task = this.tasks.find(t => t.id === data.taskId);
      if (task) {
        Object.assign(task, data);
      }
    });
    
    window.electronAPI.onDownloadComplete(async () => {
      await this.loadTasks();
      await this.loadStatistics();
    });
    
    window.electronAPI.onDownloadError((data) => {
      alert(`下载失败: ${data.error}`);
      this.loadTasks();
    });
    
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
  padding: 80px 20px;
  color: var(--text-tertiary);
}

.empty-state p {
  margin: 12px 0;
  font-size: 16px;
}

.empty-state p:first-child {
  font-size: 18px;
  color: var(--text-secondary);
  font-weight: 500;
}
</style>
