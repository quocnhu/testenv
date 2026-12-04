'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DRIVE_ENDPOINT } from '@/lib/api-url';

interface DriveFile {
  name: string;
  size: number;
  contentType: string;
  createdAt: string;
  url: string;
  backendPath: string;
}

function formatSize(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function DriveGallery() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [selected, setSelected] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${DRIVE_ENDPOINT}/files`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const payload = (await response.json()) as { files: DriveFile[] };
      setFiles(payload.files);
    } catch (fetchError) {
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : 'Could not load uploaded pictures',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchFiles();
  }, [fetchFiles]);

  const upload = async () => {
    if (!selected || uploading) {
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const form = new FormData();
      form.append('file', selected);

      const response = await fetch(`${DRIVE_ENDPOINT}/upload`, {
        method: 'POST',
        body: form,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;

        throw new Error(payload?.message ?? `Backend returned ${response.status}`);
      }

      setSelected(null);

      if (inputRef.current) {
        inputRef.current.value = '';
      }

      await fetchFiles();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Could not upload the picture',
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="card drive-card">
      <span className="eyebrow">Backend drive upload</span>
      <h2>Uploaded pictures</h2>
      <p className="subtitle">
        Upload an image to the backend <code>drive</code> folder, then load it
        back through nginx or the Next.js proxy.
      </p>

      <div className="drive-upload">
        <input
          ref={inputRef}
          className="drive-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={(event) => setSelected(event.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          className="perf-button"
          onClick={upload}
          disabled={!selected || uploading}
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>

      {error ? <p className="drive-error">{error}</p> : null}

      {loading ? (
        <p className="muted drive-empty">Loading pictures…</p>
      ) : files.length === 0 ? (
        <p className="muted drive-empty">
          No pictures yet. Choose a PNG, JPEG, WebP, or GIF above.
        </p>
      ) : (
        <div className="drive-grid">
          {files.map((file) => (
            <figure className="drive-item" key={file.name}>
              <Image
                className="drive-image"
                src={file.url}
                alt={file.name}
                width={320}
                height={200}
                unoptimized
              />
              <figcaption className="drive-caption">
                <span className="drive-name" title={file.name}>
                  {file.name}
                </span>
                <span className="drive-meta">
                  {formatSize(file.size)} · {file.contentType}
                </span>
                <code className="drive-path">{file.url}</code>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
