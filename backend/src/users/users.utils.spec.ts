import type { User } from '../auth/user.entity.js';
import { calculateAge, toPublicProfile } from './users.utils.js';

const today = new Date(2026, 10, 30);

describe('calculateAge', () => {
  it('counts the birthday that already passed', () => {
    expect(calculateAge('2000-05-20', today)).toBe(26);
  });

  it('does not count the birthday that is still coming', () => {
    expect(calculateAge('2000-12-20', today)).toBe(25);
  });

  it('is null for a broken date', () => {
    expect(calculateAge('hello', today)).toBeNull();
  });
});

describe('toPublicProfile', () => {
  it('never sends the email or the phone', () => {
    const user = {
      id: 1,
      firstName: 'sara',
      lastName: 'b',
      dateOfBirth: '2000-05-20',
      gender: 'female',
      email: 'sara@mail.com',
      phoneNumber: '+212600000000',
    } as User;

    const profile = toPublicProfile(user);
    expect(profile).not.toHaveProperty('email');
    expect(profile).not.toHaveProperty('phoneNumber');
    expect(profile.fullName).toBe('sara b');
  });
});
