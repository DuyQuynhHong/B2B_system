'use client';

import { Image as ImageIcon, Upload, X } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useId, useState, type ReactNode } from 'react';

import styles from './catalog-image.module.css';

const imageTypes = ['image/jpeg', 'image/png'];
const maxImageBytes = 5 * 1024 * 1024;

export function CatalogImage({ src, size = 36 }: { src?: unknown; size?: number }) {
  const [failedSource, setFailedSource] = useState<string>();
  const url =
    typeof src === 'string' && /^(https?:\/\/|blob:|\/(?!\/))/.test(src) ? src : undefined;
  const hasImage = Boolean(url && failedSource !== url);

  return (
    <span
      aria-hidden="true"
      className={styles.thumbnail}
      data-placeholder={!hasImage}
      style={{ width: size, height: size, borderRadius: Math.min(16, Math.round(size * 0.28)) }}
    >
      {url && hasImage ? (
        <Image
          alt=""
          className={styles.photo}
          height={size}
          onError={() => setFailedSource(url)}
          src={url}
          unoptimized
          width={size}
        />
      ) : (
        <ImageIcon className={styles.glyph} size={Math.round(size * 0.62)} />
      )}
    </span>
  );
}

export function CatalogItemLabel({
  imageUrl,
  name,
  detail,
  size,
}: {
  imageUrl?: unknown;
  name: string;
  detail?: ReactNode;
  size?: number;
}) {
  return (
    <span className={styles.item}>
      <CatalogImage src={imageUrl} size={size} />
      <span className={styles.itemCopy}>
        <strong title={name}>{name}</strong>
        {detail ? <small>{detail}</small> : null}
      </span>
    </span>
  );
}

export function CatalogImageField({
  src,
  file,
  disabled,
  onChange,
}: {
  src?: string | null;
  file: File | null;
  disabled: boolean;
  onChange: (file: File | null, remove?: boolean) => void;
}) {
  const id = useId();
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) {
      setPreview(undefined);

      return;
    }

    const url = URL.createObjectURL(file);

    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className={styles.field} role="group" aria-labelledby={`${id}-title`}>
      <span className={styles.title} id={`${id}-title`}>
        Hình ảnh hàng hóa
      </span>
      <div className={styles.panel}>
        <CatalogImage src={preview ?? src} size={80} />
        <div className={styles.controls}>
          <div className={styles.actions}>
            <input
              accept={imageTypes.join(',')}
              aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
              aria-invalid={Boolean(error)}
              className={`sr-only ${styles.fileInput}`}
              disabled={disabled}
              id={id}
              onChange={(event) => {
                const selected = event.currentTarget.files?.[0];

                event.currentTarget.value = '';

                if (!selected) {
                  return;
                }

                if (
                  !imageTypes.includes(selected.type) ||
                  !selected.size ||
                  selected.size > maxImageBytes
                ) {
                  setError('Chọn ảnh JPG hoặc PNG có dung lượng tối đa 5 MB.');

                  return;
                }

                setError('');
                onChange(selected);
              }}
              type="file"
            />
            <label className={styles.chooseButton} htmlFor={id}>
              <Upload aria-hidden="true" size={15} />
              {file || src ? 'Đổi ảnh' : 'Chọn ảnh'}
            </label>
            {file || src ? (
              <button
                className={styles.removeButton}
                disabled={disabled}
                onClick={() => {
                  setError('');
                  onChange(null, !file);
                }}
                type="button"
              >
                <X aria-hidden="true" size={15} />
                {file ? 'Bỏ ảnh đã chọn' : 'Gỡ ảnh'}
              </button>
            ) : null}
          </div>
          {file ? (
            <p className={styles.fileName} title={file.name}>
              {file.name}
            </p>
          ) : null}
          <p className={styles.help} id={`${id}-help`}>
            JPG hoặc PNG, tối đa 5 MB.
          </p>
          {error ? (
            <p className={styles.error} id={`${id}-error`} role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export async function uploadCatalogImage(file: File): Promise<string> {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    throw new Error('Chưa cấu hình Cloudinary để tải ảnh.');
  }

  const body = new FormData();

  body.set('file', file);
  body.set('upload_preset', uploadPreset);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(60_000),
    },
  ).catch(() => {
    throw new Error('Không thể kết nối Cloudinary. Vui lòng thử lại.');
  });
  const uploaded = (await response.json().catch(() => null)) as { secure_url?: string } | null;

  if (
    !response.ok ||
    typeof uploaded?.secure_url !== 'string' ||
    !uploaded.secure_url.startsWith('https://')
  ) {
    throw new Error('Không thể tải ảnh lên Cloudinary. Vui lòng thử lại.');
  }

  return uploaded.secure_url;
}
