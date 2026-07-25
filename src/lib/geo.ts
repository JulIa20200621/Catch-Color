/** 经纬度 → SVG 坐标投影（适应边界、保持比例） */

export interface GeoPoint {
  lat: number;
  lng: number;
}

export function makeProjector(points: GeoPoint[], w: number, h: number, pad = 32) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  // 单点 / 极小范围时给一个最小跨度，避免除零
  const dLat = Math.max(maxLat - minLat, 0.0008);
  const dLng = Math.max(maxLng - minLng, 0.0008);
  const scale = Math.min((w - 2 * pad) / dLng, (h - 2 * pad) / dLat);
  const ox = (w - dLng * scale) / 2;
  const oy = (h - dLat * scale) / 2;
  return (lat: number, lng: number) => ({
    x: ox + (lng - minLng) * scale,
    y: h - (oy + (lat - minLat) * scale), // 纬度高者在上方
  });
}

/** haversine 两点距离（km） */
function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 一串轨迹点的总里程（km，保留两位小数） */
export function pathDistanceKm(points: GeoPoint[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) d += haversineKm(points[i - 1], points[i]);
  return Math.round(d * 100) / 100;
}

/* ---------- WGS-84 → GCJ-02（高德瓦片坐标系） ---------- */

const GCJ_A = 6378245.0;
const GCJ_EE = 0.00669342162296594323;

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

/** GPS(WGS-84) → 高德(GCJ-02)；境外不偏移 */
export function wgs84ToGcj02(lat: number, lng: number): GeoPoint {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return { lat, lng };
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - GCJ_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((GCJ_A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { lat: lat + dLat, lng: lng + dLng };
}

/* ---------- 逆地理编码（Nominatim / OpenStreetMap） ---------- */

const geocodeCache = new Map<string, string | null>();

/** 带超时的 fetch */
async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Nominatim 逆地理 */
async function nominatim(lat: number, lng: number): Promise<string | null> {
  const res = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=zh&zoom=17`,
    6000,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const a = data.address ?? {};
  const spot: string | undefined =
    a.amenity || a.building || a.leisure || a.shop || a.tourism ||
    a.attraction || a.road || a.neighbourhood || a.quarter || a.suburb;
  const region: string | undefined =
    a.suburb || a.city_district || a.town || a.village || a.city || a.county;
  if (spot && region && !spot.includes(region) && !region.includes(spot)) {
    return `${region} · ${spot}`;
  }
  return spot || region || (typeof data.display_name === 'string' ? data.display_name.split(',')[0] : null) || null;
}

/** BigDataCloud 逆地理（备用源，免费无需 key） */
async function bigDataCloud(lat: number, lng: number): Promise<string | null> {
  const res = await fetchWithTimeout(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=zh`,
    6000,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const city: string | undefined = data.city || data.principalSubdivision;
  const locality: string | undefined = data.locality;
  if (city && locality && !locality.includes(city)) return `${city} · ${locality}`;
  return locality || city || null;
}

/** 经纬度 → 中文地名；两个源都失败返回 null（调用方自行 fallback） */
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null;
  let place: string | null = null;
  try {
    place = await nominatim(lat, lng);
  } catch {
    place = null;
  }
  if (!place) {
    try {
      place = await bigDataCloud(lat, lng);
    } catch {
      place = null;
    }
  }
  geocodeCache.set(key, place);
  return place;
}
