import { useEffect } from 'react';
import { Scene } from './scene/Scene';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';
import { LoadingScreen } from './ui/LoadingScreen';
import { DetailPanel } from './ui/detail/DetailPanel';
import { useWorld } from './store/world';

export function App() {
  const load = useWorld((s) => s.load);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <Scene />
      </div>
      <TopBar />
      <ViewControls />
      <DetailPanel />
      <LoadingScreen />
    </div>
  );
}
