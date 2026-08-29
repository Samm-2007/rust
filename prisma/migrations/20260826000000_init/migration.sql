-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('ANALYZING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "FinalResult" AS ENUM ('PASSED', 'FAILED', 'MANUAL_REVIEW');

-- CreateTable
CREATE TABLE "Inspection" (
    "id" UUID NOT NULL,
    "referenceCode" VARCHAR(32) NOT NULL,
    "status" "InspectionStatus" NOT NULL DEFAULT 'ANALYZING',
    "originalFileName" VARCHAR(255) NOT NULL,
    "mimeType" VARCHAR(64) NOT NULL,
    "imageSize" INTEGER NOT NULL,
    "imageData" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "analyzedAt" TIMESTAMP(3),
    "model" VARCHAR(120) NOT NULL,
    "finalResult" "FinalResult",
    "weldQuality" INTEGER,
    "riskScore" INTEGER,
    "severity" VARCHAR(32),
    "primaryIssue" VARCHAR(120),
    "problem" TEXT,
    "summary" TEXT,
    "appliedStandard" VARCHAR(240) NOT NULL,
    "aiConfidence" INTEGER,
    "coverageQuality" INTEGER,
    "recommendations" JSONB NOT NULL DEFAULT '[]',
    "measurements" JSONB NOT NULL DEFAULT '[]',
    "rawResponse" JSONB,
    "errorMessage" TEXT,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Finding" (
    "id" UUID NOT NULL,
    "inspectionId" UUID NOT NULL,
    "type" VARCHAR(120) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "maxSizeMm" DOUBLE PRECISION,
    "severity" VARCHAR(32) NOT NULL,
    "xPercent" DOUBLE PRECISION NOT NULL,
    "yPercent" DOUBLE PRECISION NOT NULL,
    "widthPercent" DOUBLE PRECISION NOT NULL,
    "heightPercent" DOUBLE PRECISION NOT NULL,
    "affectedPercent" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Finding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Inspection_referenceCode_key" ON "Inspection"("referenceCode");

-- CreateIndex
CREATE INDEX "Inspection_createdAt_idx" ON "Inspection"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "Inspection_status_createdAt_idx" ON "Inspection"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Inspection_finalResult_createdAt_idx" ON "Inspection"("finalResult", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Finding_inspectionId_idx" ON "Finding"("inspectionId");

-- CreateIndex
CREATE INDEX "Finding_type_idx" ON "Finding"("type");

-- AddForeignKey
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
