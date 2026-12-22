import { Body, Controller, Post } from '@nestjs/common';
import { Public } from '../auth/auth.decorators.js';
import { ChatDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Public()
  @Post()
  chat(@Body() body: ChatDto) {
    return this.chatService.chat(body.message);
  }
}
