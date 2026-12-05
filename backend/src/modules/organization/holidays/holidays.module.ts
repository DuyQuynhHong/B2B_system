import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { GoogleHolidayCalendar } from './google-holiday-calendar.service.js';
import { HolidaysController } from './holidays.controller.js';
import { HolidaysService } from './holidays.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [HolidaysController],
  providers: [HolidaysService, GoogleHolidayCalendar],
  exports: [HolidaysService],
})
export class HolidaysModule {}
