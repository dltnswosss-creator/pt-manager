-- CreateTable
CREATE TABLE "MovementAssessment" (
    "id" SERIAL NOT NULL,
    "clientId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "strengths" JSONB NOT NULL,
    "priorities" JSONB NOT NULL,
    "goal" TEXT,
    "stages" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MovementAssessment_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "MovementAssessment" ADD CONSTRAINT "MovementAssessment_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
