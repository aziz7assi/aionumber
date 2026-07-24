import { Controller, ForbiddenException, Headers, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import { NumbersService } from '../numbers/numbers.service';
import { Public } from '../common/decorators/public.decorator';

/**
 * Ops-only endpoint, not part of the public API surface (excluded from
 * Swagger). Some shared-hosting setups (e.g. Hostinger's "Deploy Web App")
 * don't guarantee a Node process stays alive/unrecycled long enough for
 * @nestjs/schedule's in-process cron to reliably fire, so this gives an
 * external cron (e.g. hPanel Cron Jobs) a way to trigger the same
 * expired-reservation sweep over HTTP, guarded by INTERNAL_SWEEP_SECRET.
 */
@ApiExcludeController()
@Public()
@SkipThrottle({ search: true })
@Controller('internal')
export class InternalController {
  constructor(
    private readonly numbersService: NumbersService,
    private readonly configService: ConfigService,
  ) {}

  @Post('sweep-reservations')
  sweepReservations(@Headers('x-internal-secret') providedSecret?: string) {
    const expectedSecret = this.configService.get<string>(
      'internal.sweepSecret',
    );
    if (!expectedSecret || providedSecret !== expectedSecret) {
      throw new ForbiddenException('Invalid or missing internal sweep secret');
    }
    return this.numbersService.releaseExpiredReservations();
  }
}
