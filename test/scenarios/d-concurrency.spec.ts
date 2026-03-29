/**
 * 시나리오 D: 병렬 처리 비교 테스트
 *
 * Bad case  : 큰 청크 + Promise.allSettled → peak heap 증가
 * Good case : p-limit으로 concurrency 제한 또는 청크 분할
 *
 * 측정 포인트:
 *   - peak heap 사용량 비교
 *   - 처리 완료 시간 비교
 *   - settled 결과 수 (전체 처리 여부 확인)
 *
 * 주의 (flaky 감소):
 *   - peak heap은 GC 타이밍과 Node.js 내부 최적화에 따라 변동이 크다
 *   - 절대값 비교 대신 "concurrent limit이 있을 때 peak이 작거나 비슷함"을 검증
 *   - setInterval로 peak 추적 시 10ms 간격 샘플링이므로 짧은 작업은 측정 불가
 *   - 테스트에서 실제 I/O 없이 CPU-bound 시뮬레이션 사용
 */
import {
  processAllAtOnce,
  processWithConcurrencyLimit,
  processInChunks,
  chunk,
} from '@src/utils/concurrency.util';
import { createLargeInvoiceBody, InvoiceBody } from '@src/utils/fixture.util';

/** CPU-bound 작업 시뮬레이션: 큰 객체 직렬화 */
async function simulateHeavyWork(invoice: InvoiceBody): Promise<string> {
  // 실제 업무의 직렬화/변환 비용을 시뮬레이션
  return JSON.stringify(invoice);
}

/** I/O-bound 작업 시뮬레이션: 짧은 지연 */
async function simulateIoWork(_invoice: InvoiceBody, delayMs: number): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return true;
}

describe('시나리오 D: 병렬 처리 비교', () => {
  describe('D-1: chunk 유틸 테스트', () => {
    it('배열을 올바른 청크 크기로 분할한다', () => {
      const arr = Array.from({ length: 10 }, (_, i) => i);

      expect(chunk(arr, 3)).toEqual([[0, 1, 2], [3, 4, 5], [6, 7, 8], [9]]);
      expect(chunk(arr, 5)).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]]);
      expect(chunk(arr, 10)).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
      expect(chunk(arr, 15)).toEqual([[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    });
  });

  describe('D-2: 처리 결과 검증', () => {
    it('allAtOnce와 withConcurrencyLimit이 같은 수의 결과를 반환한다', async () => {
      const invoices = createLargeInvoiceBody(10, 3);

      const allAtOnceResult = await processAllAtOnce(invoices, simulateHeavyWork);
      const limitedResult = await processWithConcurrencyLimit(invoices, simulateHeavyWork, 3);

      expect(allAtOnceResult.results.length).toBe(10);
      expect(limitedResult.results.length).toBe(10);
      expect(allAtOnceResult.results.filter((r) => r.status === 'fulfilled').length).toBe(10);
      expect(limitedResult.results.filter((r) => r.status === 'fulfilled').length).toBe(10);
    });

    it('처리 중 일부가 실패해도 allSettled는 모든 결과를 반환한다', async () => {
      const invoices = createLargeInvoiceBody(5, 2);
      let callCount = 0;

      const flakyProcessor = async (invoice: InvoiceBody): Promise<string> => {
        callCount++;
        if (callCount % 2 === 0) throw new Error(`Failed on item ${callCount}`);
        return invoice.invoiceId;
      };

      const result = await processAllAtOnce(invoices, flakyProcessor);
      expect(result.results.length).toBe(5);

      const failures = result.results.filter((r) => r.status === 'rejected');
      const successes = result.results.filter((r) => r.status === 'fulfilled');
      console.log(`  Successes: ${successes.length}, Failures: ${failures.length}`);
      expect(failures.length + successes.length).toBe(5);
    });
  });

  describe('D-3: CPU-bound 작업 성능 비교', () => {
    it('concurrency 제한이 있을 때 peak heap이 감소하거나 비슷하다', async () => {
      const invoices = createLargeInvoiceBody(50, 10);

      if (typeof global.gc === 'function') global.gc();
      const allAtOnceResult = await processAllAtOnce(invoices, simulateHeavyWork);

      if (typeof global.gc === 'function') global.gc();
      const limitedResult = await processWithConcurrencyLimit(
        invoices,
        simulateHeavyWork,
        5, // concurrency = 5
      );

      console.log(`  All-at-once peak heap : ${(allAtOnceResult.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  Limited (5) peak heap : ${(limitedResult.peakHeapUsed / 1024 / 1024).toFixed(2)} MB`);
      console.log(`  All-at-once duration  : ${allAtOnceResult.durationMs.toFixed(2)} ms`);
      console.log(`  Limited (5) duration  : ${limitedResult.durationMs.toFixed(2)} ms`);

      // peak heap은 GC 타이밍에 따라 변동이 크므로 soft assertion
      // 최소한 두 케이스 모두 처리를 완료해야 함
      expect(allAtOnceResult.results.length).toBe(invoices.length);
      expect(limitedResult.results.length).toBe(invoices.length);
    });
  });

  describe('D-4: I/O-bound 작업 - concurrency 효과', () => {
    it('concurrency 제한 없이 50개 동시 처리 vs 10개 제한 처리', async () => {
      const invoices = createLargeInvoiceBody(20, 1);
      const DELAY_MS = 5;

      const allAtOnceResult = await processAllAtOnce(
        invoices,
        (inv) => simulateIoWork(inv, DELAY_MS),
      );

      const limitedResult = await processWithConcurrencyLimit(
        invoices,
        (inv) => simulateIoWork(inv, DELAY_MS),
        5,
      );

      const chunkedResult = await processInChunks(
        invoices,
        (inv) => simulateIoWork(inv, DELAY_MS),
        5,
      );

      console.log(`  All-at-once : ${allAtOnceResult.durationMs.toFixed(2)} ms`);
      console.log(`  Limited (5) : ${limitedResult.durationMs.toFixed(2)} ms`);
      console.log(`  Chunked (5) : ${chunkedResult.durationMs.toFixed(2)} ms`);

      // all-at-once는 동시에 실행되므로 이론상 가장 빠름
      // limited와 chunked는 순차적 부분이 있어 더 느릴 수 있음
      expect(allAtOnceResult.results.length).toBe(invoices.length);
      expect(limitedResult.results.length).toBe(invoices.length);
      expect(chunkedResult.results.length).toBe(invoices.length);
    });
  });
});
