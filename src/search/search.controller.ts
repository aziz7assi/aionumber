import { Controller, Get, Ip, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { SearchService } from './search.service';
import { SearchQueryDto } from './dto/search-query.dto';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('search')
@Public()
@SkipThrottle({ default: true })
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @Throttle({ search: {} })
  @ApiOperation({
    summary:
      'Public search by AIO-NUM. Returns only PUBLIC fields; rate limited and logged.',
  })
  search(@Query() query: SearchQueryDto, @Ip() ip: string) {
    return this.searchService.search(query.number, ip);
  }
}
