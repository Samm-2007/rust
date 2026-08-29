import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import {
  DEFAULT_STANDARD,
  MAX_IMAGE_BYTES,
  SUPPORTED_IMAGE_TYPES,
  inspectionMetadataSchema,
  normalizeAnalysis,
  type InspectionStats,
} from "@/lib/inspection";
import { serializeInspectionDetail, serializeInspectionListItem } from "@/lib/inspection-serializer";
import { analyzeWeldImage, DEFAULT_OPENROUTER_MODEL, OpenRouterAnalysisError } from "@/lib/openrouter";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 100;

const MAX_MULTIPART_BYTES = MAX_IMAGE_BYTES + 512 * 1024;

type UploadedFile = {
  name: string;
  type: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
};

function errorResponse(message: string, status: number, inspectionId?: string) {
  return NextResponse.json(
    { error: { message, ...(inspectionId ? { inspectionId } : {}) } },
    { status },
  );
}

function isUploadedFile(value: FormDataEntryValue | null): value is File & UploadedFile {
  return (
    value !== null &&
    typeof value !== "string" &&
    typeof value.name === "string" &&
    typeof value.type === "string" &&
    typeof value.size === "number" &&
    typeof value.arrayBuffer === "function"
  );
}

function isSupportedMimeType(value: string): value is (typeof SUPPORTED_IMAGE_TYPES)[number] {
  return (SUPPORTED_IMAGE_TYPES as readonly string[]).includes(value);
}

function hasExpectedSignature(bytes: Uint8Array, mimeType: (typeof SUPPORTED_IMAGE_TYPES)[number]): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  return (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}

function tehranDateStamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}${part("month")}${part("day")}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function createAnalyzingInspection(input: {
  requestedReferenceCode?: string;
  originalFileName: string;
  mimeType: string;
  imageData: Uint8Array<ArrayBuffer>;
  model: string;
  standard: string;
}) {
  const createWithCode = (referenceCode: string) =>
    prisma.inspection.create({
      data: {
        referenceCode,
        originalFileName: input.originalFileName,
        mimeType: input.mimeType,
        imageSize: input.imageData.byteLength,
        imageData: input.imageData,
        model: input.model,
        appliedStandard: input.standard,
      },
    });

  if (input.requestedReferenceCode) return createWithCode(input.requestedReferenceCode);

  const prefix = `WR-${tehranDateStamp()}-`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const latest = await prisma.inspection.findFirst({
      where: { referenceCode: { startsWith: prefix } },
      orderBy: { referenceCode: "desc" },
      select: { referenceCode: true },
    });
    const latestSequence = latest ? Number.parseInt(latest.referenceCode.slice(prefix.length), 10) : 0;
    const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
    if (nextSequence > 999) throw new Error("DAILY_REFERENCE_LIMIT");
    const referenceCode = `${prefix}${String(nextSequence).padStart(3, "0")}`;
    try {
      return await createWithCode(referenceCode);
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
    }
  }
  throw new Error("REFERENCE_COLLISION");
}

function safeFailureMessage(error: unknown): string {
  if (error instanceof OpenRouterAnalysisError) return error.message.slice(0, 500);
  return "تحلیل به دلیل یک خطای داخلی کامل نشد.";
}

function failureStatus(error: unknown): number {
  if (error instanceof OpenRouterAnalysisError && error.kind === "TIMEOUT") return 504;
  return 502;
}

