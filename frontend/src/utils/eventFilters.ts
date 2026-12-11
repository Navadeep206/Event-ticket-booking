export interface EventFilterFormValues {
  name: string;
  venue: string;
  category: string;
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

export const INITIAL_EVENT_FILTER_VALUES: EventFilterFormValues = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

export function hasActiveFilters(values: EventFilterFormValues): boolean {
  return Object.values(values).some((val) => val.trim().length > 0);
}

export function validateFilterRanges(values: EventFilterFormValues): string | null {
  if (values.from && values.to && values.from > values.to) {
    return 'From Date must not be after To Date.';
  }

  const hasMin = values.minPrice.trim() !== '';
  const hasMax = values.maxPrice.trim() !== '';
  if (hasMin && Number(values.minPrice) < 0) {
    return 'Minimum price must be zero or greater.';
  }
  if (hasMax && Number(values.maxPrice) < 0) {
    return 'Maximum price must be zero or greater.';
  }
  if (hasMin && hasMax && Number(values.minPrice) > Number(values.maxPrice)) {
    return 'Min Price must not exceed Max Price.';
  }

  return null;
}

