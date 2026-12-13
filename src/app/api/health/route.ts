import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";

export async function GET() {
  try {
    await connectDB();
    const ping = await mongoose.connection.db?.admin().ping();
    if (!ping?.ok) throw new Error("ping failed");
    return NextResponse.json({ ok: true, data: { status: "healthy", db: "connected" } });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UNAVAILABLE", message: "Database unavailable" } },
      { status: 503 },
    );
  }
}
