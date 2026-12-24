'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { z } from 'zod';
import { toApiError, type ApiError } from '@/lib/api';

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join('.')] ??= issue.message;
  return fields;
}

/**
 * Checks the input with the shared schema, sends it, and keeps the errors.
 * Fields use the same names as the API, so its answers land on the right field.
 */
export function useSubmit<S extends z.ZodType>(
  schema: S,
  send: (data: z.output<S>) => Promise<unknown>,
) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<ApiError>();
  const [busy, setBusy] = useState(false);

  const submit = async (input: unknown): Promise<boolean> => {
    setError(undefined);
    const result = schema.safeParse(input);
    if (!result.success) {
      setFields(fieldErrors(result.error));
      return false;
    }
    setFields({});
    setBusy(true);
    try {
      await send(result.data);
      return true;
    } catch (reason) {
      const failure = toApiError(reason);
      setFields(failure.body.fields ?? {});
      setError(failure);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { submit, busy, fields, error };
}

/** noValidate: the browser's own messages are in the browser's language, not Vietnamese. */
export function Form(props: { onSubmit: () => void; children: ReactNode; className?: string }) {
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    props.onSubmit();
  };
  return (
    <form noValidate onSubmit={onSubmit} className={props.className ?? 'grid gap-4'}>
      {props.children}
    </form>
  );
}

export function AccountPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid max-w-md gap-6 px-4 py-12">
      <h1 className="text-3xl font-bold">{title}</h1>
      {children}
    </main>
  );
}
