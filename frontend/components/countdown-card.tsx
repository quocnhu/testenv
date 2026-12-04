'use client';

import { useCallback, useEffect, useState } from 'react';
import { COUNTDOWN_ENDPOINT } from '@/lib/api-url';

interface CountdownResponse {
  label: string;
  durationSeconds: number;
  serverTime: string;
  expiresAt: string;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }

  return `${pad(minutes)}:${pad(seconds)}`;
}

export function CountdownCard() {
  const [countdown, setCountdown] = useState<CountdownResponse | null>(null);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(COUNTDOWN_ENDPOINT, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const data = (await response.json()) as CountdownResponse;
      const serverNow = Date.parse(data.serverTime);
      const expiresAt = Date.parse(data.expiresAt);
      const total = Math.max(0, expiresAt - serverNow);

      setCountdown(data);
      setDurationMs(total);
      setDeadlineMs(Date.now() + total);
      setRemainingMs(total);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Could not load the countdown',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (deadlineMs === null) {
      return;
    }

    const tick = () => {
      setRemainingMs(Math.max(0, deadlineMs - Date.now()));
    };

    tick();
    const timer = window.setInterval(tick, 250);

    return () => window.clearInterval(timer);
  }, [deadlineMs]);

  const expired = countdown !== null && remainingMs <= 0;
  const low = !expired && countdown !== null && remainingMs <= 60_000;
  const progress =
    durationMs > 0
      ? Math.min(100, Math.max(0, (remainingMs / durationMs) * 100))
      : 0;
  const expiryLabel = countdown
    ? new Date(countdown.expiresAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <section className="card countdown-card">
      <div className="countdown-head">
        <div>
          <span className="eyebrow">GET /countdown</span>
          <h2>Booking hold countdown</h2>
          <p>
            The backend returns an expiry time; the browser ticks it down
            live.
          </p>
        </div>
        <button
          type="button"
          className="perf-button"
          onClick={load}
          disabled={loading}
        >
          {loading ? 'Loading…' : 'Restart'}
        </button>
      </div>

      <div className="request-line countdown-endpoint">
        <span className="method">GET</span>
        <code className="endpoint">{COUNTDOWN_ENDPOINT}</code>
      </div>

      {error ? <p className="perf-error">{error}</p> : null}

      <div
        className={`countdown-body${
          expired
            ? ' countdown-expired'
            : low
              ? ' countdown-low'
              : ''
        }`}
      >
        <span className="countdown-label">
          {countdown?.label ?? 'Booking hold'}
        </span>

        <div className="countdown-time">
          {countdown ? formatRemaining(remainingMs) : '--:--'}
        </div>

        <div className="countdown-progress">
          <span style={{ width: `${progress}%` }} />
        </div>

        <div className="countdown-meta">
          <span>
            {expired
              ? 'Expired — restart for a new deadline.'
              : `Expires at ${expiryLabel}`}
          </span>
          <span>
            {countdown
              ? 'Deadline from the backend'
              : 'Waiting for the backend'}
          </span>
        </div>
      </div>
    </section>
  );
}
