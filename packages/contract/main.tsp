import "@typespec/http";

using Http;

@service(#{ title: "Call Calendar" })
namespace CallCalendar;

model HealthResponse {
  status: "ok";
}

@route("/health")
@get
op healthCheck(): HealthResponse;

model ErrorResponse {
  code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" | "VALIDATION_ERROR";
  message: string;
}

@error
model BadRequestError {
  @statusCode statusCode: 400;
  code: "BAD_REQUEST";
  message: string;
}

@error
model NotFoundError {
  @statusCode statusCode: 404;
  code: "NOT_FOUND";
  message: string;
}

@error
model ConflictError {
  @statusCode statusCode: 409;
  code: "CONFLICT";
  message: string;
}

@error
model ValidationError {
  @statusCode statusCode: 422;
  code: "VALIDATION_ERROR";
  message: string;
}

@doc("Wall-clock date and time in the owner's timezone without timezone offset: YYYY-MM-DDTHH:mm.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$")
scalar WallDateTime extends string;

@doc("Calendar date in the owner's timezone: YYYY-MM-DD.")
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
scalar CalendarDate extends string;

model EventType {
  @doc("Unique owner-defined slug: lowercase Latin letters, digits, and single hyphens.")
  @pattern("^[a-z0-9]+(?:-[a-z0-9]+)*$")
  @minLength(1)
  @maxLength(64)
  id: string;

  @doc("Event title, trimmed by Unicode White_Space, 1 to 100 code points.")
  @minLength(1)
  @maxLength(100)
  title: string;

  @doc("Event description, always present as a string; empty when not provided.")
  @maxLength(1000)
  description: string;

  @doc("Duration in minutes: positive integer, multiple of 15, not more than 540.")
  @minValue(1)
  @maxValue(540)
  durationMinutes: int32;
}

@doc("Request to create an event type. Unknown fields are ignored at all validation stages, including request structure validation. null is allowed only for the optional description; null for id, title, or durationMinutes is an invalid value and returns 422 VALIDATION_ERROR.")
model CreateEventTypeRequest {
  @doc("Unique owner-defined slug: lowercase Latin letters, digits, and single hyphens.")
  @pattern("^[a-z0-9]+(?:-[a-z0-9]+)*$")
  @minLength(1)
  @maxLength(64)
  id: string;

  @doc("Event title, trimmed by Unicode White_Space, 1 to 100 code points.")
  @minLength(1)
  @maxLength(100)
  title: string;

  @doc("Optional event description, trimmed by Unicode White_Space; null, missing, or empty after trim becomes an empty string.")
  @maxLength(1000)
  description?: string | null;

  @doc("Duration in minutes: positive integer, multiple of 15, not more than 540.")
  @minValue(1)
  @maxValue(540)
  durationMinutes: int32;
}

model EventTypeList {
  items: EventType[];
}

model Slot {
  @doc("Slot start as wall-clock date and time in the owner's timezone (YYYY-MM-DDTHH:mm), without timezone conversion.")
  start: WallDateTime;
  @doc("Slot end as wall-clock date and time in the owner's timezone (YYYY-MM-DDTHH:mm), without timezone conversion.")
  end: WallDateTime;
}

model DaySlots {
  @doc("Calendar date in the owner's timezone, YYYY-MM-DD.")
  date: CalendarDate;
  slots: Slot[];
}

model SlotsResponse {
  days: DaySlots[];
}

@doc("Request to create a booking. Unknown fields are ignored at all validation stages, including request structure validation. null is not allowed for any field: null for eventTypeId, guestName, or start is an invalid value and returns 422 VALIDATION_ERROR.")
model CreateBookingRequest {
  @doc("Identifier of the selected event type.")
  eventTypeId: string;
  @doc("Guest name: normalized to NFC, trimmed by Unicode White_Space, 1 to 100 code points.")
  @minLength(1)
  @maxLength(100)
  guestName: string;
  @doc("Meeting start as wall-clock date and time in the owner's timezone (YYYY-MM-DDTHH:mm), without timezone conversion.")
  start: WallDateTime;
}

model Booking {
  @doc("Booking identifier as UUID v7.")
  bookingId: string;
  eventTypeId: string;
  eventTypeTitle: string;
  guestName: string;
  @doc("Meeting start as wall-clock date and time in the owner's timezone (YYYY-MM-DDTHH:mm), without timezone conversion.")
  start: WallDateTime;
  @doc("Meeting end as wall-clock date and time in the owner's timezone (YYYY-MM-DDTHH:mm), without timezone conversion.")
  end: WallDateTime;
}

model BookingList {
  items: Booking[];
}

@route("/api/event-types")
@get
@doc("List all event types in creation order.")
op listEventTypes(): EventTypeList;

@route("/api/owner/event-types")
@post
@doc("Create an event type.")
op createEventType(@body body: CreateEventTypeRequest):
  | {
      @statusCode statusCode: 201;
      @body body: EventType;
    }
  | BadRequestError
  | ConflictError
  | ValidationError;

@route("/api/event-types/{id}/slots")
@get
@doc("Get the 14-day availability window for an event type.")
op getEventTypeSlots(@path id: string): SlotsResponse | NotFoundError;

@route("/api/bookings")
@post
@doc("Create a booking for an available slot.")
op createBooking(@body body: CreateBookingRequest):
  | {
      @statusCode statusCode: 201;
      @body body: Booking;
    }
  | BadRequestError
  | NotFoundError
  | ConflictError
  | ValidationError;

@route("/api/bookings")
@get
@doc("List upcoming bookings for a guest by name.")
op listGuestBookings(@query guestName: string): BookingList | ValidationError;

@route("/api/owner/bookings")
@get
@doc("List all upcoming bookings for the calendar owner.")
op listOwnerBookings(): BookingList;
