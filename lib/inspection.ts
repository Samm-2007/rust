import { z } from "zod";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const SUPPORTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const DEFAULT_STANDARD = "ASME BPVC Section V, Article 2";
export const SCREENING_NOTICE =
  "این نتیجه فقط ابزار کمکی غربالگری است و جایگزین تفسیر، پذیرش یا تأیید نهایی بازرس دارای صلاحیت نیست.";

export const issueCodes = [
  "NO_SIGNIFICANT_DEFECT",
  "POROSITY",
  "SLAG_INCLUSION",
  "CRACK",
  "LACK_OF_FUSION",
  "INCOMPLETE_PENETRATION",
  "UNDERCUT",
  "BURN_THROUGH",
  "GEOMETRIC_DISCONTINUITY",
  "OTHER",
  "UNCERTAIN",
  "UNRELATED_IMAGE",
] as const;

export type IssueCode = (typeof issueCodes)[number];

export const issueLabels: Record<IssueCode, string> = {
  NO_SIGNIFICANT_DEFECT: "نشانه معناداری مشاهده نشد",
  POROSITY: "تخلخل",
  SLAG_INCLUSION: "حبس سرباره",
  CRACK: "ترک",
  LACK_OF_FUSION: "عدم ذوب",
  INCOMPLETE_PENETRATION: "نفوذ ناقص",
  UNDERCUT: "بریدگی کناره جوش",
  BURN_THROUGH: "سوختگی و نفوذ بیش از حد",
  GEOMETRIC_DISCONTINUITY: "ناپیوستگی هندسی",
  OTHER: "نشانه دیگر",
  UNCERTAIN: "نامشخص؛ نیازمند بازبینی دستی",
  UNRELATED_IMAGE: "تصویر نامرتبط",
};

export const severityCodes = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type SeverityCode = (typeof severityCodes)[number];

export const severityLabels: Record<SeverityCode, string> = {
  LOW: "کم",
  MEDIUM: "متوسط",
  HIGH: "بالا",
  CRITICAL: "بحرانی",
};

export const finalResultValues = ["PASSED", "FAILED", "MANUAL_REVIEW", "UNRELATED"] as const;
export const aiFinalResultValues = ["PASSED", "FAILED", "UNRELATED"] as const;
export type FinalResultValue = (typeof finalResultValues)[number];
export type InspectionStatusValue = "ANALYZING" | "COMPLETED" | "FAILED";

export const inspectionMetadataSchema = z
  .object({
    referenceId: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^WR-\d{8}-\d{3}$/)
      .optional(),
    standard: z
      .string()
      .trim()
      .min(2)
      .max(200)
      .transform((value) => value.replace(/\s+/g, " "))
      .optional(),
  })
  .strict();

const boundedText = (max: number) => z.string().trim().min(1).max(max);

const CJK_CHARACTER_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/gu;

export function sanitizeAiText(value: string): string {
  return value.replace(CJK_CHARACTER_PATTERN, " بررسی ").replace(/\s+/g, " ").trim();
}

export const measurementSchema = z
  .object({
    name: boundedText(100),
    value: z.number().finite().min(-100000).max(100000),
    unit: boundedText(24),
  })
  .strict();

export const aiFindingSchema = z
  .object({
    type: z.enum(issueCodes),
    label: boundedText(120),
    count: z.number().int().min(1).max(50),
    maxSizeMm: z.number().finite().min(0).max(1000).nullable(),
    severity: z.enum(severityCodes),
    xPercent: z.number().finite().min(0).max(100),
    yPercent: z.number().finite().min(0).max(100),
    widthPercent: z.number().finite().min(0).max(100),
    heightPercent: z.number().finite().min(0).max(100),
    affectedPercent: z.number().finite().min(0).max(100),
    note: boundedText(400),
  })
  .strict();

export const aiAnalysisSchema = z
  .object({
    finalResult: z.enum(aiFinalResultValues),
    weldQuality: z.number().finite().min(0).max(100),
    riskScore: z.number().finite().min(0).max(100),
    severity: z.enum(severityCodes),
    primaryIssue: z.enum(issueCodes),
    primaryIssueLabel: boundedText(120),
    problem: boundedText(800),
    summary: boundedText(1200),
    appliedStandard: boundedText(240),
    aiConfidence: z.number().finite().min(0).max(100),
    coverageQuality: z.number().finite().min(0).max(100),
    recommendations: z.array(boundedText(280)).max(8),
    measurements: z.array(measurementSchema).max(12),
    findings: z.array(aiFindingSchema).max(24),
  })
  .strict();

export type AiAnalysis = z.infer<typeof aiAnalysisSchema>;

