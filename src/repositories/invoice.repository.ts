/**
 * Invoice Repository
 *
 * 시나리오 B: Repository 조회 비교
 *
 * findOneModel  : ORM instance 그대로 반환 (good case 1)
 * findOnePlain  : ORM instance 생성 후 get({ plain: true }) (bad case)
 * findOneRaw    : raw: true로 plain object 직접 반환 (good case 2)
 * findAllModel  : ORM instance 배열 (good case 1)
 * findAllPlain  : ORM instance 배열 후 map(get plain) (bad case)
 * findAllRaw    : raw: true로 plain object 배열 (good case 2)
 *
 * 용어 설명:
 * - ORM Instance: Sequelize가 데이터베이스 결과를 래핑한 객체.
 *   내부에 _previousDataValues, _changed, dataValues 등 메타데이터를 포함한다.
 *
 * - get({ plain: true }): ORM instance에서 순수 JavaScript 객체를 추출.
 *   편리하지만 이미 생성된 ORM instance를 다시 복사하므로 핫패스에서는 이중 비용.
 *
 * - raw: true: ORM instance를 생성하지 않고 DB 결과를 바로 plain object로 반환.
 *   read-only 조회에서 메모리와 성능 모두 유리하다.
 *   단, 관계(associations)를 자동으로 nest하지 않으므로 nest: true와 함께 써야 한다.
 *
 * - nest: true: raw: true와 함께 사용할 때 컬럼명의 점 표기법(.)을 중첩 객체로 변환.
 *   예) 'manifest.trackingNumber' → { manifest: { trackingNumber: ... } }
 */
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { InvoiceModel } from '../models/invoice.model';
import { ManifestModel } from '../models/manifest.model';

@Injectable()
export class InvoiceRepository {
  constructor(
    @InjectModel(InvoiceModel)
    private readonly invoiceModel: typeof InvoiceModel,
  ) {}

  /**
   * Good case 1: ORM instance 그대로 반환
   * - Sequelize 기능(검증, hooks, 관계 탐색) 그대로 사용 가능
   * - 내부 메타데이터 포함으로 메모리 사용량 증가
   */
  async findOneModel(id: number): Promise<InvoiceModel | null> {
    return this.invoiceModel.findByPk(id, {
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
  }

  /**
   * Bad case: ORM instance 생성 후 get({ plain: true })
   * - 이미 ORM instance가 메모리에 생성된 후 복사 발생
   * - 핫패스에서는 불필요한 객체 복제 비용
   */
  async findOnePlain(id: number): Promise<object | null> {
    const instance = await this.invoiceModel.findByPk(id, {
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
    if (!instance) return null;
    // get({ plain: true })는 ORM instance의 모든 dataValues를 새 객체에 복사
    return instance.get({ plain: true });
  }

  /**
   * Good case 2: raw: true로 바로 plain object 반환
   * - ORM instance를 생성하지 않아 메모리 효율적
   * - read-only 조회에서 권장
   * - nest: true 없이는 관계가 평탄화됨 (주의)
   */
  async findOneRaw(id: number): Promise<object | null> {
    const result = await this.invoiceModel.findByPk(id, {
      include: [{ model: ManifestModel, as: 'manifests' }],
      raw: true,
      nest: true,
    });
    return result as object | null;
  }

  /**
   * Good case 1: ORM instance 배열 반환
   */
  async findAllModel(): Promise<InvoiceModel[]> {
    return this.invoiceModel.findAll({
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
  }

  /**
   * Bad case: ORM instance 배열 후 map으로 plain 변환
   * - N개의 instance 생성 + N번의 get({ plain: true }) 호출
   * - 대용량 결과에서 메모리/시간 이중 비용
   */
  async findAllPlain(): Promise<object[]> {
    const instances = await this.invoiceModel.findAll({
      include: [{ model: ManifestModel, as: 'manifests' }],
    });
    return instances.map((instance) => instance.get({ plain: true }));
  }

  /**
   * Good case 2: raw: true로 plain object 배열 직접 반환
   * - ORM instance 생성 없이 바로 plain object 배열
   * - 대용량 read-only 조회에서 권장
   */
  async findAllRaw(): Promise<object[]> {
    return this.invoiceModel.findAll({
      include: [{ model: ManifestModel, as: 'manifests' }],
      raw: true,
      nest: true,
    }) as Promise<object[]>;
  }

  async create(data: Partial<InvoiceModel>): Promise<InvoiceModel> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.invoiceModel.create(data as any);
  }

  async bulkCreate(data: Partial<InvoiceModel>[]): Promise<InvoiceModel[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.invoiceModel.bulkCreate(data as any);
  }
}
