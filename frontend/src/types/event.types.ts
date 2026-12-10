export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  availableSeats: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventSearchParams {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: string | number;
  maxPrice?: string | number;
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  availableSeats: number;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export interface EventsListResponse {
  events: EventItem[];
}

export interface EventDetailResponse {
  event: EventItem;
}

export interface DeleteEventResponse {
  message: string;
}
