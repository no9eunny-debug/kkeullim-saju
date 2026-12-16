// 음력 → 양력 변환 (한국천문연구원 기준 데이터, korean-lunar-calendar)
// 사주 계산·저장은 모두 양력으로 한다. 음력은 입력할 때만 받아서 바로 바꾼다.
import KoreanLunarCalendar from "korean-lunar-calendar";

export type CalendarType = "solar" | "lunar";

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-M-D" 음력 → "YYYY-MM-DD" 양력. 없는 날짜(예: 그해 윤달 없음)면 null */
export function lunarToSolar(lunar: string, leap: boolean): string | null {
  const [y, m, d] = lunar.split("-").map(Number);
  if (!y || !m || !d) return null;
  const cal = new KoreanLunarCalendar();
  if (!cal.setLunarDate(y, m, d, leap)) return null;
  const s = cal.getSolarCalendar();
  if (!s?.year) return null;
  return `${s.year}-${pad(s.month)}-${pad(s.day)}`;
}

/** 입력값 + 달력 종류 → API에 보낼 양력 날짜 (형식이 덜 채워졌으면 null) */
export function toSolarDate(input: string, calendar: CalendarType, leap: boolean): string | null {
  const [y, m, d] = (input || "").split("-");
  if (y?.length !== 4 || !m || !d) return null;
  const ymd = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return calendar === "lunar" ? lunarToSolar(ymd, leap) : ymd;
}
