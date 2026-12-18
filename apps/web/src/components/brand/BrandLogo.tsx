import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  size?: number;
  variant?: "default" | "light";
}

/** Candidate Copilot geometric double-chevron + steel-blue triangle mark. */
export function BrandLogo({ className, size = 32, variant = "default" }: BrandLogoProps) {
  const bgFill = variant === "light" ? "#FFFFFF" : "#111318";
  const chevronFill = variant === "light" ? "#010625" : "#F8F7F4";
  const accentFill = "#466D9B";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill={bgFill} />
      {/* Upper trajectory chevron */}
      <path d="M16 32L32 16L48 32V40.5L32 24.5L16 40.5V32Z" fill={chevronFill} />
      {/* Lower grounding chevron */}
      <path d="M16 44L32 28L48 44V51.5L32 35.5L16 51.5V44Z" fill={chevronFill} />
      {/* Steel-blue precision fulcrum triangle */}
      <path d="M24.5 46.5L32 38.5L39.5 46.5H24.5Z" fill={accentFill} />
    </svg>
  );
}
