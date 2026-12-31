/** Round tick values that cover a range, for example 0, 20, 40, 60. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min, min + 1];
  const rough = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((s) => s >= rough) ?? rough;
  const first = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let i = 0; ; i += 1) {
    const tick = Number((first + i * step).toFixed(6));
    ticks.push(tick);
    if (tick >= max) return ticks;
  }
}

export function scaleLinear(domain: [number, number], range: [number, number]) {
  const span = domain[1] - domain[0];
  return (value: number): number =>
    span === 0
      ? (range[0] + range[1]) / 2
      : range[0] + ((value - domain[0]) / span) * (range[1] - range[0]);
}
