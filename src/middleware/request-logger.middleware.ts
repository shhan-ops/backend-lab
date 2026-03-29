/**
 * Request Logger Middleware
 *
 * 시나리오 A: 로깅 비교
 *
 * BadRequestLoggerMiddleware  : request body 전체를 로그에 포함 (bad case)
 * GoodRequestLoggerMiddleware : body summary만 로그에 포함 (good case)
 *
 * 왜 body 전체 로깅이 문제인가:
 * - JSON.stringify(body)는 대용량 객체를 문자열로 직렬화
 * - 로깅 시스템이 해당 문자열을 메모리에 올려 처리
 * - GC 압박 증가, 로그 저장소 I/O 부하 증가
 * - 특히 수백 KB ~ MB 단위 요청이 동시에 들어오면 heap 급증
 */
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { summarizeInvoiceBody, InvoiceBody } from '../utils/fixture.util';

@Injectable()
export class BadRequestLoggerMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    // Bad case: body 전체를 직렬화해서 로그에 포함
    // 대용량 body일수록 직렬화 비용 + 로그 문자열 메모리 비용이 커짐
    const logEntry = {
      method: req.method,
      url: req.url,
      // ⚠️ 문제: 전체 body를 로그에 포함
      body: req.body,
      // JSON.stringify가 내부에서 발생
      bodySize: JSON.stringify(req.body).length,
    };
    console.log('[BAD_LOGGER]', JSON.stringify(logEntry));
    next();
  }
}

@Injectable()
export class GoodRequestLoggerMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    // Good case: body 전체 대신 요약 정보만 로그에 포함
    const body = req.body as InvoiceBody[] | undefined;
    const summary = Array.isArray(body)
      ? summarizeInvoiceBody(body)
      : { type: typeof body };

    const logEntry = {
      method: req.method,
      url: req.url,
      // ✅ 개선: 핵심 메타데이터만 로그에 포함
      summary,
    };
    console.log('[GOOD_LOGGER]', JSON.stringify(logEntry));
    next();
  }
}

/**
 * 순수 함수 버전 - 테스트와 벤치마크에서 직접 사용
 */
export function logBad(body: unknown): string {
  const logEntry = {
    method: 'POST',
    url: '/api/invoices',
    body,
    bodySize: JSON.stringify(body).length,
  };
  return JSON.stringify(logEntry);
}

export function logGood(body: unknown): string {
  const summary = Array.isArray(body)
    ? summarizeInvoiceBody(body as InvoiceBody[])
    : { type: typeof body };
  const logEntry = {
    method: 'POST',
    url: '/api/invoices',
    summary,
  };
  return JSON.stringify(logEntry);
}
