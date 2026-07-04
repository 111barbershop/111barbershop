"use client";

import { useEffect, useMemo, useState } from "react";
import { getTodayInMadrid, minuteToTime, timeToMinute } from "@/lib/time";
import type {
  AdminBarber,
  AdminExtraService,
  AdminService,
  BusinessHour,
  Holiday,
  NotebookEntry,
  PaymentMethod,
  Reservation,
  ReservationStatus,
} from "@/lib/types";

type ReservationWithTimes = Reservation & {
  startTime: string;
  endTime: string;
};

type AdminReservationsResponse = {
  date: string;
  reservations: ReservationWithTimes[];
};

type AdminMonthResponse = {
  month: string;
  counts: Array<{ date: string; total: number }>;
};

type AdminSettingsResponse = {
  barbers: AdminBarber[];
  services: AdminService[];
  extraServices: AdminExtraService[];
  businessHours: BusinessHour[];
  holidays: Holiday[];
};

type AdminNotebookSummary = {
  total: number;
  tips: number;
  cash: number;
  card: number;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
  totalWithTips: number;
};

type AdminNotebookBarberSummary = AdminNotebookSummary & {
  barberId: string;
  barberName: string;
};

type AdminNotebookRevenueSlice = {
  barberId: string;
  barberName: string;
  amount: number;
};

type AdminNotebookRevenueByDateRow = {
  date: string;
  totalAmount: number;
  byBarber: AdminNotebookRevenueSlice[];
};

type AdminNotebookRevenueByHourRow = {
  hour: number;
  totalAmount: number;
  byBarber: AdminNotebookRevenueSlice[];
};

type AdminNotebookUsageRow = {
  key: string;
  label: string;
  total: number;
  revenue: number;
};

type AdminNotebookResponse = {
  date: string;
  scope: "day" | "week" | "month";
  barbers: Array<{ id: string; name: string; active: boolean }>;
  entries: NotebookEntry[];
  analytics: {
    day: AdminNotebookSummary;
    week: AdminNotebookSummary;
    month: AdminNotebookSummary;
    byBarberDay: AdminNotebookBarberSummary[];
    byBarberWeek: AdminNotebookBarberSummary[];
    byBarberMonth: AdminNotebookBarberSummary[];
    byBarberSelected: AdminNotebookBarberSummary[];
    summarySelected: AdminNotebookSummary;
    hourlyDay: Array<{ hour: number; total: number }>;
    timelineSelected: Array<{ date: string; total: number }>;
    revenueByDateSelected: AdminNotebookRevenueByDateRow[];
    revenueByHourDay: AdminNotebookRevenueByHourRow[];
    serviceStatsSelected: AdminNotebookUsageRow[];
    extraStatsSelected: AdminNotebookUsageRow[];
    ranges: {
      day: { startDate: string; endDate: string };
      week: { startDate: string; endDate: string };
      month: { startDate: string; endDate: string };
    };
  };
  error?: string;
};

type AdminFeedLinkResponse = {
  feedUrl: string;
  webcalUrl: string;
  error?: string;
};

type NotebookSortKey = "newest" | "oldest" | "amount-desc" | "tip-desc" | "barber" | "service";

type AdminNotebookEditState = {
  id: string;
  barberId: string;
  appointmentDate: string;
  serviceId: string;
  extraServiceId: string;
  startTime: string;
  customerName: string;
  customerPhone: string;
  tipEur: string;
  paymentMethod: PaymentMethod;
  notes: string;
};

const statusLabels: Record<ReservationStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
};

const weekdayLabels = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

function randomId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function normalizeBarberOrder(items: AdminBarber[]): AdminBarber[] {
  return items.map((item, index) => ({
    ...item,
    sortOrder: index + 1,
  }));
}

function normalizeServiceOrder(items: AdminService[]): AdminService[] {
  return items.map((item, index) => ({
    ...item,
    sortOrder: index + 1,
  }));
}

function normalizeExtraServiceOrder(items: AdminExtraService[]): AdminExtraService[] {
  return items.map((item, index) => ({
    ...item,
    sortOrder: index + 1,
  }));
}

function monthFromDate(date: string): string {
  return date.slice(0, 7);
}

function addMonths(month: string, delta: number): string {
  const [year, monthValue] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthValue - 1 + delta, 1, 12, 0, 0));
  return date.toISOString().slice(0, 7);
}

function addDays(isoDate: string, delta: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function monthLabel(month: string): string {
  const [year, monthValue] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthValue - 1, 1, 12, 0, 0));
  return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(date);
}

function formatEur(value: number): string {
  return `${value.toFixed(2)} €`;
}

function parseDecimalInput(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) {
    return 0;
  }
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : 0;
}

function sanitizeDecimalInput(value: string): string {
  const replaced = value.replace(",", ".").replace(/[^\d.]/g, "");
  if (!replaced) {
    return "";
  }
  const dotIndex = replaced.indexOf(".");
  if (dotIndex < 0) {
    return replaced;
  }
  const intPart = replaced.slice(0, dotIndex);
  const decimalPart = replaced
    .slice(dotIndex + 1)
    .replace(/\./g, "")
    .slice(0, 2);
  return `${intPart}.${decimalPart}`;
}

function formatDecimalForInput(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/0$/, "");
}

function normalizeDecimalInput(value: string): string {
  return formatDecimalForInput(Math.max(0, parseDecimalInput(value)));
}

function buildAdminNotebookEditState(entry: NotebookEntry): AdminNotebookEditState {
  return {
    id: entry.id,
    barberId: entry.barberId,
    appointmentDate: entry.appointmentDate,
    serviceId: entry.serviceId,
    extraServiceId: entry.extraServiceId ?? "",
    startTime: minuteToTime(entry.startMinute),
    customerName: entry.customerName,
    customerPhone: entry.customerPhone ?? "",
    tipEur: formatDecimalForInput(entry.tipEur),
    paymentMethod: entry.paymentMethod,
    notes: entry.notes ?? "",
  };
}

const NOTEBOOK_FULL_DATE_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

const NOTEBOOK_RANGE_DATE_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  timeZone: "Europe/Madrid",
});

const NOTEBOOK_RANGE_END_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

type NotebookTrendAxisPoint = {
  key: string;
  label: string;
  shortLabel: string;
};

type NotebookTrendSeries = {
  key: string;
  label: string;
  color: string;
  totalLabel: string;
  values: number[];
};

function formatCompactEur(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `${rounded}€`;
  }
  return `${rounded.toFixed(2).replace(/\.00$/, "")}€`;
}

function formatShortDateLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return NOTEBOOK_RANGE_DATE_FORMATTER.format(value).replace(".", "");
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function enumerateDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cursor = startDate;

  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }

  return dates;
}

function addMonthsToDate(date: string, delta: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + delta, 1, 12, 0, 0));
  const daysInTargetMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12, 0, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, daysInTargetMonth));
  return target.toISOString().slice(0, 10);
}

function capitalizeText(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatNotebookBaseDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return capitalizeText(NOTEBOOK_FULL_DATE_FORMATTER.format(value));
}

function formatNotebookRangeTitle(range: { startDate: string; endDate: string } | null): string {
  if (!range) {
    return "—";
  }

  const [startYear, startMonth, startDay] = range.startDate.split("-").map(Number);
  const [endYear, endMonth, endDay] = range.endDate.split("-").map(Number);
  const start = new Date(Date.UTC(startYear, startMonth - 1, startDay, 12, 0, 0));
  const end = new Date(Date.UTC(endYear, endMonth - 1, endDay, 12, 0, 0));

  if (range.startDate === range.endDate) {
    return capitalizeText(NOTEBOOK_FULL_DATE_FORMATTER.format(start));
  }

  return `${NOTEBOOK_RANGE_DATE_FORMATTER.format(start).replace(".", "")} - ${NOTEBOOK_RANGE_END_FORMATTER.format(end).replace(".", "")}`;
}

function notebookScopeLabel(scope: "day" | "week" | "month"): string {
  if (scope === "day") {
    return "Vista diaria";
  }
  if (scope === "week") {
    return "Vista semanal";
  }
  return "Vista mensual";
}

function notebookScopeStepLabel(scope: "day" | "week" | "month"): string {
  if (scope === "day") {
    return "Día";
  }
  if (scope === "week") {
    return "Semana";
  }
  return "Mes";
}

