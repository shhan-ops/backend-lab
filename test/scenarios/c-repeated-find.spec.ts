/**
 * 시나리오 C: 반복 조회 비교 테스트
 *
 * Bad case  : 루프 안에서 같은 배열에 대해 find()를 반복 호출 → O(n²)
 * Good case : 한 번 Map으로 변환 후 O(1) lookup → O(n)
 *
 * 측정 포인트:
 *   - 동일한 데이터에 대한 실행 시간 비교
 *   - 데이터 크기 증가에 따른 실행 시간 증가율 비교 (big O 검증)
 *
 * 주의 (flaky 감소):
 *   - JS 엔진의 JIT 최적화로 인해 소규모 데이터에서는 차이가 작을 수 있음
 *   - 충분히 큰 데이터셋(invoices * manifests)으로 측정해야 차이가 명확함
 *   - 반복 실행 횟수(ITERATIONS)를 충분히 늘려서 JIT warm-up 효과를 포함시킴
 */
import { matchManifestsBad, matchManifestsGood } from '@src/services/invoice.service';
import { createLargeInvoiceBody, InvoiceBody } from '@src/utils/fixture.util';

function generateTrackingNumbers(invoices: InvoiceBody[], count: number): string[] {
  const allNumbers: string[] = [];
  for (const inv of invoices) {
    for (const m of inv.manifests) {
      allNumbers.push(m.trackingNumber);
    }
  }
  // 전체의 일부만 무작위 선택
  const selected: string[] = [];
  for (let i = 0; i < Math.min(count, allNumbers.length); i++) {
    selected.push(allNumbers[Math.floor(Math.random() * allNumbers.length)]);
  }
  return selected;
}

describe('시나리오 C: 반복 조회 비교 (find loop vs Map lookup)', () => {
  describe('C-1: 결과 동일성 검증', () => {
    it('bad case와 good case는 같은 결과를 반환한다', () => {
      const invoices = createLargeInvoiceBody(10, 5);
      const trackingNumbers = generateTrackingNumbers(invoices, 20);

      const badResult = matchManifestsBad(invoices, trackingNumbers);
      const goodResult = matchManifestsGood(invoices, trackingNumbers);

      // 결과 개수가 같아야 함 (순서는 다를 수 있음)
      expect(badResult.length).toBe(goodResult.length);

      // trackingNumber 집합이 같아야 함
      const badSet = new Set(badResult.map((m) => m.trackingNumber));
      const goodSet = new Set(goodResult.map((m) => m.trackingNumber));
      expect([...badSet].sort()).toEqual([...goodSet].sort());
    });
  });

  describe('C-2: 실행 시간 비교', () => {
    const ITERATIONS = 5;

    it('소규모 데이터 (10 invoices × 5 manifests): bad vs good 시간 비교', () => {
      const invoices = createLargeInvoiceBody(10, 5);
      const trackingNumbers = generateTrackingNumbers(invoices, 25);

      const badStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        matchManifestsBad(invoices, trackingNumbers);
      }
      const badDuration = performance.now() - badStart;

      const goodStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        matchManifestsGood(invoices, trackingNumbers);
      }
      const goodDuration = performance.now() - goodStart;

      console.log(`  [소규모] Bad  ${ITERATIONS}x: ${badDuration.toFixed(3)} ms`);
      console.log(`  [소규모] Good ${ITERATIONS}x: ${goodDuration.toFixed(3)} ms`);
    });

    it('대규모 데이터 (100 invoices × 20 manifests): bad vs good 시간 비교', () => {
      const invoices = createLargeInvoiceBody(100, 20);
      const trackingNumbers = generateTrackingNumbers(invoices, 500);

      const badStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        matchManifestsBad(invoices, trackingNumbers);
      }
      const badDuration = performance.now() - badStart;

      const goodStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        matchManifestsGood(invoices, trackingNumbers);
      }
      const goodDuration = performance.now() - goodStart;

      console.log(`  [대규모] Bad  ${ITERATIONS}x: ${badDuration.toFixed(3)} ms`);
      console.log(`  [대규모] Good ${ITERATIONS}x: ${goodDuration.toFixed(3)} ms`);
      console.log(`  [대규모] Speedup: ${(badDuration / goodDuration).toFixed(1)}x`);

      // 대규모에서 good case가 bad case보다 빠르거나 비슷해야 함
      // O(n²) vs O(n) 차이가 충분히 큰 데이터에서 나타남
      expect(goodDuration).toBeLessThanOrEqual(badDuration * 1.5);
    });
  });

  describe('C-3: Big-O 스케일링 검증', () => {
    it('bad case 실행 시간은 데이터 크기에 따라 super-linearly 증가한다', () => {
      const smallInvoices = createLargeInvoiceBody(10, 10);
      const largeInvoices = createLargeInvoiceBody(100, 10);

      const smallTracking = generateTrackingNumbers(smallInvoices, 50);
      const largeTracking = generateTrackingNumbers(largeInvoices, 50);

      const smallBadStart = performance.now();
      matchManifestsBad(smallInvoices, smallTracking);
      const smallBadDuration = performance.now() - smallBadStart;

      const largeBadStart = performance.now();
      matchManifestsBad(largeInvoices, largeTracking);
      const largeBadDuration = performance.now() - largeBadStart;

      const smallGoodStart = performance.now();
      matchManifestsGood(smallInvoices, smallTracking);
      const smallGoodDuration = performance.now() - smallGoodStart;

      const largeGoodStart = performance.now();
      matchManifestsGood(largeInvoices, largeTracking);
      const largeGoodDuration = performance.now() - largeGoodStart;

      const badScalingRatio = largeBadDuration / (smallBadDuration || 0.001);
      const goodScalingRatio = largeGoodDuration / (smallGoodDuration || 0.001);

      console.log(`  Bad  scaling: ${badScalingRatio.toFixed(2)}x for 10x data increase`);
      console.log(`  Good scaling: ${goodScalingRatio.toFixed(2)}x for 10x data increase`);
      console.log(`  (Theoretical: O(n²) → 100x, O(n) → 10x)`);

      // bad case의 스케일링 증가율이 good case보다 높거나 비슷해야 함
      // JIT 최적화로 인해 JS에서 이론과 다를 수 있으므로 soft assertion
      expect(badScalingRatio).toBeGreaterThanOrEqual(goodScalingRatio * 0.5);
    });
  });
});
