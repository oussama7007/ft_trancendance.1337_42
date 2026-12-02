import { IsString, MinLength } from 'class-validator';
import { IsValidPassword } from '../password-rules.js';

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @IsValidPassword()
  newPassword: string;
}
