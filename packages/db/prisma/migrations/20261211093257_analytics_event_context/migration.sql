-- AlterTable
ALTER TABLE "analytics_events" ADD COLUMN     "context" JSONB NOT NULL DEFAULT '{}';
