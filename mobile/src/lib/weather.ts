import { TEMPERATURES } from './catalog.ts';
import type { DayWeather, Outfit } from './types.ts';

const WINDY_KMH = 40;

/** WMO weather codes, as used by Open-Meteo. */
export const describe = (code: number): { label: string; icon: string } => {
  if (code === 0) return { label: 'Clear', icon: 'weather-sunny' };
  if (code <= 2) return { label: 'Partly cloudy', icon: 'weather-partly-cloudy' };
  if (code === 3) return { label: 'Cloudy', icon: 'weather-cloudy' };
  if (code <= 48) return { label: 'Fog', icon: 'weather-fog' };
  if (code <= 57) return { label: 'Drizzle', icon: 'weather-rainy' };
  if (code <= 67) return { label: 'Rain', icon: 'weather-pouring' };
  if (code <= 77) return { label: 'Snow', icon: 'weather-snowy' };
  if (code <= 82) return { label: 'Showers', icon: 'weather-pouring' };
  if (code <= 86) return { label: 'Snow showers', icon: 'weather-snowy-heavy' };
  return { label: 'Thunderstorm', icon: 'weather-lightning-rainy' };
};

/** Which outfit weather tags fit this day. */
export const weatherTags = (w: DayWeather): string[] => {
  const tags: string[] = [];
  const c = w.code;
  if (c <= 2) tags.push('Sunny');
  if (c >= 2 && c <= 48) tags.push('Cloudy');
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) tags.push('Rain');
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) tags.push('Snow');
  if (w.wind >= WINDY_KMH) tags.push('Wind');
  return tags;
};

/** The range is chosen from the rounded value, so it always agrees with the number on screen. */
export const temperatureTag = (celsius: number): string => {
  const t = Math.round(celsius);
  return TEMPERATURES.find((r) => t >= r.min && t < r.max)!.label;
};

export const matchesWeather = (o: Pick<Outfit, 'temperatures' | 'weathers'>, w: DayWeather): boolean => {
  if (!o.temperatures.includes(temperatureTag(w.tMax))) return false;
  if (o.weathers.length === 0) return true;
  const now = weatherTags(w);
  return o.weathers.some((t) => now.includes(t));
};
