import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// The password rule, written once for the sign-up, change-password and
// reset-password DTOs.
export function IsValidPassword(): PropertyDecorator {
  return applyDecorators(
    IsString(),
    MinLength(8),
    MaxLength(64),
    Matches(/[a-z]/, { message: 'Password must contain a lowercase letter' }),
    Matches(/[A-Z]/, { message: 'Password must contain an uppercase letter' }),
    Matches(/[0-9]/, { message: 'Password must contain a number' }),
    Matches(/[^a-zA-Z0-9\s]/, {
      message: 'Password must contain a special character',
    }),
  );
}
