import ytdlp from 'yt-dlp-exec';
import ffmpegPath from 'ffmpeg-static';
import { spawn } from 'child_process';
import { unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';

export const dynamic = 'force-dynamic';

function isValidVideoId(id) {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

const CONTENT_TYPES = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'video/webm',
  mp4: 'video/mp4',
};

// Use yt-dlp-exec (bundled binary) to get the direct stream URL — no PATH dependency
async function getYouTubeStreamUrl(videoId) {
  // ytdlp() returns stdout as a string when not JSON
  const result = await ytdlp(`https://www.youtube.com/watch?v=${videoId}`, {
    format: 'bestaudio[ext=webm]/bestaudio/best',
    g: true,           // print URL only, no download
    noPlaylist: true,
    socketTimeout: 30,
  });

  // result is the raw stdout string — may have multiple lines, take first
  const url = typeof result === 'string' ? result.split('\n')[0].trim() : null;
  if (!url) throw new Error('yt-dlp returned no stream URL');
  return url;
}

// Server-side FFmpeg conversion (ffmpeg must be on PATH, or use ffmpeg-static)
function convertWithFFmpeg(inputUrl, outputFile, format) {
  return new Promise((resolve, reject) => {
    const args = ['-y', '-i', inputUrl, '-t', '600'];

    if (format === 'mp3') {
      args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2');
    } else if (format === 'wav') {
      args.push('-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2');
    } else if (format === 'webm') {
      args.push('-c:v', 'libvpx', '-c:a', 'libopus', '-q:v', '5');
    } else if (format === 'mp4') {
      args.push('-c:v', 'libx264', '-c:a', 'aac', '-crf', '28');
    }

    args.push(outputFile);

    const ffmpegProcess = spawn(ffmpegPath, args);
    let stderr = '';

    ffmpegProcess.stderr.on('data', (d) => { stderr += d.toString(); });

    const timer = setTimeout(() => {
      ffmpegProcess.kill();
      reject(new Error('FFmpeg conversion timed out'));
    }, 300000);

    ffmpegProcess.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`FFmpeg failed (exit ${code}): ${stderr.slice(0, 300)}`));
      } else if (!existsSync(outputFile)) {
        reject(new Error('FFmpeg produced no output file'));
      } else {
        resolve();
      }
    });

    ffmpegProcess.on('error', (err) => {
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
      { error: 'Invalid format. Supported: mp3, wav, webm, mp4' },
      { status: 400 }
    );
  }

  const outputFile = path.join(
    os.tmpdir(),
    `mp3juice-${videoId}-${Date.now()}.${format}`
  );

  try {
    const streamUrl = await getYouTubeStreamUrl(videoId);
    await convertWithFFmpeg(streamUrl, outputFile, format);

    const { readFile } = await import('fs/promises');
    const buffer = await readFile(outputFile);

    unlink(outputFile).catch(() => {});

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
    unlink(outputFile).catch(() => {});
    return Response.json(
      { error: err?.message ?? 'Conversion failed' },
      { status: 500 }
    );
  }
}
