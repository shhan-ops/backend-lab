/**
 * Database Configuration
 * Sequelize 설정 - 테스트는 SQLite in-memory, 프로덕션은 PostgreSQL
 */
import { SequelizeModuleOptions } from '@nestjs/sequelize';
import { InvoiceModel } from '../models/invoice.model';
import { ManifestModel } from '../models/manifest.model';

export const sqliteTestConfig: SequelizeModuleOptions = {
  dialect: 'sqlite',
  storage: ':memory:',
  models: [InvoiceModel, ManifestModel],
  synchronize: true,
  logging: false,
};

export const postgresConfig: SequelizeModuleOptions = {
  dialect: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USER ?? 'postgres',
  password: process.env.DB_PASS ?? 'postgres',
  database: process.env.DB_NAME ?? 'serialize_lab',
  models: [InvoiceModel, ManifestModel],
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
};

export function getDatabaseConfig(): SequelizeModuleOptions {
  if (process.env.NODE_ENV === 'test' || process.env.USE_SQLITE === 'true') {
    return sqliteTestConfig;
  }
  return postgresConfig;
}
