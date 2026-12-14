/**
 * The address-space map.
 *
 * 256 columns spanning the whole address space. For IPv4 each column is one /8
 * — column 185 is 185.0.0.0/8 — so a country's holdings draw a fingerprint you
 * can recognise at a glance. Change events overlay ticks in place, which shows
 * not just that ranges moved but *where* in the space they moved.
 */

const WIDTH = 256;
const HEIGHT = 46;
const FLOOR = 2;

/* Must match bucketOf() in src/lib/spacemap.js: the server sends the bars and
   the browser places the ticks, and they have to land on the same columns. */
const V6_FIRST = 0x2000;
const V6_LAST = 0x3000;

/** Where each registry's IPv6 range begins, as a fraction across the strip. */
const V6_REGISTRIES = [
  { hextet: 0x2400, name: 'APNIC' },
  { hextet: 0x2600, name: 'ARIN' },
  { hextet: 0x2800, name: 'LACNIC' },
  { hextet: 0x2a00, name: 'RIPE' },
  { hextet: 0x2c00, name: 'AFRINIC' },
];

/** Bucket index for a CIDR string, matching the server's bucketing. */
export function bucketOfPrefix(prefix, family) {
  if (family === 6) {
    const head = parseInt(prefix.split(':')[0] || '0', 16);
    if (!Number.isFinite(head) || head < V6_FIRST || head >= V6_LAST) return -1;
    return Math.min(WIDTH - 1, Math.floor(((head - V6_FIRST) * WIDTH) / (V6_LAST - V6_FIRST)));
  }
  const octet = Number(prefix.split('.')[0]);
  return Number.isFinite(octet) ? Math.min(WIDTH - 1, Math.max(0, octet)) : -1;
}

const svgEscape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/**
 * Render the map as inline SVG.
 * `buckets` is the 256-entry 0..1 coverage array from /api/spacemap.
 */
export function renderSpaceMap(buckets, family, { added = [], removed = [], height = HEIGHT } = {}) {
  const bars = [];

  for (let i = 0; i < WIDTH; i++) {
    const value = buckets?.[i] || 0;
    if (value <= 0) continue;
    // Strong gamma so a single /24 in a /8 is still visible next to a full /8.
    const barHeight = FLOOR + (height - FLOOR - 6) * Math.pow(value, 0.32);
    bars.push(`<rect class="bar" x="${i}" y="${(height - 6 - barHeight).toFixed(2)}" width="0.86" height="${barHeight.toFixed(2)}"/>`);
  }

  const ticks = [];
  const seenAdd = new Set();
  for (const prefix of added) {
    const index = bucketOfPrefix(prefix, family);
    if (index >= 0 && !seenAdd.has(index)) {
      seenAdd.add(index);
      ticks.push(`<rect class="tick-add" x="${index}" y="${height - 5}" width="1.7" height="5"/>`);
    }
  }
  const seenDel = new Set();
  for (const prefix of removed) {
    const index = bucketOfPrefix(prefix, family);
    if (index >= 0 && !seenDel.has(index)) {
      seenDel.add(index);
      ticks.push(`<rect class="tick-del" x="${index}" y="0" width="1.7" height="5"/>`);
    }
  }

  return (
    `<svg class="spacemap ${family === 6 ? 'v6' : 'v4'}" viewBox="0 0 ${WIDTH} ${height}" ` +
    `preserveAspectRatio="none" role="img" aria-label="${svgEscape(
      family === 6 ? 'IPv6 address space coverage' : 'IPv4 address space coverage',
    )}">` +
    `<rect class="base" x="0" y="${height - 6}" width="${WIDTH}" height="0.6"/>` +
    bars.join('') +
    ticks.join('') +
    '</svg>'
  );
}

/**
 * Axis under the map.
 *
 * IPv6 is labelled by registry rather than by hex, because that is the thing
 * worth knowing: a bar under RIPE says where that country's addresses were
 * handed out. The labels sit at the real position of each registry's range, so
 * they line up with the bars above them.
 */
export function spaceMapAxis(family) {
  if (family !== 6) {
    return (
      '<div class="spacemap-axis">' +
      ['0.0.0.0', '64.0.0.0', '128.0.0.0', '192.0.0.0', '255.0.0.0'].map((l) => `<span>${l}</span>`).join('') +
      '</div>'
    );
  }

  const span = V6_LAST - V6_FIRST;
  const ticks = V6_REGISTRIES.map(({ hextet, name }) => {
    const left = (((hextet - V6_FIRST) / span) * 100).toFixed(2);
    return (
      `<span class="rir-tick" style="left:${left}%">` +
      `<span class="rir-name">${name}</span>` +
      `<span class="rir-hex">${hextet.toString(16)}::</span>` +
      '</span>'
    );
  }).join('');

  return `<div class="spacemap-axis rir-axis">${ticks}</div>`;
}
