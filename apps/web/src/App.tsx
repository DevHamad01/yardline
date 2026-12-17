import { useEffect } from 'react';
import { Scene } from './scene/Scene';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';
import { LoadingScreen } from './ui/LoadingScreen';
import { DetailPanel } from './ui/detail/DetailPanel';
import { StatCards } from './ui/StatCards';
import { FilterBar } from './ui/FilterBar';
import { BottomBar } from './ui/BottomBar';
import { OpsOverlay } from './ui/ops/OpsOverlay';
import { connectLive } from './lib/live';

export function App() {
  useEffect(() => {
    connectLive();
  }, []);
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <Scene />
      </div>
      <TopBar />
      <StatCards />
      <FilterBar />
      <BottomBar />
      <ViewControls />
      <DetailPanel />
      <OpsOverlay />
      <LoadingScreen />
    </div>
  );
}
