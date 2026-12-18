export const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  completed: {
    label: "Tailored",
    cls: "bg-diff-add-bg text-diff-add-text border-emerald-200",
  },
  awaiting_clarification: {
    label: "Needs Q&A",
    cls: "bg-warn-bg text-warn-text border-amber-200",
  },
  awaiting_profile_review: {
    label: "Needs review",
    cls: "bg-accent-soft text-accent border-accent-border",
  },
  ingesting: { label: "Scanning", cls: "bg-subtle text-ink-secondary border-hairline" },
  matching: { label: "Matching", cls: "bg-subtle text-ink-secondary border-hairline" },
  rewriting: { label: "Tailoring", cls: "bg-subtle text-ink-secondary border-hairline" },
  failed: { label: "Failed", cls: "bg-diff-del-bg text-diff-del-text border-rose-200" },
};

export function getStatusBadge(status: string): { label: string; cls: string } {
  return (
    STATUS_BADGE[status] || {
      label: status.replaceAll("_", " "),
      cls: "bg-subtle text-ink-secondary border-hairline",
    }
  );
}
