"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getTodayInMadrid, minuteToTime } from "@/lib/time";
import type {
  Barber,
  ExtraService,
  NotebookEntry,
  NotebookReservationSuggestion,
  PaymentMethod,
  Service,
} from "@/lib/types";

type BootstrapResponse = {
  barbers: Barber[];
};

type NotebookSummary = {
  total: number;
  tips: number;
  cash: number;
  card: number;
  cashAmount: number;
  cardAmount: number;
  totalAmount: number;
};

type NotebookSchedule = {
  isClosed: boolean;
  isBeforeOpen: boolean;
  isPastClose: boolean;
  openMinute: number | null;
  closeMinute: number | null;
  minutesUntilClose: number | null;
};

type NotebookBootstrapResponse = {
  barberId: string;
  date: string;
  services: Service[];
  extraServices: ExtraService[];
  suggestions: NotebookReservationSuggestion[];
  entries: NotebookEntry[];
  analytics: {
    day: NotebookSummary;
    week: NotebookSummary;
    month: NotebookSummary;
    hourly: Array<{ hour: number; total: number }>;
    remainingReservations: number;
    upcomingReservations: NotebookReservationSuggestion[];
    schedule: NotebookSchedule;
  };
  nearbyDates: {
    prev: string;
    next: string;
  };
};

type LoginResponse = {
  barber: Barber;
  error?: string;
};

type MeResponse = {
  barber: Barber;
  error?: string;
};

type ApiErrorResponse = {
  error?: string;
};

type EditingEntryState = {
  id: string;
  serviceId: string;
  extraServiceId: string;
  startTime: string;
  customerName: string;
  customerPhone: string;
  tipEur: string;
  paymentMethod: PaymentMethod;
  notes: string;
};

const paymentMethodLabel: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
};

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

function safeError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") {
    return fallback;
  }

  const candidate = (data as ApiErrorResponse).error;
  return typeof candidate === "string" && candidate.trim().length > 0 ? candidate : fallback;
}

function addDays(isoDate: string, delta: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  value.setUTCDate(value.getUTCDate() + delta);
  return value.toISOString().slice(0, 10);
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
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
  const rounded = roundCurrency(value);
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/0$/, "");
}

function normalizeDecimalInput(value: string): string {
  const normalized = Math.max(0, parseDecimalInput(value));
  return formatDecimalForInput(normalized);
}

function formatEur(value: number): string {
  return `${value.toFixed(2)} €`;
}

