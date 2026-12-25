CREATE TABLE "Order" (
  "id" TEXT PRIMARY KEY,
  "placedAt" DATE NOT NULL,
  "customer" TEXT NOT NULL,
  "region" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "sales" INTEGER NOT NULL,
  "profit" INTEGER NOT NULL
);
CREATE INDEX "Order_placedAt_idx" ON "Order" ("placedAt");
