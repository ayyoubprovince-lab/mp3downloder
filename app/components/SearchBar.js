'use client';

import { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

function isValidYouTubeUrl(input) {
  const trimmed = input.trim();
  if (!trimmed) return false;

  const url = trimmed.includes('://') ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(url);
    const isYouTube =
      parsed.hostname === 'youtu.be' ||
      parsed.hostname === 'youtube.com' ||
      parsed.hostname === 'www.youtube.com' ||
      parsed.hostname === 'm.youtube.com';

    if (!isYouTube) return false;

    if (parsed.hostname === 'youtu.be') {
      return /^[a-zA-Z0-9_-]{11}$/.test(parsed.pathname.slice(1).split(/[?&]/)[0]);
    }

    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.searchParams.get('v')) return true;
      if (/\/(shorts|embed|v)\/[a-zA-Z0-9_-]{11}/.test(parsed.pathname)) return true;
    }

    return false;
  } catch {
    return false;
  }
}

export default function SearchBar({ onResult, onLoading }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [fetching, setFetching] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;

    if (!isValidYouTubeUrl(trimmed)) {
      setError('Please enter a valid YouTube URL (e.g. https://youtube.com/watch?v=...)');
      return;
    }

    setError('');
    setFetching(true);
    onLoading(true);
    onResult(null);

    const targetUrl = trimmed.includes('://') ? trimmed : `https://${trimmed}`;

    try {
      const res = await fetch(`/api/extract?url=${encodeURIComponent(targetUrl)}`);
      let json;
      try {
        json = await res.json();
      } catch {
        throw new Error('Invalid server response');
      }

      if (!res.ok || !json.success) {
        setError(json.error ?? 'Something went wrong');
      } else {
        onResult(json.data);
      }
    } catch (err) {
      setError(err?.message ?? 'Network error. Please try again.');
    } finally {
      setFetching(false);
      onLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl">
      <div className="flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-3 shadow-sm focus-within:ring-2 focus-within:ring-red-500 dark:border-zinc-700 dark:bg-zinc-900">
        <Search className="h-5 w-5 shrink-0 text-zinc-400" />
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste a YouTube link (e.g. https://youtube.com/watch?v=...)"
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400 dark:text-zinc-100"
          aria-label="YouTube URL"
          required
        />
        <button
          type="submit"
          disabled={fetching}
          className="flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
        >
          {fetching && <Loader2 className="h-4 w-4 animate-spin" />}
          {fetching ? 'Loading...' : 'Search'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-red-500">
          {error}
        </p>
      )}
    </form>
  );
}
