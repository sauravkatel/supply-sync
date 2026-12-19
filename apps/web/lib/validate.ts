// first invalid field as a message, so forms can show it inline instead of the browser popup
export function formError(form: HTMLFormElement): string | undefined {
  const el = (Array.from(form.elements) as HTMLInputElement[]).find((x) => x.willValidate && !x.validity.valid);
  if (!el) return;
  const label = el.labels?.[0]?.textContent?.replace(/\s*\(optional\)/, "") || el.name || "This field";
  const v = el.validity;
  if (v.valueMissing) return `${label} is required.`;
  if (v.tooShort) return `${label} must be at least ${el.minLength} characters.`;
  if (v.typeMismatch) return `Enter a valid ${label.toLowerCase()}.`;
  if (v.rangeUnderflow) return `${label} must be at least ${el.min}.`;
  if (v.rangeOverflow) return `${label} must be at most ${el.max}.`;
  if (v.stepMismatch) return `${label} must be a whole number.`;
  return `${label} is not valid.`;
}
