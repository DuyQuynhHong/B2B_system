'use client';

import { useRouter } from 'next/navigation';
import type { ComponentPropsWithoutRef, KeyboardEvent, MouseEvent } from 'react';

const interactive = [
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="combobox"]',
  '[contenteditable="true"]',
  '[data-row-action]',
].join(', ');

type Props = Omit<ComponentPropsWithoutRef<'tr'>, 'onClick' | 'onKeyDown'> & {
  href?: string;
  onOpen?: () => void;
};

export function DetailTableRow({ href, onOpen, className = '', tabIndex = 0, ...props }: Props) {
  const router = useRouter();
  const actionable = Boolean(href || onOpen);

  function open() {
    if (href) {
      router.push(href);
    } else {
      onOpen?.();
    }
  }

  function click(event: MouseEvent<HTMLTableRowElement>) {
    const { currentTarget, target } = event;

    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !(target instanceof Element) ||
      target.closest('tr') !== currentTarget ||
      target.closest(interactive)
    ) {
      return;
    }

    const selection = currentTarget.ownerDocument.getSelection();

    if (selection && !selection.isCollapsed && currentTarget.contains(selection.anchorNode)) {
      return;
    }

    open();
  }

  function keyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (
      !event.defaultPrevented &&
      !event.repeat &&
      event.target === event.currentTarget &&
      (event.key === 'Enter' || (!href && event.key === ' '))
    ) {
      event.preventDefault();
      open();
    }
  }

  return (
    <tr
      {...props}
      className={
        actionable
          ? className +
            ' cursor-pointer hover:bg-surface-hover focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary'
          : className
      }
      onClick={actionable ? click : undefined}
      onKeyDown={actionable ? keyDown : undefined}
      tabIndex={actionable ? tabIndex : undefined}
    />
  );
}
