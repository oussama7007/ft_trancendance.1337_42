import { applyDecorators } from '@nestjs/common';
import { IsDateString, Matches, registerDecorator } from 'class-validator';

export const MINIMUM_AGE = 18;

export function isOldEnough(dateOfBirth: string): boolean {
    const birthDate = new Date(dateOfBirth);

    const today = new Date(
        new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Africa/Casablanca',
        }).format(new Date()),
    );

    const minimumDate = new Date(today);
    minimumDate.setFullYear(today.getFullYear() - MINIMUM_AGE);

    return birthDate <= minimumDate;
}

function IsOldEnough(): PropertyDecorator {
    return (target, propertyName) => { // target hew the class of the field belongs to (here startRegistrationDto), propertyName hew name of the field(dateOfBirth)
        registerDecorator({
            name: 'isOldEnough',
            target: target.constructor,
            propertyName: String(propertyName),
            options: { message: `You must be at least ${MINIMUM_AGE} years old` },
            validator: {
                validate(value: unknown) {
                    if (typeof value !== 'string' || isNaN(new Date(value).getTime())) {
                        return true;
                    }

                    return isOldEnough(value);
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
        IsDateString({}, { message: 'Invalid date of birth' }),
        IsOldEnough(),
    );
}
