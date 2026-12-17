import { DepartmentPicker } from './DepartmentPicker';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';

export function TopBar() {
  return (
    <header className="pointer-events-auto absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-6 border-b border-black/5 bg-white/95 px-5 backdrop-blur">
      <Logo />
      <DepartmentPicker />
      <div className="ml-auto">
        <SearchBox />
      </div>
    </header>
  );
}
