import { logger } from './logger.js';

export class ConversionQueue {
  constructor(maxConcurrent = 2) {
    this.maxConcurrent = maxConcurrent;
    this.active = 0;
    this.waiting = [];
  }

  async enqueue(fn) {
    if (this.active >= this.maxConcurrent) {
      logger.info({ active: this.active, queued: this.waiting.length }, 'conversion queued');
      await new Promise((resolve) => this.waiting.push(resolve));
    }

    this.active++;
    logger.info({ active: this.active }, 'conversion started');

    try {
      return await fn();
    } finally {
      this.active--;
      this._drain();
    }
  }

  getStats() {
    return { active: this.active, queued: this.waiting.length, maxConcurrent: this.maxConcurrent };
  }

  _drain() {
    if (this.waiting.length > 0 && this.active < this.maxConcurrent) {
      const next = this.waiting.shift();
      next();
    }
  }
}

export const conversionQueue = new ConversionQueue(2);
