// 절기 계산 (태양 황경, Meeus 저정밀식 — 오차 수 분 이내)
// 사주 월은 '절'(입춘 315°, 경칩 345°, 청명 15° … 30°마다)에서 바뀐다. 해는 입춘에서 바뀐다.

const DEG = Math.PI / 180;
const mod360 = (x: number) => ((x % 360) + 360) % 360;

const jdFromMs = (ms: number) => ms / 86400000 + 2440587.5;

/** 태양 겉보기 황경(도) */
export function sunLongitude(ms: number): number {
  const T = (jdFromMs(ms) - 2451545.0) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * M)
    + 0.000289 * Math.sin(3 * M);
  const omega = (125.04 - 1934.136 * T) * DEG;
  return mod360(L0 + C - 0.00569 - 0.00478 * Math.sin(omega));
}

/** 출생 시각(한국시간) → UTC ms. 시간을 모르면 정오로 본다 */
export function kstToMs(birthDate: string, birthTime: string | null): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  const [hh, mm] = (birthTime || "12:00").split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh || 0, mm || 0) - 9 * 3600000;
}

/** 인월=0 … 축월=11 (절 기준) */
export function sajuMonthIndex(ms: number): number {
  return Math.floor(mod360(sunLongitude(ms) - 315) / 30);
}

/** 황경이 target(도)이 되는 시각을 기준 시각 근처에서 찾는다 (dir: 1=이후, -1=이전) */
function findLongitude(target: number, fromMs: number, dir: 1 | -1): number {
  const lon = sunLongitude(fromMs);
  const delta = dir === 1 ? mod360(target - lon) : -mod360(lon - target);
  let t = fromMs + (delta / 0.98565) * 86400000;
  for (let i = 0; i < 6; i++) {
    let diff = target - sunLongitude(t);
    diff = ((diff + 540) % 360) - 180;
    t += (diff / 0.98565) * 86400000;
  }
  return t;
}

/** 출생 시각 기준 직전 절과 다음 절 시각 */
export function surroundingJeol(ms: number): { prev: number; next: number } {
  const idx = sajuMonthIndex(ms);
  const startLon = mod360(315 + idx * 30);
  return { prev: findLongitude(startLon, ms, -1), next: findLongitude(mod360(startLon + 30), ms, 1) };
}
