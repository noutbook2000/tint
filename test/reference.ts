// Independent reference: finds the level by plain search, not by the contract's sorted formula.
export function reference(target: number, maximums: number[]) {
  const a = maximums.map((m) => Math.min(m, target));
  const at = (level: number) => a.reduce((s, x) => s + Math.min(x, level), 0);
  if (at(target) < target) return { enough: false, charges: a.map(() => 0) };
  let low = 0;
  let high = target;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (at(mid) >= target) high = mid;
    else low = mid + 1;
  }
  return { enough: true, charges: a.map((x) => Math.min(x, low)) };
}
