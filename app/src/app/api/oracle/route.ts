import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const subpath = searchParams.get('action') === 'health' ? '/health' : '/api/v1/oracle/status';
    
    const res = await fetch(`${BACKEND_URL}${subpath}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Oracle backend error' }));
      return NextResponse.json(err, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      {
        status: 'offline',
        phase: 6,
        error: error?.message || 'Oracle service unavailable',
        timestamp: new Date().toISOString()
      },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    // Route to /trigger if explicit or manual trigger fields provided
    let endpoint = '/api/v1/oracle/run';
    if (action === 'trigger' || (body.wind_speed !== undefined && body.latitude === undefined)) {
      endpoint = '/api/v1/oracle/trigger';
    } else if (action === 'initialize') {
      endpoint = '/api/v1/oracle/initialize';
    }

    const res = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    // If response is from /run, flatten decision so callers (like useOracle) get direct fields
    if (data.decision) {
      return NextResponse.json({
        ...data.decision,
        observation: data.observation,
        audit: data.audit,
        status: data.status,
        timestamp: data.decision.measurement_time ? new Date(data.decision.measurement_time).toISOString() : new Date().toISOString()
      });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error('Oracle route error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to execute oracle request' },
      { status: 500 }
    );
  }
}
