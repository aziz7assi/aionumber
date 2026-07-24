import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AdminService } from './admin.service';
import { CreateNumberDto } from './dto/create-number.dto';
import { UpdateNumberTierDto } from './dto/update-number-tier.dto';
import { AdminNumbersQueryDto } from './dto/admin-numbers-query.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@SkipThrottle({ search: true })
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  @ApiOperation({ summary: '[ADMIN] List all users (paginated)' })
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('numbers')
  @ApiOperation({ summary: '[ADMIN] List numbers in the pool' })
  listNumbers(@Query() query: AdminNumbersQueryDto) {
    return this.adminService.listNumbers(query);
  }

  @Post('numbers')
  @ApiOperation({ summary: '[ADMIN] Add a new PREMIUM/GOLD number to the pool' })
  createNumber(@Body() dto: CreateNumberDto) {
    return this.adminService.createNumber(dto);
  }

  @Patch('numbers/:id/tier')
  @ApiOperation({ summary: "[ADMIN] Update a number's tier/price" })
  updateNumberTier(
    @Param('id') id: string,
    @Body() dto: UpdateNumberTierDto,
  ) {
    return this.adminService.updateNumberTier(id, dto);
  }

  @Post('campaigns')
  @ApiOperation({ summary: '[ADMIN] Create a draft marketing campaign' })
  createCampaign(
    @CurrentUser('userId') adminId: string,
    @Body() dto: CreateCampaignDto,
  ) {
    return this.adminService.createCampaign(adminId, dto);
  }

  @Post('campaigns/:id/send')
  @ApiOperation({
    summary:
      '[ADMIN] Send a draft campaign to opted-in users, filtered by region',
  })
  sendCampaign(@Param('id') id: string) {
    return this.adminService.sendCampaign(id);
  }
}
