import java.util.*;

class Solution {
    public boolean canFinishAll(int count, int[][] rules) {
        List<List<Integer>> unlocks = new ArrayList<>();
        for (int c = 0; c < count; c++) {
            unlocks.add(new ArrayList<>());
        }
        int[] waiting = new int[count];
        for (int[] rule : rules) {
            unlocks.get(rule[0]).add(rule[1]);
            waiting[rule[1]]++;
        }
        Deque<Integer> ready = new ArrayDeque<>();
        for (int c = 0; c < count; c++) {
            if (waiting[c] == 0) {
                ready.push(c);
            }
        }
        int finished = 0;
        while (!ready.isEmpty()) {
            int course = ready.pop();
            finished++;
            for (int after : unlocks.get(course)) {
                waiting[after]--;
                if (waiting[after] == 0) {
                    ready.push(after);
                }
            }
        }
        return finished == count;
    }
}
