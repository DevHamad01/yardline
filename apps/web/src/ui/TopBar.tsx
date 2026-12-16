import { DEPARTMENTS } from '@yardline/shared';
import { useUi } from '../store/ui';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';

export function TopBar() {
  const department = useUi((s) => s.department);
  const setDepartment = useUi((s) => s.setDepartment);
  const resetView = useUi((s) => s.resetView);
  const tabs = [{ id: 'all', name: 'All departments' }, ...DEPARTMENTS];
  return (
    <header className="pointer-events-auto absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-6 border-b border-black/5 bg-white/95 px-5 backdrop-blur">
      <Logo />
      <nav className="flex items-center gap-1 rounded-xl bg-neutral-100 p-1">
        {tabs.map((t) => {
          const active = department === t.id;
          return (
            <button
              key={t.id}
              onClick={() => (t.id === 'all' ? resetView() : setDepartment(t.id))}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                active ? 'bg-ink text-white shadow-sm' : 'text-neutral-600 hover:bg-white hover:text-ink'
              }`}
            >
              {t.name}
            </button>
          );
        })}
      </nav>
      <div className="ml-auto">
        <SearchBox />
      </div>
    </header>
  );
}
