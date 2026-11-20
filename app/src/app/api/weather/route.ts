import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lat = searchParams.get('lat') || '25.7617';
    const lon = searchParams.get('lon') || '-80.1918';
    const action = searchParams.get('action');

    let endpoint = `/api/v1/weather?lat=${lat}&lon=${lon}`;
    if (action === 'history') {
      const location = searchParams.get('location') || `${lat},${lon}`;
      const limit = searchParams.get('limit') || '20';
      endpoint = `/api/v1/weather/history?location=${encodeURIComponent(location)}&limit=${limit}`;
    }

    const res = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'UNAVAILABLE',
        source: 'ERROR',
        error: error?.message || 'Weather backend service unreachable',
        wind_speed: 0,
        temperature: 0,
        confidence: 0,
        timestamp: Math.floor(Date.now() / 1000)
      },
      { status: 503 }
    );
  }
}
