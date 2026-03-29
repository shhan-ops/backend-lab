/**
 * Invoice Sequelize Model
 * Sequelize-TypeScript 데코레이터 기반 모델 정의
 *
 * 주의: TypeScript class fields가 Sequelize의 getter/setter를 shadow하지 않도록
 * 'declare' 키워드를 사용합니다.
 */
import {
  Column,
  DataType,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { ManifestModel } from './manifest.model';

@Table({
  tableName: 'invoices',
  timestamps: true,
})
export class InvoiceModel extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'invoice_id',
  })
  declare invoiceId: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'order_id',
  })
  declare orderId: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'customer_id',
  })
  declare customerId: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'customer_name',
  })
  declare customerName: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'customer_email',
  })
  declare customerEmail: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
    field: 'billing_address',
  })
  declare billingAddress: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
    field: 'shipping_address',
  })
  declare shippingAddress: string;

  @Column({
    type: DataType.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
    field: 'total_amount',
  })
  declare totalAmount: number;

  @Column({
    type: DataType.STRING(3),
    allowNull: false,
    defaultValue: 'KRW',
  })
  declare currency: string;

  @Column({
    type: DataType.ENUM('DRAFT', 'ISSUED', 'PAID', 'CANCELLED'),
    allowNull: false,
    defaultValue: 'DRAFT',
  })
  declare status: 'DRAFT' | 'ISSUED' | 'PAID' | 'CANCELLED';

  @Column({
    type: DataType.JSON,
    allowNull: true,
  })
  declare metadata: Record<string, string>;

  @HasMany(() => ManifestModel, {
    foreignKey: 'invoice_id',
    as: 'manifests',
  })
  declare manifests: ManifestModel[] | undefined;
}
