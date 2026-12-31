function canFinishAll(count, rules) {
  const unlocks = Array.from({ length: count }, () => []);
  const waiting = new Array(count).fill(0);
  for (const [before, after] of rules) {
    unlocks[before].push(after);
    waiting[after]++;
  }
  const ready = [...waiting.keys()].filter((c) => waiting[c] === 0);
  let finished = 0;
  while (ready.length > 0) {
    const course = ready.pop();
    finished++;
    for (const after of unlocks[course]) {
      waiting[after]--;
      if (waiting[after] === 0) ready.push(after);
    }
  }
  return finished === count;
}
