const EventEmitter = require('events');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

class DownloadTask extends EventEmitter {
  constructor(options) {
    super();
    this.id = options.id;
    this.url = options.url;
    this.savePath = options.savePath;
    this.threads = options.threads || 4;
    this.speedLimit = options.speedLimit || 0;
    this.fileName = '';
    this.fileSize = 0;
    this.downloaded = 0;
    this.chunks = [];
    this.status = 'pending';
    this.startTime = 0;
    this.pauseFlag = false;
  }

  async start() {
    try {
      this.status = 'downloading';
      this.startTime = Date.now();
      
      console.log('Starting download:', this.url);
      
      // 获取文件信息
      await this.getFileInfo();
      
      console.log('File info retrieved:', this.fileName, this.fileSize);
      
      // 创建保存目录
      if (!fs.existsSync(this.savePath)) {
        fs.mkdirSync(this.savePath, { recursive: true });
      }
      
      // 检查是否支持分片下载
      if (this.fileSize > 0) {
        console.log('Starting multi-thread download');
        await this.multiThreadDownload();
      } else {
        console.log('Starting single-thread download');
        await this.singleThreadDownload();
      }
      
    } catch (error) {
      console.error('Download error:', error);
      this.emit('error', error);
    }
  }

  async getFileInfo() {
    try {
      const response = await axios.head(this.url, {
        timeout: 10000,
        maxRedirects: 5,
        httpsAgent: new (require('https').Agent)({
          rejectUnauthorized: false // 忽略 SSL 证书错误
        }),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive'
        }
      });
      
      this.fileSize = parseInt(response.headers['content-length'] || 0);
      
      // 从 Content-Disposition 获取文件名
      const disposition = response.headers['content-disposition'];
      if (disposition) {
        // 支持多种格式: filename="xxx" 或 filename*=UTF-8''xxx
        const filenameMatch = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        if (filenameMatch && filenameMatch[1]) {
          this.fileName = filenameMatch[1].replace(/['"]/g, '').trim();
        }
      }
      
      // 如果没有从 Content-Disposition 获取到，尝试从 URL 获取
      if (!this.fileName) {
        // 先尝试从 response-content-disposition 参数获取
        const urlObj = new URL(this.url);
        const contentDisposition = urlObj.searchParams.get('response-content-disposition');
        if (contentDisposition) {
          const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
          if (match && match[1]) {
            this.fileName = decodeURIComponent(match[1].replace(/['"]/g, '').trim());
          }
        }
      }
      
      // 最后从 URL 路径获取
      if (!this.fileName) {
        const urlPath = this.url.split('?')[0];
        this.fileName = path.basename(urlPath) || `download_${this.id}`;
      }
      
      // 确保文件名安全
      this.fileName = this.fileName.replace(/[<>:"/\\|?*]/g, '_');
      
      console.log('File info:', {
        fileName: this.fileName,
        fileSize: this.fileSize,
        url: this.url.substring(0, 100) + '...'
      });
      
    } catch (error) {
      console.error('Failed to get file info:', error.message);
      
      // 如果 HEAD 请求失败，尝试从 URL 解析文件名
      try {
        const urlObj = new URL(this.url);
        const contentDisposition = urlObj.searchParams.get('response-content-disposition');
        if (contentDisposition) {
          const match = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
          if (match && match[1]) {
            this.fileName = decodeURIComponent(match[1].replace(/['"]/g, '').trim());
          }
        }
      } catch (e) {
        // 忽略解析错误
      }
      
      if (!this.fileName) {
        const urlPath = this.url.split('?')[0];
        this.fileName = path.basename(urlPath) || `download_${this.id}`;
      }
      
      this.fileSize = 0; // 未知大小，使用单线程下载
      
      console.log('Using fallback file info:', {
        fileName: this.fileName,
        fileSize: this.fileSize
      });
    }
  }

  async multiThreadDownload() {
    const chunkSize = Math.ceil(this.fileSize / this.threads);
    const promises = [];
    
    // 创建分片
    for (let i = 0; i < this.threads; i++) {
      const start = i * chunkSize;
      const end = Math.min(start + chunkSize - 1, this.fileSize - 1);
      
      const chunk = {
        index: i,
        start,
        end,
        downloaded: 0,
        tempFile: path.join(this.savePath, `${this.fileName}.part${i}`)
      };
      
      this.chunks.push(chunk);
      promises.push(this.downloadChunk(chunk));
    }
    
    // 等待所有分片下载完成
    await Promise.all(promises);
    
    // 合并文件
    if (!this.pauseFlag) {
      await this.mergeChunks();
      this.emit('complete', {
        fileName: this.fileName,
        fileSize: this.fileSize,
        duration: Date.now() - this.startTime
      });
    }
  }

  async downloadChunk(chunk) {
    const writer = fs.createWriteStream(chunk.tempFile, { flags: 'a' });
    
    // 检查是否已有部分下载
    if (fs.existsSync(chunk.tempFile)) {
      const stats = fs.statSync(chunk.tempFile);
      chunk.downloaded = stats.size;
      chunk.start += stats.size;
    }
    
    try {
      const response = await axios({
        method: 'get',
        url: this.url,
        responseType: 'stream',
        httpsAgent: new (require('https').Agent)({
          rejectUnauthorized: false // 忽略 SSL 证书错误
        }),
        headers: {
          'Range': `bytes=${chunk.start}-${chunk.end}`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Connection': 'keep-alive'
        }
      });
      
      response.data.on('data', (data) => {
        if (this.pauseFlag) {
          response.data.destroy();
          writer.end();
          return;
        }
        
        chunk.downloaded += data.length;
        this.downloaded += data.length;
        
        // 计算速度并触发进度事件
        const progress = (this.downloaded / this.fileSize) * 100;
        const speed = this.calculateSpeed();
        
        this.emit('progress', {
          downloaded: this.downloaded,
          total: this.fileSize,
          progress: progress.toFixed(2),
          speed
        });
      });
      
      response.data.pipe(writer);
      
      return new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
      });
      
    } catch (error) {
      writer.end();
      throw error;
    }
  }

  async singleThreadDownload() {
    const filePath = path.join(this.savePath, this.fileName);
    const writer = fs.createWriteStream(filePath);
    
    try {
      const response = await axios({
        method: 'get',
        url: this.url,
        responseType: 'stream',
        timeout: 30000,
        httpsAgent: new (require('https').Agent)({
          rejectUnauthorized: false // 忽略 SSL 证书错误
        }),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': '*/*',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive'
        }
      });
      
      // 如果之前没有获取到文件大小，从响应头获取
      if (!this.fileSize) {
        this.fileSize = parseInt(response.headers['content-length'] || 0);
      }
      
      response.data.on('data', (chunk) => {
        if (this.pauseFlag) {
          response.data.destroy();
          writer.end();
          return;
        }
        
        this.downloaded += chunk.length;
        const speed = this.calculateSpeed();
        
        this.emit('progress', {
          downloaded: this.downloaded,
          total: this.fileSize || this.downloaded,
          progress: this.fileSize ? (this.downloaded / this.fileSize * 100).toFixed(2) : 0,
          speed
        });
      });
      
      response.data.pipe(writer);
      
      return new Promise((resolve, reject) => {
        writer.on('finish', () => {
          console.log('Download completed:', this.fileName, 'Size:', this.downloaded);
          
          // 检查是否实际下载了内容
          if (this.downloaded === 0) {
            const error = new Error('下载失败：服务器返回空内容（可能是 403/404 错误或链接已过期）');
            console.error(error.message);
            this.emit('error', error);
            
            // 删除空文件
            try {
              if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
              }
            } catch (e) {
              console.error('Failed to delete empty file:', e);
            }
            
            reject(error);
            return;
          }
          
          this.emit('complete', {
            fileName: this.fileName,
            fileSize: this.downloaded,
            duration: Date.now() - this.startTime
          });
          resolve();
        });
        writer.on('error', (err) => {
          console.error('Write error:', err);
          reject(err);
        });
        response.data.on('error', (err) => {
          console.error('Download error:', err);
          reject(err);
        });
      });
      
    } catch (error) {
      writer.end();
      console.error('Single thread download failed:', error.message);
      throw error;
    }
  }

  async mergeChunks() {
    const finalPath = path.join(this.savePath, this.fileName);
    const writer = fs.createWriteStream(finalPath);
    
    for (const chunk of this.chunks) {
      const data = fs.readFileSync(chunk.tempFile);
      writer.write(data);
      fs.unlinkSync(chunk.tempFile); // 删除临时文件
    }
    
    writer.end();
  }

  calculateSpeed() {
    const duration = (Date.now() - this.startTime) / 1000;
    return duration > 0 ? this.downloaded / duration : 0;
  }

  async pause() {
    this.pauseFlag = true;
    this.status = 'paused';
  }

  async resume() {
    this.pauseFlag = false;
    this.status = 'downloading';
    await this.multiThreadDownload();
  }

  async cancel() {
    this.pauseFlag = true;
    this.status = 'cancelled';
    
    // 删除所有临时文件
    this.chunks.forEach(chunk => {
      if (fs.existsSync(chunk.tempFile)) {
        fs.unlinkSync(chunk.tempFile);
      }
    });
  }
}

module.exports = DownloadTask;
