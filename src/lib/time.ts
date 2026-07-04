import type { AvailabilitySlotState } from "@/lib/types";

const SLOT_STEP_MINUTE = 30;
const MADRID_TIMEZONE = "Europe/Madrid";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function isValidDateInput(value: string): boolean {
  return DATE_RE.test(value);
}

export function isValidTimeInput(value: string): boolean {
  return TIME_RE.test(value);
}

export function timeToMinute(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function minuteToTime(value: number): string {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function getTodayInMadrid(): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: MADRID_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

export function getCurrentMinuteInMadrid(): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: MADRID_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");

  return hour * 60 + minute;
}

export function buildAvailabilitySlots(params: {
  date: string;
  workingWindow: { startMinute: number; endMinute: number };
  durationMinutes: number;
  blockedRanges: Array<{ startMinute: number; endMinute: number }>;
}): Array<{ startMinute: number; endMinute: number; label: string }> {
  const states = buildDailySlotStates({
    date: params.date,
    workingWindow: params.workingWindow,
    durationMinutes: params.durationMinutes,
    blockedRanges: params.blockedRanges,
  });

  return states
    .filter((slot) => slot.status === "available")
    .map((slot) => ({
      startMinute: slot.startMinute,
      endMinute: slot.endMinute,
      label: slot.label,
    }));
}

export function buildDailySlotStates(params: {
  date: string;
  workingWindow: { startMinute: number; endMinute: number } | null;
  durationMinutes: number;
  blockedRanges: Array<{ startMinute: number; endMinute: number }>;
  displayWindow?: { startMinute: number; endMinute: number };
}): AvailabilitySlotState[] {
  const { date, workingWindow, durationMinutes, blockedRanges } = params;
  const displayStartMinute = params.displayWindow?.startMinute ?? Math.min(workingWindow?.startMinute ?? 9 * 60, 9 * 60);
  const defaultDisplayEnd = Math.max(workingWindow?.endMinute ?? 20 * 60, 20 * 60);
  const displayEndMinute = params.displayWindow?.endMinute ?? defaultDisplayEnd;

  const slots: AvailabilitySlotState[] = [];
  const today = getTodayInMadrid();
  const nowMinute = getCurrentMinuteInMadrid();

  for (let startMinute = displayStartMinute; startMinute + durationMinutes <= displayEndMinute; startMinute += SLOT_STEP_MINUTE) {
    const endMinute = startMinute + durationMinutes;

    let status: AvailabilitySlotState["status"] = "available";
    if (!workingWindow || startMinute < workingWindow.startMinute || endMinute > workingWindow.endMinute) {
      status = "closed";
    } else if (date === today && startMinute < nowMinute + 15) {
      status = "past";
    } else {
      const overlapsReservation = blockedRanges.some(
        (range) => startMinute < range.endMinute && endMinute > range.startMinute,
      );
      if (overlapsReservation) {
        status = "occupied";
      }
    }

    slots.push({
      startMinute,
      endMinute,
      label: minuteToTime(startMinute),
      status,
    });
  }

  return slots;
}

export function formatGoogleCalendarDate(date: string, minute: number): string {
  const compactDate = date.replaceAll("-", "");
  const hours = String(Math.floor(minute / 60)).padStart(2, "0");
  const minutes = String(minute % 60).padStart(2, "0");
  return `${compactDate}T${hours}${minutes}00`;
}

export function buildGoogleCalendarUrl(params: {
  date: string;
  startMinute: number;
  endMinute: number;
  barberName: string;
  serviceName: string;
}): string {
  const start = formatGoogleCalendarDate(params.date, params.startMinute);
  const end = formatGoogleCalendarDate(params.date, params.endMinute);
  const title = encodeURIComponent(`Cita 111 Barberia - ${params.serviceName}`);
  const details = encodeURIComponent(`Reserva con ${params.barberName} en 111 Barberia.`);
  const location = encodeURIComponent("111 Barberia");

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${start}/${end}&ctz=${encodeURIComponent(MADRID_TIMEZONE)}&details=${details}&location=${location}`;
}
