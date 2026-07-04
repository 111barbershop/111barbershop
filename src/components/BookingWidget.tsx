"use client";

import { useEffect, useMemo, useState } from "react";
import { getTodayInMadrid, minuteToTime } from "@/lib/time";
import type { AvailabilitySlotState, Barber, Service } from "@/lib/types";

type BootstrapResponse = {
  barbers: Barber[];
  services: Service[];
};

type AvailabilityResponse = {
  slots: Array<{ startMinute: number; endMinute: number; label: string }>;
  slotStates?: AvailabilitySlotState[];
  workingWindow?: { startMinute: number; endMinute: number } | null;
  error?: string;
};

type ReservationResponse = {
  reservation: {
    id: string;
    date: string;
    time: string;
    endTime: string;
    barberName: string;
    serviceName: string;
    customerName: string;
    googleCalendarUrl: string;
  };
  error?: string;
};

type BookingWidgetProps = {
  selectedServiceId?: string;
  onServiceChange?: (serviceId: string) => void;
};

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  timeZone: "Europe/Madrid",
});

const DAY_FORMATTER = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Madrid",
});

function buildNextDates(count: number): string[] {
  const items: string[] = [];
  const [year, month, day] = getTodayInMadrid().split("-").map(Number);
  const baseDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

  for (let offset = 0; offset < count; offset += 1) {
    const date = new Date(baseDate);
    date.setUTCDate(baseDate.getUTCDate() + offset);
    const isoDate = date.toISOString().slice(0, 10);
    items.push(isoDate);
  }

  return items;
}

function displayDatePill(isoDate: string): { dayName: string; dayNum: string } {
  const date = new Date(`${isoDate}T12:00:00Z`);
  return {
    dayName: WEEKDAY_FORMATTER.format(date).replace(".", "").toUpperCase(),
    dayNum: DAY_FORMATTER.format(date),
  };
}

