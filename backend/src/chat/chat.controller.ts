import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request, Response } from 'express';
import { ChatService } from './chat.service.js';
import type { UploadedChatFile } from './chat.service.js';
import { ChatGateway } from './chat.gateway.js';
import type { InterestEvent } from './chat.gateway.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { MAX_UPLOAD_SIZE } from './chat.constants.js';
import { ParseIdPipe } from './parse-id.pipe.js';
import {
  ConversationsQueryDto,
  MessagesQueryDto,
  SendAttachmentDto,
  SendMessageDto,
} from './dto/chat.dto.js';
import { InterestRequestKind } from './entities/interest-request.entity.js';

// Optional everywhere: a missing kind means a listing request, as before roommate requests existed.
const interestKindPipe = new ParseEnumPipe(InterestRequestKind, { optional: true });
// The optional pipe lets null through; null means "not given" here, like a missing kind.
const orDefaultKind = (kind?: InterestRequestKind | null) => kind ?? InterestRequestKind.LISTING;

interface AuthenticatedRequest extends Request {
  user: {
    userId: number;
  };
}

function contentDisposition(type: 'inline' | 'attachment', fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Get('conversations')
  getConversations(@Req() request: AuthenticatedRequest, @Query() query: ConversationsQueryDto) {
    return this.chatService.getConversations(request.user.userId, query.search);
  }

  @Get('send-limits')
  getSendLimits(@Req() request: AuthenticatedRequest) {
    return this.chatService.getSendLimits(request.user.userId);
  }

  @Get('storage')
  getStorage(@Req() request: AuthenticatedRequest) {
    return this.chatService.getStorage(request.user.userId);
  }

  @Get('unread-count')
  async getUnreadCount(@Req() request: AuthenticatedRequest) {
    return { count: await this.chatService.getUnreadTotal(request.user.userId) };
  }

  @Get('conversations/:id/peer')
  getPeer(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    return this.chatService.getPeerProfile(conversationId, request.user.userId);
  }

  @Get('conversations/:id/messages')
  getMessages(
    @Param('id', ParseIdPipe) conversationId: number,
    @Query() query: MessagesQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chatService.getMessages(conversationId, request.user.userId, query.before, query.limit);
  }

  @Post('conversations/:id/messages')
  async sendMessage(
    @Param('id', ParseIdPipe) conversationId: number,
    @Body() body: SendMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user.userId;
    const { conversation, message, listingRemoved } = await this.chatService.sendText(conversationId, userId, body.content, body.listingId);
    // A house card sent alone, but the house was deleted meanwhile: nothing was saved, and the chat says so.
    if (!message) return { listingRemoved: true };

    await this.chatGateway.emitNewMessage(conversation, message, await this.chatService.getUserName(userId));
    const sent = this.chatService.toPublicMessage(message, userId);
    // The text went without the card of a house deleted meanwhile.
    return listingRemoved ? { ...sent, listingRemoved: true } : sent;
  }

  @Get('conversations/:id/listings/:listingId')
  async getListingRef(
    @Param('id', ParseIdPipe) conversationId: number,
    @Param('listingId', ParseIdPipe) listingId: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return { listing: await this.chatService.getListingRef(conversationId, request.user.userId, listingId) };
  }

  @Post('conversations/:id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_SIZE, files: 1, fields: 5, fieldSize: 8 * 1024, parts: 8 },
    }),
  )
  async sendAttachment(
    @Param('id', ParseIdPipe) conversationId: number,
    @UploadedFile() file: UploadedChatFile | undefined,
    @Body() body: SendAttachmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = request.user.userId;
    const { conversation, message } = await this.chatService.sendAttachment(
      conversationId,
      userId,
      file,
      body.caption,
      body.duration,
    );

    await this.chatGateway.emitNewMessage(conversation, message, await this.chatService.getUserName(userId));
    return this.chatService.toPublicMessage(message, userId);
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    const userId = request.user.userId;
    const { conversation, updated } = await this.chatService.markAsRead(conversationId, userId);

    if (updated > 0) this.chatGateway.emitMessagesRead(conversation, userId);
    return { updated };
  }

  // ?download=1 sends a picture, video or audio as a download instead of showing it in the browser.
  @Get('messages/:id/attachment')
  async getAttachment(
    @Param('id', ParseIdPipe) messageId: number,
    @Query('download') download: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const file = await this.chatService.getAttachment(messageId, request.user.userId);
    const media = file.mime.startsWith('image/') || file.mime.startsWith('audio/') || file.mime.startsWith('video/');
    const inline = media && download !== '1';

    response.setHeader('Content-Type', file.mime);
    response.setHeader('Content-Disposition', contentDisposition(inline ? 'inline' : 'attachment', file.name));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; sandbox");
    response.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    response.setHeader('Cache-Control', 'private, max-age=86400');

    response.sendFile(file.path, { dotfiles: 'deny' }, (error) => {
      if (error && !response.headersSent) {
        response.removeHeader('Content-Disposition');
        response.status(404).json(new NotFoundException('Attachment not found').getResponse());
      }
    });
  }

  @Post('messages/:id/hide')
  @HttpCode(HttpStatus.OK)
  async hideMessage(@Param('id', ParseIdPipe) messageId: number, @Req() request: AuthenticatedRequest) {
    const userId = request.user.userId;
    const result = await this.chatService.hideMessage(messageId, userId);
    this.chatGateway.emitMessageHidden(userId, result.conversationId, result.messageId);
    return result;
  }

  @Post('conversations/:id/block')
  @HttpCode(HttpStatus.OK)
  blockPeer(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    return this.changeBlock(conversationId, request.user.userId, true);
  }

  @Delete('conversations/:id/block')
  unblockPeer(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    return this.changeBlock(conversationId, request.user.userId, false);
  }

  private async changeBlock(conversationId: number, userId: number, blocked: boolean) {
    const state = await this.chatService.setBlocked(conversationId, userId, blocked);
    this.chatGateway.emitBlockChanged(state.conversation, userId, state.peerId, state.blockedByMe, state.blockedByPeer);
    return { conversationId, blockedByMe: state.blockedByMe, blockedByPeer: state.blockedByPeer };
  }

  @Post('conversations/:id/mute')
  @HttpCode(HttpStatus.OK)
  muteConversation(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    return this.changeMute(conversationId, request.user.userId, true);
  }

  @Delete('conversations/:id/mute')
  unmuteConversation(@Param('id', ParseIdPipe) conversationId: number, @Req() request: AuthenticatedRequest) {
    return this.changeMute(conversationId, request.user.userId, false);
  }

  private async changeMute(conversationId: number, userId: number, muted: boolean) {
    const result = await this.chatService.setMuted(conversationId, userId, muted);
    this.chatGateway.emitMuteChanged(userId, conversationId, muted);
    return result;
  }

  @Delete('messages/:id')
  async deleteMessage(@Param('id', ParseIdPipe) messageId: number, @Req() request: AuthenticatedRequest) {
    const userId = request.user.userId;
    const { conversation, message } = await this.chatService.deleteMessage(messageId, userId);

    await this.chatGateway.emitMessageDeleted(conversation, message);
    return this.chatService.toPublicMessage(message, userId);
  }

  private async broadcastInterest(ownerId: number, tenantId: number, requestId: number, event: InterestEvent) {
    const [ownerView, tenantView] = await Promise.all([
      this.chatService.getOwnerInterestRequest(ownerId, requestId),
      this.chatService.getSentInterestRequest(tenantId, requestId),
    ]);
    if (ownerView) this.chatGateway.emitIncomingInterest(ownerId, ownerView, event);
    if (tenantView) this.chatGateway.emitSentInterest(tenantId, tenantView, event);
    return { ownerView, tenantView };
  }

  @Post('interest-requests')
  async sendInterestRequest(
    @Req() request: AuthenticatedRequest,
    @Body('listingId', ParseIdPipe) listingId: number,
    @Body('kind', interestKindPipe) kind?: InterestRequestKind,
  ) {
    const tenantId = request.user.userId;
    const { request: saved, created, linked } = await this.chatService.sendInterestRequest(tenantId, listingId, orDefaultKind(kind));

    if (created || linked) {
      const { tenantView } = await this.broadcastInterest(saved.ownerId, tenantId, saved.id, created ? 'created' : 'linked');
      return tenantView;
    }
    return this.chatService.getSentInterestRequest(tenantId, saved.id);
  }

  @Get('interest-requests/status/:listingId')
  getInterestStatus(
    @Req() request: AuthenticatedRequest,
    @Param('listingId', ParseIdPipe) listingId: number,
    @Query('kind', interestKindPipe) kind?: InterestRequestKind,
  ) {
    return this.chatService.getInterestStatus(request.user.userId, listingId, orDefaultKind(kind));
  }

  @Get('interest-requests/owner')
  getOwnerRequests(@Req() request: AuthenticatedRequest) {
    return this.chatService.getOwnerInterestRequests(request.user.userId);
  }

  @Get('interest-requests/sent')
  getSentRequests(@Req() request: AuthenticatedRequest) {
    return this.chatService.getSentInterestRequests(request.user.userId);
  }

  @Patch('interest-requests/:id/accept')
  async acceptRequest(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIdPipe) requestId: number,
  ) {
    const ownerId = request.user.userId;
    const { request: saved, conversation, changed } = await this.chatService.acceptInterestRequest(ownerId, requestId);
    const ownerView = changed
      ? (await this.broadcastInterest(ownerId, saved.tenantId, saved.id, 'accepted')).ownerView
      : await this.chatService.getOwnerInterestRequest(ownerId, saved.id);
    return { request: ownerView, conversationId: conversation.id };
  }

  @Patch('interest-requests/:id/decline')
  async declineRequest(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIdPipe) requestId: number,
  ) {
    const ownerId = request.user.userId;
    const { request: saved, changed } = await this.chatService.declineInterestRequest(ownerId, requestId);
    const ownerView = changed
      ? (await this.broadcastInterest(ownerId, saved.tenantId, saved.id, 'declined')).ownerView
      : await this.chatService.getOwnerInterestRequest(ownerId, saved.id);
    return { request: ownerView };
  }
}
