import { create } from 'zustand';
import type { AlertItem } from '@yardline/shared';

interface AlertState {
  alerts: AlertItem[];
  /** ids the user has already seen in the open menu, so the badge counts only new ones */
  seen: Set<string>;
  set: (alerts: AlertItem[]) => void;
  markSeen: () => void;
}

export const useAlerts = create<AlertState>((set, get) => ({
  alerts: [],
  seen: new Set(),
  set: (alerts) => set({ alerts }),
  markSeen: () => set({ seen: new Set(get().alerts.map((a) => a.id)) }),
}));
