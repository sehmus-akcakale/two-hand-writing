import java.util.*;

class Solution {
    public List<List<Integer>> subsets(int[] nums) {
        List<List<Integer>> result = new ArrayList<>();
        explore(nums, 0, new ArrayList<>(), result);
        return result;
    }

    private void explore(int[] nums, int start, List<Integer> chosen,
            List<List<Integer>> result) {
        result.add(new ArrayList<>(chosen));
        for (int i = start; i < nums.length; i++) {
            chosen.add(nums[i]);
            explore(nums, i + 1, chosen, result);
            chosen.remove(chosen.size() - 1);
        }
    }
}
