import { ApiPropertyOptional } from '@nestjs/swagger';
import { NumberStatus, NumberTier } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class AdminNumbersQueryDto {
  @ApiPropertyOptional({ enum: NumberTier })
  @IsOptional()
  @IsEnum(NumberTier)
  tier?: NumberTier;

  @ApiPropertyOptional({ enum: NumberStatus })
  @IsOptional()
  @IsEnum(NumberStatus)
  status?: NumberStatus;
}
