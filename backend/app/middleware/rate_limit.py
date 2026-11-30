"""
Project Hyperion - In-Memory Rate Limiting Middleware
Simple token-bucket per client IP. No external dependencies.
"""

import time
from collections import defaultdict
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Token-bucket rate limiter keyed by client IP.
    Defaults: 60 requests per minute per IP.
    WebSocket upgrade requests and health checks are exempt.
    """

    def __init__(self, app, max_requests: int = 60, window_seconds: int = 60, max_tracked_ips: int = 10_000):
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.max_tracked_ips = max_tracked_ips
        self._buckets: dict[str, list[float]] = defaultdict(list)
        self._last_eviction = time.monotonic()

    def _evict_stale(self, now: float) -> None:
        if now - self._last_eviction < self.window_seconds and len(self._buckets) < self.max_tracked_ips:
            return
        self._last_eviction = now
        cutoff = now - self.window_seconds
        stale = [ip for ip, b in self._buckets.items() if not b or b[-1] < cutoff]
        for ip in stale:
            del self._buckets[ip]
        # Hard cap: drop oldest entries if still over limit
        while len(self._buckets) >= self.max_tracked_ips:
            oldest_ip = next(iter(self._buckets))
            del self._buckets[oldest_ip]

    def _get_client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    def _cleanup_bucket(self, bucket: list[float], now: float) -> list[float]:
        cutoff = now - self.window_seconds
        # Find first entry within window (bucket is sorted chronologically)
        i = 0
        while i < len(bucket) and bucket[i] < cutoff:
            i += 1
        return bucket[i:]

    async def dispatch(self, request: Request, call_next) -> Response:
        # Exempt health checks, docs, WebSocket upgrades, and hyperscale telemetry ingestion
        path = request.url.path
        if path in ("/health", "/", "/docs", "/redoc", "/openapi.json", "/api/v1/climate/telemetry/burst-ingest"):
            return await call_next(request)
        if request.headers.get("upgrade", "").lower() == "websocket":
            return await call_next(request)

        client_ip = self._get_client_ip(request)
        now = time.monotonic()
        self._evict_stale(now)

        bucket = self._cleanup_bucket(self._buckets[client_ip], now)
        self._buckets[client_ip] = bucket

        if len(bucket) >= self.max_requests:
            retry_after = int(self.window_seconds - (now - bucket[0])) + 1
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"Rate limit exceeded. Max {self.max_requests} requests per {self.window_seconds}s.",
                    "retry_after_seconds": retry_after,
                },
                headers={"Retry-After": str(retry_after)},
            )

        bucket.append(now)
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.max_requests)
        response.headers["X-RateLimit-Remaining"] = str(max(0, self.max_requests - len(bucket)))
        return response
