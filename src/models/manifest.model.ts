/**
 * Manifest Sequelize Model
 * InvoiceModel의 자식 모델 - 배송 매니페스트 정보
 *
 * 주의: TypeScript class fields가 Sequelize의 getter/setter를 shadow하지 않도록
 * 'declare' 키워드를 사용합니다.
 */
import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { InvoiceModel } from './invoice.model';

@Table({
  tableName: 'manifests',
  timestamps: true,
})
export class ManifestModel extends Model {
  @ForeignKey(() => InvoiceModel)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    field: 'invoice_id',
  })
  declare invoiceId: number;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'manifest_id',
  })
  declare manifestId: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'tracking_number',
  })
  declare trackingNumber: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'sender_name',
  })
  declare senderName: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
    field: 'sender_address',
  })
  declare senderAddress: string;

  @Column({
    type: DataType.STRING,
    allowNull: true,
    field: 'sender_phone',
  })
  declare senderPhone: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'receiver_name',
  })
  declare receiverName: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
    field: 'receiver_address',
  })
  declare receiverAddress: string;

  @Column({
    type: DataType.STRING,
    allowNull: true,
    field: 'receiver_phone',
  })
  declare receiverPhone: string;

  @Column({
    type: DataType.STRING,
    allowNull: false,
    field: 'product_name',
  })
  declare productName: string;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
    defaultValue: 1,
  })
  declare quantity: number;

  @Column({
    type: DataType.FLOAT,
    allowNull: true,
  })
  declare weight: number;

  @Column({
    type: DataType.DECIMAL(15, 2),
    allowNull: false,
    defaultValue: 0,
  })
  declare price: number;

  @Column({
    type: DataType.ENUM('PENDING', 'IN_TRANSIT', 'DELIVERED', 'RETURNED'),
    allowNull: false,
    defaultValue: 'PENDING',
  })
  declare status: 'PENDING' | 'IN_TRANSIT' | 'DELIVERED' | 'RETURNED';

  @BelongsTo(() => InvoiceModel, {
    foreignKey: 'invoice_id',
    as: 'invoice',
  })
  declare invoice: InvoiceModel | undefined;
}