/** JSON Schema sent to the provider. It mirrors aiAnalysisSchema and is intentionally strict. */
export const aiAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "finalResult",
    "weldQuality",
    "riskScore",
    "severity",
    "primaryIssue",
    "primaryIssueLabel",
    "problem",
    "summary",
    "appliedStandard",
    "aiConfidence",
    "coverageQuality",
    "recommendations",
    "measurements",
    "findings",
  ],
  properties: {
    finalResult: {
      type: "string",
      enum: aiFinalResultValues,
      description: "UNRELATED only when the image is not plausibly a weld radiograph; otherwise always choose PASSED or FAILED as the best visual guess.",
    },
    weldQuality: { type: "number", minimum: 0, maximum: 100 },
    riskScore: { type: "number", minimum: 0, maximum: 100 },
    severity: { type: "string", enum: severityCodes },
    primaryIssue: { type: "string", enum: issueCodes },
    primaryIssueLabel: {
      type: "string",
      minLength: 1,
      maxLength: 120,
      description: "Precise, concise Persian name for the primary visible indication; it may be more specific than primaryIssue.",
    },
    problem: { type: "string", minLength: 1, maxLength: 800 },
    summary: { type: "string", minLength: 1, maxLength: 1200 },
    appliedStandard: { type: "string", minLength: 1, maxLength: 240 },
    aiConfidence: {
      type: "number",
      minimum: 0,
      maximum: 100,
      description: "Confidence score on a 0-100 scale. Return 86, never 0.86.",
    },
    coverageQuality: {
      type: "number",
      minimum: 0,
      maximum: 100,
      description: "Image coverage score on a 0-100 scale. Return 74, never 0.74.",
    },
    recommendations: {
      type: "array",
      maxItems: 8,
      items: { type: "string", minLength: 1, maxLength: 280 },
    },
    measurements: {
      type: "array",
      maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "value", "unit"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 100 },
          value: { type: "number", minimum: -100000, maximum: 100000 },
          unit: { type: "string", minLength: 1, maxLength: 24 },
        },
      },
    },
    findings: {
      type: "array",
      maxItems: 24,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "type",
          "label",
          "count",
          "maxSizeMm",
          "severity",
          "xPercent",
          "yPercent",
          "widthPercent",
          "heightPercent",
          "affectedPercent",
          "note",
        ],
        properties: {
          type: { type: "string", enum: issueCodes },
          label: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Precise Persian name for this visible indication. Use a specific name even when type is OTHER.",
          },
          count: { type: "integer", minimum: 1, maximum: 50 },
          maxSizeMm: { type: ["number", "null"], minimum: 0, maximum: 1000 },
          severity: { type: "string", enum: severityCodes },
          xPercent: { type: "number", minimum: 0, maximum: 100 },
          yPercent: { type: "number", minimum: 0, maximum: 100 },
          widthPercent: { type: "number", minimum: 0, maximum: 100 },
          heightPercent: { type: "number", minimum: 0, maximum: 100 },
          affectedPercent: { type: "number", minimum: 0, maximum: 100 },
          note: { type: "string", minLength: 1, maxLength: 400 },
        },
      },
    },
  },
} as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundMetric = (value: number) => Math.round(clamp(value, 0, 100));
const roundProbabilityMetric = (value: number) => roundMetric(value > 0 && value <= 1 ? value * 100 : value);
const roundTo = (value: number, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

export type NormalizedAnalysis = Omit<AiAnalysis, "primaryIssue" | "severity" | "findings"> & {
  primaryIssue: string;
  severity: string;
  findings: Array<Omit<AiAnalysis["findings"][number], "type" | "severity"> & { type: string; severity: string }>;
};

export function normalizeAnalysis(value: AiAnalysis): NormalizedAnalysis {
  const confidence = roundProbabilityMetric(value.aiConfidence);
  const coverage = roundProbabilityMetric(value.coverageQuality);
  return {
    ...value,
    finalResult: value.finalResult,
    weldQuality: roundMetric(value.weldQuality),
    riskScore: roundMetric(value.riskScore),
    severity: severityLabels[value.severity],
    primaryIssue: sanitizeAiText(value.primaryIssueLabel) || issueLabels[value.primaryIssue],
    problem: sanitizeAiText(value.problem),
    summary: sanitizeAiText(value.summary),
    aiConfidence: confidence,
    coverageQuality: coverage,
    recommendations: value.recommendations.slice(0, 8).map(sanitizeAiText).filter(Boolean),
    measurements: value.measurements.slice(0, 12).map((measurement) => ({
      ...measurement,
      name: sanitizeAiText(measurement.name),
      unit: sanitizeAiText(measurement.unit),
      value: roundTo(measurement.value),
    })),
    findings: value.findings.slice(0, 24).map((finding) => {
      const xPercent = roundTo(clamp(finding.xPercent, 0, 100));
      const yPercent = roundTo(clamp(finding.yPercent, 0, 100));
      return {
        ...finding,
        type: sanitizeAiText(finding.label) || issueLabels[finding.type],
        note: sanitizeAiText(finding.note),
        severity: severityLabels[finding.severity],
        count: Math.round(clamp(finding.count, 1, 50)),
        maxSizeMm: finding.maxSizeMm === null ? null : roundTo(clamp(finding.maxSizeMm, 0, 1000)),
        xPercent,
        yPercent,
        widthPercent: roundTo(clamp(finding.widthPercent, 0, 100 - xPercent)),
        heightPercent: roundTo(clamp(finding.heightPercent, 0, 100 - yPercent)),
        affectedPercent: roundTo(clamp(finding.affectedPercent, 0, 100)),
      };
    }),
  };
}

export type Measurement = z.infer<typeof measurementSchema>;

export type FindingView = {
  id: string;
  type: string;
  count: number;
  maxSizeMm: number | null;
  severity: string;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  affectedPercent: number;
  note: string | null;
};

export type InspectionListItem = {
  id: string;
  referenceCode: string;
  status: InspectionStatusValue;
  originalFileName: string;
  createdAt: string;
  analyzedAt: string | null;
  model: string;
  finalResult: FinalResultValue | null;
  weldQuality: number | null;
  riskScore: number | null;
  primaryIssue: string | null;
  aiConfidence: number | null;
  coverageQuality: number | null;
};

export type InspectionDetail = InspectionListItem & {
  mimeType: string;
  imageSize: number;
  updatedAt: string;
  severity: string | null;
  problem: string | null;
  summary: string | null;
  appliedStandard: string;
  recommendations: string[];
  measurements: Measurement[];
  errorMessage: string | null;
  rawResponse: unknown;
  findings: FindingView[];
  imageUrl: string;
  screeningNotice: string;
};

export type InspectionStats = {
  total: number;
  completed: number;
  passed: number;
  failed: number;
  manualReview: number;
  analyzing: number;
};
