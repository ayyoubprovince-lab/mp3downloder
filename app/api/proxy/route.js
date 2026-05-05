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
  mp4: 'video/mp4',
};

const FFMPEG_ARGS = {
  mp3: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', '-ac', '2'],
  wav: ['-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2'],
  mp4: ['-c:v', 'libx264', '-c:a', 'aac', '-crf', '28'],
};

// Public Invidious instances — open-source YouTube frontend, no bot detection
const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.privacyredirect.com',
  'https://yt.cdaut.de',
];

/**
 * Fetch the best audio stream URL from Invidious API.
 * Falls through instances until one responds.
 */
async function getAudioStreamUrl(videoId) {
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const res = await fetch(`${instance}/api/v1/videos/${videoId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) continue;

      const data = await res.json();

      // adaptiveFormats has audio-only streams; sort by bitrate descending
      const audioStreams = (data.adaptiveFormats ?? [])
        .filter((f) => f.type?.startsWith('audio/') && f.url);

      if (audioStreams.length === 0) continue;

      audioStreams.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      return audioStreams[0].url;
    } catch {
      // try next instance
    }
  }
  throw new Error('All Invidious instances failed. Try again later.');
}

/**
 * Fetch the audio stream URL and pipe it through ffmpeg-static.
 * Returns the converted file as a Buffer.
 */
function convertFromUrl(streamUrl, format) {
  return new Promise((resolve, reject) => {
    const outputFile = path.join(os.tmpdir(), `mp3juice-${Date.now()}.${format}`);

    const args = [
      '-y',
      '-i', streamUrl,   // ffmpeg fetches the URL directly
      '-t', '600',
      ...FFMPEG_ARGS[format],
      outputFile,
    ];

    const ff = spawn(ffmpegPath, args);
    let stderr = '';
    ff.stderr.on('data', (d) => { stderr += d.toString(); });

    const timer = setTimeout(() => {
      ff.kill();
      reject(new Error('FFmpeg conversion timed out'));
    }, 280000);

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
    const streamUrl = await getAudioStreamUrl(videoId);
    const buffer = await convertFromUrl(streamUrl, format);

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
