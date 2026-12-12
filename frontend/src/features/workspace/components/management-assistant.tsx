'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ListChecks,
  MessageCircle,
  MessageSquarePlus,
  Minus,
  Send,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/features/auth/auth.store';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';
import {
  type AssistantAnswer as Answer,
  type AssistantActivity,
  type AssistantRating,
  type AssistantReference,
  type ReassignmentProposal,
  useAssistantChatStore,
} from '../management-assistant.store';
import { useWorkspaceLocation } from '../workspace-location.store';

interface DailyReportPreference {
  enabled: boolean;
  email: string | null;
  available: boolean;
}

function recentAttentionBranches(turns: { answer: Answer }[]) {
  const branchIds = new Set<string>();

  for (const { answer } of [...turns].reverse()) {
    const context = answer.attention;

    if (
      answer.status === 'answered' &&
      context?.locationKind === 'branches' &&
      context.locationId
    ) {
      branchIds.add(context.locationId);
    }

    if (branchIds.size === 2) {
      break;
    }
  }

  return [...branchIds].reverse();
}

export function ManagementAssistant() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.session?.user.id);
  const businessId = useAuthStore((state) => state.session?.user.businessId);
  const dailyReportKey = ['management-assistant', 'daily-report', userId];
  const location = useWorkspaceLocation();
  const open = useAssistantChatStore((state) => state.open);
  const question = useAssistantChatStore((state) => state.draft);
  const turns = useAssistantChatStore((state) => state.turns);
  const ratings = useAssistantChatStore((state) => state.ratings);
  const conversationId = useAssistantChatStore((state) => state.conversationId);
  const setOpen = useAssistantChatStore((state) => state.setOpen);
  const setQuestion = useAssistantChatStore((state) => state.setDraft);
  const addTurn = useAssistantChatStore((state) => state.addTurn);
  const setRating = useAssistantChatStore((state) => state.setRating);
  const startNew = useAssistantChatStore((state) => state.startNew);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  const dailyReport = useQuery({
    queryKey: dailyReportKey,
    enabled: open && Boolean(userId),
    retry: false,
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<DailyReportPreference>>('/management-assistant/daily-report'))
        .data,
  });
  const changeDailyReport = useMutation({
    mutationFn: async (enabled: boolean) =>
      (
        await apiClient.put<ApiSuccess<DailyReportPreference>>(
          '/management-assistant/daily-report',
          { enabled },
        )
      ).data,
    onSuccess: (preference) => queryClient.setQueryData(dailyReportKey, preference),
  });
  const ask = useMutation({
    mutationFn: async ({
      text,
      conversationId: askedIn,
    }: {
      text: string;
      conversationId: string;
    }) => {
      const businessHistory = turns.flatMap(({ answer }) => answer.businessContext ?? []).slice(-6);
      const result = await apiClient.post<ApiSuccess<Answer>>('/management-assistant/questions', {
        question: text,
        locationId: location?.id,
        attention: turns.at(-1)?.answer.attention,
        attentionComparison: turns.at(-1)?.answer.attentionComparison,
        recentAttentionBranchIds: recentAttentionBranches(turns),
        businessHistory: businessHistory.length ? businessHistory : undefined,
        conversationId: askedIn,
      });

      return result.data;
    },
    onSuccess: (result, { text, conversationId: askedIn }) =>
      addTurn(askedIn, { question: text, answer: result }),
  });

  const rate = useMutation({
    mutationFn: async ({
      interactionId,
      rating,
    }: {
      interactionId: string;
      rating: AssistantRating;
    }) => apiClient.post('/management-assistant/feedback', { interactionId, rating }),
    onSuccess: (_result, { interactionId, rating }) => setRating(interactionId, rating),
  });

  useEffect(() => {
    void Promise.resolve(useAssistantChatStore.persist.rehydrate()).then(() => {
      if (userId && businessId) {
        useAssistantChatStore.getState().claim(`${businessId}:${userId}`);
      }
    });
  }, [businessId, userId]);
  useEffect(() => {
    if (open) {
      input.current?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (messages.current) {
      messages.current.scrollTop = messages.current.scrollHeight;
    }
  }, [turns.length, ask.isPending]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  function newChat() {
    ask.reset();
    rate.reset();
    startNew();
    input.current?.focus();
  }

  function send(text: string) {
    ask.mutate({ text, conversationId });
  }

  return (
    <div className="management-assistant fixed right-4 z-40 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-3">
      {open ? (
        <section
          aria-labelledby="management-assistant-title"
          className="management-assistant-panel flex w-96 max-w-full flex-col overflow-hidden rounded-xl border border-border bg-surface text-foreground shadow-lg"
          id="management-assistant"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              close();
            }
          }}
        >
          <header className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold" id="management-assistant-title">
                Trợ lý quản lý
              </h2>
              {location ? (
                <p className="mt-0.5 text-xs text-muted">Đang xem {location.name}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              <button
                aria-label="Cuộc trò chuyện mới"
                className="ikiot-icon-button"
                disabled={turns.length === 0 && !question && !ask.isPending}
                onClick={newChat}
                title="Cuộc trò chuyện mới"
                type="button"
              >
                <MessageSquarePlus size={16} aria-hidden="true" />
              </button>
              <button
                aria-label="Thu nhỏ trợ lý"
                className="ikiot-icon-button"
                onClick={close}
                title="Thu nhỏ"
                type="button"
              >
                <Minus size={16} aria-hidden="true" />
              </button>
            </div>
          </header>
          {dailyReport.data ? (
            <div className="border-b border-border px-4 py-2 text-xs">
              <label className="flex items-center gap-2">
                <input
                  checked={dailyReport.data.enabled}
                  disabled={
                    changeDailyReport.isPending ||
                    (!dailyReport.data.enabled &&
                      (!dailyReport.data.email || !dailyReport.data.available))
                  }
                  onChange={(event) => changeDailyReport.mutate(event.target.checked)}
                  type="checkbox"
                />
                Nhận báo cáo qua email lúc 22h
              </label>
              <p className="mt-1 break-all text-muted">
                {dailyReport.data.available
                  ? (dailyReport.data.email ?? 'Tài khoản chưa có email.')
                  : 'Máy chủ chưa cấu hình gửi email.'}
              </p>
              {changeDailyReport.isError ? (
                <p role="alert">{changeDailyReport.error.message}</p>
              ) : null}
            </div>
          ) : null}
          <div
            aria-live="polite"
            className="grid max-h-[min(46vh,24rem)] min-h-24 gap-3 overflow-y-auto p-4 text-sm"
            ref={messages}
            role="log"
          >
            {turns.length === 0 && !ask.isPending ? (
              <p className="text-muted">Hỏi về số liệu kinh doanh hoặc cách dùng iKiot.</p>
            ) : null}
            {turns.map((turn, index) => (
              <div className="grid gap-2" key={index}>
                <p className="justify-self-end rounded-lg bg-surface-hover px-3 py-2 font-medium">
                  {turn.question}
                </p>
                {turn.answer.explanation && (
                  <p>
                    <strong>Diễn giải AI</strong> {turn.answer.explanation}
                  </p>
                )}
                <AnswerText references={turn.answer.references} text={turn.answer.text} />
                {turn.answer.reassignment ? (
                  <ReassignmentCard proposal={turn.answer.reassignment} />
                ) : null}
                <AnswerSources answer={turn.answer} />
                {turn.answer.activity?.length ? (
                  <AnswerActivity activity={turn.answer.activity} />
                ) : null}
                {turn.answer.interactionId ? (
                  <AnswerFeedback
                    disabled={rate.isPending}
                    onRate={(rating) =>
                      rate.mutate({ interactionId: turn.answer.interactionId!, rating })
                    }
                    rating={ratings[turn.answer.interactionId]}
                  />
                ) : null}
              </div>
            ))}
            {ask.isPending ? <p>Đang tra dữ liệu…</p> : null}
            {ask.isError ? <p role="alert">{ask.error.message}</p> : null}
          </div>
          <form
            className="flex gap-2 border-t border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();

              if (!ask.isPending && question.trim()) {
                send(question.trim());
              }
            }}
          >
            <input
              aria-label="Câu hỏi cho trợ lý quản lý"
              className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm"
              maxLength={500}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Hỏi về số liệu hoặc cách thao tác"
              ref={input}
              value={question}
            />
            <button
              aria-label="Gửi câu hỏi"
              className="ikiot-icon-button"
              disabled={ask.isPending || !question.trim()}
              type="submit"
            >
              <Send size={17} aria-hidden="true" />
            </button>
          </form>
        </section>
      ) : null}
      <button
        aria-controls={open ? 'management-assistant' : undefined}
        aria-expanded={open}
        aria-label={open ? 'Thu nhỏ trợ lý quản lý' : 'Mở trợ lý quản lý'}
        className="relative flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md"
        onClick={() => (open ? close() : setOpen(true))}
        ref={launcher}
        type="button"
      >
        <MessageCircle size={22} aria-hidden="true" />
        {!open && turns.length ? (
          <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-surface px-1 text-xs font-semibold text-foreground shadow">
            {turns.length}
          </span>
        ) : null}
      </button>
    </div>
  );
}

