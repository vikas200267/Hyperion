import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { policy_id, value, threshold, condition = '>', proof_data } = body;

    const reasons: string[] = [];
    const val = Number(value);
    const thresh = Number(threshold);

    // Deterministic validation based on parametric criteria
    const conditionMet = condition === '>' ? val >= thresh : val <= thresh;

    if (!conditionMet) {
      reasons.push(
        `Reported condition (${val}) did not reach the policy trigger threshold (${thresh})`
      );
    }

    if (!proof_data || String(proof_data).trim().length < 5) {
      reasons.push('Insufficient telemetry proof data provided for claim adjudication');
    }

    // Check backend policy status if policy_id provided
    if (policy_id) {
      try {
        const policyRes = await fetch(`${BACKEND_URL}/api/v1/policies/${policy_id}`);
        if (policyRes.ok) {
          const policy = await policyRes.json();
          if (policy.status !== 'active') {
            reasons.push(`Policy status is '${policy.status}', but must be 'active' to claim`);
          }
        }
      } catch (err) {
        // Backend check optional if offline
      }
    }

    const approved = reasons.length === 0;

    return NextResponse.json({
      approved,
      status: approved ? 'APPROVED' : 'REJECTED',
      reasons,
      timestamp: new Date().toISOString(),
      validation_method: 'DETERMINISTIC_PARAMETRIC_ORACLE'
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to validate claim' },
      { status: 500 }
    );
  }
}
