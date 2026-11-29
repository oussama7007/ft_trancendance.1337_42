import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, registerDecorator } from 'class-validator';
import validator from 'validator';

export const MAX_NAME_LENGTH = 20;

export function isLettersOnlyName(name: string): boolean {
    const nameWithoutSpaces = name.replace(/\s/g, '');

    return (
        validator.isAlpha(nameWithoutSpaces) ||
        validator.isAlpha(nameWithoutSpaces, 'ar')
    );
}

function IsLettersOnly(): PropertyDecorator {
    return (target, propertyName) => {
        registerDecorator({
            name: 'isLettersOnly',
            target: target.constructor,
            propertyName: String(propertyName),
            options: { message: 'First and last name must contain only letters' },
            validator: {
                validate(value: unknown) {
                    if (typeof value !== 'string' || !value) {
                        return true;
                    }

                    return isLettersOnlyName(value);
                },
            },
        });
    };
}

export function IsPersonName(): PropertyDecorator {
    return applyDecorators(
        Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
        IsString(),
        IsNotEmpty(),
        MaxLength(MAX_NAME_LENGTH, {
            message: `Name is too long. Maximum ${MAX_NAME_LENGTH} characters.`,
        }),
        IsLettersOnly(),
    );
}
