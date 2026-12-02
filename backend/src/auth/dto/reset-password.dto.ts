import { IsEmail, IsHexadecimal, Length } from 'class-validator';
import { IsValidPassword } from '../password-rules.js';

export class ResetPasswordDto {
  @IsEmail()
  email: string;

  @IsHexadecimal()
  @Length(64, 64)
  grantToken: string;

  @IsValidPassword()
  newPassword: string;
}
