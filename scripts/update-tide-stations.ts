// Refresh the fallback directory from NOAA CO-OPS. No readings or predictions are stored.
import { writeFile } from 'node:fs/promises';
import type { Station } from '../apps/web/src/lib/tide-data.ts';
async function directory(type: string) {
	const response = await fetch(
		'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=' + type
	);
	if (!response.ok) throw new Error(`NOAA ${type}: ${response.status}`);
	return (await response.json()).stations as (Station & {
		tidal?: boolean;
		greatlakes?: boolean;
	})[];
}
const gauges = new Set(
	(await directory('waterlevels')).filter((s) => s.tidal && !s.greatlakes).map((s) => s.id)
);
const stations = (await directory('tidepredictions'))
	.filter((s) => s.type === 'R' && gauges.has(s.id))
	.map(({ id, name, lat, lng }) => [id, name, lat, lng]);
if (!stations.length) throw new Error('No tidal reference stations returned');
await writeFile(
	new URL('../apps/web/src/lib/tide-stations.json', import.meta.url),
	JSON.stringify(stations) + '\n'
);
