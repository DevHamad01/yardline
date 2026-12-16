import { useEffect, useRef, useState } from 'react';

/**
 * Fetch detail data for an entity. Refetches whenever `version` changes (e.g. the entity was
 * updated by a live event) but keeps showing the previous data meanwhile, so the panel never flickers.
 */
export function useRemote<T>(key: string, load: () => Promise<T>, version: unknown) {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key, data: null, error: null });
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let live = true;
    loader
      .current()
      .then((data) => live && setState({ key, data, error: null }))
      .catch((e: unknown) => live && setState((s) => ({ key, data: s.key === key ? s.data : null, error: e instanceof Error ? e.message : String(e) })));
    return () => {
      live = false;
    };
  }, [key, version]);
  return state.key === key ? state : { key, data: null, error: null };
}
