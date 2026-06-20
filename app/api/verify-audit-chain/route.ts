import { NextRequest, NextResponse } from "next/server";
import { verifyChain } from "@/lib/audit/tamper";
import type { AuditEvent } from "@/lib/schemas/analysis";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { audit_events } = body as { audit_events: AuditEvent[] };

    if (!audit_events || !Array.isArray(audit_events)) {
      return NextResponse.json(
        { error: "audit_events array is required" },
        { status: 400 }
      );
    }

    const result = verifyChain(audit_events);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
