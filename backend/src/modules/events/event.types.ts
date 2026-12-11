export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date | string;
  ticketPrice: number;
  availableSeats: number;
}

export interface UpdateEventInput {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  startsAt?: Date | string;
  ticketPrice?: number;
  availableSeats?: number;
}

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  availableSeats: number;
}

export type UpdateEventData = Partial<CreateEventData>;

export interface EventSearchFilter {
  name?: string;
  venue?: string;
  category?: string;
  from?: Date | string;
  to?: Date | string;
  minPrice?: number;
  maxPrice?: number;
}

export interface NormalizedEventFilter {
  name?: string;
  venue?: string;
  category?: string;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
}

export interface EventRepository {
  findById(id: string): Promise<EventRecord | null>;
  findByEventCode(eventCode: string): Promise<EventRecord | null>;
  findUpcoming(now: Date, filter?: NormalizedEventFilter): Promise<EventRecord[]>;
  findAll(): Promise<EventRecord[]>;
  create(data: CreateEventData): Promise<EventRecord>;
  update(id: string, data: UpdateEventData): Promise<EventRecord>;
  delete(id: string): Promise<void>;
  deleteExpiredWithoutConfirmedBookings?(now: Date): Promise<number>;
}

