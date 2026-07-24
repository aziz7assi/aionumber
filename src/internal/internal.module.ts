import { Module } from '@nestjs/common';
import { InternalController } from './internal.controller';
import { NumbersModule } from '../numbers/numbers.module';

@Module({
  imports: [NumbersModule],
  controllers: [InternalController],
})
export class InternalModule {}
