import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { WsErrorCode, type AckResponse, type WsError } from '../contracts';
import { catchError, map, of, type Observable } from 'rxjs';
import { ChatError } from './chat-error';

/**
 * Turns every gateway handler result into the shared ack envelope:
 *   success → `{ ok: true, data }`
 *   error   → `{ ok: false, error: { code, message } }`
 *
 * So the client always gets an answer it can type-narrow, and handlers just return values or throw.
 * Pipes (validation) run inside `next.handle()`, so their errors land here too.
 */
@Injectable()
export class WsAckInterceptor implements NestInterceptor {
  private readonly logger = new Logger(WsAckInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<AckResponse<unknown>> {
    return next.handle().pipe(
      map((data: unknown): AckResponse<unknown> => ({ ok: true, data })),
      catchError((error: unknown) => of<AckResponse<unknown>>({ ok: false, error: this.toWsError(error, context) })),
    );
  }

  private toWsError(error: unknown, context: ExecutionContext): WsError {
    if (error instanceof ChatError) return { code: error.code, message: error.message };
    if (error instanceof BadRequestException) {
      const response = error.getResponse();
      const messages =
        typeof response === 'object' && response !== null && 'message' in response ? response.message : error.message;
      return {
        code: WsErrorCode.ValidationError,
        message: Array.isArray(messages) ? messages.join('; ') : String(messages),
      };
    }
    // Unexpected: log the details, but never leak internals (SQL, stack traces) to the client.
    const event = context.switchToWs().getPattern();
    this.logger.error(`Unhandled error in "${event}"`, error instanceof Error ? error.stack : String(error));
    return { code: WsErrorCode.Internal, message: 'Something went wrong, please try again' };
  }
}
