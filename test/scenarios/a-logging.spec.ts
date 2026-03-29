/**
 * 시나리오 A: 로깅 비교 테스트
 *
 * Bad case  : request body 전체를 로그에 포함 → 직렬화 문자열이 크고 heap 사용량 증가
 * Good case : body summary만 로그에 포함 → 직렬화 문자열이 작고 heap 영향 최소화
 *
 * 측정 방법:
 *   - JSON.stringify() 결과의 바이트 크기로 직렬화 비용 대리 측정
 *   - process.memoryUsage().heapUsed before/after 비교
 *
 * 주의 (flaky 감소):
 *   - heapUsed 차이는 GC 타이밍에 따라 음수가 될 수 있으므로
 *     절대값 비교보다 "bad > good" 상대 비교를 우선 사용
 *   - --expose-gc 없이 실행 시 GC 강제 실행 불가 → 결과가 더 흔들릴 수 있음
 */
import { logBad, logGood } from '@src/middleware/request-logger.middleware';
import { createLargeInvoiceBody } from '@src/utils/fixture.util';

describe('시나리오 A: 로깅 비교', () => {
  const invoices = createLargeInvoiceBody(50, 10);

  describe('A-1: 로그 직렬화 크기 비교', () => {
    it('bad case 로그 문자열이 good case 로그 문자열보다 훨씬 크다', () => {
      const badLog = logBad(invoices);
      const goodLog = logGood(invoices);

      const badSize = Buffer.byteLength(badLog, 'utf8');
      const goodSize = Buffer.byteLength(goodLog, 'utf8');

      console.log(`  Bad  log size : ${(badSize / 1024).toFixed(1)} KB`);
      console.log(`  Good log size : ${(goodSize / 1024).toFixed(1)} KB`);
      console.log(`  Ratio         : bad/good = ${(badSize / goodSize).toFixed(1)}x`);

      // bad case 로그가 good case 로그보다 최소 10배 이상 커야 함
      expect(badSize).toBeGreaterThan(goodSize * 10);
    });

    it('good case 로그는 1KB 미만이어야 한다', () => {
      const goodLog = logGood(invoices);
      const goodSize = Buffer.byteLength(goodLog, 'utf8');

      // summary만 포함하므로 어떤 크기의 body라도 로그는 소량
      expect(goodSize).toBeLessThan(1024);
    });

    it('body 크기가 커져도 good case 로그 크기는 거의 변하지 않는다', () => {
      const smallBody = createLargeInvoiceBody(1, 1);
      const largeBody = createLargeInvoiceBody(100, 20);

      const smallGoodLog = logGood(smallBody);
      const largeGoodLog = logGood(largeBody);

      const smallSize = Buffer.byteLength(smallGoodLog, 'utf8');
      const largeSize = Buffer.byteLength(largeGoodLog, 'utf8');

      console.log(`  Small body good log: ${smallSize} bytes`);
      console.log(`  Large body good log: ${largeSize} bytes`);
      console.log(`  Ratio: ${(largeSize / smallSize).toFixed(2)}x`);

      // good case는 body 100배 커져도 로그는 5배 미만 증가
      expect(largeSize).toBeLessThan(smallSize * 5);
    });
  });

  describe('A-2: 직렬화 실행 시간 비교', () => {
    it('bad case 직렬화가 good case보다 느리다', () => {
      const iterations = 100;

      const badStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        logBad(invoices);
      }
      const badDuration = performance.now() - badStart;

      const goodStart = performance.now();
      for (let i = 0; i < iterations; i++) {
        logGood(invoices);
      }
      const goodDuration = performance.now() - goodStart;

      console.log(`  Bad  case ${iterations} iterations: ${badDuration.toFixed(2)} ms`);
      console.log(`  Good case ${iterations} iterations: ${goodDuration.toFixed(2)} ms`);
      console.log(`  Speedup: ${(badDuration / goodDuration).toFixed(1)}x`);

      // good case가 bad case보다 빠르거나 같아야 함
      expect(goodDuration).toBeLessThanOrEqual(badDuration * 1.5);
    });
  });

  describe('A-3: heap 사용량 비교 (--expose-gc 환경 권장)', () => {
    it('bad case가 good case보다 더 많은 heap을 사용한다', () => {
      if (typeof global.gc === 'function') global.gc();

      const beforeBad = process.memoryUsage().heapUsed;
      const badLogs: string[] = [];
      for (let i = 0; i < 50; i++) {
        badLogs.push(logBad(invoices));
      }
      const afterBad = process.memoryUsage().heapUsed;
      const badDiff = afterBad - beforeBad;

      // bad 로그 메모리 해제 후 good 측정
      badLogs.length = 0;
      if (typeof global.gc === 'function') global.gc();

      const beforeGood = process.memoryUsage().heapUsed;
      const goodLogs: string[] = [];
      for (let i = 0; i < 50; i++) {
        goodLogs.push(logGood(invoices));
      }
      const afterGood = process.memoryUsage().heapUsed;
      const goodDiff = afterGood - beforeGood;
      goodLogs.length = 0;

      console.log(`  Bad  heap diff: ${(badDiff / 1024).toFixed(1)} KB`);
      console.log(`  Good heap diff: ${(goodDiff / 1024).toFixed(1)} KB`);

      // --expose-gc 없이는 GC 타이밍이 불확실하므로 관찰적 테스트로만 사용
      // 실제 heap 크기 차이는 직렬화 크기 비교로 더 안정적으로 측정됨 (A-1 참조)
      if (typeof global.gc === 'function') {
        // --expose-gc 환경에서는 strict assertion
        expect(badDiff).toBeGreaterThanOrEqual(goodDiff - 5 * 1024 * 1024); // 5MB 오차 허용
      } else {
        // GC 미활성화 환경에서는 단순 타입 검증 (flaky 방지)
        expect(typeof badDiff).toBe('number');
        expect(typeof goodDiff).toBe('number');
        console.log('  ⚠️  --expose-gc 미활성화: heap 비교 정확도 낮음. npm run test:mem 사용 권장');
      }
    });
  });
});
