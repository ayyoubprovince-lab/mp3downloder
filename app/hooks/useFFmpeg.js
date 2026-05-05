'use client';

import { useRef, useState, useCallback } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

const FFMPEG_BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';

export function useFFmpeg() {
  const ffmpegRef = useRef(null);
  // Use a ref for loaded so convert() never reads a stale closure value
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);

  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    // Guard with refs — not state — to avoid stale closure issues
    if (loadedRef.current || loadingRef.current) return;

    loadingRef.current = true;
    setLoading(true);
    setError(null);

    try {
      const ffmpeg = new FFmpeg();
      ffmpegRef.current = ffmpeg;

      ffmpeg.on('progress', ({ progress: p }) => {
        setProgress(Math.round(Math.min(p, 1) * 100));
      });

      await ffmpeg.load({
        coreURL: await toBlobURL(`${FFMPEG_BASE}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${FFMPEG_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
      });

      // Update ref first (synchronous), then state (triggers re-render)
      loadedRef.current = true;
      setLoaded(true);
    } catch (err) {
      loadedRef.current = false;
      setError(err?.message ?? 'Failed to load FFmpeg. Check your connection and try again.');
      throw err;
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []); // no deps — reads from refs, not state

  const convert = useCallback(async (proxyUrl, bitrate = '192k') => {
    // Check ref, not state — always current, no stale closure
    if (!ffmpegRef.current || !loadedRef.current) {
      throw new Error('FFmpeg not loaded');
    }

    setProgress(0);
    setError(null);

    const ffmpeg = ffmpegRef.current;

    await ffmpeg.writeFile('input.webm', await fetchFile(proxyUrl));

    await ffmpeg.exec([
      '-i', 'input.webm',
      '-vn',
      '-c:a', 'libmp3lame',
      '-b:a', bitrate,
      '-ar', '44100',
      '-ac', '2',
      'output.mp3',
    ]);

    const data = await ffmpeg.readFile('output.mp3');

    await ffmpeg.deleteFile('input.webm').catch(() => {});
    await ffmpeg.deleteFile('output.mp3').catch(() => {});

    return URL.createObjectURL(new Blob([data.buffer], { type: 'audio/mpeg' }));
  }, []); // no deps — reads from refs only

  const unload = useCallback(() => {
    if (ffmpegRef.current) {
      ffmpegRef.current.terminate();
      ffmpegRef.current = null;
    }
    loadedRef.current = false;
    loadingRef.current = false;
    setLoaded(false);
    setProgress(0);
  }, []);

  return { load, convert, unload, loaded, loading, progress, error };
}
