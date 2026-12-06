DROP TABLE "public"."whatsapp_inquiries";
--> statement-breakpoint
DROP TYPE "public"."whatsapp_inquiry_status";
--> statement-breakpoint
CREATE TYPE "public"."customer_order_request_status" AS ENUM('pending', 'linked');
--> statement-breakpoint
CREATE TABLE "customer_order_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text NOT NULL,
	"cylinder_size" text NOT NULL,
	"quantity" integer NOT NULL,
	"notes" text,
	"status" "customer_order_request_status" DEFAULT 'pending' NOT NULL,
	"refill_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customer_order_requests" ADD CONSTRAINT "customer_order_requests_affiliate_id_affiliates_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id") ON DELETE restrict;
--> statement-breakpoint
ALTER TABLE "customer_order_requests" ADD CONSTRAINT "customer_order_requests_refill_id_refills_id_fk" FOREIGN KEY ("refill_id") REFERENCES "public"."refills"("id") ON DELETE set null;
--> statement-breakpoint
ALTER TABLE public.customer_order_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.customer_order_requests FROM anon, authenticated;
--> statement-breakpoint
CREATE INDEX "customer_order_requests_status_created_idx" ON "customer_order_requests" USING btree ("status","created_at");
--> statement-breakpoint
CREATE INDEX "customer_order_requests_affiliate_created_idx" ON "customer_order_requests" USING btree ("affiliate_id","created_at");
