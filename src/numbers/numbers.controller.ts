import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { NumbersService } from './numbers.service';
import { ReserveNumberDto } from './dto/reserve-number.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { AvailableNumbersQueryDto } from './dto/available-numbers-query.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('numbers')
@ApiBearerAuth()
@SkipThrottle({ search: true })
@Controller('numbers')
export class NumbersController {
  constructor(private readonly numbersService: NumbersService) {}

  @Post('generate')
  @ApiOperation({
    summary:
      'Generate a new free, randomly assigned STANDARD number for the current user',
  })
  generate(@CurrentUser('userId') userId: string) {
    return this.numbersService.generateStandardNumber(userId);
  }

  @Public()
  @Get('available')
  @ApiOperation({ summary: 'List available PREMIUM/GOLD numbers' })
  listAvailable(@Query() query: AvailableNumbersQueryDto) {
    return this.numbersService.listAvailable(query.tier);
  }

  @Post('reserve')
  @ApiOperation({
    summary: 'Temporarily reserve a paid number ahead of payment',
  })
  reserve(
    @CurrentUser('userId') userId: string,
    @Body() dto: ReserveNumberDto,
  ) {
    return this.numbersService.reserve(userId, dto.number);
  }

  @Post('confirm-payment')
  @ApiOperation({
    summary: 'Confirm payment for a reserved number and assign it to the wallet',
  })
  confirmPayment(
    @CurrentUser('userId') userId: string,
    @Body() dto: ConfirmPaymentDto,
  ) {
    return this.numbersService.confirmPayment(userId, dto.number);
  }
}
