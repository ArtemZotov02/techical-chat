import {
  HISTORY_MAX_PAGE_SIZE,
  MESSAGE_MAX_LENGTH,
  type HistoryPayload,
  type SendMessagePayload,
  type TypingPayload,
} from '../../contracts';
import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/*
 * Runtime validation for socket payloads. `implements` ties each DTO to the shared contract type,
 * so if the contract changes the DTO stops compiling until it's updated.
 */

export class SendMessageDto implements SendMessagePayload {
  @IsUUID()
  recipientId!: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Message cannot be empty' })
  @MaxLength(MESSAGE_MAX_LENGTH)
  body!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  clientMessageId!: string;
}

export class HistoryDto implements HistoryPayload {
  @IsUUID()
  roomId!: string;

  @IsOptional()
  @IsUUID()
  beforeId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(HISTORY_MAX_PAGE_SIZE)
  limit?: number;
}

export class TypingDto implements TypingPayload {
  @IsUUID()
  roomId!: string;
}
