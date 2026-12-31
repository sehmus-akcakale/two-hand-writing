import java.util.*;

class Solution {
    public int coinChange(int[] coins, int amount) {
        int tooMany = amount + 1;
        int[] fewest = new int[amount + 1];
        Arrays.fill(fewest, tooMany);
        fewest[0] = 0;
        for (int total = 1; total <= amount; total++) {
            for (int coin : coins) {
                if (coin <= total) {
                    int withCoin = fewest[total - coin] + 1;
                    fewest[total] = Math.min(fewest[total], withCoin);
                }
            }
        }
        return fewest[amount] == tooMany ? -1 : fewest[amount];
    }
}
