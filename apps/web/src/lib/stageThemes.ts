import type { WorkbenchStage } from "@/stores/workbenchStore";

export interface StageTheme {
  stage: WorkbenchStage;
  code: string;
  label: string;
  accentHex: string;
  barClass: string;
  borderTopClass: string;
  railActiveClass: string;
  badgeClass: string;
  eyebrowClass: string;
  btnClass: string;
  softBgClass: string;
  iconColorClass: string;
}

/** Distinct, high-contrast color identity per workbench stage harmonized with #010625 + #466D9B. */
export const STAGE_THEMES: Record<WorkbenchStage, StageTheme> = {
  1: {
    stage: 1,
    code: "01",
    label: "Upload",
    accentHex: "#1E3A5F",
    barClass: "bg-[#1E3A5F]",
    borderTopClass: "border-t-[3px] border-t-[#1E3A5F]",
    railActiveClass: "bg-[#1E3A5F] text-white border-[#1E3A5F] shadow-sm",
    badgeClass: "bg-[#EBF1F8] text-[#1E3A5F] border-[#BDD0E6]",
    eyebrowClass: "text-[#1E3A5F]",
    btnClass: "bg-[#1E3A5F] hover:bg-[#142944] text-white",
    softBgClass: "bg-[#F1F5FA]",
    iconColorClass: "text-[#1E3A5F]",
  },
  2: {
    stage: 2,
    code: "02",
    label: "Parser",
    accentHex: "#0F766E",
    barClass: "bg-[#0F766E]",
    borderTopClass: "border-t-[3px] border-t-[#0F766E]",
    railActiveClass: "bg-[#0F766E] text-white border-[#0F766E] shadow-sm",
    badgeClass: "bg-[#E6F7F5] text-[#0F766E] border-[#99DFD9]",
    eyebrowClass: "text-[#0F766E]",
    btnClass: "bg-[#0F766E] hover:bg-[#0D5E58] text-white",
    softBgClass: "bg-[#F0FAF9]",
    iconColorClass: "text-[#0F766E]",
  },
  3: {
    stage: 3,
    code: "03",
    label: "Profile",
    accentHex: "#1D4ED8",
    barClass: "bg-[#1D4ED8]",
    borderTopClass: "border-t-[3px] border-t-[#1D4ED8]",
    railActiveClass: "bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm",
    badgeClass: "bg-[#EAF0FE] text-[#1D4ED8] border-[#B6CBFA]",
    eyebrowClass: "text-[#1D4ED8]",
    btnClass: "bg-[#1D4ED8] hover:bg-[#1E40AF] text-white",
    softBgClass: "bg-[#F2F6FF]",
    iconColorClass: "text-[#1D4ED8]",
  },
  4: {
    stage: 4,
    code: "04",
    label: "Gap",
    accentHex: "#6D28D9",
    barClass: "bg-[#6D28D9]",
    borderTopClass: "border-t-[3px] border-t-[#6D28D9]",
    railActiveClass: "bg-[#6D28D9] text-white border-[#6D28D9] shadow-sm",
    badgeClass: "bg-[#F3EEFF] text-[#6D28D9] border-[#CFC0FA]",
    eyebrowClass: "text-[#6D28D9]",
    btnClass: "bg-[#6D28D9] hover:bg-[#5B21B6] text-white",
    softBgClass: "bg-[#F7F4FF]",
    iconColorClass: "text-[#6D28D9]",
  },
  5: {
    stage: 5,
    code: "05",
    label: "Clarify",
    accentHex: "#0F4C81",
    barClass: "bg-[#0F4C81]",
    borderTopClass: "border-t-[3px] border-t-[#0F4C81]",
    railActiveClass: "bg-[#0F4C81] text-white border-[#0F4C81] shadow-sm",
    badgeClass: "bg-[#EEF4FA] text-[#0F4C81] border-[#C5D8EB]",
    eyebrowClass: "text-[#0F4C81]",
    btnClass: "bg-[#0F4C81] hover:bg-[#0B3A63] text-white",
    softBgClass: "bg-[#F5F8FC]",
    iconColorClass: "text-[#0F4C81]",
  },
  6: {
    stage: 6,
    code: "06",
    label: "Diff",
    accentHex: "#047857",
    barClass: "bg-[#047857]",
    borderTopClass: "border-t-[3px] border-t-[#047857]",
    railActiveClass: "bg-[#047857] text-white border-[#047857] shadow-sm",
    badgeClass: "bg-[#E7F8F1] text-[#047857] border-[#9CE5C9]",
    eyebrowClass: "text-[#047857]",
    btnClass: "bg-[#047857] hover:bg-[#065F46] text-white",
    softBgClass: "bg-[#F0FBF6]",
    iconColorClass: "text-[#047857]",
  },
  7: {
    stage: 7,
    code: "07",
    label: "Studio",
    accentHex: "#312E81",
    barClass: "bg-[#312E81]",
    borderTopClass: "border-t-[3px] border-t-[#312E81]",
    railActiveClass: "bg-[#312E81] text-white border-[#312E81] shadow-sm",
    badgeClass: "bg-[#ECECFB] text-[#312E81] border-[#C1C0F3]",
    eyebrowClass: "text-[#312E81]",
    btnClass: "bg-[#312E81] hover:bg-[#242162] text-white",
    softBgClass: "bg-[#F4F4FD]",
    iconColorClass: "text-[#312E81]",
  },
  8: {
    stage: 8,
    code: "08",
    label: "Hub",
    accentHex: "#0F172A",
    barClass: "bg-[#0F172A]",
    borderTopClass: "border-t-[3px] border-t-[#0F172A]",
    railActiveClass: "bg-[#0F172A] text-white border-[#0F172A] shadow-sm",
    badgeClass: "bg-[#E2E8F0] text-[#0F172A] border-[#CBD5E1]",
    eyebrowClass: "text-[#0F172A]",
    btnClass: "bg-[#0F172A] hover:bg-[#1E293B] text-white",
    softBgClass: "bg-[#F1F5F9]",
    iconColorClass: "text-[#0F172A]",
  },
};
