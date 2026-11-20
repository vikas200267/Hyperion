import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const queryString = searchParams.toString();
    const targetUrl = queryString
      ? `${BACKEND_URL}/api/v1/treasury/transactions?${queryString}`
      : `${BACKEND_URL}/api/v1/treasury/transactions`;

    const res = await fetch(targetUrl, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ([]));
    return NextResponse.json(data, { status: res.status });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Transaction list fetch error' }, { status: 500 });
  }
}
