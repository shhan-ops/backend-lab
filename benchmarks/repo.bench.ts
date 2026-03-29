/**
 * Repository Benchmark
 * plain vs raw: true 조회 방식의 성능 차이를 벤치마크합니다.
 *
 * 실행: node --expose-gc ts-node/bin/ts-node benchmarks/repo.bench.ts
 *
 * 참고: 이 벤치마크는 SQLite in-memory를 사용합니다.
 * PostgreSQL 환경에서는 차이가 더 클 수 있습니다.
 */
import 'reflect-metadata';
import { Sequelize } from 'sequelize-typescript';
import { InvoiceModel } from '../src/models/invoice.model';
import { ManifestModel } from '../src/models/manifest.model';
import {
  takeSnapshot,
  diffSnapshots,
  printDiff,
  printComparisonTable,
} from '../src/utils/memory.util';

const ITERATIONS = 30;
const SEED_COUNT = 20;

async function setupDb(): Promise<Sequelize> {
  const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    models: [InvoiceModel, ManifestModel],
    logging: false,
  });
  await sequelize.sync({ force: true });
  return sequelize;
}

async function seedData(sequelize: Sequelize): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 0; i < SEED_COUNT; i++) {
    const invoice = await InvoiceModel.create({
      invoiceId: `INV-BENCH-${i}`,
      orderId: `ORD-${i}`,
      customerId: `CUS-${i}`,
      customerName: `고객${i}`,
      customerEmail: `user${i}@bench.com`,
      billingAddress: `서울특별시 강남구 테헤란로 ${i * 10}`,
      shippingAddress: `부산광역시 해운대구 센텀시티로 ${i * 10}`,
      totalAmount: 100000 + i * 1000,
      currency: 'KRW',
      status: 'ISSUED',
    });

    // 각 인보이스에 5개의 매니페스트 생성
    for (let j = 0; j < 5; j++) {
      await ManifestModel.create({
        invoiceId: invoice.id,
        manifestId: `MNF-${i}-${j}`,
        trackingNumber: `KR${1000000000 + i * 100 + j}`,
        senderName: `발송인${j}`,
        senderAddress: `경기도 수원시 영통구 ${j}`,
        senderPhone: `010-1234-${String(j).padStart(4, '0')}`,
        receiverName: `수취인${j}`,
        receiverAddress: `서울특별시 강남구 역삼동 ${j}`,
        receiverPhone: `010-5678-${String(j).padStart(4, '0')}`,
        productName: `상품${j}`,
        quantity: j + 1,
        weight: (j + 1) * 0.5,
        price: 10000 + j * 1000,
        status: 'IN_TRANSIT',
      });
    }

    ids.push(invoice.id);
  }
  return ids;
}

