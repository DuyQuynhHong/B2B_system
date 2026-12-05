'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { appRoutes } from '@/lib/routes';

import {
  planFeatures,
  planName,
  planPeriod,
  planPrice,
  type BillingCycle,
  type PlanKind,
} from './plan-catalog';
import styles from './pricing-section.module.css';

const kinds: PlanKind[] = ['trial', 'plus', 'pro'];

export function PricingSection() {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');

  return (
    <section className={styles.section} id="bang-gia">
      <div className={styles.intro}>
        <span className={styles.pill}>Gói dịch vụ DH Kiot</span>
        <h2>Bảng giá dịch vụ hợp lý</h2>
        <p>Phù hợp với mọi quy mô từ 1 cửa hàng bán lẻ cho đến chuỗi phân phối lớn.</p>
        <div className={styles.switch} role="group" aria-label="Chu kỳ thanh toán">
          <button
            aria-pressed={cycle === 'monthly'}
            className={cycle === 'monthly' ? styles.selected : ''}
            onClick={() => setCycle('monthly')}
            type="button"
          >
            Hàng tháng
          </button>
          <button
            aria-pressed={cycle === 'yearly'}
            className={cycle === 'yearly' ? styles.selected : ''}
            onClick={() => setCycle('yearly')}
            type="button"
          >
            Hàng năm
          </button>
        </div>
        <p className={styles.saving}>
          <strong>Tiết kiệm hơn 20%</strong> khi đăng ký thanh toán hàng năm
        </p>
      </div>
      <div className={styles.cards}>
        {kinds.map((kind) => (
          <article className={`${styles.card} ${kind === 'plus' ? styles.popular : ''}`} key={kind}>
            <div className={styles.cardTitle}>
              {planName(kind, cycle)} {kind === 'plus' ? <span>Phổ biến</span> : null}
            </div>
            <p className={styles.description}>
              {kind === 'trial'
                ? 'Khám phá toàn bộ tính năng DH Kiot miễn phí trong 7 ngày.'
                : kind === 'plus'
                  ? 'Phù hợp cho chuỗi cửa hàng vừa và nhỏ có nhu cầu đồng bộ đa chi nhánh.'
                  : 'Giải pháp toàn diện không giới hạn cho chuỗi cửa hàng lớn.'}
            </p>
            <strong className={styles.price}>{planPrice(kind, cycle)}</strong>
            <p className={styles.period}>{planPeriod(kind, cycle)}</p>
            <Link
              className={`${styles.action} ${kind === 'plus' ? styles.actionPrimary : ''}`}
              href={
                kind === 'trial'
                  ? appRoutes.register
                  : `${appRoutes.register}?plan=${kind}&cycle=${cycle}`
              }
            >
              {kind === 'trial' ? 'Bắt đầu dùng thử' : `Đăng ký gói ${planName(kind, cycle)}`}
            </Link>
            <p className={styles.included}>
              {kind === 'trial' ? '' : `Bao gồm gói ${kind === 'plus' ? 'Trial' : 'Plus'} và:`}
            </p>
            <ul>
              {planFeatures[kind].map((feature) => (
                <li key={feature}>
                  <Check size={16} />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
