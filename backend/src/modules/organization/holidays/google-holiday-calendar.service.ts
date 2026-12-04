import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { serviceUnavailable } from '../../../common/http-errors.js';

interface CalendarPage {
  items?: {
    summary?: string;
    status?: string;
    start?: { date?: string };
    end?: { date?: string };
  }[];
  nextPageToken?: string;
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86_400_000;
const certificateErrors = new Set([
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

@Injectable()
export class GoogleHolidayCalendar {
  constructor(private readonly config: ConfigService) {}

  async listVietnamHolidays(year: number) {
    const key = this.config.get<string>('GOOGLE_CALENDAR_API_KEY')?.trim();
    const base = this.config.get<string>('GOOGLE_CALENDAR_API_URL')?.trim();
    const calendarId = this.config.get<string>('GOOGLE_CALENDAR_VN_ID')?.trim();

    if (!key || !base || !calendarId) {
      throw serviceUnavailable(
        'GOOGLE_CALENDAR_NOT_CONFIGURED',
        'Chưa cấu hình Google Calendar trên máy chủ.',
      );
    }

    const first = Date.UTC(year, 0, 1);
    const next = Date.UTC(year + 1, 0, 1);
    const holidays = new Map<string, { name: string; holidayDate: Date }>();

    try {
      const url = new URL(
        base.replace(/\/+$/, '') + '/calendars/' + encodeURIComponent(calendarId) + '/events',
      );
      const signal = AbortSignal.timeout(8_000);
      const seenTokens = new Set<string>();

      url.search = new URLSearchParams({
        timeMin: year + '-01-01T00:00:00+07:00',
        timeMax: year + 1 + '-01-01T00:00:00+07:00',
        timeZone: 'Asia/Ho_Chi_Minh',
        singleEvents: 'true',
        maxResults: '250',
        fields: 'items(summary,status,start(date),end(date)),nextPageToken',
      }).toString();

      while (true) {
        const response = await fetch(url, {
          headers: { 'x-goog-api-key': key },
          redirect: 'error',
          signal,
        });

        if (response.status === 404) {
          throw serviceUnavailable(
            'GOOGLE_CALENDAR_NOT_FOUND',
            'Không tìm thấy lịch ngày lễ. Kiểm tra GOOGLE_CALENDAR_VN_ID trên máy chủ.',
          );
        }

        if (response.status === 401 || response.status === 403) {
          throw serviceUnavailable(
            'GOOGLE_CALENDAR_ACCESS_DENIED',
            'Google Calendar từ chối truy cập. Kiểm tra Calendar API và giới hạn của API key trong Google Cloud.',
          );
        }

        if (!response.ok) {
          throw new Error('Google Calendar request failed.');
        }

        const page = (await response.json()) as CalendarPage;

        for (const event of page.items ?? []) {
          const name = event.summary?.trim().slice(0, 200);
          const start = event.start?.date;
          const end = event.end?.date;

          if (!name || !start || !datePattern.test(start) || event.status === 'cancelled') {
            continue;
          }

          const from = Date.parse(start);
          const until = end && datePattern.test(end) ? Date.parse(end) : from + dayMs;

          for (let day = Math.max(from, first); day < Math.min(until, next); day += dayMs) {
            holidays.set(day + ':' + name, { name, holidayDate: new Date(day) });
          }
        }

        if (!page.nextPageToken) {
          return [...holidays.values()];
        }

        if (seenTokens.has(page.nextPageToken)) {
          throw new Error('Google Calendar repeated a page token.');
        }

        seenTokens.add(page.nextPageToken);
        url.searchParams.set('pageToken', page.nextPageToken);
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      const cause = error instanceof Error ? error.cause : undefined;

      if (
        cause &&
        typeof cause === 'object' &&
        'code' in cause &&
        typeof cause.code === 'string' &&
        certificateErrors.has(cause.code)
      ) {
        throw serviceUnavailable(
          'GOOGLE_CALENDAR_TLS_FAILED',
          'Máy chủ chưa xác thực được chứng chỉ TLS khi kết nối Google Calendar.',
        );
      }

      throw serviceUnavailable(
        'GOOGLE_CALENDAR_SYNC_FAILED',
        'Không lấy được ngày lễ từ Google Calendar. Vui lòng kiểm tra cấu hình và thử lại.',
      );
    }
  }
}
