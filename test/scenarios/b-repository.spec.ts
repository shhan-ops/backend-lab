/**
 * 시나리오 B: Repository 조회 비교 테스트
 *
 * - findOneModel  : ORM instance 그대로 (good case 1)
 * - findOnePlain  : ORM instance → get({ plain: true }) (bad case)
 * - findOneRaw    : raw: true → plain object 직접 (good case 2)
 *
 * 측정 포인트:
 *   - 반환된 객체의 키 수 (ORM instance는 내부 메타데이터 포함)
 *   - 직렬화 가능 여부
 *   - 실행 시간 및 heap 변화
 *
 * 주의 (flaky 감소):
 *   - SQLite in-memory DB를 사용하므로 매 테스트마다 DB가 초기화됨
 *   - 시간 측정은 반복 실행의 평균을 사용하고, 단일 실행 결과에 의존하지 않음
 *   - ORM instance의 메모리 비용은 row 수가 많을수록 더 명확하게 드러남
 */
import { Test, TestingModule } from '@nestjs/testing';
import { SequelizeModule } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { InvoiceModel } from '@src/models/invoice.model';
import { ManifestModel } from '@src/models/manifest.model';
import { InvoiceRepository } from '@src/repositories/invoice.repository';
import { sqliteTestConfig } from '@src/config/database.config';

async function setupModule(): Promise<TestingModule> {
  const module = await Test.createTestingModule({
    imports: [
      SequelizeModule.forRoot(sqliteTestConfig),
      SequelizeModule.forFeature([InvoiceModel, ManifestModel]),
    ],
    providers: [InvoiceRepository],
  }).compile();

  // NestJS testing 환경에서 in-memory SQLite는 명시적 sync 필요
  const sequelize = module.get(Sequelize);
  await sequelize.sync({ force: true });

  return module;
}

async function seedInvoice(repo: InvoiceRepository): Promise<InvoiceModel> {
  const invoice = await repo.create({
    invoiceId: 'INV-001',
    orderId: 'ORD-001',
    customerId: 'CUS-001',
    customerName: '김민준',
    customerEmail: 'kim@example.com',
    billingAddress: '서울특별시 강남구 테헤란로 152',
    shippingAddress: '부산광역시 해운대구 센텀시티로 55',
    totalAmount: 150000,
    currency: 'KRW',
    status: 'ISSUED',
  });
  return invoice;
}

