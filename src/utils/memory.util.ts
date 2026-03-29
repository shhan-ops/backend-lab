/**
 * Memory Utility
 * process.memoryUsage()를 기반으로 메모리 사용량을 측정하고 포맷합니다.
 *
 * 사용법:
 *   node --expose-gc script.js
 *
 * global.gc()는 --expose-gc 플래그 없이는 사용 불가합니다.
 */

export interface MemorySnapshot {
  label: string;
  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
  arrayBuffers: number;
  timestamp: number;
}

export interface MemoryDiff {
  label: string;
  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
}

/**
 * 현재 메모리 사용량 스냅샷을 찍습니다.
 * GC가 가능하면 먼저 실행합니다.
 */
export function takeSnapshot(label: string, forceGc = true): MemorySnapshot {
  if (forceGc && typeof global.gc === 'function') {
    global.gc();
  }
  const mem = process.memoryUsage();
  return {
    label,
    rss: mem.rss,
    heapTotal: mem.heapTotal,
    heapUsed: mem.heapUsed,
    external: mem.external,
    arrayBuffers: mem.arrayBuffers,
    timestamp: Date.now(),
  };
}

/**
 * 두 스냅샷의 차이를 계산합니다.
 */
export function diffSnapshots(before: MemorySnapshot, after: MemorySnapshot): MemoryDiff {
  return {
    label: `${before.label} → ${after.label}`,
    rss: after.rss - before.rss,
    heapTotal: after.heapTotal - before.heapTotal,
    heapUsed: after.heapUsed - before.heapUsed,
    external: after.external - before.external,
  };
}

/**
 * bytes를 MB 단위의 사람이 읽기 좋은 형태로 변환합니다.
 */
export function toMB(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  const sign = mb >= 0 ? '+' : '';
  return `${sign}${mb.toFixed(2)} MB`;
}

/**
 * 메모리 스냅샷을 예쁘게 출력합니다.
 */
export function printSnapshot(snapshot: MemorySnapshot): void {
  console.log(`\n📊 [Memory Snapshot] ${snapshot.label}`);
  console.log(`  RSS        : ${(snapshot.rss / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Heap Total : ${(snapshot.heapTotal / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Heap Used  : ${(snapshot.heapUsed / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  External   : ${(snapshot.external / 1024 / 1024).toFixed(2)} MB`);
}

/**
 * 두 스냅샷 사이의 메모리 변화를 예쁘게 출력합니다.
 */
export function printDiff(diff: MemoryDiff): void {
  const heapSign = diff.heapUsed >= 0 ? '🔴' : '🟢';
  console.log(`\n📈 [Memory Diff] ${diff.label}`);
  console.log(`  RSS        : ${toMB(diff.rss)}`);
  console.log(`  Heap Total : ${toMB(diff.heapTotal)}`);
  console.log(`  Heap Used  : ${heapSign} ${toMB(diff.heapUsed)}`);
  console.log(`  External   : ${toMB(diff.external)}`);
}

/**
 * 비교 결과 표를 출력합니다.
 */
export function printComparisonTable(
  title: string,
  rows: Array<{ label: string; heapUsedMB: number; durationMs: number }>,
): void {
  console.log(`\n🔬 [Comparison] ${title}`);
  console.log('─'.repeat(60));
  console.log(`  ${'Label'.padEnd(30)} ${'HeapUsed'.padStart(12)} ${'Duration'.padStart(12)}`);
  console.log('─'.repeat(60));
  for (const row of rows) {
    console.log(
      `  ${row.label.padEnd(30)} ${`${row.heapUsedMB.toFixed(2)} MB`.padStart(12)} ${`${row.durationMs.toFixed(1)} ms`.padStart(12)}`,
    );
  }
  console.log('─'.repeat(60));
}

/**
 * 코드 블록의 실행 전후 메모리 변화를 측정합니다.
 */
export async function measureMemory<T>(
  label: string,
  fn: () => Promise<T> | T,
): Promise<{ result: T; before: MemorySnapshot; after: MemorySnapshot; diff: MemoryDiff; durationMs: number }> {
  const before = takeSnapshot(`before:${label}`);
  const start = performance.now();
  const result = await fn();
  const durationMs = performance.now() - start;
  const after = takeSnapshot(`after:${label}`);
  const diff = diffSnapshots(before, after);
  return { result, before, after, diff, durationMs };
}
