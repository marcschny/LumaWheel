interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 rounded-md py-0.5 text-xs text-[#9A9A9A] transition-colors hover:text-[#E0E0E0]"
    >
      <span>{label}</span>
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'border-[#9A9A9A] bg-[#2F2F2F]'
            : 'border-[#3A3A3A] bg-[#1E1E1E]'
        }`}
      >
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full transition-transform ${
            checked
              ? 'translate-x-3.5 bg-[#E0E0E0]'
              : 'translate-x-0.5 bg-[#9A9A9A]'
          }`}
        />
      </span>
    </button>
  );
}
