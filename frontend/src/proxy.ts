import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const actionId = request.headers.get('next-action');

  // Next.js 16 emits 42-character hex IDs for Server Actions.
  if (request.method === 'POST' && actionId !== null && !/^[\da-f]{42}$/i.test(actionId)) {
    return new NextResponse(null, { status: 400 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    {
      source: '/((?!api/|_next/).*)',
      has: [{ type: 'header', key: 'next-action' }],
    },
  ],
};