function formatMinuteDuration(value: number): string {
  if (value <= 0) {
    return "0 min";
  }

  const hours = Math.floor(value / 60);
  const minutes = value % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours} h ${minutes} min`;
  }
  if (hours > 0) {
    return `${hours} h`;
  }
  return `${minutes} min`;
}

export function NotebookDashboard() {
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [me, setMe] = useState<Barber | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [selectedBarberId, setSelectedBarberId] = useState("");
  const [pin, setPin] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [date, setDate] = useState(getTodayInMadrid());
  const [loadingNotebook, setLoadingNotebook] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [extraServices, setExtraServices] = useState<ExtraService[]>([]);
  const [suggestions, setSuggestions] = useState<NotebookReservationSuggestion[]>([]);
  const [entries, setEntries] = useState<NotebookEntry[]>([]);
  const [analytics, setAnalytics] = useState<NotebookBootstrapResponse["analytics"] | null>(null);

  const [reservationId, setReservationId] = useState<string>("");
  const [serviceId, setServiceId] = useState<string>("");
  const [extraServiceId, setExtraServiceId] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [tipEur, setTipEur] = useState<string>("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState<string>("");
  const [savingEntry, setSavingEntry] = useState(false);
  const [entryFeedback, setEntryFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingEntry, setEditingEntry] = useState<EditingEntryState | null>(null);
  const [savingEditedEntry, setSavingEditedEntry] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const submittingEntryRef = useRef(false);

  const tipPresets = useMemo(() => [0, 1, 2, 3, 4, 5, 10], []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setError("");
      try {
        const [bootstrapResponse, meResponse] = await Promise.all([
          fetch("/api/bootstrap", { cache: "no-store" }),
          fetch("/api/notebook/me", { cache: "no-store" }),
        ]);

        if (bootstrapResponse.ok) {
          const bootstrapData = (await bootstrapResponse.json()) as BootstrapResponse;
          if (!cancelled) {
            setBarbers(bootstrapData.barbers);
            setSelectedBarberId((current) => current || bootstrapData.barbers[0]?.id || "");
          }
        }

        if (meResponse.ok) {
          const meData = (await meResponse.json()) as MeResponse;
          if (!cancelled) {
            setMe(meData.barber);
          }
        }
      } catch {
        if (!cancelled) {
          setError("No se pudo cargar notebook.");
        }
      } finally {
        if (!cancelled) {
          setAuthChecked(true);
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, []);

  async function loadNotebook(targetDate: string) {
    setLoadingNotebook(true);
    setError("");

    try {
      const params = new URLSearchParams({ date: targetDate });
      const response = await fetch(`/api/notebook/bootstrap?${params.toString()}`, { cache: "no-store" });
      const data = (await response.json()) as NotebookBootstrapResponse & ApiErrorResponse;

      if (response.status === 401) {
        setMe(null);
        throw new Error("Sesión expirada. Vuelve a entrar.");
      }

      if (!response.ok) {
        throw new Error(safeError(data, "No se pudo cargar notebook."));
      }

      setDate(data.date);
      setServices(data.services);
      setExtraServices(data.extraServices);
      setSuggestions(data.suggestions);
      setEntries(data.entries);
      setEditingEntry((current) =>
        current && data.entries.some((entry) => entry.id === current.id)
          ? current
          : null,
      );
      setAnalytics(data.analytics);
      setServiceId((current) =>
        current && data.services.some((service) => service.id === current) ? current : data.services[0]?.id || "",
      );
      setExtraServiceId((current) =>
        current && data.extraServices.some((extraService) => extraService.id === current) ? current : "",
      );
      setReservationId((current) =>
        current && data.suggestions.some((item) => item.reservationId === current) ? current : "",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error de carga.");
    } finally {
      setLoadingNotebook(false);
    }
  }

  useEffect(() => {
    if (!me) {
      return;
    }

    void loadNotebook(getTodayInMadrid());
  }, [me]);

  const selectedReservation = useMemo(
    () => suggestions.find((item) => item.reservationId === reservationId) ?? null,
    [suggestions, reservationId],
  );
  const selectedService = useMemo(
    () => services.find((service) => service.id === serviceId) ?? null,
    [services, serviceId],
  );
  const selectedExtraService = useMemo(
    () => extraServices.find((extraService) => extraService.id === extraServiceId) ?? null,
    [extraServices, extraServiceId],
  );
  const tipValue = useMemo(() => {
    const numeric = parseDecimalInput(tipEur || "0");
    if (!Number.isFinite(numeric)) {
      return 0;
    }
    return Math.max(0, roundCurrency(numeric));
  }, [tipEur]);
  const serviceAmount = selectedService?.priceEur ?? 0;
  const extraAmount = selectedExtraService?.priceEur ?? 0;
  const subtotalAmount = roundCurrency(serviceAmount + extraAmount);
  const totalAmount = roundCurrency(subtotalAmount + tipValue);
  const canSubmitEntry = Boolean(selectedReservation || (serviceId && startTime));

  const selectedDateLabel = useMemo(
    () => FULL_DATE_FORMATTER.format(new Date(`${date}T12:00:00Z`)),
    [date],
  );
  const isViewingToday = date === getTodayInMadrid();
  const nextUpcomingReservation = useMemo(
    () => analytics?.upcomingReservations[0] ?? null,
    [analytics],
  );
  const closingSummary = useMemo(() => {
    const schedule = analytics?.schedule;
    if (!schedule) {
      return {
        value: "—",
        detail: "Sin horario cargado.",
      };
    }

    if (schedule.isClosed || schedule.closeMinute === null) {
      return {
        value: "Cerrado",
        detail: "No hay horario disponible para este día.",
      };
    }

    const closeLabel = minuteToTime(schedule.closeMinute);
    if (schedule.isPastClose) {
      return {
        value: closeLabel,
        detail: "El turno de hoy ya terminó.",
      };
    }

    if (schedule.isBeforeOpen && schedule.openMinute !== null) {
      return {
        value: closeLabel,
        detail: `Abre a las ${minuteToTime(schedule.openMinute)}.`,
      };
    }

    if (schedule.minutesUntilClose !== null) {
      return {
        value: closeLabel,
        detail: `Quedan ${formatMinuteDuration(schedule.minutesUntilClose)} para cerrar.`,
      };
    }

    return {
      value: closeLabel,
      detail:
        schedule.openMinute !== null
          ? `Horario ${minuteToTime(schedule.openMinute)} - ${closeLabel}.`
          : `Cierra a las ${closeLabel}.`,
    };
  }, [analytics]);
  function pushDigit(digit: string) {
    setPin((current) => {
      if (current.length >= 4) {
        return current;
      }
      return `${current}${digit}`;
    });
  }

  function removeDigit() {
    setPin((current) => current.slice(0, -1));
  }

  async function login() {
    if (!selectedBarberId) {
      setError("Selecciona un barbero.");
      return;
    }

    if (pin.length !== 4) {
      setError("El PIN debe tener 4 dígitos.");
      return;
    }

    setLoggingIn(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/notebook/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barberId: selectedBarberId,
          pin,
        }),
      });

      const data = (await response.json()) as LoginResponse;
      if (!response.ok || !data.barber) {
        if (response.status === 401) {
          setPin("");
        }
        throw new Error(safeError(data, "No se pudo iniciar sesión."));
      }

      setMe(data.barber);
      setPin("");
      setSuccess("Sesión iniciada.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error iniciando sesión.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    await fetch("/api/notebook/logout", { method: "POST" });
    setMe(null);
    setServices([]);
    setExtraServices([]);
    setSuggestions([]);
    setEntries([]);
    setAnalytics(null);
    setReservationId("");
    setSuccess("Sesión cerrada.");
  }

  async function changeDate(nextDate: string) {
    setDate(nextDate);
    setReservationId("");
    setCustomerName("");
    setCustomerPhone("");
    setStartTime("");
    setEntryFeedback(null);
    await loadNotebook(nextDate);
  }

  async function submitEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingEntryRef.current) {
      return;
    }

    setError("");
    setSuccess("");
    setEntryFeedback(null);

    if (!canSubmitEntry) {
      setEntryFeedback({ type: "error", message: "Selecciona servicio y hora antes de guardar." });
      return;
    }

    submittingEntryRef.current = true;
    setSavingEntry(true);

    try {
      const response = await fetch("/api/notebook/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: reservationId || undefined,
          serviceId: reservationId ? undefined : serviceId,
          extraServiceId: extraServiceId || undefined,
          date: reservationId ? undefined : date,
          startTime: reservationId ? undefined : startTime,
          customerName,
          customerPhone,
          tipEur: parseDecimalInput(tipEur || "0"),
          paymentMethod,
          notes,
        }),
      });

      const data = (await response.json()) as ApiErrorResponse;
      if (!response.ok) {
        throw new Error(safeError(data, "No se pudo guardar el registro."));
      }

      setReservationId("");
      setExtraServiceId("");
      setCustomerName("");
      setCustomerPhone("");
      setStartTime("");
      setTipEur("0");
      setNotes("");
      setEntryFeedback({
        type: "success",
        message: "Registro guardado. Lo verás abajo en Registros del día.",
      });

      await loadNotebook(date);
    } catch (cause) {
      setEntryFeedback({
        type: "error",
        message: cause instanceof Error ? cause.message : "No se pudo guardar el registro.",
      });
    } finally {
      setSavingEntry(false);
      submittingEntryRef.current = false;
    }
  }

  async function changePin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (newPin !== confirmPin) {
      setError("La confirmación de PIN no coincide.");
      return;
    }

    const response = await fetch("/api/notebook/change-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPin,
        newPin,
      }),
    });

    const data = (await response.json()) as ApiErrorResponse;
    if (!response.ok) {
      setError(safeError(data, "No se pudo cambiar el PIN."));
      return;
    }

    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setSuccess("PIN actualizado.");
  }

  function pickSuggestion(item: NotebookReservationSuggestion) {
    setReservationId(item.reservationId);
    setServiceId(item.serviceId);
    setStartTime(minuteToTime(item.startMinute));
    setCustomerName(item.customerName);
    setCustomerPhone(item.customerPhone);
  }

  function isServiceDisabled(): boolean {
    return Boolean(selectedReservation);
  }

  function startEditingEntry(entry: NotebookEntry) {
    setEditingEntry({
      id: entry.id,
      serviceId: entry.serviceId,
      extraServiceId: entry.extraServiceId ?? "",
      startTime: minuteToTime(entry.startMinute),
      customerName: entry.customerName,
      customerPhone: entry.customerPhone ?? "",
      tipEur: String(entry.tipEur),
      paymentMethod: entry.paymentMethod,
      notes: entry.notes ?? "",
    });
  }

  function cancelEditingEntry() {
    setEditingEntry(null);
  }

  async function saveEditedEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingEntry) {
      return;
    }

    setSavingEditedEntry(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/notebook/entries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: editingEntry.id,
          serviceId: editingEntry.serviceId,
          extraServiceId: editingEntry.extraServiceId || "",
          startTime: editingEntry.startTime,
          customerName: editingEntry.customerName,
          customerPhone: editingEntry.customerPhone,
          tipEur: parseDecimalInput(editingEntry.tipEur || "0"),
          paymentMethod: editingEntry.paymentMethod,
          notes: editingEntry.notes,
        }),
      });
      const data = (await response.json()) as ApiErrorResponse;

      if (!response.ok) {
        throw new Error(safeError(data, "No se pudo actualizar el registro."));
      }

      setSuccess("Registro actualizado.");
      setEditingEntry(null);
      await loadNotebook(date);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el registro.");
    } finally {
      setSavingEditedEntry(false);
    }
  }

  async function deleteEntry(entryId: string) {
    if (!isViewingToday) {
      return;
    }

    const confirmed = window.confirm("¿Seguro que quieres borrar este registro?");
    if (!confirmed) {
      return;
    }

    setDeletingEntryId(entryId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/notebook/entries", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId }),
      });
      const data = (await response.json()) as ApiErrorResponse;
      if (!response.ok) {
        throw new Error(safeError(data, "No se pudo borrar el registro."));
      }

      if (editingEntry?.id === entryId) {
        setEditingEntry(null);
      }
      setSuccess("Registro eliminado.");
      await loadNotebook(date);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo borrar el registro.");
    } finally {
      setDeletingEntryId(null);
    }
  }

  if (!authChecked) {
    return <section className="notebook-card">Cargando notebook...</section>;
  }

  if (!me) {
    return (
      <section className="notebook-card notebook-login-card">
        <details className="notebook-login-info">
          <summary aria-label="Información del PIN" title="Información del PIN">
            i
          </summary>
          <div className="notebook-login-info-popover">PIN inicial por defecto: 1111. Cámbialo al entrar.</div>
        </details>
        <h1>Notebook de Barberos</h1>
        <p>Selecciona tu nombre y desbloquea con tu PIN de 4 dígitos.</p>

        <div className="form-group mt-4">
          <label>Barbero</label>
          <div className="barber-selector">
            {barbers.map((barber) => (
              <button
                key={barber.id}
                type="button"
                className={selectedBarberId === barber.id ? "barber-pill active" : "barber-pill"}
                onClick={() => setSelectedBarberId(barber.id)}
              >
                <div className="barber-avatar">{barber.name.charAt(0).toUpperCase()}</div>
                <span className="barber-name">{barber.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="notebook-pin-box mt-4">
          <label>PIN</label>
          <div className="pin-dots" aria-live="polite">
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className={pin.length > index ? "dot filled" : "dot"} />
            ))}
          </div>

          <div className="pin-pad">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => (
              <button key={digit} type="button" onClick={() => pushDigit(digit)} disabled={loggingIn}>
                {digit}
              </button>
            ))}
            <button type="button" onClick={removeDigit} disabled={loggingIn}>
              Borrar
            </button>
            <button type="button" onClick={() => setPin("")} disabled={loggingIn}>
              Limpiar
            </button>
          </div>
        </div>

        <div className="notebook-login-actions mt-4">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void login()}
            disabled={loggingIn || pin.length !== 4}
          >
            {loggingIn ? "Entrando..." : "Entrar"}
          </button>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {success ? <p className="form-success">{success}</p> : null}
      </section>
    );
  }

  return (
    <section className="notebook-card">
      <header className="notebook-header">
        <div>
          <h1>Notebook · {me.name}</h1>
          <p>Registro rápido en formato táctil.</p>
        </div>
        <button type="button" className="ghost" onClick={() => void logout()}>
          Cerrar sesión
        </button>
      </header>

      <div className="notebook-date-controls mt-4">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void changeDate(addDays(date, -1))}>
          ← Día anterior
        </button>
        <input
          type="date"
          className="custom-input notebook-date-input"
          value={date}
          onChange={(event) => void changeDate(event.target.value)}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void changeDate(addDays(date, 1))}>
          Día siguiente →
        </button>
      </div>
      <p className="muted tiny mt-4">{selectedDateLabel}</p>

      {loadingNotebook ? <p className="muted tiny mt-4">Cargando datos del día...</p> : null}

      <div className="notebook-grid mt-4">
        <section className="settings-block">
          <h2>Registro</h2>
          <p className="muted tiny">Todo con botones, sin desplegables.</p>

          <div className="notebook-suggestions mt-4">
            {suggestions.length === 0 ? <p className="muted tiny">No hay reservas sugeridas para hoy.</p> : null}
            {suggestions.map((item) => (
              <button
                key={item.reservationId}
                type="button"
                className={reservationId === item.reservationId ? "touch-card active" : "touch-card"}
                onClick={() => pickSuggestion(item)}
              >
                <strong>
                  {minuteToTime(item.startMinute)} · {item.customerName}
                </strong>
                <span>{item.serviceName}</span>
              </button>
            ))}
          </div>

          <form onSubmit={submitEntry} className="mt-4">
            {selectedReservation ? (
              <div className="notebook-reservation-badge">
                Reserva vinculada: {selectedReservation.customerName} ({minuteToTime(selectedReservation.startMinute)})
                <button type="button" onClick={() => setReservationId("")}>
                  Quitar
                </button>
              </div>
            ) : null}

            <label className="mt-4">Servicio</label>
            <div className="touch-card-grid">
              {services.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  className={serviceId === service.id ? "touch-card active" : "touch-card"}
                  onClick={() => setServiceId(service.id)}
                  disabled={isServiceDisabled()}
                >
                  <strong>
                    {service.name}
                    {service.isVip ? " · VIP" : ""}
                  </strong>
                  <span>
                    {service.durationMinutes} min · {service.priceEur} €
                  </span>
                </button>
              ))}
            </div>

            <label className="mt-4">Servicio extra (opcional)</label>
            <div className="touch-inline-row">
              <button
                type="button"
                className={extraServiceId === "" ? "touch-chip active" : "touch-chip"}
                onClick={() => setExtraServiceId("")}
              >
                Sin extra
              </button>
              {extraServices.map((extra) => (
                <button
                  key={extra.id}
                  type="button"
                  className={extraServiceId === extra.id ? "touch-chip active" : "touch-chip"}
                  onClick={() => setExtraServiceId(extra.id)}
                >
                  {extra.name} ({extra.priceEur} €)
                </button>
              ))}
            </div>

            <label className="mt-4">Hora de cobro</label>
            <div className="notebook-time-row">
              <input
                type="time"
                step={300}
                className="custom-input notebook-time-input"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                disabled={isServiceDisabled()}
                required={!selectedReservation}
              />
              <span className="notebook-time-hint">Precisión de 5 minutos</span>
            </div>

            <label className="mt-4">Propina</label>
            <div className="touch-inline-row">
              {tipPresets.map((tip) => (
                <button
                  key={tip}
                  type="button"
                  className={Number(tipEur || "0") === tip ? "touch-chip active" : "touch-chip"}
                  onClick={() => setTipEur(String(tip))}
                >
                  {tip} €
                </button>
              ))}
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="custom-input notebook-tip-input"
                value={tipEur}
                onChange={(event) => setTipEur(sanitizeDecimalInput(event.target.value))}
                onBlur={() => setTipEur((current) => normalizeDecimalInput(current))}
                aria-label="Propina personalizada"
              />
            </div>

            <label className="mt-4">Pago</label>
            <div className="touch-card-grid payment-grid">
              <button
                type="button"
                className={paymentMethod === "cash" ? "touch-card active" : "touch-card"}
                onClick={() => setPaymentMethod("cash")}
              >
                <strong>Efectivo</strong>
              </button>
              <button
                type="button"
                className={paymentMethod === "card" ? "touch-card active" : "touch-card"}
                onClick={() => setPaymentMethod("card")}
              >
                <strong>Tarjeta</strong>
              </button>
            </div>

            <div className="notebook-preview mt-4">
              <strong>Preview cobro</strong>
              <small>Servicio: {serviceAmount.toFixed(2)} €</small>
              <small>Extra: {extraAmount.toFixed(2)} €</small>
              <small>Propina: {tipValue.toFixed(2)} €</small>
              <p className="notebook-preview-total">
                Total estimado: <span>{totalAmount.toFixed(2)} €</span>
              </p>
              {selectedReservation ? <small>Basado en la reserva seleccionada.</small> : null}
            </div>

            <details className="notebook-collapse mt-4">
              <summary>Datos opcionales</summary>
              <div className="notebook-form-grid mt-4">
                <label>
                  Nombre cliente (opcional)
                  <input
                    className="custom-input"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Opcional"
                    disabled={Boolean(selectedReservation)}
                  />
                </label>
                <label>
                  Teléfono (opcional)
                  <input
                    className="custom-input"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Opcional"
                    disabled={Boolean(selectedReservation)}
                  />
                </label>
                <label className="notebook-form-span-2">
                  Notas
                  <textarea
                    className="contact-textarea"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Opcional"
                  />
                </label>
              </div>
            </details>

            <button type="submit" className="btn btn-primary mt-4 btn-submit" disabled={!canSubmitEntry || savingEntry}>
              {savingEntry ? "Guardando..." : "Guardar registro"}
            </button>
            {entryFeedback ? (
              <p className={entryFeedback.type === "error" ? "form-error mt-3" : "form-success mt-3"}>
                {entryFeedback.message}
              </p>
            ) : null}
          </form>
        </section>

        <section className="settings-block">
          <h2>Resumen del día</h2>

          <div className="notebook-kpis mt-4">
            <article className="notebook-kpi">
              <h3>Hechos</h3>
              <p>{analytics?.day.total ?? 0}</p>
              <small>Servicios ya apuntados.</small>
            </article>
            <article className="notebook-kpi">
              <h3>Propinas</h3>
              <p>{formatEur(analytics?.day.tips ?? 0)}</p>
              <small>Resumen de hoy.</small>
            </article>
            <article className="notebook-kpi">
              <h3>Pendientes</h3>
              <p>{analytics?.remainingReservations ?? 0}</p>
              <small>Reservas que faltan por apuntar.</small>
            </article>
            <article className="notebook-kpi">
              <h3>Cierre</h3>
              <p>{closingSummary.value}</p>
              <small>{closingSummary.detail}</small>
            </article>
          </div>

          <section className="notebook-hourly mt-4">
            <h3>Siguientes citas</h3>
            {nextUpcomingReservation ? (
              <p className="muted tiny">
                Próxima: {minuteToTime(nextUpcomingReservation.startMinute)} · {nextUpcomingReservation.customerName}
              </p>
            ) : null}
            {analytics?.upcomingReservations.length ? (
              <div className="notebook-suggestions mt-4">
                {analytics.upcomingReservations.map((item) => (
                  <article key={item.reservationId} className="notebook-suggestion-card">
                    <div>
                      <strong>
                        {minuteToTime(item.startMinute)} · {item.customerName}
                      </strong>
                      <p>{item.serviceName}</p>
                    </div>
                    <span className="muted tiny">{item.customerPhone}</span>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted tiny mt-4">
                {(analytics?.remainingReservations ?? 0) > 0
                  ? "Quedan registros pendientes, pero ya no hay citas futuras en este día."
                  : "No quedan citas pendientes para este día."}
              </p>
            )}
          </section>

          <div className="notebook-hourly mt-4">
            <h3>Servicios por hora</h3>
            {analytics && analytics.hourly.length === 0 ? <p className="muted tiny">Sin registros en este día.</p> : null}
            <div className="notebook-metric-list">
              {analytics?.hourly.map((row) => (
                <div key={row.hour} className="notebook-metric-row">
                  <strong>{String(row.hour).padStart(2, "0")}:00</strong>
                  <span>
                    {row.total} {row.total === 1 ? "servicio" : "servicios"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <details className="notebook-collapse mt-8">
            <summary>Seguridad: cambiar PIN</summary>
            <form onSubmit={changePin} className="mt-4 notebook-pin-form-grid">
              <input
                type="password"
                className="custom-input"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                value={currentPin}
                onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="PIN actual"
                required
              />
              <input
                type="password"
                className="custom-input"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                value={newPin}
                onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Nuevo PIN"
                required
              />
              <input
                type="password"
                className="custom-input"
                maxLength={4}
                inputMode="numeric"
                pattern="[0-9]*"
                value={confirmPin}
                onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Confirmar PIN"
                required
              />
              <button type="submit" className="btn btn-secondary btn-sm notebook-form-span-2">
                Actualizar PIN
              </button>
            </form>
          </details>
        </section>
      </div>

      <section className="settings-block mt-4">
        <h2>Registros del día</h2>
        {!isViewingToday ? (
          <p className="muted tiny">Solo los registros de hoy ({getTodayInMadrid()}) se pueden editar o borrar.</p>
        ) : null}
        <div className="notebook-log-list">
          {entries.length === 0 ? <p className="muted">Sin registros en este día.</p> : null}
          {entries.map((entry) => (
            <article key={entry.id} className="notebook-log-card">
              <div className="notebook-log-head">
                <strong>
                  {minuteToTime(entry.startMinute)} · {entry.customerName}
                </strong>
                <span>{paymentMethodLabel[entry.paymentMethod]}</span>
              </div>
              <p>
                {entry.serviceName}
                {entry.extraServiceName ? ` + ${entry.extraServiceName}` : ""}
              </p>
              <div className="notebook-log-formula">
                <span>{formatEur(entry.servicePriceEur)} servicio</span>
                {entry.extraServiceName ? (
                  <>
                    <span>+</span>
                    <span>{formatEur(entry.extraServicePriceEur)} extra</span>
                  </>
                ) : null}
                <span>=</span>
                {entry.tipEur > 0 ? (
                  <>
                    <strong>{formatEur(entry.subtotalEur)} caja</strong>
                    <span>+</span>
                    <span>{formatEur(entry.tipEur)} propina</span>
                    <span>=</span>
                    <strong>{formatEur(entry.totalPaidEur)} pagó</strong>
                  </>
                ) : (
                  <strong>{formatEur(entry.totalPaidEur)} pagó</strong>
                )}
              </div>
              {entry.notes ? <small className="notebook-log-note">Notas: {entry.notes}</small> : null}

              {isViewingToday ? (
                <div className="notebook-log-actions mt-4">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => startEditingEntry(entry)}
                    disabled={savingEditedEntry || deletingEntryId === entry.id}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void deleteEntry(entry.id)}
                    disabled={savingEditedEntry || deletingEntryId === entry.id}
                  >
                    {deletingEntryId === entry.id ? "Borrando..." : "Borrar"}
                  </button>
                </div>
              ) : null}

              {editingEntry?.id === entry.id ? (
                <form className="notebook-edit-form mt-4" onSubmit={saveEditedEntry}>
                  <label>
                    Hora
                    <input
                      type="time"
                      step={300}
                      className="custom-input"
                      value={editingEntry.startTime}
                      onChange={(event) =>
                        setEditingEntry((current) =>
                          current ? { ...current, startTime: event.target.value } : current,
                        )
                      }
                      required
                    />
                  </label>
                  <label>
                    Servicio
                    <select
                      className="custom-input"
                      value={editingEntry.serviceId}
                      onChange={(event) =>
                        setEditingEntry((current) =>
                          current ? { ...current, serviceId: event.target.value } : current,
                        )
                      }
                    >
                      {services.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.isVip ? "VIP · " : ""}
                          {service.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Extra
                    <select
                      className="custom-input"
                      value={editingEntry.extraServiceId}
                      onChange={(event) =>
                        setEditingEntry((current) =>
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
                    Nombre cliente
                    <input
                      className="custom-input"
                      value={editingEntry.customerName}
                      onChange={(event) =>
                        setEditingEntry((current) =>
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
                      value={editingEntry.customerPhone}
                      onChange={(event) =>
                        setEditingEntry((current) =>
                          current ? { ...current, customerPhone: event.target.value } : current,
                        )
                      }
                      placeholder="Opcional"
                    />
                  </label>
                  <label>
                    Propina (€)
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      className="custom-input"
                      value={editingEntry.tipEur}
                      onChange={(event) =>
                        setEditingEntry((current) =>
                          current ? { ...current, tipEur: sanitizeDecimalInput(event.target.value) } : current,
                        )
                      }
                      onBlur={() =>
                        setEditingEntry((current) =>
                          current ? { ...current, tipEur: normalizeDecimalInput(current.tipEur) } : current,
                        )
                      }
                    />
                  </label>
                  <label className="notebook-form-span-2">
                    Notas
                    <textarea
                      className="contact-textarea"
                      value={editingEntry.notes}
                      onChange={(event) =>
                        setEditingEntry((current) =>
                          current ? { ...current, notes: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                  <div className="touch-card-grid payment-grid notebook-form-span-2">
                    <button
                      type="button"
                      className={editingEntry.paymentMethod === "cash" ? "touch-card active" : "touch-card"}
                      onClick={() =>
                        setEditingEntry((current) =>
                          current ? { ...current, paymentMethod: "cash" } : current,
                        )
                      }
                    >
                      <strong>Efectivo</strong>
                    </button>
                    <button
                      type="button"
                      className={editingEntry.paymentMethod === "card" ? "touch-card active" : "touch-card"}
                      onClick={() =>
                        setEditingEntry((current) =>
                          current ? { ...current, paymentMethod: "card" } : current,
                        )
                      }
                    >
                      <strong>Tarjeta</strong>
                    </button>
                  </div>
                  <div className="notebook-log-actions notebook-form-span-2">
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingEditedEntry}>
                      {savingEditedEntry ? "Guardando..." : "Guardar cambios"}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={cancelEditingEntry}>
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      {error ? <p className="error mt-4">{error}</p> : null}
      {success ? <p className="form-success mt-4">{success}</p> : null}
    </section>
  );
}
