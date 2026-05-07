import { conversionQueue } from '@/app/lib/queue.js';
import { convertAndStream, getContentType, isValidFormat } from '@/app/lib/converter.js';
import { logger } from '@/app/lib/logger.js';

export const dynamic = 'force-dynamic';

const RATE_LIMIT_WINDOW = 60_000;
const RATE_LIMIT_MAX = 10;
const requestTimestamps = new Map();

function isValidVideoId(id) {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

function checkRateLimit(ip) {
  const now = Date.now();
  const timestamps = requestTimestamps.get(ip) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW);

  if (recent.length >= RATE_LIMIT_MAX) {
    return false;
  }

  recent.push(now);
  requestTimestamps.set(ip, recent);
  return true;
}

function getClientIp(request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'
  );
}

export async function GET(request) {
  const { searchParams } = request.nextUrl;
  const videoId = searchParams.get('videoId');
  const format = searchParams.get('format') ?? 'mp3';
  const clientIp = getClientIp(request);

  if (!videoId || !isValidVideoId(videoId)) {
    return Response.json({ error: 'Invalid or missing videoId' }, { status: 400 });
  }

  if (!isValidFormat(format)) {
    return Response.json(
      { error: `Invalid format. Supported: mp3, wav, mp4` },
      { status: 400 }
    );
  }

  if (!checkRateLimit(clientIp)) {
    logger.warn({ ip: clientIp }, 'rate limit exceeded');
    return Response.json(
      { error: 'Too many requests. Please wait a minute before trying again.' },
      { status: 429 }
    );
  }

  const queueStats = conversionQueue.getStats();
  if (queueStats.queued >= 10) {
    logger.warn({ stats: queueStats }, 'queue full');
    return Response.json(
      { error: 'Server is busy. Please try again in a moment.' },
      { status: 503 }
    );
  }

  const controller = new AbortController();
  request.signal?.addEventListener('abort', () => controller.abort());

  const timeout = setTimeout(() => controller.abort(), 310_000);

  try {
    const { stream, size } = await conversionQueue.enqueue(async () =>
      convertAndStream(videoId, format, controller.signal)
    );

    clearTimeout(timeout);

    logger.info({ videoId, format, size, ip: clientIp }, 'conversion served');

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': getContentType(format),
        'Content-Disposition': `attachment; filename="${videoId}.${format}"`,
        'Content-Length': String(size),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    clearTimeout(timeout);

    if (err?.name === 'AbortError' || err?.message === 'Stream aborted') {
      return Response.json({ error: 'Request cancelled' }, { status: 499 });
    }

    logger.error({ videoId, format, error: err?.message }, 'conversion failed');
    return Response.json({ error: err?.message ?? 'Conversion failed' }, { status: 500 });
  }
}
