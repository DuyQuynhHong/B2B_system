import type { NextRequest } from 'next/server';
import { proxyRequest } from '@/lib/api/proxy';

export const runtime = 'nodejs';

async function handler(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;

  return proxyRequest(request, path);
}

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
