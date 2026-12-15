-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "dominantHand" TEXT NOT NULL DEFAULT 'right',
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'active',
ADD COLUMN     "plannedSessionsPerWeek" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "bodyWeightSharingOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "medicationAffectsHR" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Schedule" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "painNrs" INTEGER,
ADD COLUMN     "painLocation" TEXT,
ADD COLUMN     "fearScore" INTEGER,
ADD COLUMN     "sessionRpe" INTEGER,
ADD COLUMN     "conditionNote" TEXT;

-- AlterTable
ALTER TABLE "InBodyRecord" ADD COLUMN     "totalBodyWaterL" DOUBLE PRECISION,
ADD COLUMN     "waistCm1" DOUBLE PRECISION,
ADD COLUMN     "waistCm2" DOUBLE PRECISION,
ADD COLUMN     "biaConditionsOk" BOOLEAN,
ADD COLUMN     "menstruation" BOOLEAN;

-- CreateTable
CREATE TABLE "Assessment" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "restingSbp" INTEGER,
    "restingDbp" INTEGER,
    "gripRight1" DOUBLE PRECISION,
    "gripRight2" DOUBLE PRECISION,
    "gripRight3" DOUBLE PRECISION,
    "gripLeft1" DOUBLE PRECISION,
    "gripLeft2" DOUBLE PRECISION,
    "gripLeft3" DOUBLE PRECISION,
    "pushupVariant" TEXT,
    "pushupReps" INTEGER,
    "wallSitLevel" TEXT,
    "wallSitSeconds" INTEGER,
    "boxSquatReps1min" INTEGER,
    "boxHeightCm" INTEGER,
    "cardioMode" TEXT,
    "tmSpeedKmh" DOUBLE PRECISION,
    "tmHrLast15s" INTEGER,
    "tmHrMin3" INTEGER,
    "stepBoxHeightCm" INTEGER,
    "stepCadencePerMin" INTEGER,
    "stepRecoveryHr1min" INTEGER,
    "testStoppedReason" TEXT,
    "trainerNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consent" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "agreed" BOOLEAN NOT NULL DEFAULT true,
    "agreedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retentionUntil" TEXT,
    "documentVersion" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Consent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Package" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "totalSessions" INTEGER NOT NULL,
    "startDate" TEXT NOT NULL,
    "expiryDate" TEXT,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWeight" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "weightKg" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyWeight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklySelfExercise" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "weekStart" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklySelfExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "snoozedUntil" TEXT,
    "resolutionNote" TEXT,
    "conditionCleared" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "restingSbpLimit" INTEGER NOT NULL DEFAULT 140,
    "restingDbpLimit" INTEGER NOT NULL DEFAULT 90,
    "alertNoShowDays" INTEGER NOT NULL DEFAULT 7,
    "alertSilenceDays" INTEGER NOT NULL DEFAULT 14,
    "alertAttendanceWindowDays" INTEGER NOT NULL DEFAULT 28,
    "alertAttendanceRate" DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    "alertPainNrsThreshold" INTEGER NOT NULL DEFAULT 7,
    "alertPainJump" INTEGER NOT NULL DEFAULT 3,
    "alertPainWindowDays" INTEGER NOT NULL DEFAULT 28,
    "alertPainCount" INTEGER NOT NULL DEFAULT 2,
    "alertRemainingSessions" INTEGER NOT NULL DEFAULT 3,
    "alertAssessmentDueDays" INTEGER NOT NULL DEFAULT 28,
    "alertNoExerciseWeeks" INTEGER NOT NULL DEFAULT 2,
    "alertNoWeightDays" INTEGER NOT NULL DEFAULT 7,
    "alertExpirySoonDays" INTEGER NOT NULL DEFAULT 14,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Assessment_clientId_date_key" ON "Assessment"("clientId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Consent_clientId_type_key" ON "Consent"("clientId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "DailyWeight_clientId_date_key" ON "DailyWeight"("clientId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklySelfExercise_clientId_weekStart_key" ON "WeeklySelfExercise"("clientId", "weekStart");

-- CreateIndex
CREATE INDEX "Alert_clientId_code_status_idx" ON "Alert"("clientId", "code", "status");

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Package" ADD CONSTRAINT "Package_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWeight" ADD CONSTRAINT "DailyWeight_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklySelfExercise" ADD CONSTRAINT "WeeklySelfExercise_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
