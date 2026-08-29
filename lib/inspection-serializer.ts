import type { Finding, Inspection } from "@prisma/client";
import { z } from "zod";

import {
  SCREENING_NOTICE,
  measurementSchema,
  sanitizeAiText,
  type InspectionDetail,
  type InspectionListItem,
  type Measurement,
} from "@/lib/inspection";

const recommendationsSchema = z.array(z.string().trim().min(1).max(280)).max(8);
const measurementsSchema = z.array(measurementSchema).max(12);

function serializeDate(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

function recommendationsFromJson(value: unknown): string[] {
  const parsed = recommendationsSchema.safeParse(value);
  return parsed.success ? parsed.data.map(sanitizeAiText).filter(Boolean) : [];
}

function measurementsFromJson(value: unknown): Measurement[] {
  const parsed = measurementsSchema.safeParse(value);
  return parsed.success
    ? parsed.data.map((measurement) => ({
        ...measurement,
        name: sanitizeAiText(measurement.name),
        unit: sanitizeAiText(measurement.unit),
      }))
    : [];
}

type ListInspectionRecord = Pick<
  Inspection,
  | "id"
  | "referenceCode"
  | "status"
  | "originalFileName"
  | "createdAt"
  | "analyzedAt"
  | "model"
  | "finalResult"
  | "weldQuality"
  | "riskScore"
  | "primaryIssue"
  | "aiConfidence"
  | "coverageQuality"
>;

export function serializeInspectionListItem(inspection: ListInspectionRecord): InspectionListItem {
  return {
    id: inspection.id,
    referenceCode: inspection.referenceCode,
    status: inspection.status,
    originalFileName: inspection.originalFileName,
    createdAt: inspection.createdAt.toISOString(),
    analyzedAt: serializeDate(inspection.analyzedAt),
    model: inspection.model,
    finalResult: inspection.finalResult,
    weldQuality: inspection.weldQuality,
    riskScore: inspection.riskScore,
    primaryIssue: inspection.primaryIssue ? sanitizeAiText(inspection.primaryIssue) : null,
    aiConfidence: inspection.aiConfidence,
    coverageQuality: inspection.coverageQuality,
  };
}

export function serializeInspectionDetail(
  inspection: Omit<Inspection, "imageData"> & { findings: Finding[] },
): InspectionDetail {
  return {
    ...serializeInspectionListItem(inspection),
    mimeType: inspection.mimeType,
    imageSize: inspection.imageSize,
    updatedAt: inspection.updatedAt.toISOString(),
    severity: inspection.severity,
    problem: inspection.problem ? sanitizeAiText(inspection.problem) : null,
    summary: inspection.summary ? sanitizeAiText(inspection.summary) : null,
    appliedStandard: inspection.appliedStandard,
    recommendations: recommendationsFromJson(inspection.recommendations),
    measurements: measurementsFromJson(inspection.measurements),
    errorMessage: inspection.errorMessage,
    rawResponse: inspection.rawResponse,
    findings: inspection.findings.map((finding) => ({
      id: finding.id,
      type: sanitizeAiText(finding.type),
      count: finding.count,
      maxSizeMm: finding.maxSizeMm,
      severity: finding.severity,
      xPercent: finding.xPercent,
      yPercent: finding.yPercent,
      widthPercent: finding.widthPercent,
      heightPercent: finding.heightPercent,
      affectedPercent: finding.affectedPercent,
      note: finding.note ? sanitizeAiText(finding.note) : null,
    })),
    imageUrl: `/api/inspections/${encodeURIComponent(inspection.id)}/image`,
    screeningNotice: SCREENING_NOTICE,
  };
}
