import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { In, IsNull, Repository } from 'typeorm';
import { User } from '../auth/user.entity.js';
import { CreateListingDto } from './dto/create-listing.dto.js';
import { ListingUpload } from './listing-upload.entity.js';
import { Listing } from './listing.entity.js';
import { Handshake } from '../handshake/entities/handshake.entity.js';
import { Review } from '../reviews/entities/review.entity.js';
import { FilterListingsDto } from './dto/filter-listings.dto.js';
import { UPLOADS_FOLDER, uploadsBaseUrl } from './upload-options.js';
import { CITIES, isInCity } from './cities.js';

const SORT_COLUMNS = {
  id: 'listing.id',
  price: 'listing.price',
  bedrooms: 'listing.bedrooms',
} as const;


const DEFAULT_LIMIT = 12;
const MAX_DB_INTEGER = 2_147_483_647;
const IMAGE_FILE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
const VIDEO_FILE = /^[0-9a-f-]{36}\.mp4$/;

function isUploadedFile(url: string, fileName: RegExp) {
  const base = uploadsBaseUrl();
  return url.startsWith(base) && fileName.test(url.slice(base.length));
}


@Injectable()
export class ListingsService {
  constructor(
    @InjectRepository(Listing)
    private readonly listingRepository: Repository<Listing>,
    @InjectRepository(ListingUpload)
    private readonly uploadRepository: Repository<ListingUpload>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async findAll(filters: FilterListingsDto) {

    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice
    ) {
      throw new BadRequestException('minPrice must be <= maxPrice');
    }

    const page = filters.page ?? 1;
    const limit = filters.limit ?? DEFAULT_LIMIT;
    const sortColumn = SORT_COLUMNS[filters.sortBy ?? 'id'];
    const sortOrder = filters.sortOrder ?? 'DESC';

    const qb = this.listingRepository
      .createQueryBuilder('listing')
      .where('NOT EXISTS (SELECT 1 FROM roommate_post post WHERE post."listingId" = listing.id)');

    const city = filters.city?.trim();
    if (city) {
      qb.andWhere(
        '(listing.cityAr ILIKE :city OR listing.cityFr ILIKE :city OR listing.cityEn ILIKE :city)',
        { city: `%${city}%` },
      );
    }

    if (filters.type) {
      qb.andWhere('listing.type = :type', { type: filters.type });
    }

    if (filters.minPrice !== undefined) {
      qb.andWhere('listing.price >= :minPrice', { minPrice: filters.minPrice });
    }

    if (filters.maxPrice !== undefined) {
      qb.andWhere('listing.price <= :maxPrice', { maxPrice: filters.maxPrice });
    }

    if (filters.minBedrooms !== undefined){
      qb.andWhere('listing.bedrooms >= :minBedrooms',
        {minBedrooms: filters.minBedrooms},
      );
    }

    qb.orderBy(sortColumn, sortOrder);// ORDER BY listing.price ASC
    if (sortColumn !== SORT_COLUMNS.id){// ila kano 3ndhom same price... zid rttbhom 3la hsab id desc
      qb.addOrderBy(SORT_COLUMNS.id, 'DESC');// ORDER BY bedromsASC, id DESC
    }

    qb.skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();

    return {
      data:items.map((l) => this.toResponse(l)),
      meta: {total, page, limit, totalPage: Math.ceil(total / limit)},
    };
  }

  async findByOwner(ownerId: number) {
    const listings = await this.listingRepository.find({
      where: { ownerId },
      order: { id: 'DESC' },
    });
    const rooms: { listingId: number }[] = await this.listingRepository.query(
      'SELECT post."listingId" FROM roommate_post post JOIN listing ON listing.id = post."listingId" WHERE listing."ownerId" = $1',
      [ownerId],
    );
    const withRoom = new Set(rooms.map((room) => room.listingId));

    return listings.map((listing) => ({ ...this.toResponse(listing), hasRoom: withRoom.has(listing.id) }));
  }

