/**
 * Concurrency Benchmark
 * Promise.allSettled vs p-limit의 peak heap 차이를 벤치마크합니다.
 *
 * 실행: node --expose-gc ts-node/bin/ts-node benchmarks/concurrency.bench.ts
 */
import { createLargeInvoiceBody, InvoiceBody } from '../src/utils/fixture.util';
import {
  processAllAtOnce,
  processWithConcurrencyLimit,
  processInChunks,
} from '../src/utils/concurrency.util';
import {
  takeSnapshot,
  diffSnapshots,
  printSnapshot,
  printDiff,
  printComparisonTable,
} from '../src/utils/memory.util';

/** CPU-bound 시뮬레이션 */
async function heavyProcessor(invoice: InvoiceBody): Promise<string> {
  // 각 인보이스를 직렬화 (실제 변환 작업 모사)
  const serialized = JSON.stringify(invoice);
  // 추가적인 처리 시뮬레이션
  const parsed = JSON.parse(serialized);
  return `processed:${(parsed as InvoiceBody).invoiceId}`;
}

async function runConcurrencyBenchmark(): Promise<void> {
  console.log('\n═══════════════════════════════════════════════════');
  console.log('  ⚡ Concurrency Benchmark: allSettled vs p-limit');
  console.log('═══════════════════════════════════════════════════');

  const ITEM_COUNT = 100;
  const items = createLargeInvoiceBody(ITEM_COUNT, 10);
  console.log(`\n📦 Processing ${ITEM_COUNT} invoices × 10 manifests each`);

  const tableRows: Array<{ label: string; heapUsedMB: number; durationMs: number }> = [];

  // === Bad case: 한꺼번에 모두 처리 ===
  console.log('\n--- Bad case: Promise.allSettled (no concurrency limit) ---');
  if (typeof global.gc === 'function') global.gc();

  const allAtOnceBefore = takeSnapshot('allAtOnce-before');
  const allAtOnceResult = await processAllAtOnce(items, heavyProcessor);
  const allAtOnceAfter = takeSnapshot('allAtOnce-after');
  const allAtOnceDiff = diffSnapshots(allAtOnceBefore, allAtOnceAfter);

  console.log(`  Duration   : ${allAtOnceResult.durationMs.toFixed(2)} ms`);
  console.log(`  Peak heap  : ${(allAtOnceResult.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
  printDiff(allAtOnceDiff);

  tableRows.push({
    label: 'allSettled (no limit)',
    heapUsedMB: allAtOnceResult.peakHeapUsed / 1024 / 1024,
    durationMs: allAtOnceResult.durationMs,
  });

  // === Good case 1: concurrency = 10 ===
  console.log('\n--- Good case 1: p-limit concurrency = 10 ---');
  if (typeof global.gc === 'function') global.gc();

  const limit10Before = takeSnapshot('limit10-before');
  const limit10Result = await processWithConcurrencyLimit(items, heavyProcessor, 10);
  const limit10After = takeSnapshot('limit10-after');
  const limit10Diff = diffSnapshots(limit10Before, limit10After);

  console.log(`  Duration   : ${limit10Result.durationMs.toFixed(2)} ms`);
  console.log(`  Peak heap  : ${(limit10Result.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
  printDiff(limit10Diff);

  tableRows.push({
    label: 'p-limit concurrency=10',
    heapUsedMB: limit10Result.peakHeapUsed / 1024 / 1024,
    durationMs: limit10Result.durationMs,
  });

  // === Good case 2: concurrency = 5 ===
  console.log('\n--- Good case 2: p-limit concurrency = 5 ---');
  if (typeof global.gc === 'function') global.gc();

  const limit5Before = takeSnapshot('limit5-before');
  const limit5Result = await processWithConcurrencyLimit(items, heavyProcessor, 5);
  const limit5After = takeSnapshot('limit5-after');
  const limit5Diff = diffSnapshots(limit5Before, limit5After);

  console.log(`  Duration   : ${limit5Result.durationMs.toFixed(2)} ms`);
  console.log(`  Peak heap  : ${(limit5Result.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
  printDiff(limit5Diff);

  tableRows.push({
    label: 'p-limit concurrency=5',
    heapUsedMB: limit5Result.peakHeapUsed / 1024 / 1024,
    durationMs: limit5Result.durationMs,
  });

  // === Good case 3: chunk 단위 처리 ===
  console.log('\n--- Good case 3: chunk size = 10 sequential ---');
  if (typeof global.gc === 'function') global.gc();

  const chunkBefore = takeSnapshot('chunk-before');
  const chunkResult = await processInChunks(items, heavyProcessor, 10);
  const chunkAfter = takeSnapshot('chunk-after');
  const chunkDiff = diffSnapshots(chunkBefore, chunkAfter);

  console.log(`  Duration   : ${chunkResult.durationMs.toFixed(2)} ms`);
  console.log(`  Peak heap  : ${(chunkResult.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
  printDiff(chunkDiff);

  tableRows.push({
    label: 'chunk size=10',
    heapUsedMB: chunkResult.peakHeapUsed / 1024 / 1024,
    durationMs: chunkResult.durationMs,
  });

  printComparisonTable('Concurrency Benchmark Summary (Peak Heap)', tableRows);

  const successCount = allAtOnceResult.results.filter((r) => r.status === 'fulfilled').length;
  console.log(`\n✅ All ${successCount}/${ITEM_COUNT} items processed successfully`);
  console.log('📌 결론: concurrency 제한은 peak heap을 줄이지만 처리 시간이 늘어날 수 있다.');
  console.log('   최적의 concurrency 값은 서버 메모리와 처리 시간의 트레이드오프로 결정한다.');
}

runConcurrencyBenchmark().catch(console.error);
