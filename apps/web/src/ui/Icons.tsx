import type { EntityKind } from '@yardline/shared';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function EntityIcon({ kind, className = 'h-5 w-5' }: { kind: EntityKind; className?: string }) {
  switch (kind) {
    case 'container':
      return (
        <svg viewBox="0 0 24 24" className={className} {...P}>
          <rect x="2.5" y="6" width="19" height="12" rx="1" />
          <path d="M6.5 8.5v7M10 8.5v7M13.5 8.5v7M17 8.5v7" />
        </svg>
      );
    case 'truck':
      return (
        <svg viewBox="0 0 24 24" className={className} {...P}>
          <path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z" />
          <circle cx="6.5" cy="17" r="1.8" />
          <circle cx="17" cy="17" r="1.8" />
        </svg>
      );
    case 'dock':
      return (
        <svg viewBox="0 0 24 24" className={className} {...P}>
          <path d="M3 20V8l9-4 9 4v12" />
          <path d="M7 20v-8h10v8M7 15h10" />
        </svg>
      );
    case 'slot':
      return (
        <svg viewBox="0 0 24 24" className={className} {...P}>
          <rect x="4" y="13" width="16" height="6" rx="1" />
          <rect x="4" y="6" width="16" height="6" rx="1" strokeDasharray="2 2" />
        </svg>
      );
    case 'forklift':
      return (
        <svg viewBox="0 0 24 24" className={className} {...P}>
          <path d="M4 17V9h5l2 4h2v4" />
          <path d="M16 4v13h5" />
          <circle cx="6" cy="18" r="1.8" />
          <circle cx="12" cy="18" r="1.8" />
        </svg>
      );
  }
}

export const CloseIcon = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" {...P}>
    <path d="M5 5l10 10M15 5L5 15" />
  </svg>
);

export const TargetIcon = () => (
  <svg viewBox="0 0 20 20" className="h-4 w-4" {...P}>
    <circle cx="10" cy="10" r="5.5" />
    <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3" />
  </svg>
);

export const ArrowRight = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={className} {...P}>
    <path d="M4 10h12M11 5l5 5-5 5" />
  </svg>
);
