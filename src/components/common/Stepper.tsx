/** A plus/minus control. It is "controlled": the parent owns the number and passes it in with `value` and `onChange`. */
export function Stepper({ id, label, value, min = 0, max, onChange }: { id: string; label: string; value: number; min?: number; max: number; onChange: (next: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" className="stepper__btn" aria-label={`Remove one ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output id={id} aria-live="off">{value}</output>
      <button type="button" className="stepper__btn" aria-label={`Add one ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
