import type { FormEvent } from 'react';
import type { EventFilterFormValues } from '../utils/eventFilters';
import { FormField } from './FormField';

const EVENT_CATEGORIES = ['Concert', 'Conference', 'Sports', 'Theatre', 'Comedy', 'Workshop'];

interface EventSearchFilterBarProps {
  values: EventFilterFormValues;
  isLoading: boolean;
  onChange: (nextValues: EventFilterFormValues) => void;
  onApply: () => void;
  onReset: () => void;
}

type FilterSetter = <K extends keyof EventFilterFormValues>(
  field: K,
  value: EventFilterFormValues[K],
) => void;

function CategorySelectField({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextCategory: string) => void;
}) {
  return (
    <div>
      <FormField
        id="filter-category"
        name="category"
        label="Category"
        type="text"
        list="filter-category-options"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="All categories"
      />
      <datalist id="filter-category-options">
        {EVENT_CATEGORIES.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>
    </div>
  );
}

function PriceRangeFields({
  minPrice,
  maxPrice,
  onMinChange,
  onMaxChange,
}: {
  minPrice: string;
  maxPrice: string;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <FormField
        id="filter-min-price"
        name="minPrice"
        label="Min Price ($)"
        type="number"
        min="0"
        step="0.01"
        value={minPrice}
        onChange={(e) => onMinChange(e.target.value)}
        placeholder="Min"
      />
      <FormField
        id="filter-max-price"
        name="maxPrice"
        label="Max Price ($)"
        type="number"
        min="0"
        step="0.01"
        value={maxPrice}
        onChange={(e) => onMaxChange(e.target.value)}
        placeholder="Max"
      />
    </div>
  );
}

function FilterDateFields({ values, setField }: { values: EventFilterFormValues; setField: FilterSetter }) {
  return (
    <>
      <FormField
        id="filter-from"
        name="from"
        label="From Date"
        type="date"
        value={values.from}
        onChange={(e) => setField('from', e.target.value)}
      />
      <FormField
        id="filter-to"
        name="to"
        label="To Date"
        type="date"
        value={values.to}
        onChange={(e) => setField('to', e.target.value)}
      />
    </>
  );
}

function FilterActionButtons({ isLoading, onReset }: { isLoading: boolean; onReset: () => void }) {
  return (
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
  );
}

function FilterTextFields({ values, setField }: { values: EventFilterFormValues; setField: FilterSetter }) {
  return (
    <>
      <FormField
        id="filter-name"
        name="name"
        label="Event Name"
        type="text"
        value={values.name}
        onChange={(e) => setField('name', e.target.value)}
        placeholder="Title or keyword"
      />
      <FormField
        id="filter-venue"
        name="venue"
        label="Venue"
        type="text"
        value={values.venue}
        onChange={(e) => setField('venue', e.target.value)}
        placeholder="City or venue"
      />
    </>
  );
}

export function EventSearchFilterBar({
  values,
  isLoading,
  onChange,
  onApply,
  onReset,
}: EventSearchFilterBarProps) {
  const setField: FilterSetter = (field, value) => onChange({ ...values, [field]: value });
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onApply();
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Search and filter upcoming events"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FilterTextFields values={values} setField={setField} />
        <CategorySelectField value={values.category} onChange={(c) => setField('category', c)} />
        <PriceRangeFields
          minPrice={values.minPrice}
          maxPrice={values.maxPrice}
          onMinChange={(val) => setField('minPrice', val)}
          onMaxChange={(val) => setField('maxPrice', val)}
        />
        <FilterDateFields values={values} setField={setField} />
        <FilterActionButtons isLoading={isLoading} onReset={onReset} />
      </div>
    </form>
  );
}
