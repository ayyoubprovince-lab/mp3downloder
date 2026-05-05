export const dynamic = 'force-dynamic';

function extractVideoId(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'youtu.be') {
      return parsed.pathname.slice(1).split('?')[0] || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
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
      { error: 'Invalid YouTube URL. Please provide a valid YouTube link.' },
      { status: 400 }
    );
  }

  try {
    // YouTube oEmbed — public API, no key, no bot detection
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, next: { revalidate: 3600 } }
    );

    if (!oembedRes.ok) {
      return Response.json(
        { error: 'Unable to fetch video information. Video may be unavailable or private.' },
        { status: 404 }
      );
    }

    const oembed = await oembedRes.json();

    // noembed for duration — optional, don't fail if unavailable
    let duration = 0;
    try {
      const noembedRes = await fetch(
        `https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`,
        { next: { revalidate: 3600 } }
      );
      if (noembedRes.ok) {
        const noembed = await noembedRes.json();
        if (noembed.duration) duration = parseInt(noembed.duration, 10);
      }
    } catch {
      // duration is optional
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
        url: `/api/proxy?videoId=${videoId}`,
      },
    });
  } catch (err) {
    console.error('[extract error]', err?.message ?? err);
    return Response.json(
      { error: 'Failed to fetch video info. Please try again.' },
      { status: 500 }
    );
  }
}
