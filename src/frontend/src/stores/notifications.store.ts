import { create } from "zustand";

// Cuántas campanas están abiertas ahora mismo. Con una abierta, las notificaciones nuevas ya se
// ven en la lista y no hace falta el toast "Tienes N notificaciones nuevas".
interface BellState {
  open: number;
  setOpen: (open: boolean) => void;
}

export const useBellStore = create<BellState>()((set) => ({
  open: 0,
  setOpen: (open) =>
    set((s) => ({ open: Math.max(0, s.open + (open ? 1 : -1)) })),
}));
