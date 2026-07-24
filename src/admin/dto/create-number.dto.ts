import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NumberTier } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';

export class CreateNumberDto {
  @ApiProperty({ example: '000777' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9]{4,10}$/, {
    message: 'number must contain 4 to 10 digits only',
  })
  number: string;

  @ApiProperty({ enum: NumberTier, default: NumberTier.PREMIUM })
  @IsEnum(NumberTier)
  tier: NumberTier;

  @ApiPropertyOptional({ example: 499.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;
}
