/**
 * Invoice Service
 *
 * 시나리오 C: 반복 조회 비교 (find loop vs Map lookup)
 * 시나리오 E: 응답 payload 비교 (full object vs minimal fields)
 */
import { Injectable } from '@nestjs/common';
import { InvoiceBody, ManifestItem } from '../utils/fixture.util';

export interface InvoiceSummary {
  invoiceId: string;
  status: string;
  totalAmount: number;
  manifestCount: number;
}

/**
 * 시나리오 C - Bad case:
 * 루프 안에서 같은 배열에 대해 find()를 반복 호출 → O(n²)
 */
export function matchManifestsBad(
  invoices: InvoiceBody[],
  trackingNumbers: string[],
): ManifestItem[] {
  const result: ManifestItem[] = [];
  for (const trackingNumber of trackingNumbers) {
    for (const invoice of invoices) {
      // ⚠️ 문제: 매 반복마다 모든 invoice의 manifests를 순회 → O(invoices × manifests × trackingNumbers)
      const found = invoice.manifests.find(
        (m) => m.trackingNumber === trackingNumber,
      );
      if (found) {
        result.push(found);
        break;
      }
    }
  }
  return result;
}

/**
 * 시나리오 C - Good case:
 * 한 번 Map으로 변환 후 O(1) lookup
 */
export function matchManifestsGood(
  invoices: InvoiceBody[],
  trackingNumbers: string[],
): ManifestItem[] {
  // ✅ 개선: 한 번만 Map 생성 → O(n) + O(1) lookup
  const manifestMap = new Map<string, ManifestItem>();
  for (const invoice of invoices) {
    for (const manifest of invoice.manifests) {
      manifestMap.set(manifest.trackingNumber, manifest);
    }
  }

  const result: ManifestItem[] = [];
  for (const trackingNumber of trackingNumbers) {
    const found = manifestMap.get(trackingNumber);
    if (found) result.push(found);
  }
  return result;
}

/**
 * 시나리오 E - Bad case:
 * success/failure에 큰 객체 포함
 */
export function buildResponseBad(invoices: InvoiceBody[]): object {
  return {
    success: true,
    // ⚠️ 문제: 전체 객체 배열을 응답에 포함 → 직렬화 비용 증가
    data: invoices,
    count: invoices.length,
    timestamp: new Date().toISOString(),
  };
}

/**
 * 시나리오 E - Good case:
 * 최소 필드만 반환
 */
export function buildResponseGood(invoices: InvoiceBody[]): object {
  // ✅ 개선: 필요한 핵심 필드만 응답에 포함
  const summaries: InvoiceSummary[] = invoices.map((inv) => ({
    invoiceId: inv.invoiceId,
    status: inv.status,
    totalAmount: inv.totalAmount,
    manifestCount: inv.manifests.length,
  }));
  return {
    success: true,
    data: summaries,
    count: invoices.length,
    timestamp: new Date().toISOString(),
  };
}

@Injectable()
export class InvoiceService {
  processInvoices(invoices: InvoiceBody[]): InvoiceSummary[] {
    return invoices.map((inv) => ({
      invoiceId: inv.invoiceId,
      status: inv.status,
      totalAmount: inv.totalAmount,
      manifestCount: inv.manifests.length,
    }));
  }
}
