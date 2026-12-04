'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CountdownCard } from '@/components/countdown-card';
import { DriveGallery } from '@/components/drive-gallery';
import { WeatherCard } from '@/components/weather-card';
import { HELLO_ENDPOINT } from '@/lib/api-url';

interface HelloResponse {
  message: string;
  timestamp: string;
}

const BENCHMARK_REQUESTS = 10;

export default function HomePage() {
  const [hello, setHello] = useState<HelloResponse | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [benchmarking, setBenchmarking] = useState(false);
  const [timings, setTimings] = useState<number[]>([]);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const autoStarted = useRef(false);

  const fetchHello = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStatus(null);
    setDuration(null);

    const startedAt = performance.now();

    try {
      const response = await fetch(HELLO_ENDPOINT, { cache: 'no-store' });

      setStatus(response.status);

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      setHello((await response.json()) as HelloResponse);
    } catch (fetchError) {
      setHello(null);
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : 'Could not reach the backend',
      );
    } finally {
      setDuration(Math.round(performance.now() - startedAt));
      setLoading(false);
    }
  }, []);

  const runBenchmark = useCallback(async () => {
    setBenchmarking(true);
    setBenchmarkError(null);
    setTimings([]);

    const measured: number[] = [];

    try {
      for (let index = 0; index < BENCHMARK_REQUESTS; index += 1) {
        const startedAt = performance.now();
        const response = await fetch(
          `${HELLO_ENDPOINT}?run=${index + 1}&t=${Date.now()}`,
          { cache: 'no-store' },
        );

        if (!response.ok) {
          throw new Error(
            `Request ${index + 1} failed with HTTP ${response.status}`,
          );
        }

        await response.json();

        measured.push(performance.now() - startedAt);
        setTimings([...measured]);
      }
    } catch (benchmarkFailure) {
      setBenchmarkError(
        benchmarkFailure instanceof Error
          ? benchmarkFailure.message
          : 'Performance test failed',
      );
    } finally {
      setBenchmarking(false);
    }
  }, []);

  useEffect(() => {
    if (autoStarted.current) {
      return;
    }

    autoStarted.current = true;

    void (async () => {
      await fetchHello();
      await runBenchmark();
    })();
  }, [fetchHello, runBenchmark]);

  const stats =
    timings.length > 0
      ? {
          fastest: Math.min(...timings),
          slowest: Math.max(...timings),
          average:
            timings.reduce((sum, value) => sum + value, 0) / timings.length,
          total: timings.reduce((sum, value) => sum + value, 0),
        }
      : null;

  const slowest = stats?.slowest ?? 1;

  return (
    <main className="page">
      <section className="card">
        <span className="eyebrow">Next.js → NestJS fetch test</span>
        <h1>Hello World</h1>
        <p className="subtitle">
          The frontend calls the backend and prints exactly what it gets
          back.
        </p>

        <div className="request-line">
          <span className="method">GET</span>
          <code className="endpoint">{HELLO_ENDPOINT}</code>
        </div>

        <div className={`result${error ? ' result-error' : ''}`}>
          {loading ? (
            <span className="muted loading-text">
              Fetching from the backend…
            </span>
          ) : error ? (
            <div className="result-content">
              <strong className="error-title">Request failed</strong>
              <span className="error-text">{error}</span>
              {status ? (
                <span className="status-chip error">HTTP {status}</span>
              ) : null}
            </div>
          ) : (
            <div className="result-content">
              <div className="result-meta">
                <span className="status-chip success">
                  HTTP {status} OK
                </span>
                <span className="muted">{duration} ms round-trip</span>
              </div>

              <strong className="message">{hello?.message}</strong>

              <div className="json-block">
                <span className="json-label">Raw JSON response</span>
                <pre>{JSON.stringify(hello, null, 2)}</pre>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="button"
          onClick={fetchHello}
          disabled={loading}
        >
          {loading ? 'Fetching…' : 'Fetch again'}
        </button>

        <p className="hint">
          {error ? (
            <>
              Start the backend first: <code>npm run dev:backend</code>
            </>
          ) : (
            <>
              Data above came from the NestJS API, not from this page. Click
              “Fetch again” to call it again.
            </>
          )}
        </p>

        <div className="perf">
          <div className="perf-head">
            <div>
              <h2>Fetch performance</h2>
              <p>
                {BENCHMARK_REQUESTS} sequential browser → backend requests,
                cache disabled. Runs automatically on page load.
              </p>
            </div>
            <button
              type="button"
              className="perf-button"
              onClick={runBenchmark}
              disabled={benchmarking}
            >
              {benchmarking
                ? `Running ${timings.length}/${BENCHMARK_REQUESTS}…`
                : stats
                  ? 'Run again'
                  : 'Start test'}
            </button>
          </div>

          {benchmarkError ? (
            <p className="perf-error">{benchmarkError}</p>
          ) : null}

          {stats ? (
            <>
              <div className="perf-grid">
                <div>
                  <span>Average</span>
                  <strong>{stats.average.toFixed(1)} ms</strong>
                </div>
                <div>
                  <span>Fastest</span>
                  <strong>{stats.fastest.toFixed(1)} ms</strong>
                </div>
                <div>
                  <span>Slowest</span>
                  <strong>{stats.slowest.toFixed(1)} ms</strong>
                </div>
                <div>
                  <span>Total</span>
                  <strong>{stats.total.toFixed(0)} ms</strong>
                </div>
              </div>

              <div className="perf-runs">
                {timings.map((value, index) => (
                  <div className="perf-run" key={index}>
                    <span>#{index + 1}</span>
                    <div className="perf-track">
                      <span
                        className="perf-bar"
                        style={{
                          width: `${Math.max(4, (value / slowest) * 100)}%`,
                        }}
                      />
                    </div>
                    <strong>{value.toFixed(1)} ms</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="muted perf-empty">
              No measurements yet. Run the test to see each round-trip time.
            </p>
          )}
        </div>
      </section>

      <CountdownCard />
      <WeatherCard />
      <DriveGallery />
    </main>
  );
}
