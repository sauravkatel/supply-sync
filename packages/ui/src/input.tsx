import { useId, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";

export function Input({
  label,
  hint,
  id,
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  const auto = useId();
  id ??= auto;
  return (
    <div className="ss-field">
      {label ? (
        <label className="ss-label" htmlFor={id}>
          {label}
        </label>
      ) : null}
      <input id={id} className={`ss-input ${className}`.trim()} {...rest} />
      {hint ? <span className="ss-hint">{hint}</span> : null}
    </div>
  );
}

export function Select({
  label,
  id,
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const auto = useId();
  id ??= auto;
  return (
    <div className="ss-field">
      {label ? (
        <label className="ss-label" htmlFor={id}>
          {label}
        </label>
      ) : null}
      <select id={id} className={`ss-input ${className}`.trim()} {...rest}>
        {children}
      </select>
    </div>
  );
}
