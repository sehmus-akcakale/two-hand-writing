function countIslands(grid) {
  let islands = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === 1) {
        islands++;
        sink(grid, r, c);
      }
    }
  }
  return islands;
}

function sink(grid, row, col) {
  const stack = [[row, col]];
  while (stack.length > 0) {
    const [r, c] = stack.pop();
    if (grid[r]?.[c] === 1) {
      grid[r][c] = 0;
      stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
    }
  }
}
