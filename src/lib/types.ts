export type Barber = {
  id: string;
  slug: string;
  name: string;
  role: string;
};

export type Service = {
  id: string;
  slug: string;
  name: string;
  durationMinutes: number;
  priceEur: number;
  isVip: boolean;
};

export type ReservationStatus = "pending" | "confirmed" | "cancelled";

export type Reservation = {
  id: string;
  appointmentDate: string;
  startMinute: number;
  endMinute: number;
  status: ReservationStatus;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  notes: string | null;
  barberId: string;
  barberName: string;
  serviceId: string;
  serviceName: string;
  createdAt: string;
};

export type AvailabilitySlot = {
  startMinute: number;
  endMinute: number;
  label: string;
};

export type AvailabilitySlotStatus = "available" | "occupied" | "closed" | "past";

export type AvailabilitySlotState = AvailabilitySlot & {
  status: AvailabilitySlotStatus;
};

export type AdminBarber = Barber & {
  active: boolean;
  sortOrder: number;
};

export type AdminService = Service & {
  active: boolean;
  sortOrder: number;
};

export type ExtraService = {
  id: string;
  slug: string;
  name: string;
  priceEur: number;
};

export type AdminExtraService = ExtraService & {
  active: boolean;
  sortOrder: number;
};

export type BusinessHour = {
  dayOfWeek: number;
  isOpen: boolean;
  openMinute: number;
  closeMinute: number;
};

export type Holiday = {
  date: string;
  label: string;
  isClosed: boolean;
  openMinute: number;
  closeMinute: number;
};

export type PaymentMethod = "cash" | "card";

export type NotebookEntry = {
  id: string;
  barberId: string;
  barberName: string;
  serviceId: string;
  serviceName: string;
  servicePriceEur: number;
  extraServiceId: string | null;
  extraServiceName: string | null;
  extraServicePriceEur: number;
  subtotalEur: number;
  reservationId: string | null;
  appointmentDate: string;
  startMinute: number;
  customerName: string;
  customerPhone: string | null;
  tipEur: number;
  totalPaidEur: number;
  paymentMethod: PaymentMethod;
  notes: string | null;
  createdAt: string;
};

export type NotebookReservationSuggestion = {
  reservationId: string;
  appointmentDate: string;
  startMinute: number;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceName: string;
};
