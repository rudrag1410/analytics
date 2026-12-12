/*
  Warnings:

  - You are about to drop the `stripe_events` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `subscriptions` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "subscriptions" DROP CONSTRAINT "subscriptions_userId_fkey";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "planChangedAt" TIMESTAMP(3);

-- DropTable
DROP TABLE "stripe_events";

-- DropTable
DROP TABLE "subscriptions";
