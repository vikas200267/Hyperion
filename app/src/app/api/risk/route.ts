import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const payload = {
      policy_type: body.policy_type || body.type || 'hurricane',
      coverage: Number(body.coverage || 500),
      latitude: Number(body.latitude ?? body.location_lat ?? 25.7617),
      longitude: Number(body.longitude ?? body.location_lon ?? -80.1918),
      threshold: Number(body.threshold ?? 25.0),
    };

    const res = await fetch(`${BACKEND_URL}/api/v1/risk/assess`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    // Backend returns { status: "success", data: { premium, risk_score, breakdown, ... } }
    return NextResponse.json(data.data || data);
  } catch (error: any) {
    // Deterministic fallback if backend is offline
    const body = await request.clone().json().catch(() => ({}));
    const coverage = Number(body.coverage || 500);
    const baseRate = 0.045;
    const premium = Math.round(coverage * baseRate * 100) / 100;

    return NextResponse.json({
      policy_type: body.policy_type || 'hurricane',
      coverage,
      premium: Math.max(premium, 20),
      risk_score: 0.42,
      risk_zone: 'ATLANTIC_COASTAL',
      approved: true,
      breakdown: {
        base_rate: baseRate,
        location_factor: 1.0,
        season_factor: 1.0,
        coverage_factor: 1.0,
        threshold_factor: 1.0,
      },
      warning: 'Computed via deterministic client fallback (backend offline)',
    });
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const policy_type = searchParams.get('type') || 'hurricane';
  const coverage = Number(searchParams.get('coverage') || 500);
  const latitude = Number(searchParams.get('lat') || 25.7617);
  const longitude = Number(searchParams.get('lon') || -80.1918);
  const threshold = Number(searchParams.get('threshold') || 25.0);

  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/risk/assess`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ policy_type, coverage, latitude, longitude, threshold }),
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data.data || data, { status: res.status });
  } catch (error: any) {
    return NextResponse.json({
      policy_type,
      coverage,
      premium: Math.round(coverage * 0.045 * 100) / 100,
      risk_score: 0.42,
      approved: true
    });
  }
}
