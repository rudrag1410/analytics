import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ErrorCode, ErrorResponse } from '@habitloop/contracts';
import type { Response } from 'express';
import { ApiException } from './api-exception';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
};

/** Every error leaves the API as `{ error: { code, message, details? } }`. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorResponse = { error: { code: 'INTERNAL', message: 'Internal server error' } };

    if (exception instanceof ApiException) {
      status = exception.getStatus();
      body = {
        error: { code: exception.code, message: exception.message, details: exception.details },
      };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      body = {
        error: { code: CODE_BY_STATUS[status] ?? 'INTERNAL', message: exception.message },
      };
    } else {
      this.logger.error(exception);
    }
    res.status(status).json(body);
  }
}
