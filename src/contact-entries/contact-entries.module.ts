import { Module } from '@nestjs/common';
import { ContactEntriesService } from './contact-entries.service';
import { ContactEntriesController } from './contact-entries.controller';

@Module({
  controllers: [ContactEntriesController],
  providers: [ContactEntriesService],
  exports: [ContactEntriesService],
})
export class ContactEntriesModule {}
