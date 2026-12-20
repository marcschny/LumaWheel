import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface AccordionSectionProps {
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  open: boolean;
  onToggle: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
  compact?: boolean;
}

export function AccordionSection({
  title,
  subtitle,
  icon,
  open,
  onToggle,
  headerRight,
  children,
  compact = false,
}: AccordionSectionProps) {
  return (
    <section className="rounded-lg border border-[#3A3A3A] bg-[#252525]">
      <div
        className={`flex items-center justify-between gap-2 ${
          compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
        }`}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left text-[#E0E0E0] transition-colors hover:text-[#E0E0E0]"
        >
          <span className="inline-flex shrink-0 items-center gap-2">
            {open ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]" strokeWidth={1.8} />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]" strokeWidth={1.8} />
            )}
            {icon && <span className="shrink-0 text-[#9A9A9A]">{icon}</span>}
            <span className="text-xs font-semibold tracking-wide text-[#E0E0E0]">
              {title}
            </span>
          </span>
          {subtitle &&
            (typeof subtitle === 'string' ? (
              <span className="truncate rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-normal text-[#9A9A9A]">
                {subtitle}
              </span>
            ) : (
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                {subtitle}
              </span>
            ))}
        </button>

        {headerRight && (
          <div className="flex shrink-0 items-center gap-1">{headerRight}</div>
        )}
      </div>

      {open && (
        <div
          className={`border-t border-[#3A3A3A] ${
            compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
          }`}
        >
          {children}
        </div>
      )}
    </section>
  );
}
