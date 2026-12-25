# osprey: flavor=python
# osprey: namespace=shop
# osprey: module=Tax
# osprey: types=bounded
"""Sales tax."""


# @bound amount in 0..1000000000
# @ensures result in 0..1100000000
@export
def with_tax(amount):
    """`amount` with ten percent tax added."""
    return satAdd(amount, amount // 10)
