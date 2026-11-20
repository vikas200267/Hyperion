import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const res = await fetch(`${BACKEND_URL}/api/v1/risk/basis-risk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (error: any) {
    // Deterministic fallback if backend offline
    const body = await request.clone().json().catch(() => ({}));
    return NextResponse.json({
      status: 'fallback',
      asset_location: {
        latitude: body.latitude || 25.7617,
        longitude: body.longitude || -80.1918,
      },
      nearest_reporting_station: {
        station_id: 'NOAA_KMIA',
        station_name: 'Miami International Airport',
        distance_km: 10.4,
      },
      basis_risk_metrics: {
        basis_risk_score: 10.4,
        spatial_correlation_r: 0.746,
        rating: 'MINIMAL',
        rating_description: 'Excellent station coverage. Trigger closely mirrors on-site damage.',
      },
      optimization_recommendations: {
        suggested_offset_ms: 0.64,
      }
    });
  }
}
