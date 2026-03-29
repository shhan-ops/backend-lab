/**
 * Invoice Controller
 * HTTP API endpoint - bad/good 케이스 비교용
 */
import { Body, Controller, Get, Post, Param, ParseIntPipe } from '@nestjs/common';
import { InvoiceService, buildResponseBad, buildResponseGood } from '../services/invoice.service';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { InvoiceBody } from '../utils/fixture.util';

@Controller('invoices')
export class InvoiceController {
  constructor(
    private readonly invoiceService: InvoiceService,
    private readonly invoiceRepository: InvoiceRepository,
  ) {}

  /** Bad case: 큰 payload 그대로 응답 */
  @Post('bad')
  createBad(@Body() body: InvoiceBody[]): object {
    return buildResponseBad(body);
  }

  /** Good case: 최소 필드만 응답 */
  @Post('good')
  createGood(@Body() body: InvoiceBody[]): object {
    return buildResponseGood(body);
  }

  /** Bad case: ORM instance 생성 후 plain 변환 */
  @Get(':id/plain')
  async getOnePlain(@Param('id', ParseIntPipe) id: number): Promise<object> {
    const result = await this.invoiceRepository.findOnePlain(id);
    return result ?? { error: 'Not found' };
  }

  /** Good case 1: ORM instance 그대로 사용 */
  @Get(':id/model')
  async getOneModel(@Param('id', ParseIntPipe) id: number): Promise<object> {
    const result = await this.invoiceRepository.findOneModel(id);
    return result ?? { error: 'Not found' };
  }

  /** Good case 2: raw: true로 plain object 반환 */
  @Get(':id/raw')
  async getOneRaw(@Param('id', ParseIntPipe) id: number): Promise<object> {
    const result = await this.invoiceRepository.findOneRaw(id);
    return result ?? { error: 'Not found' };
  }

  /** Bad case: ORM instance 배열 후 plain 변환 */
  @Get('list/plain')
  async getAllPlain(): Promise<object[]> {
    return this.invoiceRepository.findAllPlain();
  }

  /** Good case 1: ORM instance 배열 */
  @Get('list/model')
  async getAllModel(): Promise<object[]> {
    return this.invoiceRepository.findAllModel();
  }

  /** Good case 2: raw: true로 plain object 배열 */
  @Get('list/raw')
  async getAllRaw(): Promise<object[]> {
    return this.invoiceRepository.findAllRaw();
  }
}