const NOTEBOOK_TREND_COLORS = ["#7bd88f", "#7cb7ff", "#f2c94c", "#ff8f6b", "#b388ff", "#4dd0e1"];

function NotebookTrendChart({
  axis,
  series,
  emptyMessage,
}: {
  axis: NotebookTrendAxisPoint[];
  series: NotebookTrendSeries[];
  emptyMessage: string;
}) {
  const [tooltip, setTooltip] = useState<{
    axisLabel: string;
    seriesLabel: string;
    valueLabel: string;
    color: string;
    leftPercent: number;
    topPercent: number;
    placement: "above" | "below";
  } | null>(null);

  if (axis.length === 0 || series.length === 0) {
    return <p className="muted tiny">{emptyMessage}</p>;
  }

  const width = 760;
  const height = 300;
  const paddingLeft = 54;
  const paddingRight = 16;
  const paddingTop = 20;
  const paddingBottom = 42;
  const innerWidth = width - paddingLeft - paddingRight;
  const innerHeight = height - paddingTop - paddingBottom;
  const rawMaxValue = Math.max(...series.flatMap((item) => item.values), 1);
  const maxValue = rawMaxValue <= 20 ? Math.ceil(rawMaxValue) : Math.ceil(rawMaxValue / 5) * 5;
  const stepX = axis.length > 1 ? innerWidth / (axis.length - 1) : 0;
  const labelStep = axis.length > 12 ? Math.ceil(axis.length / 7) : axis.length > 7 ? 2 : 1;
  const axisPoints = axis.map((item, index) => {
    const x = paddingLeft + stepX * index;
    return { x, item };
  });
  const yTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio, index) => ({
    key: index,
    ratio,
    value: Math.round(maxValue * ratio * 100) / 100,
    y: paddingTop + innerHeight - innerHeight * ratio,
  }));
  const labeledAxisPoints = axisPoints.filter(
    (_, index) => index % labelStep === 0 || index === axisPoints.length - 1,
  );

  return (
    <div className="notebook-trend-shell">
      <div className="notebook-trend-svg-wrap" aria-hidden onMouseLeave={() => setTooltip(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} className="notebook-trend-svg" preserveAspectRatio="none">
          {yTicks.map((tick) => (
            <g key={`y-${tick.key}`}>
              <line
                x1={paddingLeft}
                y1={tick.y}
                x2={width - paddingRight}
                y2={tick.y}
                className="notebook-trend-grid"
              />
              <text x={paddingLeft - 10} y={tick.y + 4} className="notebook-trend-axis-label notebook-trend-axis-y">
                {formatCompactEur(tick.value)}
              </text>
            </g>
          ))}
          {labeledAxisPoints.map((point) => (
            <line
              key={`x-${point.item.key}`}
              x1={point.x}
              y1={paddingTop}
              x2={point.x}
              y2={paddingTop + innerHeight}
              className="notebook-trend-grid notebook-trend-grid-vertical"
            />
          ))}
          {series.map((line) => {
            const path = line.values
              .map((value, index) => {
                const point = axisPoints[index];
                const y = paddingTop + innerHeight - (value / maxValue) * innerHeight;
                return `${index === 0 ? "M" : "L"} ${point.x} ${y}`;
              })
              .join(" ");

            return (
              <g key={line.key}>
                <path d={path} className="notebook-trend-line" style={{ stroke: line.color }} />
                {line.values.map((value, index) => {
                  if (value <= 0) {
                    return null;
                  }

                  const point = axisPoints[index];
                  const y = paddingTop + innerHeight - (value / maxValue) * innerHeight;

                  return (
                    <g key={`${line.key}-${point.item.key}`}>
                      <circle
                        cx={point.x}
                        cy={y}
                        r="3.5"
                        className="notebook-trend-point"
                        style={{ fill: line.color }}
                        onMouseEnter={() =>
                          setTooltip({
                            axisLabel: point.item.label,
                            seriesLabel: line.label,
                            valueLabel: formatCompactEur(value),
                            color: line.color,
                            leftPercent: (point.x / width) * 100,
                            topPercent: (y / height) * 100,
                            placement: y < 64 ? "below" : "above",
                          })
                        }
                      />
                      <title>{`${line.label} · ${point.item.label}: ${formatCompactEur(value)}`}</title>
                    </g>
                  );
                })}
              </g>
            );
          })}
          {labeledAxisPoints.map((point) => (
            <text
              key={`label-${point.item.key}`}
              x={point.x}
              y={height - 12}
              textAnchor="middle"
              className="notebook-trend-axis-label notebook-trend-axis-x"
            >
              {point.item.shortLabel}
            </text>
          ))}
        </svg>
        {tooltip ? (
          <div
            className={
              tooltip.placement === "below"
                ? "notebook-trend-tooltip notebook-trend-tooltip-below"
                : "notebook-trend-tooltip"
            }
            style={{ left: `${tooltip.leftPercent}%`, top: `${tooltip.topPercent}%` }}
          >
            <span className="notebook-trend-tooltip-label">{tooltip.axisLabel}</span>
            <strong style={{ color: tooltip.color }}>{tooltip.seriesLabel}</strong>
            <span>{tooltip.valueLabel}</span>
          </div>
        ) : null}
      </div>

      <div className="notebook-series-legend notebook-trend-legend">
        {series.map((line) => (
          <span key={line.key} className="notebook-series-chip">
            <i style={{ background: line.color }} />
            <strong>{line.label}</strong>
            <span>{line.totalLabel}</span>
          </span>
        ))}
      </div>

    </div>
  );
}

type CalendarCell = {
  date: string;
  dayNumber: number;
  inCurrentMonth: boolean;
};

