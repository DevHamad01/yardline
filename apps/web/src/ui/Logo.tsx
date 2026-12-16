export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#141414" />
        <path d="M16 6l9 5v10l-9 5-9-5V11z" fill="#FF6A00" />
        <path d="M16 16l9-5M16 16v10M16 16L7 11" stroke="#141414" strokeWidth="1.6" fill="none" />
      </svg>
      <span className="text-[17px] font-bold tracking-tight">Yardline</span>
    </div>
  );
}
