CREATE TYPE "public"."whatsapp_inquiry_status" AS ENUM('pending', 'linked');
--> statement-breakpoint
CREATE TABLE "referral_clicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "whatsapp_inquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"whatsapp_message_id" text NOT NULL,
	"customer_phone" text NOT NULL,
	"customer_name" text,
	"message" text NOT NULL,
	"status" "whatsapp_inquiry_status" DEFAULT 'pending' NOT NULL,
	"refill_id" uuid,
	"received_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "referral_clicks" ADD CONSTRAINT "referral_clicks_affiliate_id_affiliates_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id") ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE "whatsapp_inquiries" ADD CONSTRAINT "whatsapp_inquiries_affiliate_id_affiliates_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id") ON DELETE restrict;
--> statement-breakpoint
ALTER TABLE "whatsapp_inquiries" ADD CONSTRAINT "whatsapp_inquiries_refill_id_refills_id_fk" FOREIGN KEY ("refill_id") REFERENCES "public"."refills"("id") ON DELETE set null;
--> statement-breakpoint
ALTER TABLE public.referral_clicks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.whatsapp_inquiries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.referral_clicks, public.whatsapp_inquiries FROM anon, authenticated;
--> statement-breakpoint
CREATE INDEX "referral_clicks_affiliate_created_idx" ON "referral_clicks" USING btree ("affiliate_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "whatsapp_inquiries_message_unique" ON "whatsapp_inquiries" USING btree ("whatsapp_message_id");
--> statement-breakpoint
CREATE INDEX "whatsapp_inquiries_status_received_idx" ON "whatsapp_inquiries" USING btree ("status","received_at");
--> statement-breakpoint
CREATE INDEX "whatsapp_inquiries_affiliate_received_idx" ON "whatsapp_inquiries" USING btree ("affiliate_id","received_at");
