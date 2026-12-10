import type { InputHTMLAttributes } from 'react';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  labelClassName?: string;
}

const DEFAULT_INPUT_CLASS =
  'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

export function FormField({
  id,
  label,
  labelClassName = 'block text-xs font-semibold text-slate-700',
  className = DEFAULT_INPUT_CLASS,
  ...inputProps
}: FormFieldProps) {
  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <input id={id} className={className} {...inputProps} />
    </div>
  );
}

