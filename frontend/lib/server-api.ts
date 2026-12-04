import { NextResponse } from 'next/server';

export function backendUrl(): string {
  const value = process.env.API_URL?.trim();

  if (!value) {
    throw new Error('Missing required environment variable: API_URL');
  }

  return value.replace(/\/+$/, '');
}

export async function proxyResponse(response: Response): Promise<NextResponse> {
  const body = await response.arrayBuffer();

  return new NextResponse(body, {
    status: response.status,
    headers: {
      'content-type':
        response.headers.get('content-type') ?? 'application/octet-stream',
      'cache-control': 'no-store',
    },
  });
}
