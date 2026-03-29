/**
 * Concurrency Utility
 * p-limit을 활용한 동시성 제어 헬퍼
 */
import pLimit from 'p-limit';

export interface ConcurrencyResult<T> {
  results: Array<PromiseSettledResult<T>>;
  durationMs: number;
  peakHeapUsed: number;
}

/**
 * Bad case: 큰 배열을 한꺼번에 Promise.allSettled로 처리
 * - 모든 promise가 동시에 실행되어 peak heap이 커짐
 */
export async function processAllAtOnce<T>(
  items: T[],
  processor: (item: T, index: number) => Promise<unknown>,
): Promise<ConcurrencyResult<unknown>> {
  const start = performance.now();
  let peakHeapUsed = process.memoryUsage().heapUsed;

  const trackHeap = setInterval(() => {
    const current = process.memoryUsage().heapUsed;
    if (current > peakHeapUsed) {
      peakHeapUsed = current;
    }
  }, 10);

  const results = await Promise.allSettled(
    items.map((item, index) => processor(item, index)),
  );

  clearInterval(trackHeap);
  const durationMs = performance.now() - start;
  return { results, durationMs, peakHeapUsed };
}

/**
 * Good case: p-limit을 사용한 동시성 제한 처리
 * - concurrency 수만큼만 동시 실행되어 peak heap을 제한
 */
export async function processWithConcurrencyLimit<T>(
  items: T[],
  processor: (item: T, index: number) => Promise<unknown>,
  concurrency: number,
): Promise<ConcurrencyResult<unknown>> {
  const limit = pLimit(concurrency);
  const start = performance.now();
  let peakHeapUsed = process.memoryUsage().heapUsed;

  const trackHeap = setInterval(() => {
    const current = process.memoryUsage().heapUsed;
    if (current > peakHeapUsed) {
      peakHeapUsed = current;
    }
  }, 10);

  const results = await Promise.allSettled(
    items.map((item, index) => limit(() => processor(item, index))),
  );

  clearInterval(trackHeap);
  const durationMs = performance.now() - start;
  return { results, durationMs, peakHeapUsed };
}

/**
 * 배열을 청크로 분할합니다.
 */
export function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * 청크 단위로 순차 처리합니다.
 */
export async function processInChunks<T>(
  items: T[],
  processor: (item: T, index: number) => Promise<unknown>,
  chunkSize: number,
): Promise<ConcurrencyResult<unknown>> {
  const chunks = chunk(items, chunkSize);
  const start = performance.now();
  let peakHeapUsed = process.memoryUsage().heapUsed;
  const allResults: Array<PromiseSettledResult<unknown>> = [];

  for (const c of chunks) {
    const chunkResults = await Promise.allSettled(
      c.map((item, index) => processor(item, index)),
    );
    allResults.push(...chunkResults);
    const current = process.memoryUsage().heapUsed;
    if (current > peakHeapUsed) {
      peakHeapUsed = current;
    }
  }

  const durationMs = performance.now() - start;
  return { results: allResults, durationMs, peakHeapUsed };
}
