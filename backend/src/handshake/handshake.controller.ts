import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards
} from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import { IdPipe } from '../id.pipe.js';
import { ChatHandshakeDto, HandshakeResponseDto } from './dto/handshake-response.dto.js';
import { HandshakeService } from './handshake.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class HandshakeController {
  constructor(private readonly handshakeService: HandshakeService) {}

  // gets the handshake state
  @Get('listings/:listingId/handshakes/:clientId')
  getHandshake(
    @Param('listingId', IdPipe) listingId: number,
    @Param('clientId', IdPipe) clientId: number,
    @Req() request: AuthenticatedRequest,
  ): Promise<HandshakeResponseDto> {
    return this.handshakeService.getHandshake(listingId, clientId, request.user!.sub);
  }

  // the user says yes
  @Post('listings/:listingId/handshakes/:clientId/approve')
  @HttpCode(HttpStatus.OK)
  approveHandshake(
    @Param('listingId', IdPipe) listingId: number,
    @Param('clientId', IdPipe) clientId: number,
    @Req() request: AuthenticatedRequest,
  ): Promise<HandshakeResponseDto> {
    return this.handshakeService.approveHandshake(listingId, clientId, request.user!.sub);
  }

  // gets the listing of a chat
  @Get('conversations/:conversationId/handshake')
  getForConversation(
    @Param('conversationId', IdPipe) conversationId: number,
    @Req() request: AuthenticatedRequest,
  ): Promise<ChatHandshakeDto> {
    return this.handshakeService.getForConversation(conversationId, request.user!.sub);
  }
}
