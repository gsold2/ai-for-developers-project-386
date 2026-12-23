import type { EventType } from "@call-calendar/sdk";
import type { WallInterval } from "./time.ts";

export interface GuestRecord {
  name: string;
  bookingIds: string[];
}

export interface BookingRecord {
  bookingId: string;
  eventTypeId: string;
  eventTypeTitle: string;
  guestName: string;
  interval: WallInterval;
}

export interface AppState {
  eventTypes: EventType[];
  eventTypesById: Map<string, EventType>;
  guests: Map<string, GuestRecord>;
  bookings: BookingRecord[];
}

export function createAppState(): AppState {
  return {
    eventTypes: [],
    eventTypesById: new Map(),
    guests: new Map(),
    bookings: [],
  };
}
