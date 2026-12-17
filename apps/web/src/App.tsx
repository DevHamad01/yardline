import { Fragment, useEffect } from 'react';
import { Scene } from './scene/Scene';
import { TopBar } from './ui/TopBar';
import { ViewControls } from './ui/ViewControls';
import { LoadingScreen } from './ui/LoadingScreen';
import { DetailPanel } from './ui/detail/DetailPanel';
import { StatCards } from './ui/StatCards';
import { FilterBar } from './ui/FilterBar';
import { BottomBar } from './ui/BottomBar';
import { OpsOverlay } from './ui/ops/OpsOverlay';
import { Toasts } from './ui/Toasts';
import { FpsReadout } from './scene/FpsMeter';
import { connectLive } from './lib/live';
import { useLang } from './lib/i18n';

export function App() {
  const lang = useLang((s) => s.lang);
  useEffect(() => {
    connectLive();
  }, []);
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">
        <Scene />
      </div>
      {/* the interface remounts when the language changes; the 3D scene does not */}
      <Fragment key={lang}>
        <TopBar />
        <StatCards />
        <FilterBar />
        <BottomBar />
        <ViewControls />
        <DetailPanel />
        <OpsOverlay />
        <Toasts />
        <FpsReadout />
        <LoadingScreen />
      </Fragment>
    </div>
  );
}
