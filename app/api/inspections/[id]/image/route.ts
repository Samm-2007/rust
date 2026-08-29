import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: { message: "تصویر بررسی پیدا نشد." } }, { status: 404 });
  }
  try {
    const inspection = await prisma.inspection.findUnique({
      where: { id },
      select: { imageData: true, mimeType: true },
    });
    if (!inspection) {
      return NextResponse.json({ error: { message: "تصویر بررسی پیدا نشد." } }, { status: 404 });
    }

    const bytes = new Uint8Array(inspection.imageData);
    return new Response(bytes, {
      headers: {
        "Content-Type": inspection.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: { message: "دریافت تصویر بررسی ممکن نشد." } }, { status: 500 });
  }
}
