import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { WeatherService } from './weather.service';

function coordinate(
  value: string | undefined,
  name: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new BadRequestException(
      `${name} must be a number between ${min} and ${max}`,
    );
  }

  return parsed;
}

@Controller('weather')
export class WeatherController {
  constructor(private readonly weatherService: WeatherService) {}

  @Get()
  current(@Query('lat') lat?: string, @Query('lon') lon?: string) {
    return this.weatherService.getCurrent(
      coordinate(lat, 'lat', -90, 90),
      coordinate(lon, 'lon', -180, 180),
    );
  }
}
