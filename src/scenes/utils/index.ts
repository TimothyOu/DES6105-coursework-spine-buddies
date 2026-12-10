export function randomSample<T>(array: readonly T[], n: number): T[] {
  const a = array.length;

  n = Math.max(0, Math.min(a, Math.floor(n)));

  if (n === a) return [...array];

  const result = [...array];

  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (a - i));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }

  return result.slice(0, n);
}

export function shuffle<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j]!, array[i]!];
  }

  return array;
}
