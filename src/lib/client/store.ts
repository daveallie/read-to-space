import { create } from 'zustand';
import type { ColourMode } from '@/lib/domain/colour';
import type { View } from '@/lib/domain/stacks';

interface UIState {
  view: View;
  pickedYear: number | null;
  selectedYears: number[] | null;
  colourMode: ColourMode;
  poppedId: string | null;
  hoveredId: string | null;
  flyTarget: { altitude: number } | null;
  setView(v: View): void;
  setPickedYear(y: number): void;
  setSelectedYears(ys: number[] | null): void;
  setColourMode(m: ColourMode): void;
  pop(id: string | null): void;
  hover(id: string | null): void;
  flyTo(altitude: number | null): void;
}

export const useUI = create<UIState>((set) => ({
  view: { kind: 'years' },
  pickedYear: null,
  selectedYears: null,
  colourMode: 'cover',
  poppedId: null,
  hoveredId: null,
  flyTarget: null,
  setView: (view) => set({ view }),
  setPickedYear: (pickedYear) => set({ pickedYear }),
  setSelectedYears: (selectedYears) => set({ selectedYears }),
  setColourMode: (colourMode) => set({ colourMode }),
  pop: (poppedId) => set({ poppedId }),
  hover: (hoveredId) => set({ hoveredId }),
  flyTo: (altitude) => set({ flyTarget: altitude === null ? null : { altitude } }),
}));
