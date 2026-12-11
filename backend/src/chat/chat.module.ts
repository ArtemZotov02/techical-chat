import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ChatGateway } from './chat.gateway';
import { MessagesService } from './messages.service';
import { PresenceService } from './presence.service';
import { RoomsService } from './rooms.service';

@Module({
  imports: [AuthModule, UsersModule],
  providers: [ChatGateway, RoomsService, MessagesService, PresenceService],
})
export class ChatModule {}
