'use client';

import { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

export default function SearchBar({ onResult, onLoading }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [fetching, setFetching] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) return;

    setError('');
    setFetching(true);
    onLoading(true);
    onResult(null);

    try {
      const res = await fetch(`/api/extract?url=${encodeURIComponent(url.trim())}`);
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.error ?? 'Something went wrong');
      } else {
        onResult(json.data);
      }
    } catch {
      setError('Network error. Please try again.');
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
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste a YouTube link…"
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
          {fetching ? 'Loading…' : 'Search'}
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
