import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { describeWeatherCode } from './weather-code';
import { WEATHER_LOCATIONS } from './weather-locations';

const DEFAULT_LATITUDE = WEATHER_LOCATIONS.hcm.latitude;
const DEFAULT_LONGITUDE = WEATHER_LOCATIONS.hcm.longitude;
const CACHE_TTL_MS = 60_000;

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  elevation: number;
  utc_offset_seconds: number;
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    precipitation: number;
    weather_code: number;
    wind_speed_10m: number;
  };
}

export interface WeatherResult {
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

@Injectable()
export class WeatherService {
  private readonly cache = new Map<
    string,
    { expiresAt: number; value: WeatherResult }
  >();

  async getCurrent(
    latitude: number = DEFAULT_LATITUDE,
    longitude: number = DEFAULT_LONGITUDE,
  ): Promise<WeatherResult> {
    const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
    const cached = this.cache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(latitude));
    url.searchParams.set('longitude', String(longitude));
    url.searchParams.set(
      'current',
      [
        'temperature_2m',
        'relative_humidity_2m',
        'apparent_temperature',
        'is_day',
        'precipitation',
        'weather_code',
        'wind_speed_10m',
      ].join(','),
    );
    url.searchParams.set('timezone', 'auto');

    let response: Response;

    try {
      response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Weather provider is unreachable',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Weather provider returned ${response.status}`,
      );
    }

    let data: OpenMeteoResponse;

    try {
      data = (await response.json()) as OpenMeteoResponse;
    } catch {
      throw new ServiceUnavailableException(
        'Weather provider returned invalid data',
      );
    }

    if (!data.current) {
      throw new ServiceUnavailableException(
        'Weather provider returned no current conditions',
      );
    }

    const isDay = data.current.is_day === 1;
    const condition = describeWeatherCode(data.current.weather_code, isDay);
    const observedAtMs =
      Date.parse(`${data.current.time}Z`) - data.utc_offset_seconds * 1000;

    const value: WeatherResult = {
      location: {
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone,
        elevationMeters: data.elevation ?? 0,
      },
      current: {
        temperatureC: data.current.temperature_2m,
        feelsLikeC: data.current.apparent_temperature,
        humidityPercent: data.current.relative_humidity_2m,
        windSpeedKmh: data.current.wind_speed_10m,
        precipitationMm: data.current.precipitation,
        isDay,
        weatherCode: data.current.weather_code,
        condition: condition.condition,
        icon: condition.icon,
        observedAt: Number.isFinite(observedAtMs)
          ? new Date(observedAtMs).toISOString()
          : new Date().toISOString(),
      },
      source: 'open-meteo',
      fetchedAt: new Date().toISOString(),
    };

    this.cache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      value,
    });

    return value;
  }
}
