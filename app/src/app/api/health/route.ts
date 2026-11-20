import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function GET(request: NextRequest) {
  try {
    const res = await fetch(`${BACKEND_URL}/health`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      cache: 'no-store',
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'offline',
        error: error?.message || 'Backend service unreachable',
        components: {
          database: 'unreachable',
          weather_service: 'unreachable',
          agents: { meteorologist: 'offline', auditor: 'offline', arbiter: 'offline' }
        }
      },
      { status: 503 }
    );
  }
}
