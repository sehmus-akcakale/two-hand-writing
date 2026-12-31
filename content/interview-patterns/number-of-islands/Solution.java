import java.util.*;

class Solution {
    public int countIslands(int[][] grid) {
        int islands = 0;
        for (int r = 0; r < grid.length; r++) {
            for (int c = 0; c < grid[r].length; c++) {
                if (grid[r][c] == 1) {
                    islands++;
                    sink(grid, r, c);
                }
            }
        }
        return islands;
    }

    private void sink(int[][] grid, int row, int col) {
        Deque<int[]> stack = new ArrayDeque<>();
        stack.push(new int[] {row, col});
        while (!stack.isEmpty()) {
            int[] cell = stack.pop();
            int r = cell[0];
            int c = cell[1];
            if (r >= 0 && r < grid.length && c >= 0 && c < grid[r].length
                    && grid[r][c] == 1) {
                grid[r][c] = 0;
                stack.push(new int[] {r + 1, c});
                stack.push(new int[] {r - 1, c});
                stack.push(new int[] {r, c + 1});
                stack.push(new int[] {r, c - 1});
            }
        }
    }
}
