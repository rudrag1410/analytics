-- CreateEnum
CREATE TYPE "Goal" AS ENUM ('HEALTH', 'PRODUCTIVITY', 'LEARNING', 'MINDFULNESS', 'OTHER');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "goal" "Goal";
