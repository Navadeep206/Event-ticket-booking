import type { FormEvent } from 'react';
import { FormField } from './FormField';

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

const EVENT_CATEGORIES = ['Concert', 'Conference', 'Sports', 'Theatre', 'Comedy', 'Workshop'];

interface EventSearchFilterBarProps {
  values: EventFilterFormValues;
  isLoading: boolean;
  onChange: (nextValues: EventFilterFormValues) => void;
  onApply: () => void;
  onReset: () => void;
}

export function EventSearchFilterBar({
  values,
  isLoading,
  onChange,
  onApply,
  onReset,
}: EventSearchFilterBarProps) {
  function handleFieldChange<K extends keyof EventFilterFormValues>(
    field: K,
    value: EventFilterFormValues[K],
  ) {
    onChange({ ...values, [field]: value });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply();
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Search and filter upcoming events"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormField
          id="filter-name"
          name="name"
          label="Event Name"
          type="text"
          value={values.name}
          onChange={(e) => handleFieldChange('name', e.target.value)}
          placeholder="Search by event name..."
        />
        <FormField
          id="filter-venue"
          name="venue"
          label="Venue"
          type="text"
          value={values.venue}
          onChange={(e) => handleFieldChange('venue', e.target.value)}
          placeholder="e.g. Grand Arena"
        />

        <div>
          <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-700">
            Category
          </label>
          <select
            id="filter-category"
            name="category"
            value={values.category}
            onChange={(e) => handleFieldChange('category', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Categories</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <FormField
            id="filter-min-price"
            name="minPrice"
            label="Min Price ($)"
            type="number"
            min="0"
            step="0.01"
            value={values.minPrice}
            onChange={(e) => handleFieldChange('minPrice', e.target.value)}
            placeholder="0"
          />
          <FormField
            id="filter-max-price"
            name="maxPrice"
            label="Max Price ($)"
            type="number"
            min="0"
            step="0.01"
            value={values.maxPrice}
            onChange={(e) => handleFieldChange('maxPrice', e.target.value)}
            placeholder="500"
          />
        </div>

        <FormField
          id="filter-from"
          name="from"
          label="From Date"
          type="date"
          value={values.from}
          onChange={(e) => handleFieldChange('from', e.target.value)}
        />
        <FormField
          id="filter-to"
          name="to"
          label="To Date"
          type="date"
          value={values.to}
          onChange={(e) => handleFieldChange('to', e.target.value)}
        />

        <div className="flex items-end gap-2 sm:col-span-2">
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? 'Searching...' : 'Apply Filters'}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onReset}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Reset Filters
          </button>
        </div>
      </div>
    </form>
  );
}
