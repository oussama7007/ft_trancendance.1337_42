import
{
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ChatGateway } from '../chat/chat.gateway.js';
import { InterestRequest, InterestRequestStatus } from '../chat/entities/interest-request.entity.js';
import { Listing } from '../listings/listing.entity.js';
import { RoommatesService } from '../roommates/roommates.service.js';
import { ChatHandshakeDto, HandshakeResponseDto } from './dto/handshake-response.dto.js';
import { Handshake } from './entities/handshake.entity.js';
import { toResponse } from './handshake.utils.js';

@Injectable()
export class HandshakeService {
  constructor(
    @InjectRepository(Handshake) private readonly handshakeRepository: Repository<Handshake>,
    @InjectRepository(Listing) private readonly listingRepository: Repository<Listing>,
    @InjectRepository(InterestRequest) private readonly interestRequestRepository: Repository<InterestRequest>,
    private readonly chatGateway: ChatGateway,
    private readonly roommatesService: RoommatesService,
  ) {}

  // finds every listing of a chat from its accepted interest requests
  async getForConversation(conversationId: number, userId: number): Promise<ChatHandshakeDto>
  {
    const requests = await this.interestRequestRepository.find({
      where: [
        { conversationId, status: InterestRequestStatus.ACCEPTED, tenantId: userId },
        { conversationId, status: InterestRequestStatus.ACCEPTED, ownerId: userId },
      ],
      order: { updatedAt: 'DESC' },
    });

    const listings: ChatHandshakeDto['listings'] = [];
    for (const request of requests)
    {
      // a deleted house leaves its request without a listing
      if (request.listingId === null)
        continue;
      const listing = await this.listingRepository.findOneBy({ id: request.listingId });
      if (listing)
        listings.push({
          id: listing.id,
          clientId: request.tenantId,
          title: { ar: listing.titleAr, fr: listing.titleFr, en: listing.titleEn },
        });
    }
    return { listings };
  }

  // gets the handshake between a listing and a client
  async getHandshake(listingId: number, clientId: number, userId: number): Promise<HandshakeResponseDto>
  {
    const ownerId = await this.getListingOwnerId(listingId);
    this.assertParticipant(userId, ownerId, clientId);

    const handshake = await this.handshakeRepository.findOneBy({ listingId, clientId });
    return toResponse(handshake, userId);
  }

  // saves the yes of the user and confirms when both said yes
  async approveHandshake( listingId: number, clientId: number, userId: number ): Promise<HandshakeResponseDto>
  {
    const ownerId = await this.getListingOwnerId(listingId);
    this.assertParticipant(userId, ownerId, clientId);
    await this.assertAccepted(listingId, clientId);

    await this.handshakeRepository.manager.transaction(async (manager) =>
    {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [listingId]);
      await this.roommatesService.assertCanJoinRoom(listingId, clientId, manager);
      const handshakes = manager.getRepository(Handshake);

      await handshakes
        .createQueryBuilder()
        .insert()
        .values({ listingId, clientId, ownerId })
        .orIgnore()
        .execute();

      const yes = userId === ownerId ? { ownerApproved: true } : { clientApproved: true };
      await handshakes.update({ listingId, clientId }, yes);

      await handshakes.update(
        {
          listingId,
          clientId,
          ownerApproved: true,
          clientApproved: true,
          confirmedAt: IsNull(),
        },
        { confirmedAt: new Date() },
      );
    });

    this.chatGateway.emitHandshakeChanged(listingId, clientId, ownerId);

    const handshake = await this.handshakeRepository.findOneBy({ listingId, clientId });
    return toResponse(handshake, userId);
  }

  // only the owner and the client can use it
  private assertParticipant(userId: number, ownerId: number, clientId: number): void
  {
    if (ownerId === clientId)
      throw new BadRequestException('The owner and the client are the same person');
    if (userId !== ownerId && userId !== clientId) {
      throw new ForbiddenException('You are not part of this handshake');
    }
  }

  // the owner must have accepted the client interest first
  private async assertAccepted(listingId: number, clientId: number): Promise<void>
  {
    const accepted = await this.interestRequestRepository.existsBy({
      listingId,
      tenantId: clientId,
      status: InterestRequestStatus.ACCEPTED,
    });
    if (!accepted)
      throw new ForbiddenException('The owner has not accepted this client yet');
  }

  // gets the owner of the listing
  private async getListingOwnerId(listingId: number): Promise<number>
  {
    const listing = await this.listingRepository.findOneBy({ id: listingId });
    if (!listing)
      throw new NotFoundException('Listing not found');
    return listing.ownerId;
  }
}
