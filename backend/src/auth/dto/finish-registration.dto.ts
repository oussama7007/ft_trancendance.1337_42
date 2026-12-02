import { IsUUID } from 'class-validator';
import { IsValidPassword } from '../password-rules.js';

export class FinishRegistrationDto {
  @IsUUID('4')
  sessionId: string;

  @IsValidPassword()
  password: string;
}
