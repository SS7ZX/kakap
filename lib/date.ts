export const APP_TIME_ZONE = "Asia/Jakarta";

export function getJakartaDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function getJakartaDayRange(dateKey?: string): { start: Date; end: Date } {
  const key =
    dateKey || getJakartaDateKey(new Date());

  return {
    start: new Date(`${key}T00:00:00+07:00`),
    end: new Date(`${key}T23:59:59.999+07:00`),
  };
}