function buildMonthCells(month: string): CalendarCell[] {
  const [year, monthValue] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthValue - 1, 1, 12, 0, 0));
  const firstWeekDay = firstDay.getUTCDay(); // 0 sunday
  const startOffset = firstWeekDay; // Sunday-first grid

  const daysInMonth = new Date(Date.UTC(year, monthValue, 0, 12, 0, 0)).getUTCDate();
  const daysInPrevMonth = new Date(Date.UTC(year, monthValue - 1, 0, 12, 0, 0)).getUTCDate();

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    let dayNumber: number;
    let currentYear = year;
    let currentMonth = monthValue;
    let inCurrentMonth = true;

    if (i < startOffset) {
      dayNumber = daysInPrevMonth - startOffset + i + 1;
      inCurrentMonth = false;
      currentMonth = monthValue - 1;
      if (currentMonth === 0) {
        currentMonth = 12;
        currentYear -= 1;
      }
    } else if (i >= startOffset + daysInMonth) {
      dayNumber = i - (startOffset + daysInMonth) + 1;
      inCurrentMonth = false;
      currentMonth = monthValue + 1;
      if (currentMonth === 13) {
        currentMonth = 1;
        currentYear += 1;
      }
    } else {
      dayNumber = i - startOffset + 1;
    }

    const date = `${currentYear}-${String(currentMonth).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    cells.push({
      date,
      dayNumber,
      inCurrentMonth,
    });
  }

  return cells;
}

export function AdminDashboard() {
  const [password, setPassword] = useState<string>("");
  const [isAuthed, setIsAuthed] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"agenda" | "notebook" | "config">("agenda");

  const [date, setDate] = useState<string>(getTodayInMadrid());
  const [monthCursor, setMonthCursor] = useState<string>(monthFromDate(getTodayInMadrid()));
  const [monthCounts, setMonthCounts] = useState<Record<string, number>>({});
  const [reservations, setReservations] = useState<ReservationWithTimes[]>([]);
  const [notebookEntries, setNotebookEntries] = useState<NotebookEntry[]>([]);
  const [notebookAnalytics, setNotebookAnalytics] = useState<AdminNotebookResponse["analytics"] | null>(null);
  const [notebookBarbers, setNotebookBarbers] = useState<AdminNotebookResponse["barbers"]>([]);
  const [notebookScope, setNotebookScope] = useState<"day" | "week" | "month">("day");
  const [notebookFilterBarberId, setNotebookFilterBarberId] = useState<string>("all");
  const [notebookFilterPayment, setNotebookFilterPayment] = useState<"all" | PaymentMethod>("all");
  const [notebookFilterQuery, setNotebookFilterQuery] = useState<string>("");
  const [notebookSort, setNotebookSort] = useState<NotebookSortKey>("newest");
  const [editingNotebookEntry, setEditingNotebookEntry] = useState<AdminNotebookEditState | null>(null);
  const [savingNotebookEntry, setSavingNotebookEntry] = useState<boolean>(false);
  const [deletingNotebookEntryId, setDeletingNotebookEntryId] = useState<string | null>(null);
  const [exportingNotebookCsv, setExportingNotebookCsv] = useState<"all" | "period" | null>(null);

  const [barbers, setBarbers] = useState<AdminBarber[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [extraServices, setExtraServices] = useState<AdminExtraService[]>([]);
  const [businessHours, setBusinessHours] = useState<BusinessHour[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  const [loadingAgenda, setLoadingAgenda] = useState<boolean>(false);
  const [loadingMonth, setLoadingMonth] = useState<boolean>(false);
  const [loadingNotebook, setLoadingNotebook] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [dragBarberIndex, setDragBarberIndex] = useState<number | null>(null);
  const [dragServiceIndex, setDragServiceIndex] = useState<number | null>(null);
  const [dragExtraServiceIndex, setDragExtraServiceIndex] = useState<number | null>(null);
  const [resettingPinBarberId, setResettingPinBarberId] = useState<string | null>(null);
  const [googleFeedUrl, setGoogleFeedUrl] = useState<string>("");
  const [googleWebcalUrl, setGoogleWebcalUrl] = useState<string>("");
  const [agendaMessage, setAgendaMessage] = useState<string>("");
  const [notebookMessage, setNotebookMessage] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");
  const [checkingSession, setCheckingSession] = useState<boolean>(true);

  const monthCells = useMemo(() => buildMonthCells(monthCursor), [monthCursor]);

  const grouped = useMemo(() => {
    const map = new Map<string, ReservationWithTimes[]>();

    for (const reservation of reservations) {
      const bucket = map.get(reservation.barberName) ?? [];
      bucket.push(reservation);
      map.set(reservation.barberName, bucket);
    }

    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
  }, [reservations]);

  const notebookHourlySummary = useMemo(() => {
    if (!notebookAnalytics) {
      return [];
    }

    return notebookAnalytics.hourlyDay.map((row) => ({
      key: String(row.hour),
      label: formatHourLabel(row.hour),
      total: row.total,
    }));
  }, [notebookAnalytics]);

  const notebookTopServices = useMemo(() => {
    if (!notebookAnalytics) {
      return [];
    }

    return notebookAnalytics.serviceStatsSelected.slice(0, 8);
  }, [notebookAnalytics]);

  const notebookTopExtras = useMemo(() => {
    if (!notebookAnalytics) {
      return [];
    }

    return notebookAnalytics.extraStatsSelected.slice(0, 8);
  }, [notebookAnalytics]);

  const filteredNotebookEntries = useMemo(() => {
    const query = notebookFilterQuery.trim().toLowerCase();
    const next = notebookEntries.filter((entry) => {
      if (notebookFilterBarberId !== "all" && entry.barberId !== notebookFilterBarberId) {
        return false;
      }
      if (notebookFilterPayment !== "all" && entry.paymentMethod !== notebookFilterPayment) {
        return false;
      }
      if (!query) {
        return true;
      }

      const haystack = [
        entry.appointmentDate,
        minuteToTime(entry.startMinute),
        entry.barberName,
        entry.customerName,
        entry.serviceName,
        entry.extraServiceName ?? "",
        entry.notes ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    next.sort((left, right) => {
      const leftTime = `${left.appointmentDate}-${String(left.startMinute).padStart(4, "0")}`;
      const rightTime = `${right.appointmentDate}-${String(right.startMinute).padStart(4, "0")}`;

      switch (notebookSort) {
        case "oldest":
          return leftTime.localeCompare(rightTime);
        case "amount-desc":
          return right.subtotalEur - left.subtotalEur || rightTime.localeCompare(leftTime);
        case "tip-desc":
          return right.tipEur - left.tipEur || rightTime.localeCompare(leftTime);
        case "barber":
          return left.barberName.localeCompare(right.barberName, "es") || rightTime.localeCompare(leftTime);
        case "service":
          return left.serviceName.localeCompare(right.serviceName, "es") || rightTime.localeCompare(leftTime);
        case "newest":
        default:
          return rightTime.localeCompare(leftTime);
      }
    });

    return next;
  }, [notebookEntries, notebookFilterBarberId, notebookFilterPayment, notebookFilterQuery, notebookSort]);

  const activeNotebookRange = useMemo(() => {
    if (!notebookAnalytics) {
      return null;
    }
    if (notebookScope === "week") {
      return notebookAnalytics.ranges.week;
    }
    if (notebookScope === "month") {
      return notebookAnalytics.ranges.month;
    }
    return notebookAnalytics.ranges.day;
  }, [notebookAnalytics, notebookScope]);
  const notebookTrendData = useMemo(() => {
    if (!notebookAnalytics || !activeNotebookRange || notebookScope === "day") {
      return {
        axis: [] as NotebookTrendAxisPoint[],
        series: [] as NotebookTrendSeries[],
      };
    }

    const axisDates = enumerateDates(activeNotebookRange.startDate, activeNotebookRange.endDate);
    const revenueRows = new Map(
      notebookAnalytics.revenueByDateSelected.map((row) => [
        row.date,
        new Map(row.byBarber.map((slice) => [slice.barberId, slice.amount])),
      ]),
    );
    const activeBarberRows = notebookAnalytics.byBarberSelected
      .filter((row) => row.totalAmount > 0)
      .sort((left, right) => right.totalAmount - left.totalAmount || left.barberName.localeCompare(right.barberName, "es"));

    return {
      axis: axisDates.map((value) => ({
        key: value,
        label: value,
        shortLabel: formatShortDateLabel(value),
      })),
      series: activeBarberRows.map((barber, index) => {
        const values = axisDates.map((axisDate) => revenueRows.get(axisDate)?.get(barber.barberId) ?? 0);
        return {
          key: barber.barberId,
          label: barber.barberName,
          color: NOTEBOOK_TREND_COLORS[index % NOTEBOOK_TREND_COLORS.length],
          totalLabel: formatCompactEur(barber.totalAmount),
          values,
        };
      }),
    };
  }, [activeNotebookRange, notebookAnalytics, notebookScope]);
  const notebookShiftLabel = notebookScopeStepLabel(notebookScope);

  useEffect(() => {
    if (!checkingSession) {
      return;
    }

    let cancelled = false;

    async function restoreAdminSession() {
      try {
        const response = await fetch("/api/admin/session", { cache: "no-store" });

        if (!response.ok) {
          if (!cancelled) {
            setIsAuthed(false);
          }
          return;
        }

        if (cancelled) {
          return;
        }

        setIsAuthed(true);
        await Promise.all([
          loadReservations(date),
          loadMonthSummary(monthCursor),
          loadSettings(),
          loadFeedLink(),
          loadNotebook(date, notebookScope),
        ]);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "No se pudo verificar la sesión.");
        }
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    }

    void restoreAdminSession();

    return () => {
      cancelled = true;
    };
    // This bootstrap check should only run for the initial admin restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingSession, date, monthCursor, notebookScope]);

  async function loadReservations(targetDate: string) {
    setLoadingAgenda(true);
    setError("");

    try {
      const params = new URLSearchParams({ date: targetDate });
      const response = await fetch(`/api/admin/reservations?${params.toString()}`, {
        cache: "no-store",
      });

      const data = (await response.json()) as AdminReservationsResponse & { error?: string };
      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo cargar la agenda.");
      }

      setReservations(data.reservations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error de carga.");
    } finally {
      setLoadingAgenda(false);
    }
  }

  async function loadMonthSummary(targetMonth: string) {
    setLoadingMonth(true);

    try {
      const params = new URLSearchParams({ month: targetMonth });
      const response = await fetch(`/api/admin/reservations/month?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await response.json()) as AdminMonthResponse & { error?: string };

      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo cargar resumen mensual.");
      }

      const map: Record<string, number> = {};
      for (const row of data.counts) {
        map[row.date] = row.total;
      }
      setMonthCounts(map);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error cargando calendario.");
    } finally {
      setLoadingMonth(false);
    }
  }

  async function loadSettings() {
    const response = await fetch("/api/admin/settings", { cache: "no-store" });
    const data = (await response.json()) as AdminSettingsResponse & { error?: string };

    if (response.status === 401) {
      setIsAuthed(false);
      setError("Sesión expirada. Vuelve a entrar.");
      return;
    }

    if (!response.ok) {
      setError(data.error ?? "No se pudo cargar configuración.");
      return;
    }

    setBarbers(normalizeBarberOrder(data.barbers));
    setServices(
      normalizeServiceOrder(
        data.services.map((service) => ({
          ...service,
          isVip: Boolean(service.isVip),
        })),
      ),
    );
    setExtraServices(normalizeExtraServiceOrder(data.extraServices ?? []));
    setBusinessHours(data.businessHours.sort((a, b) => a.dayOfWeek - b.dayOfWeek));
    setHolidays(data.holidays);
  }

  async function loadNotebook(targetDate: string, targetScope = notebookScope) {
    setLoadingNotebook(true);
    setNotebookMessage("");

    try {
      const params = new URLSearchParams({ date: targetDate, scope: targetScope });
      const response = await fetch(`/api/admin/notebook?${params.toString()}`, {
        cache: "no-store",
      });

      const data = (await response.json()) as AdminNotebookResponse;
      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo cargar notebook.");
      }

      setNotebookEntries(data.entries);
      setNotebookAnalytics(data.analytics);
      setNotebookBarbers(data.barbers);
      setNotebookScope(data.scope);
      setEditingNotebookEntry((current) =>
        current && data.entries.some((entry) => entry.id === current.id) ? current : null,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error cargando notebook.");
    } finally {
      setLoadingNotebook(false);
    }
  }

  async function loadFeedLink() {
    const response = await fetch("/api/admin/calendar/feed-link", { cache: "no-store" });
    const data = (await response.json()) as AdminFeedLinkResponse;
    if (response.status === 401) {
      setIsAuthed(false);
      setError("Sesión expirada. Vuelve a entrar.");
      return;
    }
    if (!response.ok) {
      setError(data.error ?? "No se pudo generar enlace de sincronización.");
      return;
    }
    setGoogleFeedUrl(data.feedUrl);
    setGoogleWebcalUrl(data.webcalUrl);
  }

  async function resetBarberPin(barberId: string) {
    setError("");
    setSuccess("");
    setNotebookMessage("");
    setResettingPinBarberId(barberId);

    try {
      const response = await fetch("/api/admin/notebook/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ barberId }),
      });
      const data = (await response.json()) as { error?: string; message?: string };

      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo resetear el PIN.");
      }

      setNotebookMessage(data.message ?? "PIN reseteado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error reseteando PIN.");
    } finally {
      setResettingPinBarberId(null);
    }
  }

  function startEditingNotebookEntry(entry: NotebookEntry) {
    setError("");
    setSuccess("");
    setNotebookMessage("");
    setEditingNotebookEntry(buildAdminNotebookEditState(entry));
  }

  function cancelEditingNotebookEntry() {
    setEditingNotebookEntry(null);
  }

  async function saveNotebookEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingNotebookEntry) {
      return;
    }

    setSavingNotebookEntry(true);
    setError("");
    setSuccess("");
    setNotebookMessage("");

    try {
      const response = await fetch("/api/admin/notebook/entries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: editingNotebookEntry.id,
          barberId: editingNotebookEntry.barberId,
          date: editingNotebookEntry.appointmentDate,
          serviceId: editingNotebookEntry.serviceId,
          extraServiceId: editingNotebookEntry.extraServiceId,
          startTime: editingNotebookEntry.startTime,
          customerName: editingNotebookEntry.customerName,
          customerPhone: editingNotebookEntry.customerPhone,
          tipEur: parseDecimalInput(editingNotebookEntry.tipEur),
          paymentMethod: editingNotebookEntry.paymentMethod,
          notes: editingNotebookEntry.notes,
        }),
      });
      const data = (await response.json()) as { error?: string; message?: string };

      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo actualizar el registro.");
      }

      setEditingNotebookEntry(null);
      setNotebookMessage(data.message ?? "Registro actualizado.");
      await loadNotebook(date, notebookScope);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el registro.");
    } finally {
      setSavingNotebookEntry(false);
    }
  }

  async function deleteNotebookEntryAsAdmin(entryId: string) {
    const confirmed = window.confirm("¿Seguro que quieres borrar este registro?");
    if (!confirmed) {
      return;
    }

    setDeletingNotebookEntryId(entryId);
    setError("");
    setSuccess("");
    setNotebookMessage("");

    try {
      const response = await fetch("/api/admin/notebook/entries", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId }),
      });
      const data = (await response.json()) as { error?: string; message?: string };

      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "No se pudo borrar el registro.");
      }

      if (editingNotebookEntry?.id === entryId) {
        setEditingNotebookEntry(null);
      }
      setNotebookMessage(data.message ?? "Registro eliminado.");
      await loadNotebook(date, notebookScope);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo borrar el registro.");
    } finally {
      setDeletingNotebookEntryId(null);
    }
  }

  async function downloadNotebookCsv(mode: "all" | "period") {
    setExportingNotebookCsv(mode);
    setError("");
    setSuccess("");
    setNotebookMessage("");

    try {
      const params = new URLSearchParams({ mode });
      if (mode === "period") {
        params.set("date", date);
        params.set("scope", notebookScope);
      }

      const response = await fetch(`/api/admin/notebook/export?${params.toString()}`, {
        cache: "no-store",
      });

      if (response.status === 401) {
        setIsAuthed(false);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "No se pudo generar el CSV.");
      }

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = disposition.match(/filename=\"([^\"]+)\"/);

      link.href = objectUrl;
      link.download = filenameMatch?.[1] ?? "notebook-registros.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
      setNotebookMessage(mode === "all" ? "CSV completo descargado." : "CSV del periodo descargado.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo descargar el CSV.");
    } finally {
      setExportingNotebookCsv(null);
    }
  }

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo iniciar sesión.");
      return;
    }

    setIsAuthed(true);
    setCheckingSession(false);
    setPassword("");

    await Promise.all([
      loadReservations(date),
      loadMonthSummary(monthCursor),
      loadSettings(),
      loadFeedLink(),
      loadNotebook(date, notebookScope),
    ]);
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setCheckingSession(false);
    setIsAuthed(false);
    setReservations([]);
    setNotebookEntries([]);
    setNotebookAnalytics(null);
    setNotebookBarbers([]);
    setBarbers([]);
    setServices([]);
    setExtraServices([]);
    setBusinessHours([]);
    setHolidays([]);
    setGoogleFeedUrl("");
    setGoogleWebcalUrl("");
    setAgendaMessage("");
    setNotebookMessage("");
  }

  async function saveSettings() {
    setSaving(true);
    setError("");
    setSuccess("");

    const normalizedBarbers = normalizeBarberOrder(barbers);
    const normalizedServices = normalizeServiceOrder(services);
    const normalizedExtraServices = normalizeExtraServiceOrder(extraServices);
    setBarbers(normalizedBarbers);
    setServices(normalizedServices);
    setExtraServices(normalizedExtraServices);

    const response = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        barbers: normalizedBarbers,
        services: normalizedServices,
        extraServices: normalizedExtraServices,
        businessHours,
        holidays,
      }),
    });

    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo guardar configuración.");
      setSaving(false);
      return;
    }

    setSuccess("Configuración guardada correctamente.");
    setSaving(false);
    await loadSettings();
  }

  async function updateStatus(id: string, status: ReservationStatus) {
    setError("");

    const response = await fetch(`/api/admin/reservations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });

    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "No se pudo actualizar el estado.");
      return;
    }

    await Promise.all([loadReservations(date), loadMonthSummary(monthCursor)]);
  }

  async function selectDate(nextDate: string) {
    setDate(nextDate);
    const nextMonth = monthFromDate(nextDate);
    if (nextMonth !== monthCursor) {
      setMonthCursor(nextMonth);
      await loadMonthSummary(nextMonth);
    }
    await Promise.all([loadReservations(nextDate), loadNotebook(nextDate, notebookScope)]);
  }

  async function shiftNotebookDate(delta: number) {
    const nextDate =
      notebookScope === "month"
        ? addMonthsToDate(date, delta)
        : notebookScope === "week"
          ? addDays(date, delta * 7)
          : addDays(date, delta);
    await selectDate(nextDate);
  }

  async function moveMonth(delta: number) {
    const nextMonth = addMonths(monthCursor, delta);
    setMonthCursor(nextMonth);
    await loadMonthSummary(nextMonth);
  }

  function reorderServices(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
      return;
    }

    setServices((current) => {
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return normalizeServiceOrder(next);
    });
  }

  function reorderBarbers(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
      return;
    }

    setBarbers((current) => {
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return normalizeBarberOrder(next);
    });
  }

  function reorderExtraServices(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
      return;
    }

    setExtraServices((current) => {
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return normalizeExtraServiceOrder(next);
    });
  }

  async function changeNotebookScope(scope: "day" | "week" | "month") {
    setNotebookScope(scope);
    await loadNotebook(date, scope);
  }

  async function copyGoogleFeedUrl() {
    if (!googleFeedUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(googleFeedUrl);
      setAgendaMessage("Enlace copiado. Pégalo en Google Calendar > Añadir calendario > Desde URL.");
    } catch {
      setAgendaMessage("No se pudo copiar automáticamente. Usa el botón Abrir feed y copia la URL manualmente.");
    }
  }

  if (checkingSession) {
    return (
      <section className="admin-card admin-login-card">
        <h1>Panel de administración 111</h1>
        <p>Comprobando sesión...</p>
      </section>
    );
  }

  if (!isAuthed) {
    return (
      <section className="admin-card admin-login-card">
        <h1>Panel de administración 111</h1>
        <p>Agenda, servicios, precios, horarios y festivos en un solo lugar.</p>

        <form onSubmit={login} className="admin-login">
          <label>
            Clave de administrador
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Introduce tu clave"
              required
            />
          </label>
          <button type="submit" className="btn btn-primary">
            Entrar al panel
          </button>
        </form>

        {error ? <p className="error">{error}</p> : null}
      </section>
    );
  }

  return (
    <section className="admin-card">
      <header className="admin-header">
        <div>
          <h1>Panel 111</h1>
          <p>Gestiona agenda y configuración de negocio.</p>
        </div>

        <button type="button" onClick={logout} className="ghost">
          Cerrar sesión
        </button>
      </header>

      <div className="admin-tabs mt-4">
        <button
          type="button"
          className={activeTab === "agenda" ? "pill active" : "pill"}
          onClick={() => setActiveTab("agenda")}
        >
          Agenda
        </button>
        <button
          type="button"
          className={activeTab === "notebook" ? "pill active" : "pill"}
          onClick={() => setActiveTab("notebook")}
        >
          Notebook
        </button>
        <button
          type="button"
          className={activeTab === "config" ? "pill active" : "pill"}
          onClick={() => setActiveTab("config")}
        >
          Configuración
        </button>
      </div>

      {activeTab === "agenda" ? (
        <>
          <div className="admin-controls">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void moveMonth(-1)}>
              ← Mes anterior
            </button>
            <h2 className="calendar-title">{monthLabel(monthCursor)}</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void moveMonth(1)}>
              Mes siguiente →
            </button>
          </div>

          <div className="month-calendar">
            {weekdayLabels.map((weekday) => (
              <div key={weekday} className="month-weekday">
                {weekday}
              </div>
            ))}

            {monthCells.map((cell) => {
              const isSelected = cell.date === date;
              const count = monthCounts[cell.date] ?? 0;
              return (
                <button
                  key={cell.date}
                  type="button"
                  className={isSelected ? "month-day selected" : cell.inCurrentMonth ? "month-day" : "month-day muted"}
                  onClick={() => void selectDate(cell.date)}
                >
                  <span className="day-number">{cell.dayNumber}</span>
                  {count > 0 ? <span className="day-count">{count} cita{count > 1 ? "s" : ""}</span> : null}
                </button>
              );
            })}
          </div>

          <div className="agenda-toolbar">
            <div>
              <strong>Día seleccionado:</strong> {date}
            </div>
            <div className="agenda-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadReservations(date)}>
                {loadingAgenda ? "Actualizando..." : "Actualizar día"}
              </button>
              <a href={`/api/admin/calendar/day?date=${date}`} className="btn btn-secondary btn-sm">
                Exportar día (.ics)
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void copyGoogleFeedUrl()}
                disabled={!googleFeedUrl}
              >
                Copiar URL Google Sync
              </button>
              {googleWebcalUrl ? (
                <a href={googleWebcalUrl} className="btn btn-secondary btn-sm">
                  Abrir feed (webcal)
                </a>
              ) : null}
            </div>
          </div>

          <p className="muted tiny">Puedes importar el archivo .ics en Google Calendar para sincronizar ese día.</p>
          {agendaMessage ? <p className="muted tiny">{agendaMessage}</p> : null}

          {error ? <p className="error">{error}</p> : null}
          {loadingMonth ? <p className="muted">Cargando calendario mensual...</p> : null}

          <div className="calendar-columns">
            {grouped.length === 0 ? <p className="muted">No hay reservas para este día.</p> : null}

            {grouped.map(([barberName, items]) => (
              <article key={barberName} className="calendar-column">
                <h2>{barberName}</h2>

                <ul>
                  {items.map((item) => (
                    <li key={item.id} className={`reservation-item status-${item.status}`}>
                      <div>
                        <strong>
                          {item.startTime} - {item.endTime}
                        </strong>
                        <p>
                          {item.customerName} · {item.serviceName}
                        </p>
                        <p>{item.customerPhone}</p>
                        <small className={`status-chip status-chip-${item.status}`}>{statusLabels[item.status]}</small>
                      </div>

                      <div className="reservation-actions">
                        {item.status === "pending" ? (
                          <button type="button" className="action-confirm" onClick={() => void updateStatus(item.id, "confirmed")}>
                            Confirmar
                          </button>
                        ) : null}
                        {item.status === "confirmed" || item.status === "cancelled" ? (
                          <button type="button" className="action-pending" onClick={() => void updateStatus(item.id, "pending")}>
                            {item.status === "cancelled" ? "Reactivar pendiente" : "Marcar pendiente"}
                          </button>
                        ) : null}
                        {item.status === "pending" || item.status === "confirmed" ? (
                          <button type="button" className="action-cancel" onClick={() => void updateStatus(item.id, "cancelled")}>
                            Cancelar
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </>
      ) : null}

      {activeTab === "notebook" ? (
        <div className="settings-grid mt-4">
          <section className="settings-block">
            <div className="notebook-admin-topbar">
              <div className="section-header notebook-admin-header">
                <h2 className="title">Notebook Admin</h2>
                <p className="desc">Selector rápido de día + vista por día, semana o mes.</p>
              </div>

              <div className="notebook-admin-topbar-actions">
                <div className="agenda-actions notebook-scope-pills">
                  <button
                    type="button"
                    className={notebookScope === "day" ? "pill active" : "pill"}
                    onClick={() => void changeNotebookScope("day")}
                  >
                    Día
                  </button>
                  <button
                    type="button"
                    className={notebookScope === "week" ? "pill active" : "pill"}
                    onClick={() => void changeNotebookScope("week")}
                  >
                    Semana
                  </button>
                  <button
                    type="button"
                    className={notebookScope === "month" ? "pill active" : "pill"}
                    onClick={() => void changeNotebookScope("month")}
                  >
                    Mes
                  </button>
                </div>
                <button
                  type="button"
                  className="notebook-admin-refresh"
                  onClick={() => void loadNotebook(date, notebookScope)}
                  disabled={loadingNotebook}
                  aria-label={loadingNotebook ? "Actualizando notebook" : "Actualizar notebook"}
                  title={loadingNotebook ? "Actualizando notebook" : "Actualizar notebook"}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className={loadingNotebook ? "notebook-refresh-icon spin" : "notebook-refresh-icon"}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <path d="M21 3v6h-6" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="notebook-date-controls mt-4">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void shiftNotebookDate(-1)}>
                ← {notebookShiftLabel} anterior
              </button>
              <input
                type="date"
                aria-label="Fecha base"
                className="custom-input notebook-admin-date"
                value={date}
                onChange={(event) => void selectDate(event.target.value)}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void shiftNotebookDate(1)}>
                {notebookShiftLabel} siguiente →
              </button>
            </div>

            <div className="notebook-range-grid mt-4">
              <article className="notebook-range-card">
                <span>Fecha base</span>
                <strong>{formatNotebookBaseDate(date)}</strong>
                <small>Mueves el periodo desde este día.</small>
              </article>
              <article className="notebook-range-card">
                <span>Periodo visible</span>
                <strong>{formatNotebookRangeTitle(activeNotebookRange)}</strong>
                <small>{notebookScopeLabel(notebookScope)} completa.</small>
              </article>
            </div>
            {loadingNotebook ? <p className="muted tiny mt-4">Cargando notebook...</p> : null}
          </section>

          <section className="settings-block">
            <h2>Resumen</h2>
            <p className="muted tiny mt-4">La propina se muestra aparte y no suma a caja.</p>
            <div className="notebook-kpis mt-4">
              <article className="notebook-kpi">
                <h3>Facturación</h3>
                <p>{formatEur(notebookAnalytics?.summarySelected.totalAmount ?? 0)}</p>
                <small>{notebookAnalytics?.summarySelected.total ?? 0} servicios</small>
              </article>
              <article className="notebook-kpi">
                <h3>Efectivo</h3>
                <p>{formatEur(notebookAnalytics?.summarySelected.cashAmount ?? 0)}</p>
                <small>{notebookAnalytics?.summarySelected.cash ?? 0} operaciones</small>
              </article>
              <article className="notebook-kpi">
                <h3>Tarjeta</h3>
                <p>{formatEur(notebookAnalytics?.summarySelected.cardAmount ?? 0)}</p>
                <small>{notebookAnalytics?.summarySelected.card ?? 0} operaciones</small>
              </article>
              <article className="notebook-kpi">
                <h3>Propinas</h3>
                <p>{formatEur(notebookAnalytics?.summarySelected.tips ?? 0)}</p>
                <small>No cuentan como caja</small>
              </article>
            </div>

            <div className="table-wrap mt-4">
              <table className="admin-table notebook-summary-table">
                <thead>
                  <tr>
                    <th>Periodo</th>
                    <th>Servicios</th>
                    <th>Efectivo</th>
                    <th>Tarjeta</th>
                    <th>Propinas</th>
                    <th>Total caja</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Periodo activo</td>
                    <td>{notebookAnalytics?.summarySelected.total ?? 0}</td>
                    <td>{formatEur(notebookAnalytics?.summarySelected.cashAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.summarySelected.cardAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.summarySelected.tips ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.summarySelected.totalAmount ?? 0)}</td>
                  </tr>
                  <tr>
                    <td>Semana</td>
                    <td>{notebookAnalytics?.week.total ?? 0}</td>
                    <td>{formatEur(notebookAnalytics?.week.cashAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.week.cardAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.week.tips ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.week.totalAmount ?? 0)}</td>
                  </tr>
                  <tr>
                    <td>Mes</td>
                    <td>{notebookAnalytics?.month.total ?? 0}</td>
                    <td>{formatEur(notebookAnalytics?.month.cashAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.month.cardAmount ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.month.tips ?? 0)}</td>
                    <td>{formatEur(notebookAnalytics?.month.totalAmount ?? 0)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="settings-block">
            <h2>Exportación y actividad</h2>
            <div className="agenda-toolbar mt-4">
              <div className="agenda-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void downloadNotebookCsv("period")}
                  disabled={exportingNotebookCsv !== null}
                >
                  {exportingNotebookCsv === "period" ? "Generando..." : "Descargar CSV periodo"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void downloadNotebookCsv("all")}
                  disabled={exportingNotebookCsv !== null}
                >
                  {exportingNotebookCsv === "all" ? "Generando..." : "Descargar CSV completo"}
                </button>
              </div>
            </div>

            {notebookScope === "day" ? (
              <div className="notebook-series-grid mt-4">
                <section className="notebook-hourly">
                  <h3>Registros por hora</h3>
                  {notebookHourlySummary.length === 0 ? <p className="muted tiny">Sin registros en este día.</p> : null}
                  <div className="notebook-metric-list">
                    {notebookHourlySummary.map((row) => (
                      <div key={row.key} className="notebook-metric-row">
                        <strong>{row.label}</strong>
                        <span>{row.total} registros</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="notebook-hourly">
                  <h3>Caja por barbero</h3>
                  {notebookAnalytics?.byBarberSelected.length ? null : (
                    <p className="muted tiny">Sin datos en este día.</p>
                  )}
                  <div className="notebook-metric-list">
                    {notebookAnalytics?.byBarberSelected.map((row) => (
                      <div key={row.barberId} className="notebook-metric-row notebook-metric-row-3">
                        <strong>{row.barberName}</strong>
                        <span>{row.total} servicios</span>
                        <span>{formatEur(row.totalAmount)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <section className="notebook-hourly notebook-chart-panel mt-4">
                <h3>Facturación por día y barbero</h3>
                <p className="muted tiny">Periodo visible. Solo caja. Los días sin movimiento quedan a 0 €.</p>
                <NotebookTrendChart
                  axis={notebookTrendData.axis}
                  series={notebookTrendData.series}
                  emptyMessage="Sin facturación en este periodo."
                />
              </section>
            )}
          </section>

          <section className="settings-block">
            <h2>Uso de servicios</h2>
            <div className="notebook-series-grid mt-4">
              <section className="notebook-hourly">
                <h3>Servicios más utilizados</h3>
                {notebookTopServices.length === 0 ? <p className="muted tiny">Sin datos en este periodo.</p> : null}
                <div className="notebook-metric-list">
                  {notebookTopServices.map((row) => (
                    <div key={row.key} className="notebook-metric-row notebook-metric-row-3">
                      <strong>{row.label}</strong>
                      <span>{row.total} usos</span>
                      <span>{formatEur(row.revenue)}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="notebook-hourly">
                <h3>Extras más utilizados</h3>
                {notebookTopExtras.length === 0 ? <p className="muted tiny">Sin extras en este periodo.</p> : null}
                <div className="notebook-metric-list">
                  {notebookTopExtras.map((row) => (
                    <div key={row.key} className="notebook-metric-row notebook-metric-row-3">
                      <strong>{row.label}</strong>
                      <span>{row.total} usos</span>
                      <span>{formatEur(row.revenue)}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </section>

          <section className="settings-block">
            <h2>Resumen por barbero (periodo activo)</h2>
            <div className="table-wrap">
              <table className="admin-table notebook-summary-table">
                <thead>
                  <tr>
                    <th>Barbero</th>
                    <th>Servicios</th>
                    <th>Efectivo</th>
                    <th>Tarjeta</th>
                    <th>Propinas</th>
                    <th>Total caja</th>
                  </tr>
                </thead>
                <tbody>
                  {notebookAnalytics?.byBarberSelected.length ? null : (
                    <tr>
                      <td colSpan={6} className="muted">
                        Sin datos para este periodo.
                      </td>
                    </tr>
                  )}
                  {notebookAnalytics?.byBarberSelected.map((row) => (
                    <tr key={row.barberId}>
                      <td>{row.barberName}</td>
                      <td>{row.total}</td>
                      <td>{formatEur(row.cashAmount)}</td>
                      <td>{formatEur(row.cardAmount)}</td>
                      <td>{formatEur(row.tips)}</td>
                      <td>{formatEur(row.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="settings-block">
            <h2>PIN de barberos</h2>
            <p className="muted tiny">Reset rápido al PIN por defecto: 1111.</p>
            <div className="notebook-pin-admin-list mt-4">
              {notebookBarbers.map((barber) => (
                <article key={barber.id} className="notebook-pin-admin-item">
                  <div>
                    <strong>{barber.name}</strong>
                    {!barber.active ? <p className="muted tiny">Inactivo</p> : null}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void resetBarberPin(barber.id)}
                    disabled={resettingPinBarberId === barber.id}
                  >
                    {resettingPinBarberId === barber.id ? "Reseteando..." : "Reset PIN"}
                  </button>
                </article>
              ))}
            </div>
            {notebookMessage ? <p className="form-success mt-4">{notebookMessage}</p> : null}
          </section>

          <section className="settings-block">
            <h2>Registros del periodo</h2>
            <p className="muted tiny mt-4">
              {filteredNotebookEntries.length} visibles de {notebookEntries.length} registros cargados.
            </p>

            <div className="notebook-record-toolbar mt-4">
              <input
                className="custom-input"
                value={notebookFilterQuery}
                onChange={(event) => setNotebookFilterQuery(event.target.value)}
                placeholder="Buscar por cliente, servicio, barbero o nota"
              />
              <select
                className="custom-input"
                value={notebookFilterBarberId}
                onChange={(event) => setNotebookFilterBarberId(event.target.value)}
              >
                <option value="all">Todos los barberos</option>
                {notebookBarbers.map((barber) => (
                  <option key={barber.id} value={barber.id}>
                    {barber.name}
                  </option>
                ))}
              </select>
              <select
                className="custom-input"
                value={notebookFilterPayment}
                onChange={(event) => {
                  const value = event.target.value;
                  setNotebookFilterPayment(value === "cash" || value === "card" ? value : "all");
                }}
              >
                <option value="all">Todos los pagos</option>
                <option value="cash">Efectivo</option>
                <option value="card">Tarjeta</option>
              </select>
              <select
                className="custom-input"
                value={notebookSort}
                onChange={(event) => setNotebookSort(event.target.value as NotebookSortKey)}
              >
                <option value="newest">Orden: más recientes</option>
                <option value="oldest">Orden: más antiguos</option>
                <option value="amount-desc">Orden: más facturación</option>
                <option value="tip-desc">Orden: más propina</option>
                <option value="barber">Orden: barbero</option>
                <option value="service">Orden: servicio</option>
              </select>
            </div>

            {editingNotebookEntry ? (
              <form className="notebook-admin-edit-card mt-4" onSubmit={saveNotebookEntry}>
                <div className="notebook-admin-edit-grid">
                  <label>
                    Fecha
                    <input
                      type="date"
                      className="custom-input"
                      value={editingNotebookEntry.appointmentDate}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, appointmentDate: event.target.value } : current,
                        )
                      }
                      required
                    />
                  </label>
                  <label>
                    Hora
                    <input
                      type="time"
                      step={300}
                      className="custom-input"
                      value={editingNotebookEntry.startTime}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, startTime: event.target.value } : current,
                        )
                      }
                      required
                    />
                  </label>
                  <label>
                    Barbero
                    <select
                      className="custom-input"
                      value={editingNotebookEntry.barberId}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, barberId: event.target.value } : current,
                        )
                      }
                    >
                      {notebookBarbers.map((barber) => (
                        <option key={barber.id} value={barber.id}>
                          {barber.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Servicio
                    <select
                      className="custom-input"
                      value={editingNotebookEntry.serviceId}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, serviceId: event.target.value } : current,
                        )
                      }
                    >
                      {services.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Extra
                    <select
                      className="custom-input"
                      value={editingNotebookEntry.extraServiceId}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, extraServiceId: event.target.value } : current,
                        )
                      }
                    >
                      <option value="">Sin extra</option>
                      {extraServices.map((extra) => (
                        <option key={extra.id} value={extra.id}>
                          {extra.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cliente
                    <input
                      className="custom-input"
                      value={editingNotebookEntry.customerName}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, customerName: event.target.value } : current,
                        )
                      }
                      placeholder="Sin nombre"
                    />
                  </label>
                  <label>
                    Teléfono
                    <input
                      className="custom-input"
                      value={editingNotebookEntry.customerPhone}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, customerPhone: event.target.value } : current,
                        )
                      }
                      placeholder="Opcional"
                    />
                  </label>
                  <label>
                    Propina
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className="custom-input"
                      value={editingNotebookEntry.tipEur}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, tipEur: sanitizeDecimalInput(event.target.value) } : current,
                        )
                      }
                      onBlur={() =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, tipEur: normalizeDecimalInput(current.tipEur) } : current,
                        )
                      }
                    />
                  </label>
                  <label>
                    Pago
                    <select
                      className="custom-input"
                      value={editingNotebookEntry.paymentMethod}
                      onChange={(event) => {
                        const paymentMethod = event.target.value === "card" ? "card" : "cash";
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, paymentMethod } : current,
                        );
                      }}
                    >
                      <option value="cash">Efectivo</option>
                      <option value="card">Tarjeta</option>
                    </select>
                  </label>
                  <label className="notebook-admin-edit-span-2">
                    Notas
                    <textarea
                      className="contact-textarea"
                      value={editingNotebookEntry.notes}
                      onChange={(event) =>
                        setEditingNotebookEntry((current) =>
                          current ? { ...current, notes: event.target.value } : current,
                        )
                      }
                      placeholder="Opcional"
                    />
                  </label>
                </div>
                <div className="notebook-log-actions mt-4">
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingNotebookEntry}>
                    {savingNotebookEntry ? "Guardando..." : "Guardar cambios"}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={cancelEditingNotebookEntry}>
                    Cancelar
                  </button>
                </div>
              </form>
            ) : null}

            <div className="table-wrap">
              <table className="admin-table notebook-records-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Hora</th>
                    <th>Barbero</th>
                    <th>Cliente</th>
                    <th>Servicio</th>
                    <th>Importe</th>
                    <th>Pago</th>
                    <th>Propina</th>
                    <th>Pagado</th>
                    <th>Notas</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredNotebookEntries.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="muted">
                        Sin registros que coincidan con este filtro.
                      </td>
                    </tr>
                  ) : null}
                  {filteredNotebookEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.appointmentDate}</td>
                      <td>{minuteToTime(entry.startMinute)}</td>
                      <td>{entry.barberName}</td>
                      <td>{entry.customerName}</td>
                      <td>
                        {entry.serviceName}
                        {entry.extraServiceName ? ` + ${entry.extraServiceName}` : ""}
                      </td>
                      <td>{formatEur(entry.subtotalEur)}</td>
                      <td>{entry.paymentMethod === "cash" ? "Efectivo" : "Tarjeta"}</td>
                      <td>{formatEur(entry.tipEur)}</td>
                      <td>{formatEur(entry.totalPaidEur)}</td>
                      <td>{entry.notes || "-"}</td>
                      <td>
                        <div className="table-row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => startEditingNotebookEntry(entry)}
                            disabled={savingNotebookEntry || deletingNotebookEntryId === entry.id}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void deleteNotebookEntryAsAdmin(entry.id)}
                            disabled={savingNotebookEntry || deletingNotebookEntryId === entry.id}
                          >
                            {deletingNotebookEntryId === entry.id ? "Borrando..." : "Borrar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {activeTab === "config" ? (
        <div className="settings-grid mt-4">
          <section className="settings-block">
            <h2>Barberos</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Rol</th>
                    <th>Orden</th>
                    <th>Activo</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {barbers.map((barber, index) => (
                    <tr
                      key={barber.id}
                      draggable
                      className={dragBarberIndex === index ? "draggable-row dragging" : "draggable-row"}
                      onDragStart={() => setDragBarberIndex(index)}
                      onDragEnd={() => setDragBarberIndex(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragBarberIndex === null) {
                          return;
                        }
                        reorderBarbers(dragBarberIndex, index);
                        setDragBarberIndex(null);
                      }}
                    >
                      <td>
                        <input
                          className="custom-input"
                          value={barber.name}
                          onChange={(event) => {
                            setBarbers((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                name: event.target.value,
                                slug: slugify(event.target.value),
                              };
                              return normalizeBarberOrder(next);
                            });
                          }}
                          placeholder="Nombre"
                        />
                      </td>
                      <td>
                        <input
                          className="custom-input"
                          value={barber.role}
                          onChange={(event) => {
                            setBarbers((current) => {
                              const next = [...current];
                              next[index] = { ...next[index], role: event.target.value };
                              return normalizeBarberOrder(next);
                            });
                          }}
                          placeholder="Rol"
                        />
                      </td>
                      <td>
                        <strong>{index + 1}</strong>
                      </td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={barber.active}
                            onChange={(event) => {
                              setBarbers((current) => {
                                const next = [...current];
                                next[index] = { ...next[index], active: event.target.checked };
                                return normalizeBarberOrder(next);
                              });
                            }}
                          />
                          Activo
                        </label>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setBarbers((current) => normalizeBarberOrder(current.filter((_, idx) => idx !== index)))}
                          disabled={barbers.length <= 1}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBarbers((current) =>
                  normalizeBarberOrder([
                    ...current,
                    {
                      id: randomId("barber"),
                      slug: "nuevo-barbero",
                      name: "Nuevo",
                      role: "Barbero",
                      active: true,
                      sortOrder: current.length + 1,
                    },
                  ]),
                )
              }
            >
              Añadir barbero
            </button>
          </section>

          <section className="settings-block">
            <h2>Servicios</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Servicio</th>
                    <th>Duración (min)</th>
                    <th>Precio (€)</th>
                    <th>VIP</th>
                    <th>Orden</th>
                    <th>Activo</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((service, index) => (
                    <tr
                      key={service.id}
                      draggable
                      className={dragServiceIndex === index ? "draggable-row dragging" : "draggable-row"}
                      onDragStart={() => setDragServiceIndex(index)}
                      onDragEnd={() => setDragServiceIndex(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragServiceIndex === null) {
                          return;
                        }
                        reorderServices(dragServiceIndex, index);
                        setDragServiceIndex(null);
                      }}
                    >
                      <td>
                        <input
                          className="custom-input"
                          value={service.name}
                          onChange={(event) => {
                            setServices((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                name: event.target.value,
                                slug: slugify(event.target.value),
                              };
                              return normalizeServiceOrder(next);
                            });
                          }}
                          placeholder="Servicio"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="custom-input"
                          value={service.durationMinutes}
                          onChange={(event) => {
                            setServices((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                durationMinutes: Math.max(5, Number(event.target.value || 0)),
                              };
                              return normalizeServiceOrder(next);
                            });
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          className="custom-input"
                          value={service.priceEur}
                          onChange={(event) => {
                            setServices((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                priceEur: Math.max(0, Number(event.target.value || 0)),
                              };
                              return normalizeServiceOrder(next);
                            });
                          }}
                        />
                      </td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={service.isVip}
                            onChange={(event) => {
                              setServices((current) => {
                                const next = [...current];
                                next[index] = {
                                  ...next[index],
                                  isVip: event.target.checked,
                                };
                                return normalizeServiceOrder(next);
                              });
                            }}
                          />
                          VIP
                        </label>
                      </td>
                      <td>
                        <strong>{index + 1}</strong>
                      </td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={service.active}
                            onChange={(event) => {
                              setServices((current) => {
                                const next = [...current];
                                next[index] = { ...next[index], active: event.target.checked };
                                return normalizeServiceOrder(next);
                              });
                            }}
                          />
                          Activo
                        </label>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setServices((current) => normalizeServiceOrder(current.filter((_, idx) => idx !== index)))}
                          disabled={services.length <= 1}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setServices((current) =>
                  normalizeServiceOrder([
                    ...current,
                    {
                      id: randomId("svc"),
                      slug: "nuevo-servicio",
                      name: "Nuevo servicio",
                      durationMinutes: 30,
                      priceEur: 0,
                      isVip: false,
                      active: true,
                      sortOrder: current.length + 1,
                    },
                  ]),
                )
              }
            >
              Añadir servicio
            </button>
          </section>

          <section className="settings-block">
            <h2>Servicios Extra</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Extra</th>
                    <th>Precio (€)</th>
                    <th>Orden</th>
                    <th>Activo</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {extraServices.map((service, index) => (
                    <tr
                      key={service.id}
                      draggable
                      className={dragExtraServiceIndex === index ? "draggable-row dragging" : "draggable-row"}
                      onDragStart={() => setDragExtraServiceIndex(index)}
                      onDragEnd={() => setDragExtraServiceIndex(null)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragExtraServiceIndex === null) {
                          return;
                        }
                        reorderExtraServices(dragExtraServiceIndex, index);
                        setDragExtraServiceIndex(null);
                      }}
                    >
                      <td>
                        <input
                          className="custom-input"
                          value={service.name}
                          onChange={(event) => {
                            setExtraServices((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                name: event.target.value,
                                slug: slugify(event.target.value),
                              };
                              return normalizeExtraServiceOrder(next);
                            });
                          }}
                          placeholder="Servicio extra"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          className="custom-input"
                          value={service.priceEur}
                          onChange={(event) => {
                            setExtraServices((current) => {
                              const next = [...current];
                              next[index] = {
                                ...next[index],
                                priceEur: Math.max(0, Number(event.target.value || 0)),
                              };
                              return normalizeExtraServiceOrder(next);
                            });
                          }}
                        />
                      </td>
                      <td>
                        <strong>{index + 1}</strong>
                      </td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={service.active}
                            onChange={(event) => {
                              setExtraServices((current) => {
                                const next = [...current];
                                next[index] = { ...next[index], active: event.target.checked };
                                return normalizeExtraServiceOrder(next);
                              });
                            }}
                          />
                          Activo
                        </label>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setExtraServices((current) =>
                              normalizeExtraServiceOrder(current.filter((_, idx) => idx !== index)),
                            )
                          }
                          disabled={extraServices.length <= 1}
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setExtraServices((current) =>
                  normalizeExtraServiceOrder([
                    ...current,
                    {
                      id: randomId("extra"),
                      slug: "nuevo-extra",
                      name: "Nuevo extra",
                      priceEur: 0,
                      active: true,
                      sortOrder: current.length + 1,
                    },
                  ]),
                )
              }
            >
              Añadir servicio extra
            </button>
          </section>

          <section className="settings-block">
            <h2>Horario semanal</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Día</th>
                    <th>Abierto</th>
                    <th>Apertura</th>
                    <th>Cierre</th>
                  </tr>
                </thead>
                <tbody>
                  {businessHours.map((day, index) => (
                    <tr key={day.dayOfWeek}>
                      <td>{weekdayLabels[day.dayOfWeek]}</td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={day.isOpen}
                            onChange={(event) => {
                              const next = [...businessHours];
                              next[index] = { ...next[index], isOpen: event.target.checked };
                              setBusinessHours(next);
                            }}
                          />
                          Sí
                        </label>
                      </td>
                      <td>
                        <input
                          type="time"
                          className="custom-input"
                          value={minuteToTime(day.openMinute)}
                          onChange={(event) => {
                            const next = [...businessHours];
                            next[index] = { ...next[index], openMinute: timeToMinute(event.target.value) };
                            setBusinessHours(next);
                          }}
                          disabled={!day.isOpen}
                        />
                      </td>
                      <td>
                        <input
                          type="time"
                          className="custom-input"
                          value={minuteToTime(day.closeMinute)}
                          onChange={(event) => {
                            const next = [...businessHours];
                            next[index] = { ...next[index], closeMinute: timeToMinute(event.target.value) };
                            setBusinessHours(next);
                          }}
                          disabled={!day.isOpen}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="settings-block">
            <h2>Festivos y excepciones</h2>
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Etiqueta</th>
                    <th>Cerrado</th>
                    <th>Apertura</th>
                    <th>Cierre</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {holidays.map((holiday, index) => (
                    <tr key={holiday.date + String(index)}>
                      <td>
                        <input
                          type="date"
                          className="custom-input"
                          value={holiday.date}
                          onChange={(event) => {
                            const next = [...holidays];
                            next[index] = { ...next[index], date: event.target.value };
                            setHolidays(next);
                          }}
                        />
                      </td>
                      <td>
                        <input
                          className="custom-input"
                          value={holiday.label}
                          onChange={(event) => {
                            const next = [...holidays];
                            next[index] = { ...next[index], label: event.target.value };
                            setHolidays(next);
                          }}
                          placeholder="Etiqueta"
                        />
                      </td>
                      <td>
                        <label className="inline-check">
                          <input
                            type="checkbox"
                            checked={holiday.isClosed}
                            onChange={(event) => {
                              const next = [...holidays];
                              next[index] = { ...next[index], isClosed: event.target.checked };
                              setHolidays(next);
                            }}
                          />
                          Sí
                        </label>
                      </td>
                      <td>
                        <input
                          type="time"
                          className="custom-input"
                          value={minuteToTime(holiday.openMinute)}
                          onChange={(event) => {
                            const next = [...holidays];
                            next[index] = { ...next[index], openMinute: timeToMinute(event.target.value) };
                            setHolidays(next);
                          }}
                          disabled={holiday.isClosed}
                        />
                      </td>
                      <td>
                        <input
                          type="time"
                          className="custom-input"
                          value={minuteToTime(holiday.closeMinute)}
                          onChange={(event) => {
                            const next = [...holidays];
                            next[index] = { ...next[index], closeMinute: timeToMinute(event.target.value) };
                            setHolidays(next);
                          }}
                          disabled={holiday.isClosed}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setHolidays((current) => current.filter((_, idx) => idx !== index))}
                        >
                          Quitar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setHolidays((current) => [
                  ...current,
                  {
                    date: getTodayInMadrid(),
                    label: "Festivo",
                    isClosed: true,
                    openMinute: 600,
                    closeMinute: 1200,
                  },
                ])
              }
            >
              Añadir festivo
            </button>
          </section>

          <section className="settings-block">
            <button type="button" className="btn btn-primary" onClick={() => void saveSettings()} disabled={saving}>
              {saving ? "Guardando..." : "Guardar configuración"}
            </button>
            {error ? <p className="error">{error}</p> : null}
            {success ? <p className="form-success">{success}</p> : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}
