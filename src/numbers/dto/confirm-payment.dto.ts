import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class ConfirmPaymentDto {
  @ApiProperty({ example: '000777' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[0-9]{4,10}$/, {
    message: 'number must contain 4 to 10 digits only',
  })
  number: string;
}
