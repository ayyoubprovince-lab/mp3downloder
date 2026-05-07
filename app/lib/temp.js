import os from 'os';
import path from 'path';
import { unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { logger } from './logger.js';

class TempFileManager {
  constructor() {
    this.dir = path.join(os.tmpdir(), 'mp3juice-temp');
    this.tracked = new Set();
  }

  async init() {
    const { mkdir } = await import('fs/promises');
    await mkdir(this.dir, { recursive: true });
  }

  createPath(format) {
    const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${format}`;
    const filePath = path.join(this.dir, filename);
    this.tracked.add(filePath);
    return filePath;
  }

  async cleanup(filePath) {
    if (!filePath) return;
    this.tracked.delete(filePath);
    try {
      if (existsSync(filePath)) {
        await unlink(filePath);
        logger.debug({ file: filePath }, 'temp file deleted');
      }
    } catch {
    }
  }

  async cleanupAll() {
    const paths = [...this.tracked];
    this.tracked.clear();
    await Promise.allSettled(paths.map((p) => this.cleanup(p)));
  }
}

export const tempManager = new TempFileManager();
