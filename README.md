# serialize-lab

> NestJS + Sequelize ORM 메모리/직렬화 성능 비교 실험 프로젝트

[![Node.js](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue)](https://www.typescriptlang.org)
[![NestJS](https://img.shields.io/badge/NestJS-10-red)](https://nestjs.com)

---

## 📌 프로젝트 목적

대용량 요청 처리 시 **메모리 사용량 증가 원인을 재현하고 비교 측정**할 수 있는 샘플 프로젝트입니다.

다음 가설들을 **코드와 테스트로 검증**합니다:

1. request body 전체를 구조화 로그로 남기면 메모리 사용량과 직렬화 비용이 증가한다.
2. ORM instance를 만든 뒤 `get({ plain: true })`로 다시 plain object로 변환하면 핫패스에서 불필요한 객체 복제 비용이 생긴다.
3. read-only 조회에서는 `raw: true`가 ORM instance 생성 + plain 변환보다 더 효율적일 수 있다.
4. 루프 안에서 같은 배열에 대해 `find()`를 반복 호출하면 비효율적이며 `Map` lookup이 더 낫다.
5. 큰 청크를 `Promise.allSettled(...map(...))`로 한꺼번에 처리하면 peak memory가 커질 수 있고, concurrency 제한이 도움이 될 수 있다.
6. success/failure payload에 큰 객체를 그대로 담으면 응답 메모리 사용량이 증가한다.

---

## 🗂 리포지토리 구조

```
serialize-lab/
├── src/
│   ├── main.ts                          # 애플리케이션 진입점
│   ├── app.module.ts                    # NestJS 루트 모듈
│   ├── config/
│   │   └── database.config.ts          # SQLite(테스트)/PostgreSQL 설정
│   ├── models/
│   │   ├── invoice.model.ts            # Invoice Sequelize 모델
│   │   └── manifest.model.ts           # Manifest Sequelize 모델
│   ├── repositories/
│   │   └── invoice.repository.ts       # findOne/findAll × Model/Plain/Raw
│   ├── controllers/
│   │   └── invoice.controller.ts       # bad/good 케이스 HTTP API
│   ├── middleware/
│   │   └── request-logger.middleware.ts # 전체 body vs summary 로깅
│   ├── services/
│   │   └── invoice.service.ts          # find loop vs Map, payload 비교
│   └── utils/
│       ├── fixture.util.ts             # createLargeInvoiceBody() 등
│       ├── memory.util.ts              # process.memoryUsage() 측정/포맷
│       └── concurrency.util.ts         # p-limit, chunk 처리 유틸
├── test/
│   └── scenarios/
│       ├── a-logging.spec.ts           # 시나리오 A: 로깅 비교
│       ├── b-repository.spec.ts        # 시나리오 B: ORM 조회 비교
│       ├── c-repeated-find.spec.ts     # 시나리오 C: 반복 조회 비교
│       ├── d-concurrency.spec.ts       # 시나리오 D: 병렬 처리 비교
│       └── e-payload.spec.ts           # 시나리오 E: 응답 payload 비교
├── benchmarks/
│   ├── logging.bench.ts                # 로깅 벤치마크
│   ├── repo.bench.ts                   # Repository 조회 벤치마크
│   ├── concurrency.bench.ts            # 동시성 벤치마크
│   └── run-all.bench.ts                # 전체 벤치마크 실행기
├── scripts/
│   └── run-all-benches.sh              # --expose-gc 기반 실행 스크립트
├── jest.config.js
├── tsconfig.json
├── package.json
└── README.md
```

---

## 🚀 실행 방법

### 설치

```bash
npm install
```

### 테스트 실행

```bash
# 전체 테스트 (순차 실행)
npm test

# 메모리 측정 테스트 (--expose-gc 활성화, max heap 512MB)
npm run test:mem

# 모든 벤치마크 실행
npm run test:bench
```

### 개별 벤치마크

```bash
# 로깅 벤치마크 (bad vs good)
npm run bench:logging

# Repository 조회 벤치마크 (plain vs raw)
npm run bench:repo

# 동시성 벤치마크 (allSettled vs p-limit)
npm run bench:concurrency

# 전체 벤치마크 (--expose-gc + 순서대로)
npm run bench:all
```

### 개발 서버 실행

```bash
# SQLite 모드로 로컬 실행
USE_SQLITE=true npm run start:dev

# PostgreSQL 모드로 실행
DB_HOST=localhost DB_USER=postgres DB_PASS=postgres DB_NAME=serialize_lab npm run start:dev
```

---

## 📖 시나리오 상세 설명

### 시나리오 A: 로깅 비교

| | Bad Case | Good Case |
|---|---|---|
| 방식 | `JSON.stringify({ body: req.body })` | `JSON.stringify({ summary: summarize(body) })` |
| 로그 크기 | Body 크기에 비례 (수십~수백 KB) | 항상 수백 byte 수준 |
| 메모리 영향 | 큰 문자열 생성으로 heap 증가 | 고정 크기 문자열 |

**핵심 포인트**: 대용량 요청이 동시에 들어오면 각 요청마다 수백 KB의 직렬화 문자열이 heap에 쌓인다.

```typescript
// Bad case
console.log('[BAD_LOGGER]', JSON.stringify({ body: req.body }));

// Good case
const summary = summarizeInvoiceBody(req.body);
console.log('[GOOD_LOGGER]', JSON.stringify({ summary }));
```

---

### 시나리오 B: Repository 조회 비교

| 메서드 | 방식 | 특징 |
|---|---|---|
| `findOneModel` | ORM instance 그대로 | Sequelize 기능 활용 가능, 내부 메타데이터 포함 |
| `findOnePlain` | `instance.get({ plain: true })` | **Bad case**: instance 생성 후 복사 이중 비용 |
| `findOneRaw` | `{ raw: true, nest: true }` | **Good case**: instance 없이 바로 plain object |

---

### 시나리오 C: 반복 조회 비교

```typescript
// Bad case: O(n × m × k) - 루프 안에서 반복 find
for (const trackingNumber of trackingNumbers) {
  for (const invoice of invoices) {
    const found = invoice.manifests.find(m => m.trackingNumber === trackingNumber);
    if (found) break;
  }
}

// Good case: O(n + k) - Map 한 번 생성 후 O(1) lookup
const manifestMap = new Map<string, ManifestItem>();
for (const invoice of invoices) {
  for (const manifest of invoice.manifests) {
    manifestMap.set(manifest.trackingNumber, manifest);
  }
}
for (const trackingNumber of trackingNumbers) {
  manifestMap.get(trackingNumber);
}
```

---

### 시나리오 D: 병렬 처리 비교

```typescript
// Bad case: 모든 항목을 동시에 처리 → peak heap 증가
await Promise.allSettled(items.map(item => process(item)));

// Good case: p-limit으로 동시 실행 수 제한
const limit = pLimit(10);
await Promise.allSettled(items.map(item => limit(() => process(item))));

// Good case 2: 청크 단위 처리
for (const c of chunk(items, 10)) {
  await Promise.allSettled(c.map(item => process(item)));
}
```

---

### 시나리오 E: 응답 Payload 비교

```typescript
// Bad case: 큰 객체 전체 포함
return { success: true, data: invoices, count: invoices.length };

// Good case: 최소 필드만 반환
return {
  success: true,
  data: invoices.map(inv => ({
    invoiceId: inv.invoiceId,
    status: inv.status,
    totalAmount: inv.totalAmount,
    manifestCount: inv.manifests.length,
  })),
  count: invoices.length,
};
```

---

## 🔍 Sequelize 핵심 용어 설명

### `plain` (get({ plain: true }))

Sequelize Model instance에서 순수 JavaScript 객체(`dataValues`)를 추출합니다.

```typescript
const instance = await InvoiceModel.findByPk(1);
// instance는 Sequelize Model instance
// 내부에 _previousDataValues, _changed, _options, isNewRecord 등 메타데이터 포함

const plain = instance.get({ plain: true });
// plain은 순수 { invoiceId: '...', orderId: '...', ... } 형태의 객체
```

### `raw: true`

ORM instance를 생성하지 않고 DB 결과를 바로 plain object로 반환합니다.

```typescript
const result = await InvoiceModel.findByPk(1, { raw: true });
// result는 처음부터 plain object
// Sequelize instance 생성 단계를 건너뜀 → 메모리/시간 절약
```

### `nest: true`

`raw: true`와 함께 사용할 때, JOIN 결과의 점 표기법을 중첩 객체로 변환합니다.

```typescript
// raw: true만 사용 시 (flat)
{ 'invoiceId': 'INV-001', 'manifests.trackingNumber': 'KR123' }

// raw: true + nest: true 사용 시 (nested)
{ invoiceId: 'INV-001', manifests: { trackingNumber: 'KR123' } }
```

---

## ⚠️ 왜 `get({ plain: true })`가 핫패스에서 비용이 될 수 있는가

`get({ plain: true })`는 편리하지만 다음 두 단계의 비용이 발생합니다:

1. **ORM instance 생성**: Sequelize가 DB 결과를 Model instance로 래핑 (메타데이터 포함)
2. **plain 변환**: `get()` 호출 시 `dataValues`를 새 객체에 복사

```
DB 결과 → [1] Sequelize Model instance → [2] get({ plain: true }) → plain object
                 (메모리 할당)                  (객체 복사)
```

반면 `raw: true`는:

```
DB 결과 → [1] plain object (바로)
               (메모리 절약)
```

**실무 권장사항**:
- **write / 복잡한 조회**: ORM instance 사용 (Sequelize hooks, validation 활용)
- **read-only / 대량 조회**: `raw: true` + `nest: true` 사용

---

## 🛠 node --expose-gc와 process.memoryUsage() 사용법

### --expose-gc 활성화

```bash
# 일반 실행
node script.js

# --expose-gc 활성화 (GC 수동 제어 가능)
node --expose-gc script.js
```

### 메모리 측정 예시

```typescript
// GC 강제 실행 (--expose-gc 필요)
if (typeof global.gc === 'function') {
  global.gc();
}

const before = process.memoryUsage();
// ... 작업 수행 ...
const after = process.memoryUsage();

console.log('heapUsed diff:', after.heapUsed - before.heapUsed, 'bytes');
```

### memoryUsage() 필드 설명

| 필드 | 설명 |
|---|---|
| `rss` | Resident Set Size - 전체 프로세스 메모리 |
| `heapTotal` | V8이 OS로부터 할당받은 총 heap |
| `heapUsed` | 실제 사용 중인 heap (핵심 지표) |
| `external` | C++ 객체에 바인딩된 메모리 |
| `arrayBuffers` | ArrayBuffer/SharedArrayBuffer 할당 메모리 |

### 테스트에서 사용

```typescript
import { takeSnapshot, diffSnapshots, printDiff } from '../src/utils/memory.util';

const before = takeSnapshot('before', true); // true = GC 실행 후 측정
// ... 작업 수행 ...
const after = takeSnapshot('after', true);
const diff = diffSnapshots(before, after);
printDiff(diff); // 예쁘게 출력
```

---

## 📊 결과 해석 방법

### 직렬화 크기 비교

```
Bad  log size : 245.3 KB   ← body 50개 × manifests 10개 전체 포함
Good log size : 0.2 KB     ← summary만 포함
Ratio         : bad/good = 1227x
```

→ 동시 요청 100개가 들어오면 bad case는 순간적으로 ~24.5 MB의 로그 문자열이 heap에 생성됩니다.

### ORM 조회 비교

```
findOnePlain 20x : 45.32 ms
findOneRaw   20x : 38.71 ms
```

→ SQLite에서는 차이가 작지만, PostgreSQL + 대용량 결과셋에서는 차이가 더 커집니다.

### Concurrency 비교

```
allSettled (no limit) peak heap : 128.45 MB
p-limit concurrency=10 peak heap: 89.23 MB
p-limit concurrency=5  peak heap: 67.12 MB
```

→ concurrency를 줄일수록 peak heap이 감소하지만 처리 시간은 증가합니다.

---

## ⚡ 한계점

1. **SQLite vs PostgreSQL**: 테스트는 SQLite in-memory를 사용하므로 PostgreSQL 대비 성능 특성이 다릅니다. 실제 환경에서는 네트워크 레이턴시, connection pool 등의 요소가 추가됩니다.

2. **GC 타이밍 불확실성**: Node.js GC는 비결정적(non-deterministic)이므로 `heapUsed` 측정이 흔들릴 수 있습니다. `--expose-gc`로 측정 전 GC를 강제 실행하면 더 안정적입니다.

3. **JIT 최적화**: V8 엔진의 JIT 컴파일로 인해 소규모 데이터에서는 이론적 Big-O 차이가 측정에 나타나지 않을 수 있습니다. 충분히 큰 데이터셋으로 테스트하세요.

4. **Flaky 테스트**: 메모리 비교 테스트는 환경에 따라 실패할 수 있습니다. `threshold` 값을 조정하거나 `--runInBand`를 사용하세요.

5. **p-limit 버전**: 이 프로젝트는 `p-limit@3`(CommonJS)을 사용합니다. ESM 환경에서는 `p-limit@5+`를 사용하세요.

---

## 🏭 실무 적용 가이드

### 1. 로깅 최적화

```typescript
// ❌ Bad: body 전체 로깅
logger.info({ body: req.body }, 'Request received');

// ✅ Good: summary만 로깅, 디버그가 필요할 때만 상세 로깅
logger.info({ summary: summarizeBody(req.body) }, 'Request received');
logger.debug({ body: req.body }, 'Request details'); // 필요 시만
```

### 2. Repository 패턴 최적화

```typescript
// read-only 조회용 별도 메서드 제공
class InvoiceReadRepository {
  // ✅ 목록 조회: raw: true로 메모리 절약
  async findAll(): Promise<PlainInvoice[]> {
    return InvoiceModel.findAll({ raw: true, nest: true });
  }

  // ✅ 단건 조회: 필요한 경우 ORM instance도 OK
  async findById(id: number): Promise<InvoiceModel | null> {
    return InvoiceModel.findByPk(id);
  }
}
```

### 3. Read Repository / Write Repository 분리 전략 (CQRS)

```typescript
// Write Repository: ORM instance 사용 (hooks, validation 필요)
class InvoiceWriteRepository {
  async save(data: CreateInvoiceDto): Promise<InvoiceModel> {
    return InvoiceModel.create(data);
  }
  async update(id: number, data: UpdateInvoiceDto): Promise<void> {
    const instance = await InvoiceModel.findByPk(id);
    await instance?.update(data); // hooks 실행
  }
}

// Read Repository: raw: true 사용 (성능 최적화)
class InvoiceReadRepository {
  async findSummaries(): Promise<InvoiceSummary[]> {
    return InvoiceModel.findAll({
      attributes: ['id', 'invoiceId', 'status', 'totalAmount'],
      raw: true,
    });
  }
}
```

### 4. 동시성 제어

```typescript
// ✅ 외부 API 호출, DB 배치 처리에 p-limit 적용
const limit = pLimit(process.env.CONCURRENCY ? parseInt(process.env.CONCURRENCY) : 10);
await Promise.allSettled(items.map(item => limit(() => process(item))));
```

### 5. 응답 최적화

```typescript
// ✅ API 응답에는 클라이언트가 필요한 필드만 포함
// 내부 모델과 API 응답 DTO를 분리
class InvoiceResponseDto {
  invoiceId: string;
  status: string;
  totalAmount: number;
  // manifests, metadata 등 큰 필드는 별도 API로 제공
}
```

---

## 📏 테스트 Threshold 설명

| 테스트 | Threshold | 근거 |
|---|---|---|
| 로그 크기 비교 | bad > good × 10 | summary가 전체의 1/10 이하 크기 |
| good 응답 크기 | < 8 KB | 50개 요약만 포함 (summary) |
| findOneRaw 시간 | < findOnePlain × 2 | SQLite에서는 차이 미미, 오차 허용 |
| 동시 처리 결과 수 | 100% | 모든 항목 처리 보장 |
| bad 응답 크기 | > good × 10 | manifests 포함 여부 차이 |
| heap 비교 | 5 MB 오차 허용 | GC 타이밍 변동성 |

> **Flaky 감소 팁**: 메모리 관련 테스트는 `--runInBand`로 단일 프로세스에서 실행하고, 가능하면 `--expose-gc`를 활성화하세요.

---

## 🔗 참고 자료

- [Sequelize raw queries](https://sequelize.org/docs/v6/core-concepts/raw-queries/)
- [p-limit GitHub](https://github.com/sindresorhus/p-limit)
- [Node.js process.memoryUsage()](https://nodejs.org/api/process.html#processmemoryusage)
- [V8 heap snapshots](https://nodejs.org/en/docs/guides/diagnostics/memory/using-heap-snapshot)
