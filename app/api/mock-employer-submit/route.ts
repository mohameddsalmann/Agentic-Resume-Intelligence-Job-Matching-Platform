import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { human_approved, payload } = body;

    if (!human_approved || human_approved !== true) {
      return NextResponse.json(
        {
          error: "Human approval is required before submission. This is a safety measure.",
          status: "rejected",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      status: "mock_received",
      message: "This is a mock endpoint. No real submission was made to any employer.",
      received_payload: payload,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
