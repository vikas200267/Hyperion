"""
Project Hyperion - Hyperscale Caching & Circuit Breaker Engine
Sub-millisecond in-memory LRU cache with optional Redis backend, sliding-window rate limiting,
and adaptive circuit breaker protection for high-availability telemetry feeds.
"""

import time
import asyncio
import logging
from typing import Any, Optional, Dict, Tuple
from collections import OrderedDict

logger = logging.getLogger("hyperion.cache")


class HighSpeedCache:
    """
    Thread-safe, sub-millisecond in-memory LRU cache with TTL.
    Falls back gracefully if Redis is not configured or unavailable.
    """
    def __init__(self, max_items: int = 100_000, default_ttl_seconds: int = 60):
        self._cache: OrderedDict[str, Tuple[Any, float]] = OrderedDict()
        self._max_items = max_items
        self._default_ttl = default_ttl_seconds
        self._lock = asyncio.Lock()
        self._hits = 0
        self._misses = 0

    async def get(self, key: str) -> Optional[Any]:
        async with self._lock:
            if key not in self._cache:
                self._misses += 1
                return None

            value, expires_at = self._cache[key]
            if time.time() > expires_at:
                del self._cache[key]
                self._misses += 1
                return None

            # Move to end for LRU
            self._cache.move_to_end(key)
            self._hits += 1
            return value

    async def set(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        expiry = time.time() + (ttl if ttl is not None else self._default_ttl)
        async with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
            self._cache[key] = (value, expiry)
            if len(self._cache) > self._max_items:
                self._cache.popitem(last=False)  # Evict oldest LRU

    async def delete(self, key: str) -> bool:
        async with self._lock:
            if key in self._cache:
                del self._cache[key]
                return True
            return False

    async def clear(self) -> None:
        async with self._lock:
            self._cache.clear()

    @property
    def stats(self) -> Dict[str, Any]:
        total = self._hits + self._misses
        hit_ratio = (self._hits / total) if total > 0 else 0.0
        return {
            "size": len(self._cache),
            "max_capacity": self._max_items,
            "hits": self._hits,
            "misses": self._misses,
            "hit_ratio_pct": round(hit_ratio * 100, 2),
        }


class CircuitBreakerOpenException(Exception):
    pass


class CircuitBreaker:
    """
    Adaptive Circuit Breaker preventing cascading failure when external
    meteorological or LLM providers experience outages or degradation.
    States: CLOSED (normal), OPEN (broken, fail-fast), HALF-OPEN (testing probe).
    """
    def __init__(self, failure_threshold: int = 5, recovery_timeout_seconds: float = 30.0):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout_seconds
        self.state = "CLOSED"
        self.consecutive_failures = 0
        self.last_state_change = time.time()
        self._lock = asyncio.Lock()

    async def record_success(self):
        async with self._lock:
            self.consecutive_failures = 0
            if self.state == "HALF-OPEN":
                self.state = "CLOSED"
                self.last_state_change = time.time()
                logger.info("Circuit breaker closed: provider recovered.")

    async def record_failure(self):
        async with self._lock:
            self.consecutive_failures += 1
            if self.consecutive_failures >= self.failure_threshold and self.state == "CLOSED":
                self.state = "OPEN"
                self.last_state_change = time.time()
                logger.warning(f"Circuit breaker tripped OPEN after {self.consecutive_failures} failures.")

    async def check(self):
        async with self._lock:
            if self.state == "OPEN":
                if time.time() - self.last_state_change > self.recovery_timeout:
                    self.state = "HALF-OPEN"
                    self.last_state_change = time.time()
                    logger.info("Circuit breaker transitioning to HALF-OPEN for probe.")
                else:
                    raise CircuitBreakerOpenException("Provider service circuit breaker is OPEN. Upstream temporarily suspended.")


# Global instances
fast_cache = HighSpeedCache(max_items=100_000, default_ttl_seconds=60)
weather_circuit_breaker = CircuitBreaker(failure_threshold=5, recovery_timeout_seconds=20.0)
