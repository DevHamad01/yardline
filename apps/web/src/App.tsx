import { Scene } from './scene/Scene';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';

export function App() {
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <Scene />
      </div>
      <TopBar />
      <ViewControls />
    </div>
  );
}
