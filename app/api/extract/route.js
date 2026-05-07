import { logger } from '@/app/lib/logger.js';

export const dynamic = 'force-dynamic';

function extractVideoId(url) {
  try {
    if (!url.includes('://')) url = 'https://' + url;
    const parsed = new URL(url);
    if (parsed.hostname === 'youtu.be') {
      return parsed.pathname.slice(1).split(/[?&]/)[0] || null;
    }
    if (parsed.hostname.includes('youtube.com') || parsed.hostname.includes('m.youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const match = parsed.pathname.match(/\/(shorts|embed|v)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[2];
    }
  } catch {
    return null;
  }
  return null;
}

function isValidVideoId(id) {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const url = searchParams.get('url');

  if (!url) {
    return Response.json({ error: 'Missing url parameter' }, { status: 400 });
  }

  const videoId = extractVideoId(url);

  if (!videoId || !isValidVideoId(videoId)) {
    return Response.json(
      { error: 'Invalid YouTube URL. Paste a full link like https://youtube.com/watch?v=...' },
      { status: 400 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        next: { revalidate: 3600 },
        signal: controller.signal,
      }
    );

    clearTimeout(timer);

    if (!oembedRes.ok) {
      return Response.json(
        { error: 'Video not found or is unavailable.' },
        { status: 404 }
      );
    }

    const oembed = await oembedRes.json();

    let duration = 0;
    try {
      const noembedController = new AbortController();
      const noembedTimer = setTimeout(() => noembedController.abort(), 10000);

      const noembedRes = await fetch(
        `https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`,
        { next: { revalidate: 3600 }, signal: noembedController.signal }
      );

      clearTimeout(noembedTimer);

      if (noembedRes.ok) {
        const noembed = await noembedRes.json();
        if (noembed.duration) duration = parseInt(noembed.duration, 10);
      }
    } catch {
    }

    return Response.json({
      success: true,
      data: {
        title: oembed.title,
        thumbnail: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
        thumbnailFallback: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        duration,
        author: oembed.author_name ?? '',
        videoId,
      },
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      return Response.json({ error: 'Request timed out. Please try again.' }, { status: 504 });
    }
    logger.error({ error: err?.message, videoId }, 'extract failed');
    return Response.json(
      { error: 'Failed to fetch video info. Please try again.' },
      { status: 500 }
    );
  }
}
