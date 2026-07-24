import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MarketingService } from './marketing.service';
import { UpdateMarketingConsentDto } from './dto/update-marketing-consent.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('marketing')
@ApiBearerAuth()
@SkipThrottle({ search: true })
@Controller('marketing')
export class MarketingController {
  constructor(private readonly marketingService: MarketingService) {}

  @Get('consent')
  @ApiOperation({ summary: 'Get the current marketing consent status' })
  getMine(@CurrentUser('userId') userId: string) {
    return this.marketingService.getMine(userId);
  }

  @Patch('consent')
  @ApiOperation({ summary: 'Opt in/out of marketing campaigns' })
  updateMine(
    @CurrentUser('userId') userId: string,
    @Body() dto: UpdateMarketingConsentDto,
  ) {
    return this.marketingService.updateMine(userId, dto);
  }
}
