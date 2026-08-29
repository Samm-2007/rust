import { NextResponse } from "next/server";

import { serializeInspectionDetail } from "@/lib/inspection-serializer";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: { message: "بررسی موردنظر پیدا نشد." } }, { status: 404 });
  }
  try {
    const inspection = await prisma.inspection.findUnique({
      where: { id },
      omit: { imageData: true },
      include: { findings: { orderBy: { createdAt: "asc" } } },
    });
    if (!inspection) {
      return NextResponse.json({ error: { message: "بررسی موردنظر پیدا نشد." } }, { status: 404 });
    }
    return NextResponse.json({ data: serializeInspectionDetail(inspection) });
  } catch {
    return NextResponse.json({ error: { message: "دریافت نتیجه بررسی ممکن نشد." } }, { status: 500 });
  }
}
