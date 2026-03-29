/**
 * 시나리오 E: 응답 payload 비교 테스트
 *
 * Bad case  : success/failure에 큰 객체 그대로 포함 → JSON 직렬화 크기 증가
 * Good case : 최소 필드만 포함 → 직렬화 크기 감소, heap 영향 최소화
 *
 * 측정 포인트:
 *   - JSON 직렬화 크기 비교
 *   - heap 변화 비교
 *   - 응답에 필요한 필드 포함 여부 검증
 *
 * 주의 (flaky 감소):
 *   - JSON 직렬화 크기는 결정적(deterministic)이므로 stable한 테스트
 *   - heap 측정은 GC에 의존하므로 soft assertion 사용
 */
import { buildResponseBad, buildResponseGood } from '@src/services/invoice.service';
import { createLargeInvoiceBody } from '@src/utils/fixture.util';

describe('시나리오 E: 응답 Payload 비교', () => {
  const invoices = createLargeInvoiceBody(50, 10);

  describe('E-1: JSON 직렬화 크기 비교', () => {
    it('bad case 응답이 good case보다 훨씬 크다', () => {
      const badResponse = buildResponseBad(invoices);
      const goodResponse = buildResponseGood(invoices);

      const badJson = JSON.stringify(badResponse);
      const goodJson = JSON.stringify(goodResponse);

      const badSize = Buffer.byteLength(badJson, 'utf8');
      const goodSize = Buffer.byteLength(goodJson, 'utf8');

      console.log(`  Bad  response size : ${(badSize / 1024).toFixed(1)} KB`);
      console.log(`  Good response size : ${(goodSize / 1024).toFixed(1)} KB`);
      console.log(`  Ratio              : ${(badSize / goodSize).toFixed(1)}x`);

      // bad case가 good case보다 최소 10배 이상 커야 함
      expect(badSize).toBeGreaterThan(goodSize * 10);
    });

    it('good case 응답은 8KB 미만이다 (50개 인보이스 요약)', () => {
      const goodResponse = buildResponseGood(invoices);
      const goodJson = JSON.stringify(goodResponse);
      const goodSize = Buffer.byteLength(goodJson, 'utf8');

      console.log(`  Good response size (50 invoices): ${goodSize} bytes`);
      // 50개 인보이스 summary = 각 4 필드 × 50 = 간결한 JSON
      expect(goodSize).toBeLessThan(8 * 1024); // 8KB 이하
    });

    it('인보이스 수가 늘어도 good case 크기는 선형 증가에 머문다', () => {
      const small = createLargeInvoiceBody(10, 10);
      const large = createLargeInvoiceBody(100, 10);

      const smallBadSize = Buffer.byteLength(JSON.stringify(buildResponseBad(small)), 'utf8');
      const largeBadSize = Buffer.byteLength(JSON.stringify(buildResponseBad(large)), 'utf8');
      const smallGoodSize = Buffer.byteLength(JSON.stringify(buildResponseGood(small)), 'utf8');
      const largeGoodSize = Buffer.byteLength(JSON.stringify(buildResponseGood(large)), 'utf8');

      const badRatio = largeBadSize / smallBadSize;
      const goodRatio = largeGoodSize / smallGoodSize;

      console.log(`  Bad  size ratio (100 vs 10): ${badRatio.toFixed(2)}x`);
      console.log(`  Good size ratio (100 vs 10): ${goodRatio.toFixed(2)}x`);

      // 둘 다 선형 증가를 보이지만 bad case의 absolute 크기가 훨씬 큼
      expect(smallBadSize).toBeGreaterThan(smallGoodSize * 10);
      expect(largeBadSize).toBeGreaterThan(largeGoodSize * 10);
    });
  });

  describe('E-2: 응답 구조 검증', () => {
    it('good case 응답에는 최소 필드만 포함된다', () => {
      const goodResponse = buildResponseGood(invoices) as {
        success: boolean;
        data: Array<{ invoiceId: string; status: string; totalAmount: number; manifestCount: number }>;
        count: number;
        timestamp: string;
      };

      expect(goodResponse.success).toBe(true);
      expect(goodResponse.count).toBe(50);
      expect(Array.isArray(goodResponse.data)).toBe(true);

      const firstItem = goodResponse.data[0];
      // 최소 필드만 포함
      expect(firstItem).toHaveProperty('invoiceId');
      expect(firstItem).toHaveProperty('status');
      expect(firstItem).toHaveProperty('totalAmount');
      expect(firstItem).toHaveProperty('manifestCount');

      // 민감 정보 및 큰 필드 미포함
      expect(firstItem).not.toHaveProperty('manifests');
      expect(firstItem).not.toHaveProperty('customerEmail');
      expect(firstItem).not.toHaveProperty('billingAddress');
      expect(firstItem).not.toHaveProperty('metadata');
    });

    it('bad case 응답에는 전체 데이터가 포함된다', () => {
      const badResponse = buildResponseBad(invoices) as {
        success: boolean;
        data: typeof invoices;
        count: number;
        timestamp: string;
      };

      expect(badResponse.success).toBe(true);
      expect(badResponse.data.length).toBe(50);

      const firstItem = badResponse.data[0];
      // 전체 데이터 포함
      expect(firstItem).toHaveProperty('manifests');
      expect(firstItem).toHaveProperty('customerEmail');
      expect(firstItem).toHaveProperty('metadata');
      expect(firstItem.manifests.length).toBe(10);
    });
  });

  describe('E-3: heap 사용량 비교', () => {
    it('good case 응답 생성이 bad case보다 heap을 적게 사용한다', () => {
      const largeInvoices = createLargeInvoiceBody(100, 20);

      if (typeof global.gc === 'function') global.gc();
      const beforeBad = process.memoryUsage().heapUsed;

      const badResponses: object[] = [];
      for (let i = 0; i < 10; i++) {
        badResponses.push(buildResponseBad(largeInvoices));
      }
      const afterBad = process.memoryUsage().heapUsed;
      const badDiff = afterBad - beforeBad;
      badResponses.length = 0;

      if (typeof global.gc === 'function') global.gc();
      const beforeGood = process.memoryUsage().heapUsed;

      const goodResponses: object[] = [];
      for (let i = 0; i < 10; i++) {
        goodResponses.push(buildResponseGood(largeInvoices));
      }
      const afterGood = process.memoryUsage().heapUsed;
      const goodDiff = afterGood - beforeGood;
      goodResponses.length = 0;

      console.log(`  Bad  heap diff : ${(badDiff / 1024).toFixed(1)} KB`);
      console.log(`  Good heap diff : ${(goodDiff / 1024).toFixed(1)} KB`);

      // GC 타이밍 변동성을 고려한 soft assertion
      expect(badDiff).toBeGreaterThanOrEqual(goodDiff - 5 * 1024 * 1024); // 5MB 오차 허용
    });
  });
});
