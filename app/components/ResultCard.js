'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Download, Music, Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useFFmpeg } from '@/app/hooks/useFFmpeg';

function formatDuration(totalSeconds) {
  if (!totalSeconds) return '';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function ResultCard({ result }) {
  const { title, thumbnail, thumbnailFallback, duration, author, videoId } = result;
  const { convert, cancel, revokeUrl } = useFFmpeg();

  const [status, setStatus] = useState('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [convertError, setConvertError] = useState('');
  const [downloadUrl, setDownloadUrl] = useState(null);
  const [downloadFilename, setDownloadFilename] = useState('');
  const [format, setFormat] = useState('mp3');
  const [imgSrc, setImgSrc] = useState(thumbnail);

  useEffect(() => {
    return () => {
      if (downloadUrl) revokeUrl(downloadUrl);
    };
  }, [downloadUrl, revokeUrl]);

  async function handleConvert() {
    if (downloadUrl) {
      revokeUrl(downloadUrl);
      setDownloadUrl(null);
    }

    setStatus('loading');
    setConvertError('');
    setStatusMsg('Starting...');

    try {
      const { url, size } = await convert(videoId, format, (msg) => setStatusMsg(msg));
      const safeName = title.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
      setDownloadFilename(`${safeName}.${format}`);
      setDownloadUrl(url);
      setStatus('done');
      setStatusMsg(`${(size / 1024 / 1024).toFixed(1)}MB ready`);
    } catch (err) {
      if (err?.name === 'AbortError') {
        setStatus('idle');
        setStatusMsg('');
        return;
      }
      setConvertError(err?.message ?? 'Conversion failed. Try again.');
      setStatus('error');
    }
  }

  function handleCancel() {
    cancel();
    setStatus('idle');
    setStatusMsg('');
  }

  const isConverting = status === 'loading';

  return (
    <article className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      <div className="flex gap-4">
        <div className="relative h-24 w-40 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
          <Image
            src={imgSrc}
            alt=""
            fill
            className="object-cover"
            sizes="160px"
            onError={() => setImgSrc(thumbnailFallback)}
          />
        </div>

        <div className="flex flex-1 flex-col gap-1 min-w-0">
          <h2 className="line-clamp-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {title}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {author}{duration ? ` \u00B7 ${formatDuration(duration)}` : ''}
          </p>

          <div className="mt-2 flex items-center gap-2">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">Format:</span>
            {['mp3', 'wav', 'mp4'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => { setFormat(f); setStatus('idle'); setDownloadUrl(null); }}
                disabled={isConverting}
                className={`rounded-full px-3 py-0.5 text-xs font-medium uppercase transition ${
                  format === f
                    ? 'bg-red-600 text-white'
                    : 'border border-zinc-300 text-zinc-600 hover:border-red-400 dark:border-zinc-600 dark:text-zinc-300'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {isConverting && (
            <div className="mt-2 flex items-center gap-2" role="status" aria-live="polite">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500 shrink-0" />
              <p className="text-xs text-zinc-500">{statusMsg}</p>
            </div>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            {status !== 'done' && (
              <button
                type="button"
                onClick={handleConvert}
                disabled={isConverting}
                className="flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {isConverting
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <Music className="h-3.5 w-3.5" />
                }
                {isConverting ? 'Converting...' : `Convert to ${format.toUpperCase()}`}
              </button>
            )}

            {isConverting && (
              <button
                type="button"
                onClick={handleCancel}
                className="flex items-center gap-1 rounded-full border border-zinc-300 px-3 py-1.5 text-xs text-zinc-600 transition hover:border-red-400 hover:text-red-600 dark:border-zinc-600 dark:text-zinc-400"
              >
                <X className="h-3 w-3" /> Cancel
              </button>
            )}

            {status === 'done' && downloadUrl && (
              <a
                href={downloadUrl}
                download={downloadFilename}
                className="flex items-center gap-1.5 rounded-full bg-green-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-green-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download {format.toUpperCase()}
              </a>
            )}
          </div>

          {status === 'done' && (
            <p className="flex items-center gap-1 text-xs text-green-600">
              <CheckCircle2 className="h-3.5 w-3.5" /> Ready to download
            </p>
          )}
          {convertError && (
            <p className="flex items-center gap-1 text-xs text-red-500">
              <AlertCircle className="h-3.5 w-3.5" /> {convertError}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
