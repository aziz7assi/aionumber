import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateMarketingConsentDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  optedIn: boolean;

  @ApiPropertyOptional({ example: 'SA' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  region?: string;
}
