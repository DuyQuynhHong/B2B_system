import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  attendanceDayLockKey,
  localDay,
  localTimestamp,
  minuteMs,
  plusDays,
} from './workforce-time.js';

const closingTime = '23:00';

@Injectable()
export class WorkforceAttendanceJob implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkforceAttendanceJob.name);

  private timer?: ReturnType<typeof setTimeout>;

  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get('NODE_ENV') !== 'test') {
      void this.run();
    }
  }

  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async run(now = new Date()) {
    const today = localDay(now);
    const dueDay = now >= localTimestamp(today, closingTime) ? today : plusDays(today, -1);
    const next = localTimestamp(plusDays(dueDay, 1), closingTime);
    let delay: number;

    try {
      const updated = await this.closeShifts(dueDay);

      if (updated) {
        this.logger.log(`Marked ${updated} unworked shifts for the ${dueDay} attendance closing.`);
      }

      delay = Math.max(0, next.getTime() - Date.now());
    } catch {
      this.logger.warn('Unable to close staff attendance. Will retry in one minute.');
      delay = minuteMs;
    }

    if (!this.stopped) {
      this.timer = setTimeout(() => void this.run(), delay);
      this.timer.unref();
    }
  }

  private closeShifts(day: string) {
    const previousDay = plusDays(day, -1);
    const cutoff = localTimestamp(day, closingTime);
    const previousCutoff = localTimestamp(previousDay, closingTime);

    return this.prisma.$transaction(async (tx) => {
      for (const date of [previousDay, day]) {
        const lockKey = attendanceDayLockKey(new Date(date));

        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text`;
      }

      // Check yesterday's shifts that were still open at its cutoff, including overnight shifts.
      return tx.$executeRaw`
        UPDATE employee_schedules AS shift
        SET status = 'NOT_WORKED', updated_at = statement_timestamp()
        WHERE shift.status = 'SCHEDULED'
          AND shift.ends_at <= ${cutoff}
          AND (
            shift.work_date = ${day}::date
            OR (shift.work_date = ${previousDay}::date AND shift.ends_at > ${previousCutoff})
          )
          AND NOT EXISTS (
            SELECT 1 FROM staff_attendance AS punch
            WHERE punch.business_id = shift.business_id
              AND punch.user_id = shift.user_id
              AND punch.work_date = shift.work_date
              AND (
                (punch.branch_id IS NULL AND punch.warehouse_id IS NULL)
                OR (punch.branch_id IS NOT DISTINCT FROM shift.branch_id
                    AND punch.warehouse_id IS NOT DISTINCT FROM shift.warehouse_id)
              )
              AND punch.checked_out_at <= statement_timestamp()
              AND punch.checked_out_at > punch.checked_in_at
              AND punch.checked_in_at < shift.ends_at
              AND punch.checked_out_at > shift.starts_at
          )`;
    });
  }
}
