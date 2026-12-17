import { create } from 'zustand';

export interface Toast {
  id: number;
  ok: boolean;
  text: string;
}

let next = 0;

/** Short confirmations for operator actions; each one fades after a few seconds. */
export const useToasts = create<{ list: Toast[]; push: (ok: boolean, text: string) => void; dismiss: (id: number) => void }>((set, get) => ({
  list: [],
  push: (ok, text) => {
    const id = ++next;
    set({ list: [...get().list, { id, ok, text }].slice(-3) });
    setTimeout(() => get().dismiss(id), ok ? 4500 : 7000);
  },
  dismiss: (id) => set({ list: get().list.filter((x) => x.id !== id) }),
}));

export const toast = (ok: boolean, text: string) => useToasts.getState().push(ok, text);
