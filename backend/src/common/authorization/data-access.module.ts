import { Module } from '@nestjs/common';
import { DataVisibilityService } from './data-visibility.service.js';

@Module({
  providers: [DataVisibilityService],
  exports: [DataVisibilityService],
})
export class DataAccessModule {}
