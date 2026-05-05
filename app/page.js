'use client';

import { useState } from 'react';
import SearchBar from '@/app/components/SearchBar';
import ResultCard from '@/app/components/ResultCard';
import SkeletonCard from '@/app/components/SkeletonCard';
import { Music2 } from 'lucide-react';

export default function Home() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  return (
    <main className="flex min-h-screen flex-col items-center bg-zinc-50 px-4 py-16 dark:bg-zinc-950">
      {/* Hero */}
      <div className="mb-10 flex flex-col items-center gap-3 text-center">
        <div className="flex items-center gap-2 text-red-600">
          <Music2 className="h-8 w-8" />
          <span className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            MP3Juice
          </span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-4xl">
          Free MP3 Converter
        </h1>
        <h2 className="max-w-md text-base text-zinc-500 dark:text-zinc-400">
          Convert YouTube videos to high-quality MP3 — 100% free, no signup, processed in your browser.
        </h2>
      </div>

      {/* Search */}
      <SearchBar onResult={setResult} onLoading={setLoading} />

      {/* Results */}
      <div className="mt-8 w-full max-w-2xl">
        {loading && <SkeletonCard />}
        {!loading && result && <ResultCard result={result} />}
      </div>

      {/* SEO content */}
      <section className="mt-16 w-full max-w-2xl text-center">
        <h2 className="mb-3 text-lg font-semibold text-zinc-800 dark:text-zinc-200">
          How to convert YouTube to MP3
        </h2>
        <ol className="space-y-1 text-sm text-zinc-500 dark:text-zinc-400">
          <li>1. Paste a YouTube video URL in the search bar above.</li>
          <li>2. Choose your preferred quality (128kbps, 192kbps, or 320kbps).</li>
          <li>3. Click "Convert to MP3" and wait for the browser to process it.</li>
          <li>4. Hit "Download MP3" — no server upload, fully private.</li>
        </ol>
      </section>
    </main>
  );
}
