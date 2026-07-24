import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ContactEntriesService } from './contact-entries.service';
import { CreateContactEntryDto } from './dto/create-contact-entry.dto';
import { UpdateContactEntryDto } from './dto/update-contact-entry.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('contact-entries')
@ApiBearerAuth()
@SkipThrottle({ search: true })
@Controller('contact-entries')
export class ContactEntriesController {
  constructor(private readonly contactEntriesService: ContactEntriesService) {}

  @Get()
  @ApiOperation({ summary: "List the current user's contact entries" })
  findMine(@CurrentUser('userId') userId: string) {
    return this.contactEntriesService.findMine(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a new contact entry to the current wallet' })
  create(
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateContactEntryDto,
  ) {
    return this.contactEntriesService.create(userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a contact entry owned by the current user' })
  update(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateContactEntryDto,
  ) {
    return this.contactEntriesService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a contact entry owned by the current user' })
  remove(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    return this.contactEntriesService.remove(userId, id);
  }
}
