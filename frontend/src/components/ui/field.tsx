'use client';

import { Eye, EyeOff } from 'lucide-react';
import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ id, label, error, hint, required, className, children, ...props }, ref) => {
    const fieldId = id ?? label.toLowerCase().replace(/\s+/g, '-');
    return (
      <div className="space-y-1.5">
        <label htmlFor={fieldId} className="block text-sm font-medium text-ink-950">
          {label}
          {required && (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {children !== undefined ? (
          children
        ) : (
          <input
            ref={ref}
            id={fieldId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
            className={cn(
              'min-h-12 w-full rounded-[12px] border bg-surface px-3.5 text-sm text-ink-950 placeholder:text-ink-400 transition-colors focus:outline-none',
              error ? 'border-danger' : 'border-line focus:border-river-700',
              className,
            )}
            {...props}
          />
        )}
        {error ? (
          <p id={`${fieldId}-error`} className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={`${fieldId}-hint`} className="text-xs text-ink-600">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

Field.displayName = 'Field';

export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, 'type'>>(
  ({ id, label, error, hint, className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    const fieldId = id ?? label.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className="space-y-1.5">
        <label htmlFor={fieldId} className="block text-sm font-medium text-ink-950">
          {label}
        </label>
        <div className="relative flex items-center">
          <input
            ref={ref}
            id={fieldId}
            type={visible ? 'text' : 'password'}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
            className={cn(
              'min-h-12 w-full rounded-[12px] border bg-surface pr-12 pl-3.5 text-sm text-ink-950 placeholder:text-ink-400 transition-colors focus:outline-none',
              error ? 'border-danger' : 'border-line focus:border-river-700',
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="absolute right-1 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-950 focus-visible:outline-2 focus-visible:outline-river-500"
          >
            {visible ? (
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
        {error ? (
          <p id={`${fieldId}-error`} className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={`${fieldId}-hint`} className="text-xs text-ink-600">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

PasswordField.displayName = 'PasswordField';

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(
  ({ id, label, error, className, children, ...props }, ref) => {
    const fieldId = id ?? label.toLowerCase().replace(/\s+/g, '-');
    return (
      <div className="space-y-1.5">
        <label htmlFor={fieldId} className="block text-sm font-medium text-ink-950">
          {label}
        </label>
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          className={cn(
            'min-h-12 w-full rounded-[12px] border bg-surface px-3.5 text-sm text-ink-950 focus:outline-none',
            error ? 'border-danger' : 'border-line focus:border-river-700',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs font-medium text-danger">{error}</p>}
      </div>
    );
  },
);

SelectField.displayName = 'SelectField';
