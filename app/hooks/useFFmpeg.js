'use client';

import { useCallback, useRef, useEffect } from 'react';

const MAX_RETRIES = 2;

export function useFFmpeg() {
  const abortControllerRef = useRef(null);
  const blobUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const convert = useCallback(async (videoId, format = 'mp3', onProgress = () => {}) => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    const attempt = async (tries) => {
      if (tries > 0) {
        onProgress(`Retrying (${tries}/${MAX_RETRIES})...`);
        await new Promise((r) => setTimeout(r, Math.min(1000 * Math.pow(2, tries - 1), 5000)));
      }

      onProgress(tries === 0 ? 'Fetching video info...' : `Retrying (${tries}/${MAX_RETRIES})...`);

      const res = await fetch(
        `/api/proxy?videoId=${encodeURIComponent(videoId)}&format=${encodeURIComponent(format)}`,
        {
          signal: abortControllerRef.current.signal,
          headers: { Accept: 'application/octet-stream' },
        }
      );

      if (!res.ok) {
        let msg;
        try {
          const json = await res.json();
          msg = json.error || `Server error ${res.status}`;
        } catch {
          msg = `Server error ${res.status}`;
        }

        if ((res.status >= 500 || res.status === 429) && tries < MAX_RETRIES) {
          return attempt(tries + 1);
        }
        throw new Error(msg);
      }

      onProgress('Downloading...');

      const blob = await res.blob();
      if (blob.size === 0) throw new Error('Received empty file');

      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;

      onProgress('Done!');
      return { blob, url, size: blob.size };
    };

    return attempt(0);
  }, []);

  const cancel = useCallback(() => {
    abortControllerRef.current?.abort();
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  const revokeUrl = useCallback((url) => {
    if (url && url === blobUrlRef.current) {
      URL.revokeObjectURL(url);
      blobUrlRef.current = null;
    }
  }, []);

  return { convert, cancel, revokeUrl };
}
