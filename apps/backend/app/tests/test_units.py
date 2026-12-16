import time

from core.ratelimit import FailureLimiter
from core.security import hash_password, verify_password


def test_password_hash_roundtrip():
    h = hash_password("secret")
    assert h != "secret"
    assert verify_password("secret", h)
    assert not verify_password("other", h)


def test_failure_limiter_blocks_and_resets():
    lim = FailureLimiter(max_failures=2, window_seconds=60)
    lim.record_failure("k")
    assert not lim.is_blocked("k")
    lim.record_failure("k")
    assert lim.is_blocked("k")
    lim.reset("k")
    assert not lim.is_blocked("k")


def test_failure_limiter_window_expires():
    lim = FailureLimiter(max_failures=1, window_seconds=0)
    lim.record_failure("k")
    time.sleep(0.01)
    assert not lim.is_blocked("k")