const citationMarker = /\s?\[(\d{1,2})\]/g;

/** Answer text with "[n]" turned into small links to the document each sentence came from. */
function AnswerText({ text, references }: { text: string; references?: AssistantReference[] }) {
  const byNumber = new Map((references ?? []).map((reference) => [reference.n, reference]));

  if (!byNumber.size) {
    return <p className="whitespace-pre-wrap">{text}</p>;
  }

  const parts: ReactNode[] = [];
  let last = 0;

  for (const match of text.matchAll(citationMarker)) {
    const reference = byNumber.get(Number(match[1]));

    if (!reference || match.index === undefined) {
      continue;
    }

    parts.push(text.slice(last, match.index));
    parts.push(
      <sup key={`${match.index}-${reference.n}`}>
        <Link
          aria-label={`Nguồn ${reference.n}: ${reference.title}`}
          className="ml-0.5 text-primary no-underline hover:underline"
          href={reference.href}
          title={reference.quote ? `${reference.title}: “${reference.quote}”` : reference.title}
        >
          [{reference.n}]
        </Link>
      </sup>,
    );
    last = match.index + match[0].length;
  }

  parts.push(text.slice(last));

  return <p className="whitespace-pre-wrap">{parts}</p>;
}

/** Numbered documents when the answer cites them, otherwise the plain list of related screens. */
function AnswerSources({ answer }: { answer: Answer }) {
  const references = answer.references ?? [];
  const cited = new Set(references.map((reference) => reference.href));
  const others = answer.sources.filter((source) => !cited.has(source.href));

  return (
    <>
      {references.length ? (
        <ol className="grid gap-1 text-xs" aria-label="Nguồn trích dẫn">
          {references.map((reference) => (
            <li className="flex gap-1" key={reference.n}>
              <span className="text-muted">[{reference.n}]</span>
              <Link className="text-primary underline" href={reference.href}>
                {reference.title}
                {reference.heading ? ` — ${reference.heading}` : ''}
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
      {others.map((source) => (
        <Link className="text-primary underline" href={source.href} key={source.href}>
          {source.title}
        </Link>
      ))}
    </>
  );
}

/** The steps the assistant took, collapsed by default so the answer stays short. */
function AnswerActivity({ activity }: { activity: AssistantActivity[] }) {
  return (
    <details className="rounded-md border border-border px-3 py-2 text-xs text-muted">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 select-none">
        <ListChecks size={14} aria-hidden="true" />
        Các bước trợ lý đã làm ({activity.length})
      </summary>
      <ol className="mt-2 grid list-decimal gap-1 pl-5">
        {activity.map((step, index) => (
          <li key={index}>
            <span className="text-foreground">{step.label}</span>
            {step.detail ? <span> — {step.detail}</span> : null}
          </li>
        ))}
      </ol>
    </details>
  );
}

function AnswerFeedback({
  disabled,
  onRate,
  rating,
}: {
  disabled: boolean;
  onRate: (rating: AssistantRating) => void;
  rating?: AssistantRating;
}) {
  if (rating) {
    return <p className="text-xs text-muted">Cảm ơn bạn đã đánh giá.</p>;
  }

  return (
    <div className="flex items-center gap-1 text-xs text-muted">
      <span>Câu trả lời có đúng không?</span>
      <button
        aria-label="Câu trả lời hữu ích"
        className="ikiot-icon-button"
        disabled={disabled}
        onClick={() => onRate('up')}
        type="button"
      >
        <ThumbsUp size={14} aria-hidden="true" />
      </button>
      <button
        aria-label="Câu trả lời chưa đúng"
        className="ikiot-icon-button"
        disabled={disabled}
        onClick={() => onRate('down')}
        type="button"
      >
        <ThumbsDown size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

interface ReassignmentPreview {
  id: string;
  expiresAt: string;
  branch: string;
  orderCode: string;
  employeeName: string;
}

/** Human-in-the-loop write: pick an employee, preview, then confirm. Nothing is written before confirm. */
function ReassignmentCard({ proposal }: { proposal: ReassignmentProposal }) {
  const [employeeId, setEmployeeId] = useState('');
  const preview = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<ApiSuccess<ReassignmentPreview>>(
          '/management-assistant/delivery-reassignments/preview',
          { orderCode: proposal.orderCode, assignedTo: employeeId },
        )
      ).data,
  });
  const confirm = useMutation({
    mutationFn: async (id: string) =>
      apiClient.post('/management-assistant/delivery-reassignments/confirm', { id }),
  });

  if (confirm.isSuccess) {
    return (
      <p className="rounded-md border border-border px-3 py-2 text-xs" role="status">
        Đã phân công {preview.data?.employeeName} giao lại đơn {proposal.orderCode}.
      </p>
    );
  }

  return (
    <div className="grid gap-2 rounded-md border border-border px-3 py-2 text-xs">
      <p>
        Đơn {proposal.orderCode} · {proposal.branch}
        {proposal.failureReason ? ` · Lý do thất bại: ${proposal.failureReason}` : ''}
        {proposal.previousAssignee ? ` · Người giao trước: ${proposal.previousAssignee}` : ''}
      </p>
      {preview.data ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Phân công {preview.data.employeeName} giao lại đơn {preview.data.orderCode}?
          </span>
          <button
            className="btn"
            disabled={confirm.isPending}
            onClick={() => confirm.mutate(preview.data.id)}
            type="button"
          >
            Xác nhận
          </button>
          <button
            className="btn"
            disabled={confirm.isPending}
            onClick={() => preview.reset()}
            type="button"
          >
            Chọn lại
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Nhân viên giao lại"
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-2 py-1"
            onChange={(event) => setEmployeeId(event.target.value)}
            value={employeeId}
          >
            <option value="">Chọn nhân viên</option>
            {proposal.employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName}
              </option>
            ))}
          </select>
          <button
            className="btn"
            disabled={!employeeId || preview.isPending}
            onClick={() => preview.mutate()}
            type="button"
          >
            Xem trước
          </button>
        </div>
      )}
      {preview.isError ? <p role="alert">{preview.error.message}</p> : null}
      {confirm.isError ? <p role="alert">{confirm.error.message}</p> : null}
    </div>
  );
}
