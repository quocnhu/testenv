export const WEATHER_LOCATIONS = {
  hcm: {
    id: 'hcm',
    name: 'Ho Chi Minh City',
    latitude: 10.8231,
    longitude: 106.6297,
  },
} as const;

export type WeatherLocationId = keyof typeof WEATHER_LOCATIONS;
export type WeatherLocation = (typeof WEATHER_LOCATIONS)[WeatherLocationId];

export function findWeatherLocation(
  value: string | undefined,
): WeatherLocation | undefined {
  if (value === undefined) {
    return undefined;
  }

  const key = value.trim().toLowerCase();

  if (!(key in WEATHER_LOCATIONS)) {
    return undefined;
  }

  return WEATHER_LOCATIONS[key as WeatherLocationId];
}
