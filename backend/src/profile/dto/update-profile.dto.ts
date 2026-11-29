import {
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';
import { IsPersonName } from '../../auth/name-rules.js';

export class UpdateProfileDto {
    @IsOptional()
    @IsPersonName()
    firstName?: string;

    @IsOptional()
    @IsPersonName()
    lastName?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    bio?: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    linkedin?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    instagram?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    facebook?: string | null;
}