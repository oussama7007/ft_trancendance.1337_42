import { applyDecorators } from '@nestjs/common';
import { IsDateString, Matches, registerDecorator } from 'class-validator';

export const MINIMUM_AGE = 18;
// Same as the sign-up form: its years go from 18 to 120 years ago.
export const MAXIMUM_AGE = 120;

function getTodayDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Casablanca',
  }).format(new Date());
}

function isTooOld(dateOfBirth: string): boolean {
  const oldestYear = Number(getTodayDate().slice(0, 4)) - MAXIMUM_AGE;
  return Number(dateOfBirth.slice(0, 4)) < oldestYear;
}

export function isOldEnough(dateOfBirth: string): boolean {
  const birthDate = new Date(dateOfBirth);

  const today = new Date(getTodayDate());

  const minimumDate = new Date(today);
  minimumDate.setFullYear(today.getFullYear() - MINIMUM_AGE);

  return birthDate <= minimumDate;
}

function IsOldEnough(): PropertyDecorator {
  return (target, propertyName) => {
    // target hew the class of the field belongs to (here startRegistrationDto), propertyName hew name of the field(dateOfBirth)
    registerDecorator({
      name: 'isOldEnough',
      target: target.constructor,
      propertyName: String(propertyName),
      options: {
        message: ({ value }) =>
          isTooOld(String(value))
            ? 'Invalid date of birth'
            : `You must be at least ${MINIMUM_AGE} years old`,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || isNaN(new Date(value).getTime())) {
            return true;
          }

          return isOldEnough(value) && !isTooOld(value);
        },
      },
    });
  };
}

export function IsAdultBirthDate(): PropertyDecorator {
  return applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: 'Date of birth must use YYYY-MM-DD format',
    }),
    // strict refuses days that do not exist, like 2000-02-30.
    IsDateString({ strict: true }, { message: 'Invalid date of birth' }),
    IsOldEnough(),
  );
}
