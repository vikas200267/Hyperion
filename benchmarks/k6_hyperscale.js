import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    hyperscale_burst: {
      executor: 'ramping-arrival-rate',
      startRate: 1000,
      timeUnit: '1s',
      preAllocatedVUs: 2000,
      maxVUs: 20000,
      stages: [
        { duration: '5s', target: 10000 },  // Ramp to 10k req/s
        { duration: '10s', target: 50000 }, // Ramp to 50k req/s burst
        { duration: '5s', target: 1000 },   // Cool down
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<200', 'p(99)<500'], // 95% of requests must complete below 200ms
    http_req_failed: ['rate<0.001'],               // Error rate < 0.1%
  },
};

const BASE_URL = __ENV.TARGET_URL || 'http://localhost:8000';

export default function () {
  const endpoints = [
    { url: `${BASE_URL}/api/v1/climate/threats`, method: 'GET' },
    { url: `${BASE_URL}/health`, method: 'GET' },
    {
      url: `${BASE_URL}/api/v1/climate/telemetry/burst-ingest`,
      method: 'POST',
      body: JSON.stringify({
        location_id: `station_k6_${__VU}`,
        wind_speed: 26.5,
        timestamp: Date.now(),
      }),
      params: { headers: { 'Content-Type': 'application/json' } },
    },
  ];

  const ep = endpoints[Math.floor(Math.random() * endpoints.length)];

  let res;
  if (ep.method === 'GET') {
    res = http.get(ep.url);
  } else {
    res = http.post(ep.url, ep.body, ep.params);
  }

  check(res, {
    'status is 200': (r) => r.status === 200,
  });
}
