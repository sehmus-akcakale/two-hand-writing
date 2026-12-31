function kthLargest(nums, k) {
  const pivot = nums[Math.floor(Math.random() * nums.length)];
  const larger = nums.filter((num) => num > pivot);
  const equal = nums.filter((num) => num === pivot);
  const smaller = nums.filter((num) => num < pivot);
  if (k <= larger.length) {
    return kthLargest(larger, k);
  }
  if (k <= larger.length + equal.length) {
    return pivot;
  }
  return kthLargest(smaller, k - larger.length - equal.length);
}
