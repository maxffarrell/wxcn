import places from './places.json' with { type: 'json' };
const normalize = (value: string) =>
	value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
const index = places.map(([label, latitude, longitude]) => {
	const search = normalize(String(label));
	return {
		search,
		label: String(label),
		latitude: Number(latitude),
		longitude: Number(longitude),
		words: search.split(' ')
	};
});
export function searchLocations(query: string) {
	const phrase = normalize(query.slice(0, 100));
	const terms = phrase.split(' ').sort((a, b) => b.length - a.length);
	if (terms.join('').length < 2) return [];
	return index
		.filter(({ words }) => {
			if (terms.length > words.length) return false;
			if (terms.length === 1) return words.some((word) => word.startsWith(phrase));
			// Match longer prefixes first so each word can satisfy only one term.
			const remaining = words.slice();
			return terms.every((term) => {
				const match = remaining.findIndex((word) => word.startsWith(term));
				if (match < 0) return false;
				remaining.splice(match, 1);
				return true;
			});
		})
		.sort(
			(a, b) =>
				Number(b.search.startsWith(phrase)) - Number(a.search.startsWith(phrase)) ||
				a.label.length - b.label.length ||
				a.label.localeCompare(b.label)
		)
		.slice(0, 8)
		.map(({ label, latitude, longitude }) => ({ label, latitude, longitude }));
}
