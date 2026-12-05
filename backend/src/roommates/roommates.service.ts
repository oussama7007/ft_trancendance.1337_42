import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../auth/user.entity.js';
import {
  InterestRequest,
  InterestRequestKind,
  InterestRequestStatus,
} from '../chat/entities/interest-request.entity.js';
import { FriendUserDto } from '../friends/dto/friend-response.dto.js';
import { toFriendUser } from '../friends/friends.utils.js';
import { Handshake } from '../handshake/entities/handshake.entity.js';
import { Listing } from '../listings/listing.entity.js';
import { ListingsService } from '../listings/listings.service.js';
import { CreateRoommatePostDto } from './dto/create-roommate-post.dto.js';
import { FilterRoommatesDto } from './dto/filter-roommates.dto.js';
import { RoommatePost } from './roommate-post.entity.js';

@Injectable()
export class RoommatesService {
  constructor(
    @InjectRepository(RoommatePost)
    private readonly postRepository: Repository<RoommatePost>,
    @InjectRepository(Listing)
    private readonly listingRepository: Repository<Listing>,
    @InjectRepository(Handshake)
    private readonly handshakeRepository: Repository<Handshake>,
    @InjectRepository(InterestRequest)
    private readonly requestRepository: Repository<InterestRequest>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly listingsService: ListingsService,
  ) {}

  async search(filters: FilterRoommatesDto) {
    const query = this.postRepository
      .createQueryBuilder('post')
      .innerJoinAndSelect('post.listing', 'listing')
      .innerJoinAndSelect('listing.owner', 'owner');

    if (filters.city) {
      query.andWhere(
        '(listing.cityAr ILIKE :city OR listing.cityFr ILIKE :city OR listing.cityEn ILIKE :city)',
        { city: `%${filters.city.trim()}%` },
      );
    }

    if (filters.maxBudget !== undefined) {
      query.andWhere('post.monthlyShare <= :maxBudget', {
        maxBudget: filters.maxBudget,
      });
    }

    if (filters.gender) {
      query.andWhere("post.genderPreference IN ('any', :gender)", {
        gender: filters.gender,
      });
    }

    const posts = await query.orderBy('post.id', 'DESC').getMany();
    const members = await this.findMembers(
      posts.map((post) => post.listing.id),
    );

    const rooms = posts.map((post) =>
      this.toResponse(post, members.get(post.listing.id) ?? []),
    );

    return rooms.filter((room) => room.placesLeft > 0);
  }

  async createPost(ownerId: number, data: CreateRoommatePostDto) {
    const listing = await this.listingRepository.findOne({
      where: { id: data.listingId },
      relations: { owner: true },
    });

    if (!listing) {
      throw new NotFoundException('Listing not found');
    }

    if (listing.ownerId !== ownerId) {
      throw new ForbiddenException('This listing belongs to someone else');
    }

    const alreadyPosted = await this.postRepository.existsBy({
      listing: { id: listing.id },
    });

    if (alreadyPosted) {
      throw new ConflictException('This listing is already posted');
    }

    const post = await this.postRepository.save(
      this.postRepository.create({
        listing,
        monthlyShare: data.monthlyShare,
        peopleWanted: data.peopleWanted,
        genderPreference: data.genderPreference,
      }),
    );

    return this.toResponse(post, []);
  }

  async assertCanJoinRoom(listingId: number, clientId: number) {
    const post = await this.postRepository.findOneBy({
      listing: { id: listingId },
    });

    if (!post) {
      return;
    }

    const cameForTheRoom = await this.requestRepository.existsBy({
      listingId,
      tenantId: clientId,
      kind: InterestRequestKind.ROOMMATE,
      status: InterestRequestStatus.ACCEPTED,
    });

    if (!cameForTheRoom) {
      return;
    }

    if (post.genderPreference !== 'any') {
      const client = await this.userRepository.findOneBy({ id: clientId });
      if (client?.gender !== post.genderPreference) {
        throw new ForbiddenException('This room is not open to your gender');
      }
    }

    const members = (await this.findMembers([listingId])).get(listingId) ?? [];
    const alreadyIn = members.some((member) => member.id === clientId);

    if (!alreadyIn && members.length >= post.peopleWanted) {
      throw new ConflictException('This room is full');
    }
  }

  private async findMembers(listingIds: number[]) {
    const members = new Map<number, FriendUserDto[]>();

    if (listingIds.length === 0) {
      return members;
    }

    const deals = await this.handshakeRepository
      .createQueryBuilder('handshake')
      .innerJoin(
        InterestRequest,
        'request',
        'request.listingId = handshake.listingId AND request.tenantId = handshake.clientId',
      )
      .where('handshake.listingId IN (:...listingIds)', { listingIds })
      .andWhere('handshake.confirmedAt IS NOT NULL')
      .andWhere('request.kind = :kind', { kind: InterestRequestKind.ROOMMATE })
      .andWhere('request.status = :status', {
        status: InterestRequestStatus.ACCEPTED,
      })
      .orderBy('handshake.confirmedAt', 'ASC')
      .getMany();

    if (deals.length === 0) {
      return members;
    }

    const people = await this.userRepository.findBy({
      id: In(deals.map((deal) => deal.clientId)),
    });

    for (const deal of deals) {
      const person = people.find((user) => user.id === deal.clientId);

      if (!person) {
        continue;
      }

      const list = members.get(deal.listingId) ?? [];
      list.push(toFriendUser(person));
      members.set(deal.listingId, list);
    }

    return members;
  }

  private toResponse(post: RoommatePost, members: FriendUserDto[]) {
    let owner: FriendUserDto | null = null;

    if (post.listing.owner) {
      owner = toFriendUser(post.listing.owner);
    }

    return {
      id: post.id,
      monthlyShare: post.monthlyShare,
      peopleWanted: post.peopleWanted,
      placesLeft: post.peopleWanted - members.length,
      genderPreference: post.genderPreference,
      listing: this.listingsService.toResponse(post.listing),
      owner,
      members,
    };
  }
}
