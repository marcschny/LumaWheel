export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  shortLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'sm',
}: SegmentedControlProps<T>) {
  const paddingClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-xs';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-0.5"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`rounded-[5px] font-medium transition-colors ${paddingClass} ${
              active
                ? 'bg-[#2F2F2F] text-[#E0E0E0] shadow-[inset_0_0_0_1px_#3A3A3A]'
                : 'text-[#9A9A9A] hover:text-[#E0E0E0]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
