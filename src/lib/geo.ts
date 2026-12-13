/** Approximate city centres used to open the map picker near the recipient. */
export const CITY_CENTERS: Record<string, [number, number]> = {
  Kathmandu: [27.7172, 85.324],
  Lalitpur: [27.6644, 85.3188],
  Bhaktapur: [27.671, 85.4298],
  Pokhara: [28.2096, 83.9856],
  Chitwan: [27.6766, 84.4304],
  Biratnagar: [26.4525, 87.2718],
  Butwal: [27.7006, 83.4483],
  Dharan: [26.8124, 87.2836],
  Birgunj: [27.0104, 84.8776],
  Janakpur: [26.7288, 85.925],
  Nepalgunj: [28.05, 81.6167],
  Dhangadhi: [28.6833, 80.6],
  Hetauda: [27.4284, 85.0322],
  Itahari: [26.6646, 87.2718],
};

/** Nepal's bounding box (same bounds the checkout validation enforces). */
export const NEPAL_BOUNDS = { minLat: 26, maxLat: 31, minLng: 80, maxLng: 89 } as const;

export function inNepal(lat: number, lng: number) {
  return lat > NEPAL_BOUNDS.minLat && lat < NEPAL_BOUNDS.maxLat && lng > NEPAL_BOUNDS.minLng && lng < NEPAL_BOUNDS.maxLng;
}

/** Reads "lat, lng" or a Google/Apple/OSM maps link. */
export function parseMapText(text: string): { lat: number; lng: number } | null {
  const m =
    text.match(/[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) ??
    text.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/) ??
    text.match(/[#&]map=\d+\/(-?\d{1,2}\.\d+)\/(-?\d{1,3}\.\d+)/) ??
    text.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}
