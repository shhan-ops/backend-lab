/**
 * Logging Benchmark
 * Bad vs Good 로깅 케이스의 직렬화 비용을 벤치마크합니다.
 *
 * 실행: node --expose-gc ts-node/bin/ts-node benchmarks/logging.bench.ts
 */
import { logBad, logGood } from '../src/middleware/request-logger.middleware';
import { createLargeInvoiceBody } from '../src/utils/fixture.util';
import {
  takeSnapshot,
  diffSnapshots,
  printSnapshot,
  printDiff,
  printComparisonTable,
} from '../src/utils/memory.util';

const ITERATIONS = 200;

async function runLoggingBenchmark(): Promise<void> {
  console.log('\n═══════════════════════════════════════════════════');
  console.log('  📋 Logging Benchmark: Bad vs Good');
  console.log('═══════════════════════════════════════════════════');

  const sizes = [
    { invoices: 1, manifests: 5, label: 'Small (1×5)' },
    { invoices: 10, manifests: 10, label: 'Medium (10×10)' },
    { invoices: 50, manifests: 10, label: 'Large (50×10)' },
    { invoices: 100, manifests: 20, label: 'XLarge (100×20)' },
  ];

  const tableRows: Array<{ label: string; heapUsedMB: number; durationMs: number }> = [];

  for (const size of sizes) {
    const body = createLargeInvoiceBody(size.invoices, size.manifests);
    const bodySizeKB = (Buffer.byteLength(JSON.stringify(body), 'utf8') / 1024).toFixed(1);

    console.log(`\n📦 Body size: ${bodySizeKB} KB (${size.label})`);

    // Bad case
    const badBefore = takeSnapshot('before-bad');
    const badStart = performance.now();
    for (let i = 0; i < ITERATIONS; i++) {
      logBad(body);
    }
    const badDuration = performance.now() - badStart;
    const badAfter = takeSnapshot('after-bad');
    const badDiff = diffSnapshots(badBefore, badAfter);

    // Good case
    const goodBefore = takeSnapshot('before-good');
    const goodStart = performance.now();
    for (let i = 0; i < ITERATIONS; i++) {
      logGood(body);
    }
    const goodDuration = performance.now() - goodStart;
    const goodAfter = takeSnapshot('after-good');
    const goodDiff = diffSnapshots(goodBefore, goodAfter);

    const badLogSize = Buffer.byteLength(logBad(body), 'utf8');
    const goodLogSize = Buffer.byteLength(logGood(body), 'utf8');

    console.log(`  Bad  | log size: ${(badLogSize / 1024).toFixed(1)} KB | ${ITERATIONS}x: ${badDuration.toFixed(1)} ms`);
    console.log(`  Good | log size: ${(goodLogSize / 1024).toFixed(1)} KB | ${ITERATIONS}x: ${goodDuration.toFixed(1)} ms`);
    console.log(`  Speedup: ${(badDuration / goodDuration).toFixed(2)}x | Log size ratio: ${(badLogSize / goodLogSize).toFixed(0)}x`);

    tableRows.push(
      { label: `[BAD]  ${size.label}`, heapUsedMB: badDiff.heapUsed / 1024 / 1024, durationMs: badDuration },
      { label: `[GOOD] ${size.label}`, heapUsedMB: goodDiff.heapUsed / 1024 / 1024, durationMs: goodDuration },
    );
  }

  printComparisonTable('Logging Benchmark Summary', tableRows);

  console.log('\n✅ Logging benchmark completed');
  console.log('📌 결론: request body 전체 로깅은 body 크기에 비례해 직렬화 비용이 증가한다.');
  console.log('   summary 로깅은 body 크기와 무관하게 일정한 비용을 유지한다.');
}

runLoggingBenchmark().catch(console.error);
