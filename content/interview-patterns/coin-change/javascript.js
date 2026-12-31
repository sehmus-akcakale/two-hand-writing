function coinChange(coins, amount) {
  const tooMany = amount + 1;
  const fewest = new Array(amount + 1).fill(tooMany);
  fewest[0] = 0;
  for (let total = 1; total <= amount; total++) {
    for (const coin of coins) {
      if (coin <= total) {
        const withCoin = fewest[total - coin] + 1;
        fewest[total] = Math.min(fewest[total], withCoin);
      }
    }
  }
  return fewest[amount] === tooMany ? -1 : fewest[amount];
}
