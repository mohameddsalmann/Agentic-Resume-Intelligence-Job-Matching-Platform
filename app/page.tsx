import { isDemoMode } from "@/lib/llm";
import HomeClient from "@/components/HomeClient";

export default function Home() {
  return <HomeClient demoMode={isDemoMode()} />;
}
