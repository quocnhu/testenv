export interface WeatherCondition {
  condition: string;
  icon: string;
}

export function describeWeatherCode(
  code: number,
  isDay: boolean,
): WeatherCondition {
  switch (code) {
    case 0:
      return { condition: 'Clear sky', icon: isDay ? '☀️' : '🌙' };
    case 1:
      return { condition: 'Mainly clear', icon: isDay ? '🌤️' : '🌙' };
    case 2:
      return { condition: 'Partly cloudy', icon: isDay ? '⛅' : '☁️' };
    case 3:
      return { condition: 'Overcast', icon: '☁️' };
    case 45:
    case 48:
      return { condition: 'Fog', icon: '🌫️' };
    case 51:
      return { condition: 'Light drizzle', icon: '🌦️' };
    case 53:
      return { condition: 'Drizzle', icon: '🌦️' };
    case 55:
      return { condition: 'Dense drizzle', icon: '🌦️' };
    case 56:
    case 57:
      return { condition: 'Freezing drizzle', icon: '🌧️' };
    case 61:
      return { condition: 'Light rain', icon: '🌦️' };
    case 63:
      return { condition: 'Rain', icon: '🌧️' };
    case 65:
      return { condition: 'Heavy rain', icon: '🌧️' };
    case 66:
    case 67:
      return { condition: 'Freezing rain', icon: '🌧️' };
    case 71:
      return { condition: 'Light snow', icon: '🌨️' };
    case 73:
      return { condition: 'Snow', icon: '❄️' };
    case 75:
      return { condition: 'Heavy snow', icon: '❄️' };
    case 77:
      return { condition: 'Snow grains', icon: '🌨️' };
    case 80:
      return { condition: 'Light rain showers', icon: '🌦️' };
    case 81:
      return { condition: 'Rain showers', icon: '🌧️' };
    case 82:
      return { condition: 'Violent rain showers', icon: '⛈️' };
    case 85:
      return { condition: 'Light snow showers', icon: '🌨️' };
    case 86:
      return { condition: 'Snow showers', icon: '❄️' };
    case 95:
      return { condition: 'Thunderstorm', icon: '⛈️' };
    case 96:
    case 99:
      return { condition: 'Thunderstorm with hail', icon: '⛈️' };
    default:
      return { condition: 'Unknown conditions', icon: '🌡️' };
  }
}
