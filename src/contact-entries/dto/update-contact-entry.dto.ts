import { PartialType } from '@nestjs/swagger';
import { CreateContactEntryDto } from './create-contact-entry.dto';

export class UpdateContactEntryDto extends PartialType(CreateContactEntryDto) {}
