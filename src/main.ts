/**
 * Application Entry Point
 * node --expose-gc dist/main.js 로 실행하면 GC를 수동으로 제어할 수 있음
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  await app.listen(process.env.PORT ?? 3000);
  console.log(`🚀 Server running on http://localhost:${process.env.PORT ?? 3000}/api`);

  if (typeof global.gc === 'function') {
    console.log('✅ --expose-gc enabled: manual GC available');
  } else {
    console.log('⚠️  --expose-gc not enabled: GC measurement may be inaccurate');
  }
}

bootstrap().catch(console.error);
