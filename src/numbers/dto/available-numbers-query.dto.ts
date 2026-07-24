import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { NumberTier } from '@prisma/client';

export class AvailableNumbersQueryDto {
  @ApiPropertyOptional({ enum: NumberTier })
  @IsOptional()
  @IsEnum(NumberTier)
  tier?: NumberTier;
}