  async create(ownerId: number, data: CreateListingDto) {
    const imagesAreUploads = data.images.every((url) => isUploadedFile(url, IMAGE_FILE));
    const videoIsUpload = !data.video || isUploadedFile(data.video, VIDEO_FILE);

    if (!imagesAreUploads || !videoIsUpload) {
      throw new BadRequestException('Images and video must be uploaded first');
    }

    const city = CITIES.find(
      (item) => item.en === data.cityEn && item.fr === data.cityFr && item.ar === data.cityAr,
    );

    if (!city) {
      throw new BadRequestException('Unknown city');
    }

    if (!isInCity(city, data)) {
      throw new BadRequestException('The location must be inside the chosen city');
    }

    const owner = await this.userRepository.findOneBy({ id: ownerId });

    if (!owner) {
      throw new NotFoundException('User not found');
    }

    const newListing = this.listingRepository.create({
      ownerId,
      ownerName: `${owner.firstName} ${owner.lastName}`,
      titleAr: data.title,
      titleFr: data.title,
      titleEn: data.title,
      descriptionAr: data.description,
      descriptionFr: data.description,
      descriptionEn: data.description,
      cityAr: data.cityAr,
      cityFr: data.cityFr,
      cityEn: data.cityEn,
      district: data.district,
      districtEnFr: data.district,
      type: data.type,
      price: data.price,
      bedrooms: data.bedrooms,
      hasWifi: data.hasWifi,
      imageUrl: data.images[0],
      images: data.images,
      video: data.video,
      lat: data.lat,
      lng: data.lng,
    });
    const fileNames = new Set(
      [...data.images, ...(data.video ? [data.video] : [])].map((url) => url.slice(uploadsBaseUrl().length)),
    );

    const listing = await this.listingRepository.manager.transaction(async (manager) => {
      const saved = await manager.save(newListing);

      // Each file must come from this owner's uploads and not be in a listing yet.
      // Otherwise anyone could copy the link of someone else's photo into their listing.
      const claimed = await manager.update(
        ListingUpload,
        { fileName: In([...fileNames]), ownerId, listingId: IsNull() },
        { listingId: saved.id },
      );

      if (claimed.affected !== fileNames.size) {
        throw new BadRequestException('Use only photos and videos you uploaded for this listing');
      }

      return saved;
    });

    return this.toResponse(listing);
  }

  async saveUploads(ownerId: number, fileNames: string[]) {
    await this.uploadRepository.insert(fileNames.map((fileName) => ({ fileName, ownerId })));
  }

  async remove(ownerId: number, listingId: number) {
    const listing =
      listingId <= MAX_DB_INTEGER ? await this.listingRepository.findOneBy({ id: listingId }) : null;

    if (!listing) {
      throw new NotFoundException('Listing not found');
    }

    if (listing.ownerId !== ownerId) {
      throw new ForbiddenException('You can only delete your own listings');
    }

    await this.listingRepository.manager.transaction(async (manager) => {
      const hasReviews = await manager
        .createQueryBuilder(Review, 'review')
        .innerJoin('review.handshake', 'handshake')
        .where('handshake.listingId = :listingId', { listingId })
        .getExists();

      if (hasReviews) {
        throw new ConflictException('Listings with reviews cannot be deleted');
      }

      await manager.delete(Handshake, { listingId });
      await manager.delete(Listing, { id: listingId });
    });

    await this.removeUploadedFiles([listing.imageUrl, ...(listing.images ?? []), listing.video]);
  }

  private async removeUploadedFiles(urls: (string | undefined)[]) {
    const names = new Set(
      urls.map((url) => (url ? this.uploadedFileName(url) : null)).filter((name): name is string => name !== null),
    );
    const stillUsed = await this.filesUsedByListings([...names]);

    await Promise.allSettled(
      [...names]
        .filter((name) => !stillUsed.has(name))
        .map((name) => rm(join(process.cwd(), UPLOADS_FOLDER, name), { force: true })),
    );
  }

  private uploadedFileName(url: string): string | null {
    if (!url.startsWith(uploadsBaseUrl())) return null;
    const name = url.slice(uploadsBaseUrl().length);
    return name && name === basename(name) ? name : null;
  }

  private async filesUsedByListings(names: string[]): Promise<Set<string>> {
    if (names.length === 0) return new Set();

    const qb = this.listingRepository
      .createQueryBuilder('listing')
      .select(['listing.id', 'listing.imageUrl', 'listing.images', 'listing.video']);
    names.forEach((name, index) => {
      qb.orWhere(
        `(listing.imageUrl LIKE :name${index} OR listing.images LIKE :name${index} OR listing.video LIKE :name${index})`,
        { [`name${index}`]: `%${name}%` },
      );
    });

    const used = new Set<string>();
    for (const listing of await qb.getMany()) {
      const urls = [listing.imageUrl, ...(listing.images ?? []), listing.video];
      for (const url of urls) {
        const name = url ? this.uploadedFileName(url) : null;
        if (name && names.includes(name)) used.add(name);
      }
    }
    return used;
  }

  toResponse(l: Listing) {
    return {
      id: l.id,
      ownerId: l.ownerId,
      city: { ar: l.cityAr, fr: l.cityFr, en: l.cityEn },
      title: { ar: l.titleAr, fr: l.titleFr, en: l.titleEn },
      description: { ar: l.descriptionAr, fr: l.descriptionFr, en: l.descriptionEn },
      district: l.district,
      districtEnFr: l.districtEnFr,
      price: l.price,
      bedrooms: l.bedrooms,
      hasWifi: l.hasWifi,
      imageUrl: l.imageUrl,
      images: l.images ?? [],
      video: l.video ?? undefined,
      ownerName: l.ownerName,
      lat: l.lat,
      lng: l.lng,
      type: l.type,
    };
  }
}
