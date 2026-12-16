export function validDomain(value) {
  if (typeof value !== 'string' || value.length > 253) return false;
  const domain = value.trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/\\/$/, '');
  if (!domain || domain.includes('/') || domain.includes('@') || domain.includes(':')) return false;
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$/.test(domain);
}

export function validPackage(value) {
  return typeof value === 'string' && value.length <= 255 &&
    /^[A-Za-z][A-Za-z0-9_]*(?:\\.[A-Za-z0-9_]+)+$/.test(value);
}

export function validLimit(value) {
  return Number.isInteger(value) && value >= 1 && value <= 1440;
}

export function distanceMeters(aLat, aLon, bLat, bLon) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(bLat - aLat), dLon = rad(bLon - aLon);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function validCoordinates(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}
