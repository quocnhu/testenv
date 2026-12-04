import { NextResponse } from 'next/server';
import { backendUrl, proxyResponse } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ name: string }> },
) {
  const { name } = await context.params;

  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
    return new NextResponse('File not found', { status: 404 });
  }

  try {
    const response = await fetch(
      `${backendUrl()}/drive/files/${encodeURIComponent(name)}`,
      {
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      },
    );

    return await proxyResponse(response);
  } catch (error) {
    console.error('[drive proxy] request failed', error);
    return NextResponse.json(
      {
        message:
          'Backend is unreachable. Check the API_URL environment variable on the Next.js server.',
      },
      { status: 502 },
    );
  }
}