export function BookingWidget(props: BookingWidgetProps) {
  const { selectedServiceId: selectedServiceIdProp, onServiceChange } = props;

  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<Service[]>([]);

  const [selectedBarberId, setSelectedBarberId] = useState<string>("");
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(getTodayInMadrid());
  const [slotStates, setSlotStates] = useState<AvailabilitySlotState[]>([]);
  const [selectedTime, setSelectedTime] = useState<string>("");

  const [customerName, setCustomerName] = useState<string>("");
  const [customerLastName, setCustomerLastName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const [loadingBootstrap, setLoadingBootstrap] = useState<boolean>(true);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [successReservation, setSuccessReservation] = useState<ReservationResponse["reservation"] | null>(null);
  const [calendarUrl, setCalendarUrl] = useState<string>("");
  const dateOptions = useMemo(() => buildNextDates(21), []);

  const selectedService = useMemo(
    () => services.find((service) => service.id === selectedServiceId) ?? null,
    [services, selectedServiceId],
  );

  const selectedBarber = useMemo(
    () => barbers.find((barber) => barber.id === selectedBarberId) ?? null,
    [barbers, selectedBarberId],
  );

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setLoadingBootstrap(true);
      setError("");
      setSuccessReservation(null);

      try {
        const response = await fetch("/api/bootstrap", { cache: "no-store" });
        if (!response.ok) {
          throw new Error("No se pudo cargar la configuración inicial.");
        }

        const data = (await response.json()) as BootstrapResponse;
        if (cancelled) {
          return;
        }

        setBarbers(data.barbers);
        setServices(data.services);
        setSelectedBarberId(data.barbers[0]?.id ?? "");
        setSelectedServiceId((current) => current || data.services[0]?.id || "");
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Error cargando datos.");
        }
      } finally {
        if (!cancelled) {
          setLoadingBootstrap(false);
        }
      }
    }

    void run();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSelectedTime("");

    if (!selectedBarberId || !selectedServiceId || !selectedDate) {
      return;
    }

    const controller = new AbortController();

    async function run() {
      setLoadingSlots(true);
      setError("");

      try {
        const params = new URLSearchParams({
          barberId: selectedBarberId,
          serviceId: selectedServiceId,
          date: selectedDate,
        });

        const response = await fetch(`/api/availability?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        const data = (await response.json()) as AvailabilityResponse;
        if (!response.ok) {
          throw new Error(data.error || "No se pudo cargar disponibilidad.");
        }

        setSlotStates(
          data.slotStates ??
            data.slots.map((slot) => ({
              ...slot,
              status: "available" as const,
            })),
        );
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") {
          return;
        }
        setError(cause instanceof Error ? cause.message : "Error cargando horarios.");
        setSlotStates([]);
      } finally {
        setLoadingSlots(false);
      }
    }

    void run();

    return () => {
      controller.abort();
    };
  }, [selectedBarberId, selectedServiceId, selectedDate]);

  useEffect(() => {
    if (selectedServiceIdProp && selectedServiceIdProp !== selectedServiceId) {
      setSelectedServiceId(selectedServiceIdProp);
    }
  }, [selectedServiceIdProp, selectedServiceId]);

  useEffect(() => {
    if (selectedServiceId && onServiceChange) {
      onServiceChange(selectedServiceId);
    }
  }, [selectedServiceId, onServiceChange]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccessReservation(null);
    setCalendarUrl("");

    if (!selectedTime) {
      setError("Selecciona una hora disponible.");
      return;
    }

    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Nombre y teléfono son obligatorios.");
      return;
    }

    setSubmitting(true);

    try {
      const fullName = `${customerName} ${customerLastName}`.trim();

      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          barberId: selectedBarberId,
          serviceId: selectedServiceId,
          date: selectedDate,
          time: selectedTime,
          customerName: fullName,
          customerPhone,
          customerEmail,
          notes,
        }),
      });

      const data = (await response.json()) as ReservationResponse;
      if (!response.ok) {
        throw new Error(data.error || "No se pudo confirmar la reserva.");
      }

      setSuccessReservation(data.reservation);
      setCalendarUrl(data.reservation.googleCalendarUrl);

      setCustomerName("");
      setCustomerLastName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setNotes("");
      setSelectedTime("");

      const params = new URLSearchParams({
        barberId: selectedBarberId,
        serviceId: selectedServiceId,
        date: selectedDate,
      });
      const availabilityResponse = await fetch(`/api/availability?${params.toString()}`, {
        cache: "no-store",
      });
      if (availabilityResponse.ok) {
        const availabilityData = (await availabilityResponse.json()) as AvailabilityResponse;
        setSlotStates(
          availabilityData.slotStates ??
            availabilityData.slots.map((slot) => ({
              ...slot,
              status: "available" as const,
            })),
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error al reservar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id="reservar" className="booking-section section-padding">
      <div className="container booking-container">
        <div className="booking-form-wrapper glass-panel">
          <h3>Tu Cita</h3>

          {loadingBootstrap ? <p className="ui-help">Cargando configuración...</p> : null}

          <form className="booking-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Servicio</label>
              <div className="pill-selector service-pills">
                {services.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    className={selectedServiceId === service.id ? "pill active" : "pill"}
                    onClick={() => {
                      setSelectedServiceId(service.id);
                      onServiceChange?.(service.id);
                    }}
                  >
                    {service.isVip ? "VIP · " : ""}
                    {service.name} · {service.durationMinutes}min · {service.priceEur}€
                  </button>
                ))}
              </div>
            </div>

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

            <div className="form-group mt-4">
              <label>Día</label>
              <div className="pill-selector slider-pills">
                {dateOptions.map((dateValue) => {
                  const isActive = selectedDate === dateValue;
                  const { dayName, dayNum } = displayDatePill(dateValue);
                  return (
                    <button
                      key={dateValue}
                      type="button"
                      className={isActive ? "pill date-pill active" : "pill date-pill"}
                      onClick={() => setSelectedDate(dateValue)}
                    >
                      <span className="day-name">{dayName}</span>
                      <span className="day-num">{dayNum}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-group mt-4">
              <label>
                Hora disponible
                {selectedService ? ` (${selectedService.durationMinutes} min)` : ""}
                {selectedBarber ? ` · ${selectedBarber.name}` : ""}
              </label>
              <p className="slot-help">
                Las horas mostradas son inicios válidos: si tu servicio se solapa con otra cita, esa hora aparece bloqueada.
              </p>

              <div className="time-grid-wrapper">
                <div className="time-list-shell">
                  <div className={loadingSlots ? "time-list is-loading" : "time-list"} id="time-grid">
                    {!loadingSlots && slotStates.length === 0 ? (
                      <p className="time-placeholder">No hay horarios para mostrar.</p>
                    ) : null}
                    {!loadingSlots
                      ? slotStates.map((slot) => {
                          const isSelected = selectedTime === slot.label;
                          const isDisabled = slot.status !== "available";
                          const className = isSelected
                            ? "time-slot-list-item ts-selected"
                            : `time-slot-list-item ts-${slot.status}`;
                          const showRange = slot.status === "available" || slot.status === "past";
                          const slotTimeLabel = showRange
                            ? `${slot.label} - ${minuteToTime(slot.endMinute)}`
                            : slot.label;
                          const statusLabel =
                            slot.status === "occupied"
                              ? "Solapa cita"
                              : slot.status === "closed"
                                ? "Cerrado"
                                : slot.status === "past"
                                  ? "Pasada"
                                  : "Disponible";

                          return (
                            <button
                              type="button"
                              key={slot.startMinute}
                              className={className}
                              onClick={() => {
                                if (!isDisabled) {
                                  setSelectedTime(slot.label);
                                }
                              }}
                              disabled={isDisabled}
                            >
                              <span className="slot-time">{slotTimeLabel}</span>
                              <span className="slot-state">{statusLabel}</span>
                            </button>
                          );
                        })
                      : null}
                  </div>

                  {loadingSlots ? (
                    <div className="time-loading-overlay" aria-hidden="true">
                      <div className="time-skeleton-list">
                        {Array.from({ length: 8 }).map((_, index) => (
                          <div key={`slot-skeleton-${index}`} className="time-skeleton-item" />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="form-group mt-4">
              <div className="form-row">
                <div className="form-group">
                  <label>Nombre</label>
                  <input
                    type="text"
                    placeholder="Ej. Carlos"
                    required
                    className="custom-input"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Apellido</label>
                  <input
                    type="text"
                    placeholder="Ej. García"
                    className="custom-input"
                    value={customerLastName}
                    onChange={(event) => setCustomerLastName(event.target.value)}
                  />
                </div>
              </div>

              <div className="form-row mt-4">
                <div className="form-group">
                  <label>Teléfono</label>
                  <input
                    type="tel"
                    placeholder="+34 600 000 000"
                    required
                    className="custom-input"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    placeholder="tu@gmail.com"
                    className="custom-input"
                    value={customerEmail}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                  />
                </div>
              </div>

              <div className="form-group mt-4">
                <label>Nota</label>
                <textarea
                  rows={3}
                  className="contact-textarea"
                  placeholder="Detalle opcional"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-submit mt-4" disabled={submitting}>
              {submitting ? "Reservando..." : "Confirmar Reserva"}
            </button>

            {error ? <p className="form-error">{error}</p> : null}
            {successReservation ? (
              <div className="booking-success-card">
                <h4>Reserva confirmada</h4>
                <p>
                  <strong>{successReservation.customerName}</strong>, tu cita está confirmada para el{" "}
                  <strong>{successReservation.date}</strong> a las <strong>{successReservation.time}</strong>.
                </p>
                <p>
                  Servicio: {successReservation.serviceName} · Barbero: {successReservation.barberName}
                </p>
              </div>
            ) : null}
            {calendarUrl ? (
              <a className="btn btn-secondary btn-sm" href={calendarUrl} target="_blank" rel="noreferrer">
                Añadir a Google Calendar
              </a>
            ) : null}
          </form>
        </div>
      </div>
    </section>
  );
}
