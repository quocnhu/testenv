'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { WEATHER_ENDPOINT } from '@/lib/api-url';

interface WeatherResponse {
  location: {
    latitude: number;
    longitude: number;
    timezone: string;
    elevationMeters: number;
  };
  current: {
    temperatureC: number;
    feelsLikeC: number;
    humidityPercent: number;
    windSpeedKmh: number;
    precipitationMm: number;
    isDay: boolean;
    weatherCode: number;
    condition: string;
    icon: string;
    observedAt: string;
  };
  source: 'open-meteo';
  fetchedAt: string;
}

const LOCATIONS = [
  {
    id: 'hcm',
    name: 'Ho Chi Minh City',
    latitude: 10.8231,
    longitude: 106.6297,
  },
  { id: 'hanoi', name: 'Hanoi', latitude: 21.0278, longitude: 105.8342 },
  { id: 'danang', name: 'Da Nang', latitude: 16.0544, longitude: 108.2022 },
] as const;

function formatObserved(iso: string, timeZone: string): string {
  const date = new Date(iso);

  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}

export function WeatherCard() {
  const [locationId, setLocationId] =
    useState<(typeof LOCATIONS)[number]['id']>('hcm');
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const location =
    LOCATIONS.find((item) => item.id === locationId) ?? LOCATIONS[0];

  const load = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    setLoading(true);
    setError(null);

    try {
      const query = new URLSearchParams({
        lat: String(location.latitude),
        lon: String(location.longitude),
      });
      const response = await fetch(`${WEATHER_ENDPOINT}?${query}`, {
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`);
      }

      const data = (await response.json()) as WeatherResponse;

      if (requestId === requestRef.current) {
        setWeather(data);
      }
    } catch (loadError) {
      if (requestId === requestRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not load the weather',
        );
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
      }
    }
  }, [location]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="card weather-card">
      <div className="weather-head">
        <div>
          <span className="eyebrow">GET /weather</span>
          <h2>Live weather</h2>
          <p>
            The browser asks Next.js, Next.js asks NestJS, and NestJS asks
            Open-Meteo.
          </p>
        </div>
        <button
          type="button"
          className="perf-button"
          onClick={load}
          disabled={loading}
        >
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      <div className="request-line weather-endpoint">
        <span className="method">GET</span>
        <code className="endpoint">
          {WEATHER_ENDPOINT}?lat={location.latitude}&amp;lon=
          {location.longitude}
        </code>
      </div>

      <div
        className="weather-locations"
        role="group"
        aria-label="Weather location"
      >
        {LOCATIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`weather-location${
              item.id === locationId ? ' weather-location-active' : ''
            }`}
            onClick={() => setLocationId(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      {error ? <p className="perf-error weather-error">{error}</p> : null}

      {weather ? (
        <>
          <div className="weather-main">
            <span className="weather-icon" aria-hidden="true">
              {weather.current.icon}
            </span>
            <div className="weather-reading">
              <div className="weather-temp">
                {Math.round(weather.current.temperatureC)}
                <span>°C</span>
              </div>
              <div className="weather-condition">
                {weather.current.condition}
              </div>
              <div className="weather-feels">
                Feels like {Math.round(weather.current.feelsLikeC)}°C ·{' '}
                {weather.current.isDay ? 'Daytime' : 'Night'}
              </div>
            </div>
          </div>

          <div className="weather-stats">
            <div>
              <span>Humidity</span>
              <strong>{weather.current.humidityPercent}%</strong>
            </div>
            <div>
              <span>Wind</span>
              <strong>{weather.current.windSpeedKmh} km/h</strong>
            </div>
            <div>
              <span>Rain</span>
              <strong>{weather.current.precipitationMm} mm</strong>
            </div>
          </div>

          <div className="weather-meta">
            <span>
              {location.name} · observed{' '}
              {formatObserved(
                weather.current.observedAt,
                weather.location.timezone,
              )}{' '}
              ({weather.location.timezone})
            </span>
            <a
              href="https://open-meteo.com/"
              target="_blank"
              rel="noreferrer"
            >
              Weather data by Open-Meteo
            </a>
          </div>
        </>
      ) : loading ? (
        <p className="muted weather-empty">Loading weather…</p>
      ) : null}
    </section>
  );
}
