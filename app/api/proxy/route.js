import ytdl from '@distube/ytdl-core';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'child_process';
import { unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { createWriteStream } from 'fs';
import path from 'path';
import os from 'os';

export const dynamic = 'force-dynamic';

function isValidVideoId(id) {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

const CONTENT_TYPES = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  mp4: 'video/mp4',
};

const FFMPEG_ARGS = {
  mp3: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2'],
  wav: ['-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2'],
  mp4: ['-c:v', 'libx264', '-c:a', 'aac', '-crf', '28'],
};

/**
 * Download audio stream from YouTube via @distube/ytdl-core,
 * pipe through ffmpeg-static, write to a tmp file, return the buffer.
 */
function convertStream(videoId, format) {
  return new Promise((resolve, reject) => {
    const outputFile = path.join(os.tmpdir(), `mp3juice-${videoId}-${Date.now()}.${format}`);

    // ytdl stream — audio only, best quality
    const audioStream = ytdl(`https://www.youtube.com/watch?v=${videoId}`, {
      filter: 'audioonly',
      quality: 'highestaudio',
      requestOptions: {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
        },
      },
    });

    audioStream.on('error', (err) => reject(new Error(`ytdl error: ${err.message}`)));

    // Spawn ffmpeg, read from stdin, write to output file
    const ffmpegArgs = [
      '-y',
      '-i', 'pipe:0',          // read from stdin
      '-t', '600',              // max 10 min
      ...FFMPEG_ARGS[format],
      outputFile,
    ];

    const ff = spawn(ffmpegPath, ffmpegArgs);
    let stderr = '';
    ff.stderr.on('data', (d) => { stderr += d.toString(); });

    // Pipe ytdl → ffmpeg stdin
    audioStream.pipe(ff.stdin);

    // Handle ffmpeg stdin errors (e.g. ytdl closes early)
    ff.stdin.on('error', () => {});

    const timer = setTimeout(() => {
      ff.kill();
      reject(new Error('FFmpeg conversion timed out'));
    }, 280000); // 4m40s — under Vercel's 5min max

    ff.on('close', async (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(`FFmpeg failed (exit ${code}): ${stderr.slice(0, 300)}`));
      }
      if (!existsSync(outputFile)) {
        return reject(new Error('FFmpeg produced no output file'));
      }
      try {
        const { readFile } = await import('fs/promises');
        const buffer = await readFile(outputFile);
        unlink(outputFile).catch(() => {});
        resolve(buffer);
      } catch (e) {
        reject(e);
      }
    });

    ff.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to start ffmpeg: ${err.message}`));
    });
  });
}

export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const videoId = searchParams.get('videoId');
  const format = searchParams.get('format') ?? 'mp3';

  if (!videoId || !isValidVideoId(videoId)) {
    return Response.json({ error: 'Invalid or missing videoId' }, { status: 400 });
  }

  if (!Object.keys(CONTENT_TYPES).includes(format)) {
    return Response.json(
      { error: `Invalid format. Supported: ${Object.keys(CONTENT_TYPES).join(', ')}` },
      { status: 400 }
    );
  }

  try {
    const buffer = await convertStream(videoId, format);

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': CONTENT_TYPES[format],
        'Content-Disposition': `attachment; filename="${videoId}.${format}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[proxy error]', err?.message ?? err);
    return Response.json(
      { error: err?.message ?? 'Conversion failed' },
      { status: 500 }
    );
  }
}
