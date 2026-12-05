'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, LifeBuoy, MessageSquarePlus, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

import styles from './tickets.module.css';

const priorityLabels: Record<string, string> = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao' };

export default function TicketsPage() {
  const client = useQueryClient();
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [description, setDescription] = useState('');
  const tickets = useQuery({
    queryKey: ['support-tickets'],
    queryFn: () => listResource('support-tickets'),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã gửi yêu cầu hỗ trợ.' },
    mutationFn: () =>
      createResource('support-tickets', {
        title: title.trim(),
        priority,
        description: description.trim(),
      }),
    onSuccess: async () => {
      setTitle('');
      setPriority('MEDIUM');
      setDescription('');
      await client.invalidateQueries({ queryKey: ['support-tickets'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Phản ánh">
      <main className={styles.page}>
        <nav className={styles.breadcrumb} aria-label="Đường dẫn">
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <ChevronRight size={16} />
          <span>CSKH</span>
          <ChevronRight size={16} />
          <strong>Phản ánh</strong>
        </nav>
        <h1>Phản ánh &amp; Hỗ trợ</h1>
        <p className={styles.subtitle}>
          Gửi yêu cầu hỗ trợ kỹ thuật hoặc phản ánh vấn đề đến đội ngũ quản trị hệ thống.
        </p>
        <div className={styles.columns}>
          <form
            className={styles.formCard}
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className={styles.formHeading}>
              <span className={styles.headingIcon}>
                <MessageSquarePlus size={18} />
              </span>
              <div>
                <strong>Gửi phản ánh mới</strong>
                <small>Điền đầy đủ thông tin để chúng tôi hỗ trợ bạn nhanh nhất</small>
              </div>
            </div>
            <label htmlFor="ticket-title">
              Tiêu đề vấn đề
              <RequiredMark />
            </label>
            <input
              id="ticket-title"
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ví dụ: Không thể đồng bộ sản phẩm..."
              required
              value={title}
            />
            <label htmlFor="ticket-priority">
              Mức độ ưu tiên <b>*</b>
            </label>
            <select
              id="ticket-priority"
              onChange={(event) => setPriority(event.target.value)}
              value={priority}
            >
              <option value="LOW">Thấp - Có thể xử lý sau</option>
              <option value="MEDIUM">Trung bình - Cần giải quyết sớm</option>
              <option value="HIGH">Cao - Ảnh hưởng hoạt động</option>
            </select>
            <label htmlFor="ticket-description">
              Mô tả chi tiết
              <RequiredMark />
            </label>
            <textarea
              id="ticket-description"
              maxLength={10000}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Mô tả rõ vấn đề bạn gặp phải, các bước tái hiện lỗi (nếu có)..."
              required
              rows={3}
              value={description}
            />
            {create.isError ? (
              <p className={styles.error} role="alert">
                {create.error.message}
              </p>
            ) : null}
            {create.isSuccess ? (
              <p className={styles.success} role="status">
                Đã gửi phản ánh thành công.
              </p>
            ) : null}
            <button
              disabled={create.isPending || !title.trim() || !description.trim()}
              type="submit"
            >
              <Send size={17} />
              {create.isPending ? 'Đang gửi...' : 'Gửi phản ánh'}
            </button>
          </form>
          <section className={styles.history}>
            <h2>Lịch sử phản ánh</h2>
            {tickets.isPending ? <div className={styles.empty}>Đang tải lịch sử...</div> : null}
            {tickets.isError ? (
              <div className={styles.empty} role="alert">
                {tickets.error.message}
              </div>
            ) : null}
            {tickets.isSuccess && tickets.data.data.length === 0 ? (
              <div className={styles.empty}>
                <LifeBuoy size={40} strokeWidth={1.8} />
                <strong>Chưa có phản ánh nào</strong>
                <span>Sử dụng form bên trái để gửi yêu cầu hỗ trợ đầu tiên</span>
              </div>
            ) : null}
            {tickets.isSuccess && tickets.data.data.length > 0 ? (
              <div className={styles.list}>
                {tickets.data.data.map((ticket) => (
                  <article className={styles.ticket} key={ticket.id}>
                    <div>
                      <strong>{String(ticket.title)}</strong>
                      <span>
                        {priorityLabels[String(ticket.priority)] ?? String(ticket.priority)}
                      </span>
                    </div>
                    <p>{String(ticket.description)}</p>
                    <small>
                      {new Date(String(ticket.createdAt)).toLocaleString('vi-VN')} ·{' '}
                      {String(ticket.status) === 'OPEN' ? 'Đã tiếp nhận' : String(ticket.status)}
                    </small>
                  </article>
                ))}
              </div>
            ) : null}
          </section>
        </div>
      </main>
    </ProtectedAuthShell>
  );
}
