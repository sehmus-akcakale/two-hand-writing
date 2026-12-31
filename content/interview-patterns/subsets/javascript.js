function subsets(nums) {
  const result = [];
  const chosen = [];

  function explore(start) {
    result.push([...chosen]);
    for (let i = start; i < nums.length; i++) {
      chosen.push(nums[i]);
      explore(i + 1);
      chosen.pop();
    }
  }

  explore(0);
  return result;
}
