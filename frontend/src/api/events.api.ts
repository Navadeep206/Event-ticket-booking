import type {
  EventItem,
  EventSearchParams,
  EventsListResponse,
} from '../types/event.types';
import { apiRequest } from './client';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function normalizeDateQueryParam(value: string, boundary: 'start' | 'end'): string {
  const trimmed = value.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) {
    return boundary === 'start' ? `${trimmed}T00:00:00.000Z` : `${trimmed}T23:59:59.999Z`;
  }
  return trimmed;
}

export function buildEventSearchQuery(filters: EventSearchParams): string {
  const params = new URLSearchParams();

  if (filters.name?.trim()) {
    params.set('name', filters.name.trim());
  }
  if (filters.venue?.trim()) {
    params.set('venue', filters.venue.trim());
  }
  if (filters.category?.trim()) {
    params.set('category', filters.category.trim());
  }
  if (filters.from?.trim()) {
    params.set('from', normalizeDateQueryParam(filters.from, 'start'));
  }
  if (filters.to?.trim()) {
    params.set('to', normalizeDateQueryParam(filters.to, 'end'));
  }
  if (filters.minPrice !== undefined && String(filters.minPrice).trim() !== '') {
    params.set('minPrice', String(filters.minPrice).trim());
  }
  if (filters.maxPrice !== undefined && String(filters.maxPrice).trim() !== '') {
    params.set('maxPrice', String(filters.maxPrice).trim());
  }

  return params.toString();
}

export async function fetchUpcomingEvents(signal?: AbortSignal): Promise<EventItem[]> {
  const response = await apiRequest<EventsListResponse>('/events', { signal });
  return response.events;
}

export async function searchEvents(
  filters: EventSearchParams,
  signal?: AbortSignal,
): Promise<EventItem[]> {
  const query = buildEventSearchQuery(filters);
  if (!query) {
    return fetchUpcomingEvents(signal);
  }
  const response = await apiRequest<EventsListResponse>(`/events/search?${query}`, { signal });
  return response.events;
}

