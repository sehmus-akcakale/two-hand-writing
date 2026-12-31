def coin_change(coins, amount):
    too_many = amount + 1
    fewest = [0] + [too_many] * amount
    for total in range(1, amount + 1):
        for coin in coins:
            if coin <= total:
                with_coin = fewest[total - coin] + 1
                fewest[total] = min(fewest[total], with_coin)
    return -1 if fewest[amount] == too_many else fewest[amount]
