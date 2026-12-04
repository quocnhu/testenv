import { NextRequest, NextResponse } from 'next/server';
import { backendUrl, proxyResponse } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

function targetFor(path: string[], search: string): string {
  return `${backendUrl()}/${path.join('/')}${search}`;
}

function proxyError(error: unknown): NextResponse {
  console.error('[api proxy] request failed', error);

  return NextResponse.json(
    {
      message:
        'Backend is unreachable. Check the API_URL environment variable on the Next.js server.',
    },
    { status: 502 },
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;

  try {
    const response = await fetch(targetFor(path, request.nextUrl.search), {
      method: 'GET',
      headers: { accept: '*/*' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });

    return await proxyResponse(response);
  } catch (error) {
    return proxyError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const contentType = request.headers.get('content-type') ?? '';

  try {
    let body: BodyInit;
    let headers: HeadersInit | undefined;

    if (contentType.includes('multipart/form-data')) {
      const incoming = await request.formData();
      const outgoing = new FormData();

      incoming.forEach((value, key) => {
        if (typeof value === 'string') {
          outgoing.append(key, value);
        } else {
          outgoing.append(key, value, value.name);
        }
      });

      body = outgoing;
    } else {
      body = await request.arrayBuffer();
      headers = { 'content-type': contentType || 'application/json' };
    }

    const response = await fetch(targetFor(path, request.nextUrl.search), {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });

    return await proxyResponse(response);
  } catch (error) {
    return proxyError(error);
  }
}
