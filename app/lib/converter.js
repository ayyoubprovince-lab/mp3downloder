import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import { logger } from './logger.js';
import { tempManager } from './temp.js';

const CONTENT_TYPES = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  mp4: 'video/mp4',
};

const FFMPEG_ARGS = {
  mp3: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2'],
  wav: ['-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2'],
  mp4: ['-c:v', 'libx264', '-c:a', 'aac', '-crf', '28', '-preset', 'veryfast'],
};

const MAX_FILE_SIZE = 200 * 1024 * 1024;

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://piped-api.garudalinux.org',
  'https://api.piped.projectsegfau.lt',
  'https://pipedapi.adminforge.de',
];

async function getStreamUrls(videoId) {
  for (const instance of PIPED_INSTANCES) {
    try {
      const res = await fetch(
        `${instance}/streams/${videoId}`,
        {
          signal: AbortSignal.timeout(12000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        }
      );

      if (!res.ok) continue;

      const data = await res.json();
      if (data.error) continue;

      const audioStreams = (data.audioStreams ?? [])
        .filter((s) => s?.url && s?.mimeType?.startsWith('audio/'))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      if (audioStreams.length) {
        logger.info({ instance, bitrate: audioStreams[0].bitrate }, 'stream obtained');
        return { audioUrl: audioStreams[0].url, bitrate: audioStreams[0].bitrate };
      }
    } catch {
      continue;
    }
  }

  throw new Error('All streaming sources are unavailable. Please try again later.');
}

function streamToWebReadable(nodeStream, signal) {
  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk) => {
        controller.enqueue(new Uint8Array(chunk));
      });
      nodeStream.on('end', () => {
        controller.close();
      });
      nodeStream.on('error', (err) => {
        controller.error(err);
      });
      signal?.addEventListener('abort', () => {
        nodeStream.destroy();
        controller.error(new Error('Stream aborted'));
      });
    },
  });
}

export async function convertAndStream(videoId, format, signal) {
  await tempManager.init();

  const { audioUrl, bitrate } = await getStreamUrls(videoId);
  logger.info({ videoId, format, bitrate }, 'stream obtained, starting conversion');

  const outputPath = tempManager.createPath(format);

  const ffmpegArgs = [
    '-y',
    '-headers', 'Referer: https://www.youtube.com/\r\nOrigin: https://www.youtube.com\r\n',
    '-i', audioUrl,
    ...FFMPEG_ARGS[format],
    '-f', format === 'mp3' ? 'mp3' : format === 'wav' ? 'wav' : 'mp4',
    outputPath,
  ];

  logger.debug({ ffmpegPath, args: ffmpegArgs.slice(0, 6).join(' ') }, 'ffmpeg spawn');

  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath, ffmpegArgs);
    let stderr = '';

    ff.stderr.on('data', (d) => { stderr += d.toString(); });

    const onAbort = () => { ff.kill('SIGKILL'); };
    signal?.addEventListener('abort', onAbort);

    const timer = setTimeout(() => {
      ff.kill('SIGKILL');
      reject(new Error('Conversion timed out (5 min limit)'));
    }, 300000);

    ff.on('error', (err) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      tempManager.cleanup(outputPath);
      reject(new Error(`FFmpeg failed to start: ${err.message}`));
    });

    ff.on('close', async (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      if (code !== 0 && code !== null) {
        logger.error({ code, stderr: stderr.slice(-500) }, 'ffmpeg conversion failed');
        await tempManager.cleanup(outputPath);
        return reject(new Error('FFmpeg conversion failed. The video may be unavailable.'));
      }

      try {
        const { stat } = await import('fs');
        const stats = await new Promise((res, rej) => stat(outputPath, (e, s) => e ? rej(e) : res(s)));

        if (stats.size > MAX_FILE_SIZE) {
          await tempManager.cleanup(outputPath);
          return reject(new Error(`Output file too large (${(stats.size / 1024 / 1024).toFixed(1)}MB). Max 200MB.`));
        }

        logger.info({ size: stats.size, format }, 'conversion complete');

        const { createReadStream } = await import('fs');
        const readStream = createReadStream(outputPath);

        readStream.on('close', () => {
          tempManager.cleanup(outputPath);
        });

        readStream.on('error', () => {
          tempManager.cleanup(outputPath);
        });

        resolve({
          stream: streamToWebReadable(readStream, signal),
          size: stats.size,
        });
      } catch (err) {
        await tempManager.cleanup(outputPath);
        reject(new Error(`Failed to read output: ${err.message}`));
      }
    });
  });
}

export function getContentType(format) {
  return CONTENT_TYPES[format] ?? 'application/octet-stream';
}

export function isValidFormat(format) {
  return Object.keys(CONTENT_TYPES).includes(format);
}
