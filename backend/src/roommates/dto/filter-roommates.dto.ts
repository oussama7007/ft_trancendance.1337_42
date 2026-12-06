import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class FilterRoommatesDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^[^\0]*$/)
  city?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  maxBudget?: number;

  @IsOptional()
  @IsIn(['male', 'female'])
  gender?: string;
}
