import { BadRequestException, Logger, type CallHandler, type ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of, throwError } from 'rxjs';
import { WsErrorCode } from '../contracts';
import { ChatError } from './chat-error';
import { WsAckInterceptor } from './ws-ack.interceptor';

const context = { switchToWs: () => ({ getPattern: () => 'test:event' }) } as unknown as ExecutionContext;
const run = (handler: CallHandler) => firstValueFrom(new WsAckInterceptor().intercept(context, handler));

describe('WsAckInterceptor', () => {
  it('wraps a result in { ok: true, data }', async () => {
    await expect(run({ handle: () => of(42) })).resolves.toEqual({ ok: true, data: 42 });
  });

  it('maps a ChatError to its code', async () => {
    const result = await run({ handle: () => throwError(() => new ChatError(WsErrorCode.Forbidden, 'nope')) });
    expect(result).toEqual({ ok: false, error: { code: WsErrorCode.Forbidden, message: 'nope' } });
  });

  it('maps ValidationPipe errors to VALIDATION_ERROR with all messages', async () => {
    const error = new BadRequestException(['body must not be empty', 'recipientId must be a UUID']);
    const result = await run({ handle: () => throwError(() => error) });
    expect(result).toEqual({
      ok: false,
      error: { code: WsErrorCode.ValidationError, message: 'body must not be empty; recipientId must be a UUID' },
    });
  });

  it('hides details of unexpected errors', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const result = await run({ handle: () => throwError(() => new Error('SQL exploded at row 7')) });
    expect(result).toMatchObject({ ok: false, error: { code: WsErrorCode.Internal } });
    expect(JSON.stringify(result)).not.toContain('SQL');
  });
});