async function runRepoBenchmark(): Promise<void> {
  console.log('\n═══════════════════════════════════════════════════');
  console.log('  🗄️  Repository Benchmark: plain vs raw');
  console.log('═══════════════════════════════════════════════════');

  const sequelize = await setupDb();
  const ids = await seedData(sequelize);
  const firstId = ids[0];

  console.log(`\n📊 Seeded ${SEED_COUNT} invoices with 5 manifests each`);

  const tableRows: Array<{ label: string; heapUsedMB: number; durationMs: number }> = [];

  // === findOne 비교 ===
  console.log('\n--- findOne 비교 ---');

  // Warm-up
  await InvoiceModel.findByPk(firstId, { include: [{ model: ManifestModel, as: 'manifests' }] });
  await InvoiceModel.findByPk(firstId, { include: [{ model: ManifestModel, as: 'manifests' }], raw: true, nest: true });

  // findOneModel
  const modelBefore = takeSnapshot('findOne-model-before');
  const modelStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    await InvoiceModel.findByPk(firstId, {
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
  }
  const modelDuration = performance.now() - modelStart;
  const modelAfter = takeSnapshot('findOne-model-after');
  const modelDiff = diffSnapshots(modelBefore, modelAfter);

  // findOnePlain
  const plainBefore = takeSnapshot('findOne-plain-before');
  const plainStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    const instance = await InvoiceModel.findByPk(firstId, {
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
    instance?.get({ plain: true });
  }
  const plainDuration = performance.now() - plainStart;
  const plainAfter = takeSnapshot('findOne-plain-after');
  const plainDiff = diffSnapshots(plainBefore, plainAfter);

  // findOneRaw
  const rawBefore = takeSnapshot('findOne-raw-before');
  const rawStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    await InvoiceModel.findByPk(firstId, {
      include: [{ model: ManifestModel, as: 'manifests' }],
      raw: true,
      nest: true,
    });
  }
  const rawDuration = performance.now() - rawStart;
  const rawAfter = takeSnapshot('findOne-raw-after');
  const rawDiff = diffSnapshots(rawBefore, rawAfter);

  console.log(`  findOneModel ${ITERATIONS}x : ${modelDuration.toFixed(2)} ms`);
  console.log(`  findOnePlain ${ITERATIONS}x : ${plainDuration.toFixed(2)} ms`);
  console.log(`  findOneRaw   ${ITERATIONS}x : ${rawDuration.toFixed(2)} ms`);
  printDiff(modelDiff);
  printDiff(plainDiff);
  printDiff(rawDiff);

  tableRows.push(
    { label: 'findOneModel', heapUsedMB: modelDiff.heapUsed / 1024 / 1024, durationMs: modelDuration },
    { label: 'findOnePlain (bad)', heapUsedMB: plainDiff.heapUsed / 1024 / 1024, durationMs: plainDuration },
    { label: 'findOneRaw (good)', heapUsedMB: rawDiff.heapUsed / 1024 / 1024, durationMs: rawDuration },
  );

  // === findAll 비교 ===
  console.log('\n--- findAll 비교 ---');

  // findAllModel
  const allModelBefore = takeSnapshot('findAll-model-before');
  const allModelStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    await InvoiceModel.findAll({ include: [{ model: ManifestModel, as: 'manifests' }] });
  }
  const allModelDuration = performance.now() - allModelStart;
  const allModelAfter = takeSnapshot('findAll-model-after');

  // findAllPlain
  const allPlainBefore = takeSnapshot('findAll-plain-before');
  const allPlainStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    const instances = await InvoiceModel.findAll({ include: [{ model: ManifestModel, as: 'manifests' }] });
    instances.map((inst) => inst.get({ plain: true }));
  }
  const allPlainDuration = performance.now() - allPlainStart;
  const allPlainAfter = takeSnapshot('findAll-plain-after');

  // findAllRaw
  const allRawBefore = takeSnapshot('findAll-raw-before');
  const allRawStart = performance.now();
  for (let i = 0; i < ITERATIONS; i++) {
    await InvoiceModel.findAll({
      include: [{ model: ManifestModel, as: 'manifests' }],
      raw: true,
      nest: true,
    });
  }
  const allRawDuration = performance.now() - allRawStart;
  const allRawAfter = takeSnapshot('findAll-raw-after');

  console.log(`  findAllModel ${ITERATIONS}x : ${allModelDuration.toFixed(2)} ms`);
  console.log(`  findAllPlain ${ITERATIONS}x : ${allPlainDuration.toFixed(2)} ms`);
  console.log(`  findAllRaw   ${ITERATIONS}x : ${allRawDuration.toFixed(2)} ms`);

  tableRows.push(
    { label: `findAllModel (${SEED_COUNT} rows)`, heapUsedMB: diffSnapshots(allModelBefore, allModelAfter).heapUsed / 1024 / 1024, durationMs: allModelDuration },
    { label: `findAllPlain (${SEED_COUNT} rows, bad)`, heapUsedMB: diffSnapshots(allPlainBefore, allPlainAfter).heapUsed / 1024 / 1024, durationMs: allPlainDuration },
    { label: `findAllRaw   (${SEED_COUNT} rows, good)`, heapUsedMB: diffSnapshots(allRawBefore, allRawAfter).heapUsed / 1024 / 1024, durationMs: allRawDuration },
  );

  printComparisonTable('Repository Benchmark Summary', tableRows);

  console.log('\n✅ Repository benchmark completed');
  console.log('📌 결론: raw: true는 ORM instance 생성 없이 plain object를 반환한다.');
  console.log('   get({ plain: true })는 이미 생성된 instance를 다시 복사하는 추가 비용이 있다.');

  await sequelize.close();
}

runRepoBenchmark().catch(console.error);
