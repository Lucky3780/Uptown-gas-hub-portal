import {
  integer,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { affiliatesTable } from "./affiliates";
import { refillsTable } from "./refills";

export const customerOrderRequestStatusEnum = pgEnum(
  "customer_order_request_status",
  ["pending", "linked"],
);

export const referralClicksTable = pgTable(
  "referral_clicks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    affiliateId: uuid("affiliate_id")
      .notNull()
      .references(() => affiliatesTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("referral_clicks_affiliate_created_idx").on(
      table.affiliateId,
      table.createdAt,
    ),
  ],
);

export const customerOrderRequestsTable = pgTable(
  "customer_order_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    affiliateId: uuid("affiliate_id")
      .notNull()
      .references(() => affiliatesTable.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    cylinderSize: text("cylinder_size").notNull(),
    quantity: integer("quantity").notNull(),
    notes: text("notes"),
    status: customerOrderRequestStatusEnum("status")
      .notNull()
      .default("pending"),
    refillId: uuid("refill_id").references(() => refillsTable.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("customer_order_requests_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    index("customer_order_requests_affiliate_created_idx").on(
      table.affiliateId,
      table.createdAt,
    ),
  ],
);

export type CustomerOrderRequest =
  typeof customerOrderRequestsTable.$inferSelect;
