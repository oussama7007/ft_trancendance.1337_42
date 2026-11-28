import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../auth/user.entity.js';
import { ProfileService } from './profile.service.js';

describe('ProfileService', () => {
  let service: ProfileService;
  const findOne = vi.fn();
  const save = vi.fn();

  beforeEach(async () => {
    findOne.mockReset();
    save.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfileService,
        {
          provide: getRepositoryToken(User),
          useValue: { findOne, save },
        },
      ],
    }).compile();

    service = module.get<ProfileService>(ProfileService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects a name that is not only letters', async () => {
    findOne.mockResolvedValue({ id: 1, firstName: 'Sara', lastName: 'Test' });

    await expect(service.updateMyProfile(1, { firstName: '123' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateMyProfile(1, { lastName: '<b>x</b>' })).rejects.toBeInstanceOf(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });

  it('accepts latin and arabic names', async () => {
    findOne.mockResolvedValue({ id: 1, firstName: 'Sara', lastName: 'Test' });
    save.mockImplementation(async (user) => user);

    await expect(service.updateMyProfile(1, { firstName: 'Mary Ann' })).resolves.toMatchObject({ firstName: 'Mary Ann' });
    await expect(service.updateMyProfile(1, { lastName: 'العلوي' })).resolves.toMatchObject({ lastName: 'العلوي' });
  });
});
