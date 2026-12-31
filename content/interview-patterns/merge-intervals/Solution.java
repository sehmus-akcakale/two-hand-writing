import java.util.*;

class Solution {
    public int[][] mergeIntervals(int[][] intervals) {
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, (a, b) -> Integer.compare(a[0], b[0]));
        List<int[]> merged = new ArrayList<>();
        int[] last = null;
        for (int[] next : sorted) {
            if (last != null && next[0] <= last[1]) {
                last[1] = Math.max(last[1], next[1]);
            } else {
                last = next.clone();
                merged.add(last);
            }
        }
        return merged.toArray(new int[0][]);
    }
}
