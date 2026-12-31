def count_islands(grid):
    islands = 0
    for r in range(len(grid)):
        for c in range(len(grid[r])):
            if grid[r][c] == 1:
                islands += 1
                sink(grid, r, c)
    return islands


def sink(grid, row, col):
    stack = [(row, col)]
    while stack:
        r, c = stack.pop()
        if 0 <= r < len(grid) and 0 <= c < len(grid[r]) and grid[r][c] == 1:
            grid[r][c] = 0
            stack += [(r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)]
