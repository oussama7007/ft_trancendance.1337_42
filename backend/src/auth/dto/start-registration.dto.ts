import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsAdultBirthDate } from '../birth-date-rules.js';
import { IsPersonName } from '../name-rules.js';

export class StartRegistrationDto {
  @IsPersonName()
  firstName: string;

  @IsPersonName()
  lastName: string;

  @IsAdultBirthDate()
  dateOfBirth: string;

  @IsIn(['male', 'female'])
  gender: string;

  // Sent only when the user signs up with Google.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  credential?: string;
}
