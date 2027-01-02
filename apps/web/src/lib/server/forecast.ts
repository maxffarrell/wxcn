import {
	fallbackStations,
	nearestTides,
	rankedStations,
	stationTides,
	type Station
} from '../tide-data.ts';
export type { Station } from '../tide-data.ts';
import { isDaylight } from './daylight.ts';
import { loadCurrentWeather } from './current-weather.ts';
import type { LocationInput, WeatherPeriod } from '@wxcn/core/types.js';
type PointResponse = {
	properties?: {
		forecast?: string;
		forecastHourly?: string;
		observationStations?: string;
		timeZone?: string;
		relativeLocation?: { properties?: { city?: string; state?: string } };
	};
};
type ForecastResponse = { properties?: { periods?: WeatherPeriod[]; updated?: string } };
export function coordinates(url: URL) {
	const lat = url.searchParams.get('latitude'),
		lon = url.searchParams.get('longitude');
	if (lat === null || lon === null || !lat.trim() || !lon.trim())
		throw new Error('Missing location coordinates.');
	const latitude = Number(lat),
		longitude = Number(lon);
	if (
		!Number.isFinite(latitude) ||
		!Number.isFinite(longitude) ||
		Math.abs(latitude) > 90 ||
		Math.abs(longitude) > 180
	)
		throw new Error('Invalid location coordinates.');
	return { latitude, longitude };
}
export async function loadForecast(
	location: LocationInput,
	fetcher: typeof fetch = fetch,
	at = Date.now()
) {
	const headers = {
		Accept: 'application/geo+json',
		'User-Agent': 'wxcn (https://github.com/maxffarrell/wxcn-svelte)'
	};
	const point = await fetcher(
		`https://api.weather.gov/points/${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}`,
		{ headers, signal: AbortSignal.timeout(12000) }
	);
	if (!point.ok)
		throw new Error('Weather is unavailable here. NWS forecasts cover the United States.');
	const data = (await point.json()) as PointResponse;
	const properties = data?.properties;
	if (typeof properties?.forecast !== 'string')
		throw new Error('Invalid weather provider response.');
	const hourlyRequest = (async (): Promise<WeatherPeriod[]> => {
		try {
			if (typeof properties.forecastHourly !== 'string') return [];
			const url = new URL(properties.forecastHourly);
			if (url.origin !== 'https://api.weather.gov') return [];
			const response = await fetcher(url, { headers, signal: AbortSignal.timeout(12000) });
			if (!response.ok) return [];
			const hourly = (await response.json()) as ForecastResponse;
			return Array.isArray(hourly?.properties?.periods) ? hourly.properties.periods : [];
		} catch {
			return [];
		}
	})();
	const observationRequest = loadCurrentWeather(
		properties.observationStations,
		properties.timeZone ?? 'UTC',
		fetcher,
		headers
	);
	const endpoint = new URL(properties.forecast);
	if (endpoint.origin !== 'https://api.weather.gov')
		throw new Error('Invalid weather provider response.');
	const response = await fetcher(endpoint, { headers, signal: AbortSignal.timeout(12000) });
	if (!response.ok) throw new Error('The weather service is temporarily unavailable.');
	const forecast = (await response.json()) as ForecastResponse;
	if (!Array.isArray(forecast?.properties?.periods) || !forecast.properties.periods.length)
		throw new Error('No forecast periods were returned.');
	const relative = properties.relativeLocation?.properties;
	const currentWeather = await observationRequest;
	if (currentWeather)
		currentWeather.isDaytime = isDaylight(location.latitude, location.longitude, at);
	return {
		location: {
			...location,
			label: relative?.city ? `${relative.city}, ${relative.state}` : 'Your location',
			timeZone: properties.timeZone
		},
		forecast: forecast.properties.periods,
		currentWeather,
		hourlyForecast: await hourlyRequest,
		updatedAt: forecast.properties.updated ?? new Date().toISOString(),
		timeZone: properties.timeZone
	};
}
export function nearestStation(location: LocationInput, stations: Station[], maxKm = 100) {
	return rankedStations(location, stations, maxKm)[0] ?? null;
}
// For high/low-only stations, NOAA identifies the harmonic reference used to
// produce their predictions. Use that related station only when it is nearby;
// otherwise preserve the local extrema instead of choosing an unrelated coast.
export function tideStation(location: LocationInput, stations: Station[]) {
	const valid = stations.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
	const closest = nearestStation(location, valid);
	if (closest?.type !== 'S' || !closest.reference_id) return closest;
	return (
		nearestStation(
			location,
			valid.filter((s) => s.id === closest.reference_id && s.type === 'R')
		) ?? closest
	);
}
type Gauge = Station & { tidal?: boolean; greatlakes?: boolean };
const stationCaches = new WeakMap<
	typeof fetch,
	Map<string, { expires: number; stations: Gauge[] }>
>();
async function getStations(type: 'tidepredictions' | 'waterlevels', fetcher: typeof fetch) {
	let cache = stationCaches.get(fetcher);
	if (!cache) {
		cache = new Map();
		stationCaches.set(fetcher, cache);
	}
	const saved = cache.get(type);
	if (saved && saved.expires > Date.now()) return saved.stations;
	const response = await fetcher(
		`https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=${type}`,
		{
			signal: AbortSignal.timeout(5000),
			headers: { Accept: 'application/json', 'User-Agent': 'wxcn (https://wxcn.dev)' }
		}
	);
	if (!response.ok) throw new Error('The tide station service is unavailable.');
	const data = (await response.json()) as { stations?: Gauge[] };
	if (!Array.isArray(data?.stations) || !data.stations.length)
		throw new Error('No tide stations were returned.');
	cache.set(type, { expires: Date.now() + 86400000, stations: data.stations });
	return data.stations;
}
async function activeStations(fetcher: typeof fetch) {
	const [predictions, gauges] = await Promise.all([
		getStations('tidepredictions', fetcher),
		getStations('waterlevels', fetcher)
	]);
	const active = new Set(gauges.filter((s) => s.tidal === true && !s.greatlakes).map((s) => s.id));
	const stations = predictions.filter((s) => s.type === 'R' && active.has(s.id));
	if (!stations.length) throw new Error('No active tidal stations returned.');
	return stations;
}
export async function loadTides(
	location: LocationInput,
	fetcher: typeof fetch = fetch,
	options: { nearestUsable?: boolean } = {}
) {
	const searchSignal = AbortSignal.timeout(12000);
	if (options.nearestUsable) {
		const stations = await activeStations(fetcher).catch(() => fallbackStations);
		return nearestTides(location, stations, fetcher, searchSignal);
	}
	const stations = await getStations('tidepredictions', fetcher);
	const station = tideStation(location, stations);
	if (!station) return { station: null, predictions: [], series: [], reading: null };

	return stationTides(location, station, fetcher, searchSignal);
}
