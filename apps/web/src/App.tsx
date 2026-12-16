import { useEffect } from 'react';
import { Scene } from './scene/Scene';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';
import { LoadingScreen } from './ui/LoadingScreen';
import { DetailPanel } from './ui/detail/DetailPanel';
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
      <ViewControls />
      <DetailPanel />
      <LoadingScreen />
    </div>
  );
}
