import { Body, Controller, Get, NotFoundException, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { WalletsService } from './wallets.service';
import { UpdateWalletDto } from './dto/update-wallet.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('wallets')
@SkipThrottle({ search: true })
@Controller('wallets')
export class WalletsController {
  constructor(private readonly walletsService: WalletsService) {}

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get the current user wallet with all contact entries' })
  getMine(@CurrentUser('userId') userId: string) {
    return this.walletsService.getMine(userId);
  }

  @ApiBearerAuth()
  @Patch('me')
  @ApiOperation({ summary: 'Update the current user wallet profile fields' })
  updateMine(
    @CurrentUser('userId') userId: string,
    @Body() dto: UpdateWalletDto,
  ) {
    return this.walletsService.updateMine(userId, dto);
  }

  @Public()
  @Get(':aioNumber/public')
  @ApiOperation({
    summary:
      'Public view of a wallet by its AIO-NUM, respecting per-field visibility (direct link)',
  })
  async getPublic(@Param('aioNumber') aioNumber: string) {
    const wallet = await this.walletsService.getPublicView(aioNumber, true);
    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }
    return wallet;
  }
}
