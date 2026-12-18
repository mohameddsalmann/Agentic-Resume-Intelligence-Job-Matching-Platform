"use client";

import { create } from "zustand";
import type { BulletDecision, LayoutSettings, TemplateId } from "@/lib/schemas";

export type WorkbenchStage = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface DecisionEntry {
  decision: BulletDecision;
  edited_text?: string | null;
}

interface WorkbenchStore {
  stage: WorkbenchStage;
  setStage: (stage: WorkbenchStage) => void;

  activeBulletId: string | null;
  hoveredBulletId: string | null;
  setActiveBulletId: (id: string | null) => void;
  setHoveredBulletId: (id: string | null) => void;

  decisions: Record<string, DecisionEntry>;
  hydrateDecisions: (map: Record<string, DecisionEntry>) => void;
  setDecision: (id: string, decision: BulletDecision, editedText?: string | null) => void;

  templateId: TemplateId;
  setTemplateId: (t: TemplateId) => void;

  layout: LayoutSettings;
  setLayout: (patch: Partial<LayoutSettings>) => void;

  mobilePreviewOpen: boolean;
  setMobilePreviewOpen: (open: boolean) => void;

  reset: () => void;
}

const DEFAULT_LAYOUT: LayoutSettings = {
  density: "normal",
  margins: "normal",
  font_scale: 1.0,
};

export const useWorkbenchStore = create<WorkbenchStore>((set) => ({
  stage: 1,
  setStage: (stage) => set({ stage }),

  activeBulletId: null,
  hoveredBulletId: null,
  setActiveBulletId: (activeBulletId) => set({ activeBulletId }),
  setHoveredBulletId: (hoveredBulletId) => set({ hoveredBulletId }),

  decisions: {},
  hydrateDecisions: (decisions) => set({ decisions }),
  setDecision: (id, decision, edited_text = null) =>
    set((state) => ({
      decisions: {
        ...state.decisions,
        [id]: { decision, edited_text },
      },
    })),

  templateId: "classic_harvard",
  setTemplateId: (templateId) => set({ templateId }),

  layout: DEFAULT_LAYOUT,
  setLayout: (patch) => set((state) => ({ layout: { ...state.layout, ...patch } })),

  mobilePreviewOpen: false,
  setMobilePreviewOpen: (mobilePreviewOpen) => set({ mobilePreviewOpen }),

  reset: () =>
    set({
      stage: 1,
      activeBulletId: null,
      hoveredBulletId: null,
      decisions: {},
      templateId: "classic_harvard",
      layout: DEFAULT_LAYOUT,
      mobilePreviewOpen: false,
    }),
}));