export async function GET() {
  try {
    const [total, completed, passed, failed, manualReview, analyzing, inspections] = await prisma.$transaction([
      prisma.inspection.count(),
      prisma.inspection.count({ where: { status: "COMPLETED" } }),
      prisma.inspection.count({ where: { finalResult: "PASSED" } }),
      prisma.inspection.count({ where: { OR: [{ finalResult: "FAILED" }, { status: "FAILED" }] } }),
      prisma.inspection.count({ where: { finalResult: "MANUAL_REVIEW" } }),
      prisma.inspection.count({ where: { status: "ANALYZING" } }),
      prisma.inspection.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          referenceCode: true,
          status: true,
          originalFileName: true,
          createdAt: true,
          analyzedAt: true,
          model: true,
          finalResult: true,
          weldQuality: true,
          riskScore: true,
          primaryIssue: true,
          aiConfidence: true,
          coverageQuality: true,
        },
      }),
    ]);
    const stats: InspectionStats = { total, completed, passed, failed, manualReview, analyzing };
    return NextResponse.json({ data: { stats, inspections: inspections.map(serializeInspectionListItem) } });
  } catch {
    return errorResponse("دریافت فهرست بررسی‌ها ممکن نشد.", 500);
  }
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return errorResponse("حجم تصویر نباید بیشتر از ۸ مگابایت باشد.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse("بدنه multipart/form-data معتبر نیست.", 400);
  }

  const image = formData.get("image");
  if (!isUploadedFile(image)) return errorResponse("فیلد image باید یک فایل تصویر باشد.", 400);

  const mimeType = image.type.toLowerCase();
  if (!isSupportedMimeType(mimeType)) {
    return errorResponse("فقط تصویرهای JPEG، PNG و WebP پشتیبانی می‌شوند.", 415);
  }
  if (image.size <= 0) return errorResponse("فایل تصویر خالی است.", 400);
  if (image.size > MAX_IMAGE_BYTES) return errorResponse("حجم تصویر نباید بیشتر از ۸ مگابایت باشد.", 413);

  const rawReferenceId = formData.get("referenceId");
  const rawStandard = formData.get("standard");
  if ((rawReferenceId !== null && typeof rawReferenceId !== "string") || (rawStandard !== null && typeof rawStandard !== "string")) {
    return errorResponse("اطلاعات همراه تصویر معتبر نیست.", 400);
  }
  const metadata = inspectionMetadataSchema.safeParse({
    referenceId: rawReferenceId?.trim() || undefined,
    standard: rawStandard?.trim() || undefined,
  });
  if (!metadata.success) {
    return errorResponse("شناسه یا استاندارد واردشده معتبر نیست. قالب شناسه باید WR-YYYYMMDD-XXX باشد.", 400);
  }

  let imageBytes: Uint8Array<ArrayBuffer>;
  try {
    imageBytes = new Uint8Array(await image.arrayBuffer());
  } catch {
    return errorResponse("خواندن فایل تصویر ممکن نشد.", 400);
  }
  if (imageBytes.byteLength !== image.size || imageBytes.byteLength > MAX_IMAGE_BYTES) {
    return errorResponse("اندازه فایل تصویر معتبر نیست.", 400);
  }
  if (!hasExpectedSignature(imageBytes, mimeType)) {
    return errorResponse("محتوای فایل با نوع تصویر اعلام‌شده سازگار نیست.", 400);
  }

  const model = process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
  const standard = metadata.data.standard ?? DEFAULT_STANDARD;
  let inspection: Awaited<ReturnType<typeof createAnalyzingInspection>>;
  try {
    inspection = await createAnalyzingInspection({
      requestedReferenceCode: metadata.data.referenceId,
      originalFileName: (image.name.trim() || "weld-image").slice(0, 255),
      mimeType,
      imageData: imageBytes,
      model,
      standard,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) return errorResponse("این شناسه بررسی قبلاً ثبت شده است.", 409);
    if (error instanceof Error && error.message === "DAILY_REFERENCE_LIMIT") {
      return errorResponse("ظرفیت شناسه‌های امروز تکمیل شده است.", 503);
    }
    return errorResponse("ثبت اولیه بررسی در پایگاه داده ممکن نشد.", 500);
  }

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    const message = "کلید OPENROUTER_API_KEY روی سرور تنظیم نشده است.";
    await prisma.inspection
      .update({
        where: { id: inspection.id },
        data: { status: "FAILED", analyzedAt: new Date(), errorMessage: message },
      })
      .catch(() => undefined);
    return errorResponse(message, 503, inspection.id);
  }

  try {
    const providerResult = await analyzeWeldImage({
      apiKey,
      baseUrl: process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
      model,
      imageBytes,
      mimeType,
      referenceCode: inspection.referenceCode,
      standard,
      httpReferer:
        process.env.OPENROUTER_HTTP_REFERER?.trim() || process.env.APP_URL?.trim() || undefined,
      appTitle: process.env.OPENROUTER_APP_TITLE?.trim() || "Weld RT AI Screening",
    });
    const normalized = normalizeAnalysis(providerResult.analysis);
    const rawResponse = JSON.parse(JSON.stringify(providerResult.raw)) as Prisma.InputJsonValue;

    const completed = await prisma.inspection.update({
      where: { id: inspection.id },
      data: {
        status: "COMPLETED",
        analyzedAt: new Date(),
        finalResult: normalized.finalResult,
        weldQuality: normalized.weldQuality,
        riskScore: normalized.riskScore,
        severity: normalized.severity,
        primaryIssue: normalized.primaryIssue,
        problem: normalized.problem,
        summary: normalized.summary,
        // The governing reference comes from server-validated input, not a model claim.
        appliedStandard: standard,
        aiConfidence: normalized.aiConfidence,
        coverageQuality: normalized.coverageQuality,
        recommendations: normalized.recommendations as Prisma.InputJsonValue,
        measurements: normalized.measurements as Prisma.InputJsonValue,
        rawResponse,
        errorMessage: null,
        ...(normalized.findings.length > 0
          ? {
              findings: {
                create: normalized.findings.map((finding) => ({
                  type: finding.type,
                  count: finding.count,
                  maxSizeMm: finding.maxSizeMm,
                  severity: finding.severity,
                  xPercent: finding.xPercent,
                  yPercent: finding.yPercent,
                  widthPercent: finding.widthPercent,
                  heightPercent: finding.heightPercent,
                  affectedPercent: finding.affectedPercent,
                  note: finding.note,
                })),
              },
            }
          : {}),
      },
      omit: { imageData: true },
      include: { findings: { orderBy: { createdAt: "asc" } } },
    });

    return NextResponse.json({ data: serializeInspectionDetail(completed) }, { status: 201 });
  } catch (error) {
    const message = safeFailureMessage(error);
    await prisma.inspection
      .update({
        where: { id: inspection.id },
        data: { status: "FAILED", analyzedAt: new Date(), errorMessage: message },
      })
      .catch(() => undefined);
    return errorResponse(message, failureStatus(error), inspection.id);
  }
}
