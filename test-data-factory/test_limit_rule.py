import pytest

from limit_rule import LIMITS, expected_for_all, select

L = LIMITS["binary"]
MIB = 1024 * 1024


@pytest.mark.parametrize(
    "sizes, expected",
    [
        ([L - 1], [True]),
        ([L], [True]),
        ([L + 1], [False]),
        ([L // 2, L // 2], [True, True]),
        ([L // 2, L // 2 + 1], [True, False]),
        ([], []),
        ([0, L, 0], [True, True, True]),
    ],
)
def test_assumed_interpretation_binary_stop_inclusive(sizes, expected):
    assert select(sizes, L, "stop", True) == expected


def test_exclusive_limit_drops_an_exact_total():
    assert select([L], L, "stop", False) == [False]
    assert select([L - 1], L, "stop", False) == [True]


def test_stop_drops_everything_after_the_first_overflow():
    assert select([30 * MIB, 25 * MIB, 1 * MIB], L, "stop") == [True, False, False]


def test_skip_keeps_later_images_that_still_fit():
    assert select([30 * MIB, 25 * MIB, 1 * MIB], L, "skip") == [True, False, True]


def test_order_changes_the_result():
    assert select([1 * MIB, 25 * MIB, 30 * MIB], L, "stop") == [True, True, False]


def test_decimal_and_binary_disagree_between_the_two_limits():
    sizes = [8_500_000] * 6  # 51,000,000
    assert select(sizes, LIMITS["binary"]) == [True] * 6
    assert select(sizes, LIMITS["decimal"]) == [True] * 5 + [False]


def test_expected_for_all_covers_eight_interpretations():
    result = expected_for_all([L + 1])
    assert len(result) == 8
    assert all(flags == [False] for flags in result.values())


def test_invalid_input_is_rejected():
    with pytest.raises(ValueError):
        select([1], L, "random")
    with pytest.raises(ValueError):
        select([-1], L)
