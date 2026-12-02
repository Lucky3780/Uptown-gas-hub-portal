ALTER TABLE "affiliates" ADD COLUMN "referred_by_affiliate_id" uuid;
--> statement-breakpoint
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_referred_by_affiliate_id_affiliates_id_fk" FOREIGN KEY ("referred_by_affiliate_id") REFERENCES "public"."affiliates"("id") ON DELETE set null;
--> statement-breakpoint
CREATE INDEX "affiliates_referred_by_idx" ON "affiliates" USING btree ("referred_by_affiliate_id");