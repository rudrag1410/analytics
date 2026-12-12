import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@habitloop/contracts';

/** Domain error with a stable machine-readable code (see contracts/errors.ts). */
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }

  static notFound(what = 'Resource'): ApiException {
    return new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found`);
  }
}
