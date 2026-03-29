/**
 * App Module
 * NestJS 루트 모듈 - Sequelize + SQLite(테스트) / PostgreSQL(프로덕션)
 */
import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { getDatabaseConfig } from './config/database.config';
import { InvoiceModel } from './models/invoice.model';
import { ManifestModel } from './models/manifest.model';
import { InvoiceRepository } from './repositories/invoice.repository';
import { InvoiceService } from './services/invoice.service';
import { InvoiceController } from './controllers/invoice.controller';
import {
  BadRequestLoggerMiddleware,
  GoodRequestLoggerMiddleware,
} from './middleware/request-logger.middleware';

@Module({
  imports: [
    SequelizeModule.forRoot(getDatabaseConfig()),
    SequelizeModule.forFeature([InvoiceModel, ManifestModel]),
  ],
  controllers: [InvoiceController],
  providers: [InvoiceRepository, InvoiceService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Bad case: /bad 엔드포인트에는 전체 body 로깅 미들웨어 적용
    consumer
      .apply(BadRequestLoggerMiddleware)
      .forRoutes({ path: 'invoices/bad', method: RequestMethod.POST });

    // Good case: /good 엔드포인트에는 요약 로깅 미들웨어 적용
    consumer
      .apply(GoodRequestLoggerMiddleware)
      .forRoutes({ path: 'invoices/good', method: RequestMethod.POST });
  }
}
