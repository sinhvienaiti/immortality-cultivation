// One unit is a fixed integer workload, independent of every game code path.
// Only charge the test thread, excluding descheduling, helper threads and I/O.
export function cpuMs(): number {
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1000;
}

let state = 12345;
function sample(): number {
  const start = cpuMs();
  let x = state;
  for (let i = 0; i < 4_000_000; i++) x = (Math.imul(x ^ (x >>> 16), 0x45d9f3b) + i) | 0;
  state = x;
  return cpuMs() - start;
}

export function reference(): number {
  sample(); // Warm the loop. Take a fixed sample count, independent of the result.
  const median = [sample(), sample(), sample()].sort((a, b) => a - b)[1]!;
  if (!(median > 0)) throw new Error("Invalid CPU reference");
  return median;
}

// Mac mini M4, xa278. Round the slowest of the five unloaded medians
// up to the next ms. A larger divisor makes the ratio limit stricter.
export const idleMs = 29;
