'use client';

/* Small form controls of the Studio panels (styles in studio.css). */

import * as React from 'react';

export function Segmented<T extends string>(props: {
  label?: string;
  options: readonly { id: T; label: string; title?: string }[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm';
}) {
  return (
    <div
      className={`studio-seg ${props.size === 'sm' ? 'studio-seg--sm' : ''}`}
      role="group"
      aria-label={props.label}
    >
      {props.options.map((option) => (
        <button
          key={option.id}
          type="button"
          title={option.title}
          aria-pressed={option.id === props.value}
          onClick={() => props.onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle(props: {
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={`studio-toggle ${
        props.disabled ? 'studio-toggle--disabled' : ''
      }`}
    >
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <span className="studio-toggle__track" aria-hidden />
      <span className="studio-toggle__text">
        <span>{props.label}</span>
        {props.hint ? <small>{props.hint}</small> : null}
      </span>
    </label>
  );
}

export function Field(props: {
  label: React.ReactNode;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <label className="studio-field">
      <span className="studio-field__label">{props.label}</span>
      {props.children}
      {props.hint ? (
        <small className="studio-field__hint">{props.hint}</small>
      ) : null}
    </label>
  );
}

export function Select<T extends string>(props: {
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
  'aria-label'?: string;
}) {
  return (
    <select
      className="studio-input"
      value={props.value}
      aria-label={props['aria-label']}
      onChange={(event) => props.onChange(event.target.value as T)}
    >
      {props.options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** a number input that only reports numbers (empty reports undefined) */
export function NumberInput(props: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  'aria-label'?: string;
}) {
  const [text, setText] = React.useState(
    props.value == null ? '' : String(props.value),
  );
  React.useEffect(() => {
    setText(props.value == null ? '' : String(props.value));
  }, [props.value]);
  return (
    <input
      className="studio-input"
      type="number"
      inputMode="numeric"
      value={text}
      min={props.min}
      max={props.max}
      step={props.step}
      placeholder={props.placeholder}
      aria-label={props['aria-label']}
      onChange={(event) => {
        setText(event.target.value);
        const value =
          event.target.value === '' ? undefined : Number(event.target.value);
        if (value === undefined || Number.isFinite(value))
          props.onChange(value);
      }}
    />
  );
}

export function Section(props: {
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
  docs?: string;
}) {
  return (
    <section className="studio-section">
      <header className="studio-section__head">
        <h3>{props.title}</h3>
        {props.aside}
        {props.docs ? (
          <a
            className="studio-section__docs"
            href={props.docs}
            target="_blank"
            rel="noreferrer"
          >
            Docs ↗
          </a>
        ) : null}
      </header>
      <div className="studio-section__body">{props.children}</div>
    </section>
  );
}

/**
 * Copies text to the clipboard. Text that is still being made (a promise)
 * goes through a ClipboardItem, so Safari keeps it tied to the click.
 */
export function copyText(text: string | Promise<string>) {
  const clipboard = navigator.clipboard;
  if (!clipboard) return Promise.resolve();
  if (typeof text === 'string') return clipboard.writeText(text);
  if (typeof ClipboardItem !== 'undefined' && clipboard.write) {
    return clipboard.write([
      new ClipboardItem({
        'text/plain': text.then(
          (value) => new Blob([value], { type: 'text/plain' }),
        ),
      }),
    ]);
  }
  return text.then((value) => clipboard.writeText(value));
}

export function CopyButton(props: {
  text: string | (() => string | Promise<string>);
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      type="button"
      className={`studio-button studio-button--sm ${props.className ?? ''}`}
      onClick={() => {
        const text =
          typeof props.text === 'function' ? props.text() : props.text;
        copyText(text).catch(() => {});
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? 'Copied' : props.label ?? 'Copy'}
    </button>
  );
}