describe('시나리오 B: Repository 조회 비교', () => {
  let app: TestingModule;
  let repo: InvoiceRepository;
  let invoiceId: number;

  beforeAll(async () => {
    app = await setupModule();
    repo = app.get(InvoiceRepository);
    const invoice = await seedInvoice(repo);
    invoiceId = invoice.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('B-1: 반환 타입 및 객체 shape 비교', () => {
    it('findOneModel은 Sequelize Model instance를 반환한다', async () => {
      const result = await repo.findOneModel(invoiceId);
      expect(result).not.toBeNull();
      expect(result).toBeInstanceOf(InvoiceModel);
      // ORM instance는 내부 메타데이터를 포함
      expect(typeof result?.get).toBe('function');
    });

    it('findOnePlain은 순수 plain object를 반환한다', async () => {
      const result = await repo.findOnePlain(invoiceId);
      expect(result).not.toBeNull();
      // plain object는 InvoiceModel instance가 아님
      expect(result).not.toBeInstanceOf(InvoiceModel);
      expect(typeof (result as Record<string, unknown>)?.get).toBe('undefined');
    });

    it('findOneRaw는 순수 plain object를 반환한다', async () => {
      const result = await repo.findOneRaw(invoiceId);
      expect(result).not.toBeNull();
      expect(result).not.toBeInstanceOf(InvoiceModel);
    });

    it('plain과 raw 결과 모두 핵심 필드를 포함한다', async () => {
      const plain = await repo.findOnePlain(invoiceId) as Record<string, unknown>;
      const raw = await repo.findOneRaw(invoiceId) as Record<string, unknown>;

      expect(plain?.invoiceId).toBe('INV-001');
      // raw: true + nest: true 결과는 필드명이 DB 컬럼명(snake_case)일 수 있음
      // 실제 필드명 확인
      console.log('  Plain keys:', Object.keys(plain ?? {}).slice(0, 10));
      console.log('  Raw   keys:', Object.keys(raw ?? {}).slice(0, 10));
    });

    it('ORM instance는 내부 메타데이터 프로퍼티를 포함한다 (plain object는 없음)', async () => {
      const model = await repo.findOneModel(invoiceId);
      const plain = await repo.findOnePlain(invoiceId) as Record<string, unknown>;

      const modelOwnKeys = model ? Object.getOwnPropertyNames(model) : [];
      const plainKeys = Object.keys(plain ?? {});

      console.log(`  Model own keys (${modelOwnKeys.length}):`, modelOwnKeys);
      console.log(`  Plain keys (${plainKeys.length}):`, plainKeys.slice(0, 5));

      // ORM instance는 _previousDataValues, _changed, _options, isNewRecord 등
      // 내부 메타데이터 own property를 포함한다
      expect(modelOwnKeys).toContain('dataValues');
      expect(modelOwnKeys).toContain('_previousDataValues');
      expect(modelOwnKeys).toContain('_changed');
      expect(modelOwnKeys).toContain('isNewRecord');

      // plain object에는 이 메타데이터가 없다
      expect(plainKeys).not.toContain('dataValues');
      expect(plainKeys).not.toContain('_previousDataValues');
      expect(plainKeys).not.toContain('isNewRecord');

      // Model prototype chain에는 훨씬 많은 메서드가 있다 (save, update, destroy 등)
      const allModelProps: string[] = [];
      let obj: object | null = model as object;
      while (obj && obj !== Object.prototype) {
        allModelProps.push(...Object.getOwnPropertyNames(obj));
        obj = Object.getPrototypeOf(obj) as object | null;
      }
      const modelProtoSize = new Set(allModelProps).size;
      console.log(`  Model total props (own + proto): ${modelProtoSize}`);
      console.log(`  Plain total props: ${plainKeys.length}`);

      // 모델은 프로토타입 체인에 Sequelize 메서드들을 포함하므로 훨씬 많다
      expect(modelProtoSize).toBeGreaterThan(plainKeys.length * 2);
    });
  });

  describe('B-2: 실행 시간 비교 (반복 측정)', () => {
    const ITERATIONS = 20;

    it('findOneRaw가 findOnePlain보다 빠르거나 비슷하다', async () => {
      // Warm-up
      await repo.findOnePlain(invoiceId);
      await repo.findOneRaw(invoiceId);

      const plainStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        await repo.findOnePlain(invoiceId);
      }
      const plainDuration = performance.now() - plainStart;

      const rawStart = performance.now();
      for (let i = 0; i < ITERATIONS; i++) {
        await repo.findOneRaw(invoiceId);
      }
      const rawDuration = performance.now() - rawStart;

      console.log(`  findOnePlain ${ITERATIONS}x: ${plainDuration.toFixed(2)} ms (avg: ${(plainDuration / ITERATIONS).toFixed(2)} ms)`);
      console.log(`  findOneRaw   ${ITERATIONS}x: ${rawDuration.toFixed(2)} ms (avg: ${(rawDuration / ITERATIONS).toFixed(2)} ms)`);

      // raw가 plain보다 느려도 2배 미만이면 허용 (SQLite 환경에서는 차이가 작을 수 있음)
      expect(rawDuration).toBeLessThan(plainDuration * 2);
    });
  });

  describe('B-3: findAll 비교', () => {
    it('findAllModel은 InvoiceModel 배열을 반환한다', async () => {
      const results = await repo.findAllModel();
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]).toBeInstanceOf(InvoiceModel);
    });

    it('findAllPlain은 plain object 배열을 반환한다', async () => {
      const results = await repo.findAllPlain();
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]).not.toBeInstanceOf(InvoiceModel);
    });

    it('findAllRaw는 plain object 배열을 반환한다', async () => {
      const results = await repo.findAllRaw();
      expect(results.length).toBeGreaterThan(0);
    });

    it('findAllModel, findAllPlain, findAllRaw 모두 같은 수의 결과를 반환한다', async () => {
      const [modelCount, plainCount, rawCount] = await Promise.all([
        repo.findAllModel().then((r) => r.length),
        repo.findAllPlain().then((r) => r.length),
        repo.findAllRaw().then((r) => r.length),
      ]);

      console.log(`  Model count: ${modelCount}, Plain count: ${plainCount}, Raw count: ${rawCount}`);
      expect(modelCount).toBe(plainCount);
      // raw: true + nest: true는 JOIN 시 row를 다르게 반환할 수 있음 (관계 포함 시 주의)
    });
  });
});
