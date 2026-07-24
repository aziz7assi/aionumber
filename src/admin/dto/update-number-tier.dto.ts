import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NumberTier } from '@prisma/client';
import { IsEnum, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateNumberTierDto {
  @ApiProperty({ enum: NumberTier })
  @IsEnum(NumberTier)
  tier: NumberTier;

  @ApiPropertyOptional({ example: 499.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;
}
