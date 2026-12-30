import * as Location from 'expo-location';
import type { Repo } from '../data/repo.ts';
import { addDays, daysBetween, today, type Day } from './dates.ts';

export type Place = { name: string; lat: number; lon: number; phone: boolean };
type Fetched = { day: Day; at: number };

/** About 1 km. Exact positions are never stored or sent. */
const coarse = (n: number) => Math.round(n * 100) / 100;

export const getPlace = async (repo: Repo): Promise<Place | null> => JSON.parse((await repo.getSetting('place')) ?? 'null');

export const phonePlace = async (): Promise<Place> => {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Location access was not allowed. You can type a city instead.');
  const p = await Location.getLastKnownPositionAsync()
    .then((last) => last ?? Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low, mayShowUserSettingsDialog: false }),
      new Promise<never>((_, fail) => setTimeout(() => fail(new Error('timeout')), 15000)), // indoors it could otherwise search forever
    ]))
    .catch(() => { throw new Error('Your phone could not find its location. Turn on Location in the phone settings, or type a city instead.'); });
  const lat = coarse(p.coords.latitude), lon = coarse(p.coords.longitude);
  const name = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon }).then((r) => r[0]?.city ?? r[0]?.subregion, () => null);
  return { name: name ?? 'Your location', lat, lon, phone: true };
};

/** The system's own message for a missing connection is technical, so it is replaced. */
const get = async (url: string) => {
  try { return await fetch(url); } catch { throw new Error('No internet connection. Please try again when you are online.'); }
};

export const searchCity = async (text: string): Promise<(Place & { detail: string })[]> => {
  const r = await get(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&name=${encodeURIComponent(text.trim())}`);
  if (!r.ok) throw new Error('City search is not available right now.');
  const { results = [] } = await r.json();
  return results.map((c: any) => ({ name: c.name, detail: [c.admin1, c.country].filter(Boolean).join(', '), lat: coarse(c.latitude), lon: coarse(c.longitude), phone: false }));
};

export const setPlace = async (repo: Repo, place: Place) => {
  await repo.clearWeatherFrom(today());
  await repo.setSetting('place', JSON.stringify(place));
  await repo.setSetting('weatherFetched', JSON.stringify({ day: today(), at: 0 } satisfies Fetched));
};

const MAX_PAST = 60;

/** Returns true when something new was saved. Days before the last update keep the weather they had. */
export const refreshWeather = async (repo: Repo, force = false): Promise<boolean> => {
  let place = await getPlace(repo);
  if (!place) return false;
  const last: Fetched | null = JSON.parse((await repo.getSetting('weatherFetched')) ?? 'null');
  if (!force && last && Date.now() - last.at < 3 * 3600_000 && last.day === today()) return false;
  if (place.phone && (await Location.getForegroundPermissionsAsync()).granted) place = await phonePlace().catch(() => place!);

  const past = MAX_PAST;
  const r = await get(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&past_days=${past}&forecast_days=16&timezone=auto`);
  if (!r.ok) throw new Error('Weather is not available right now.');
  const { daily: d } = await r.json();
  const known = new Set((await repo.weather(addDays(today(), -past), today())).map((w) => w.date));
  const days = (d.time as Day[]).map((date, i) => ({
    date, code: d.weather_code[i], tMax: d.temperature_2m_max[i], tMin: d.temperature_2m_min[i], rain: d.precipitation_sum[i] ?? 0, wind: d.wind_speed_10m_max[i] ?? 0,
  })).filter((w) => w.code != null && w.tMax != null && w.tMin != null && (!known.has(w.date) || !last || daysBetween(last.day, w.date) >= 0));
  await repo.saveWeather(days);
  await repo.setSetting('place', JSON.stringify(place));
  await repo.setSetting('weatherFetched', JSON.stringify({ day: today(), at: Date.now() } satisfies Fetched));
  return true;
};
