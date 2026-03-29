/**
 * Fixture Generator
 * 한국 물류/송장 구조 기반의 대용량 테스트 데이터를 생성합니다.
 */

export interface ManifestItem {
  manifestId: string;
  trackingNumber: string;
  senderName: string;
  senderAddress: string;
  senderPhone: string;
  receiverName: string;
  receiverAddress: string;
  receiverPhone: string;
  productName: string;
  quantity: number;
  weight: number;
  price: number;
  status: 'PENDING' | 'IN_TRANSIT' | 'DELIVERED' | 'RETURNED';
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceBody {
  invoiceId: string;
  orderId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  billingAddress: string;
  shippingAddress: string;
  totalAmount: number;
  currency: string;
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';
  manifests: ManifestItem[];
  metadata: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

const KOREAN_CITIES = [
  '서울특별시 강남구 테헤란로 152',
  '부산광역시 해운대구 센텀시티로 55',
  '대구광역시 중구 동성로 11',
  '인천광역시 연수구 송도국제대로 123',
  '광주광역시 서구 상무대로 700',
  '대전광역시 유성구 대학로 99',
  '울산광역시 남구 삼산로 350',
  '수원시 영통구 광교중앙로 140',
  '성남시 분당구 판교역로 235',
  '고양시 일산동구 중앙로 1305',
];

const KOREAN_NAMES = [
  '김민준', '이서연', '박지훈', '최수아', '정우진',
  '강예린', '조현우', '윤지은', '임도현', '한소율',
];

const PRODUCT_NAMES = [
  '삼성 갤럭시 S24 울트라',
  'LG 그램 16인치 노트북',
  '애플 아이패드 프로 12.9',
  '소니 WH-1000XM5 헤드폰',
  '나이키 에어맥스 270',
  '무신사 오버사이즈 후드티',
  '다이슨 V15 무선청소기',
  '쿠쿠 IH 전기압력밥솥',
  '브레빌 에스프레소 머신',
  '레고 테크닉 불도저',
];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomItem<T>(arr: T[]): T {
  return arr[randomInt(0, arr.length - 1)];
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomInt(100000, 999999)}`;
}

function generatePhone(): string {
  return `010-${randomInt(1000, 9999)}-${randomInt(1000, 9999)}`;
}

export function createManifestItem(index: number): ManifestItem {
  const statuses: ManifestItem['status'][] = ['PENDING', 'IN_TRANSIT', 'DELIVERED', 'RETURNED'];
  return {
    manifestId: generateId('MNF'),
    trackingNumber: `KR${randomInt(1000000000, 9999999999)}`,
    senderName: randomItem(KOREAN_NAMES),
    senderAddress: randomItem(KOREAN_CITIES),
    senderPhone: generatePhone(),
    receiverName: randomItem(KOREAN_NAMES),
    receiverAddress: randomItem(KOREAN_CITIES),
    receiverPhone: generatePhone(),
    productName: randomItem(PRODUCT_NAMES),
    quantity: randomInt(1, 10),
    weight: parseFloat((Math.random() * 10 + 0.1).toFixed(2)),
    price: randomInt(10000, 500000),
    status: statuses[index % statuses.length],
    createdAt: new Date(Date.now() - randomInt(0, 86400000)).toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 대용량 Invoice 요청 바디를 생성합니다.
 * @param invoiceCount 생성할 인보이스 수
 * @param manifestCount 각 인보이스에 포함될 매니페스트 수 (기본값: 10)
 */
export function createLargeInvoiceBody(
  invoiceCount: number,
  manifestCount = 10,
): InvoiceBody[] {
  const invoices: InvoiceBody[] = [];
  const statuses: InvoiceBody['status'][] = ['DRAFT', 'ISSUED', 'PAID', 'CANCELLED'];

  for (let i = 0; i < invoiceCount; i++) {
    const manifests: ManifestItem[] = [];
    for (let j = 0; j < manifestCount; j++) {
      manifests.push(createManifestItem(j));
    }

    const totalAmount = manifests.reduce(
      (sum, m) => sum + m.price * m.quantity,
      0,
    );

    const metadata: Record<string, string> = {};
    for (let k = 0; k < 5; k++) {
      metadata[`key_${k}`] = `value_${randomInt(1000, 9999)}`;
    }

    invoices.push({
      invoiceId: generateId('INV'),
      orderId: generateId('ORD'),
      customerId: generateId('CUS'),
      customerName: randomItem(KOREAN_NAMES),
      customerEmail: `customer${i}@example.com`,
      billingAddress: randomItem(KOREAN_CITIES),
      shippingAddress: randomItem(KOREAN_CITIES),
      totalAmount,
      currency: 'KRW',
      status: statuses[i % statuses.length],
      manifests,
      metadata,
      createdAt: new Date(Date.now() - randomInt(0, 2592000000)).toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  return invoices;
}

/**
 * 단일 Invoice body 요약 (good case logging용)
 */
export function summarizeInvoiceBody(invoices: InvoiceBody[]): object {
  return {
    count: invoices.length,
    totalManifests: invoices.reduce((sum, inv) => sum + inv.manifests.length, 0),
    totalAmount: invoices.reduce((sum, inv) => sum + inv.totalAmount, 0),
    statusSummary: invoices.reduce(
      (acc, inv) => {
        acc[inv.status] = (acc[inv.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    ),
  };
}
