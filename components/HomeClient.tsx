"use client";

import { useRef } from "react";
import Hero from "@/components/Hero";
import DemoDashboard from "@/components/DemoDashboard";

interface HomeClientProps {
  demoMode: boolean;
}

export default function HomeClient({ demoMode }: HomeClientProps) {
  const dashboardRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    dashboardRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-gray-200">
      <Hero onRunDemo={handleScroll} onViewArchitecture={handleScroll} />
      <div ref={dashboardRef}>
        <DemoDashboard demoMode={demoMode} />
      </div>
    </main>
  );
}
