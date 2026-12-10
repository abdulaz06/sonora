/** Variety of a move log ({ t, move }[]) over the first `seconds`: changes, distinct moves (and ignoring mirrors),
 * the most appearances of one move (mirrors count as the same move), the shortest gap before a move comes back (s). */
export function metrics(log, seconds) {
  const base = (m) => m.replace(/~m$/, '');
  const inWin = log.filter((x) => x.t <= seconds);
  const count = new Map();
  for (const x of inWin) count.set(base(x.move), (count.get(base(x.move)) ?? 0) + 1);
  let gap = Infinity;
  const last = new Map();
  for (const x of inWin) { const b = base(x.move); if (last.has(b)) gap = Math.min(gap, x.t - last.get(b)); last.set(b, x.t); }
  return { changes: inWin.length, distinct: new Set(inWin.map((x) => x.move)).size, distinctBase: count.size, maxRepeat: Math.max(0, ...count.values()), shortestGap: Number.isFinite(gap) ? +gap.toFixed(1) : null };
}
