"""Reference model (test oracle) of the 50 MB total image size rule.

Story text: "Total image size limit is 50 MB per document. If the total exceeds
this, the system processes only the first images up to the limit. Additional
images are silently ignored."

The sentence leaves three decisions open, and each one changes the expected
result of a boundary test:

* unit      - "binary"  : 50 MB = 50 * 1024 * 1024 = 52,428,800 bytes
              "decimal" : 50 MB = 50 * 1000 * 1000 = 50,000,000 bytes
* policy    - "stop"    : the first image that does not fit and every image
                          after it are dropped ("only the first images")
              "skip"    : an image that does not fit is dropped, later images
                          that still fit are processed
* inclusive - True      : a total exactly equal to the limit is allowed
              False     : the total must stay strictly below the limit

The documented working assumption (A2 in the submission document) is
decimal + stop + inclusive: 50 MB = 50,000,000 bytes, the first image that
would cross the limit and every image after it are dropped, and a total of
exactly 50,000,000 bytes is processed. The same logic is implemented in
assets/limit-rule.js for the companion page; tests check both against
test-data-factory/cases.json.
"""

from __future__ import annotations

from itertools import product

LIMITS = {"binary": 50 * 1024 * 1024, "decimal": 50 * 1000 * 1000}
POLICIES = ("stop", "skip")
ASSUMPTION = {"unit": "decimal", "policy": "stop", "inclusive": True}


def interpretation_key(unit: str, policy: str, inclusive: bool) -> str:
    return f"{unit}-{policy}-{'incl' if inclusive else 'excl'}"


def all_interpretations() -> list[tuple[str, str, bool]]:
    return [
        (unit, policy, inclusive)
        for unit, policy, inclusive in product(LIMITS, POLICIES, (True, False))
    ]


def select(sizes: list[int], limit: int, policy: str = "stop", inclusive: bool = True) -> list[bool]:
    """Return one flag per image in document order: True = processed, False = dropped."""
    if policy not in POLICIES:
        raise ValueError(f"unknown policy: {policy!r}")
    if any(size < 0 for size in sizes):
        raise ValueError("image sizes must be non-negative")

    processed: list[bool] = []
    total = 0
    stopped = False
    for size in sizes:
        candidate = total + size
        fits = candidate <= limit if inclusive else candidate < limit
        if fits and not stopped:
            processed.append(True)
            total = candidate
        else:
            processed.append(False)
            if policy == "stop":
                stopped = True
    return processed


def expected_for_all(sizes: list[int]) -> dict[str, list[bool]]:
    """Expected processed/dropped flags under every interpretation."""
    return {
        interpretation_key(unit, policy, inclusive): select(sizes, LIMITS[unit], policy, inclusive)
        for unit, policy, inclusive in all_interpretations()
    }
