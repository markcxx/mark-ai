const calendars = new Map<string, Intl.DateTimeFormat>();
export function localDate(time: number, zone: string, options: Intl.DateTimeFormatOptions) {
  const id = zone + JSON.stringify(options);
  let formatter = calendars.get(id);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("zh-CN", { ...options, timeZone: zone });
    calendars.set(id, formatter);
  }
  return formatter.format(time);
}

// Calendar date as a monotonic day index. Consecutive dates stay adjacent across DST.
export function calendarDay(time: number, zone: string) {
  let parts = calendars.get(zone);
  if (!parts) {
    parts = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: zone,
    });
    calendars.set(zone, parts);
  }
  const fields = Object.fromEntries(parts.formatToParts(time).map((p) => [p.type, p.value]));
  return Date.UTC(Number(fields.year), Number(fields.month) - 1, Number(fields.day)) / 86400000;
}
