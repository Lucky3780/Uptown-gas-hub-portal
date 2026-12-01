import { createHash, randomBytes, randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import type { NodePgTransaction } from "drizzle-orm/node-postgres";
import { db, auditLogsTable, affiliatesTable, notificationsTable, portalSettingsTable, usersTable } from "@workspace/db";
import * as schema from "@workspace/db/schema";
import { logger } from "./logger";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeKenyanPhone(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  const normalized = digits.startsWith("0")
    ? `254${digits.slice(1)}`
    : digits.startsWith("254")
      ? digits
      : digits;
  return /^254[17]\d{8}$/.test(normalized) ? normalized : null;
}

export function makeReferralCode(name: string): string {
  const firstName = name.trim().split(/\s+/)[0]?.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase() || "PARTNER";
  const suffix = randomInt(0, 10_000).toString().padStart(4, "0");
  return `${firstName}${suffix}`;
}

type Transaction = NodePgTransaction<typeof schema, any>;

export async function writeAudit(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  before: unknown,
  after: unknown,
  transaction: Transaction | typeof db = db,
): Promise<void> {
  await transaction.insert(auditLogsTable).values({
    actorUserId,
    action,
    entityType,
    entityId,
    before: before as object | null,
    after: after as object | null,
  });
}

export async function queueNotification(
  affiliateId: string,
  eventType: string,
  title: string,
  message: string,
  transaction: Transaction | typeof db = db,
): Promise<string> {
  const [notification] = await transaction
    .insert(notificationsTable)
    .values({
      affiliateId,
      eventType,
      title,
      message,
      deliveryStatus: "queued",
    })
    .returning({ id: notificationsTable.id });
  return notification.id;
}

export function isMetaWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.META_WHATSAPP_ACCESS_TOKEN &&
      process.env.META_WHATSAPP_PHONE_NUMBER_ID,
  );
}

async function updateNotificationDelivery(
  notificationId: string,
  attempts: number,
  update: {
    status: "sent" | "failed";
    sentAt: Date | null;
    lastError: string | null;
  },
): Promise<void> {
  await db
    .update(notificationsTable)
    .set({
      deliveryStatus: update.status,
      attempts,
      sentAt: update.sentAt,
      lastError: update.lastError,
    })
    .where(eq(notificationsTable.id, notificationId));
}

export async function deliverWhatsAppNotification(
  notificationId: string,
): Promise<void> {
  const settings = await getSettings();
  if (
    !settings.whatsappEnabled ||
    settings.whatsappProvider !== "meta_cloud" ||
    !isMetaWhatsAppConfigured()
  ) {
    return;
  }

  const [row] = await db
    .select({
      title: notificationsTable.title,
      message: notificationsTable.message,
      attempts: notificationsTable.attempts,
      phone: usersTable.phone,
    })
    .from(notificationsTable)
    .innerJoin(
      affiliatesTable,
      eq(notificationsTable.affiliateId, affiliatesTable.id),
    )
    .innerJoin(usersTable, eq(affiliatesTable.userId, usersTable.id))
    .where(eq(notificationsTable.id, notificationId))
    .limit(1);
  if (!row) return;

  const phone = normalizeKenyanPhone(row.phone ?? "");
  if (!phone) {
    await updateNotificationDelivery(notificationId, row.attempts + 1, {
      status: "failed",
      sentAt: null,
      lastError: "No valid WhatsApp phone number is linked to this partner.",
    });
    return;
  }

  const accessToken = process.env.META_WHATSAPP_ACCESS_TOKEN!;
  const phoneNumberId = process.env.META_WHATSAPP_PHONE_NUMBER_ID!;
  const version = process.env.META_WHATSAPP_API_VERSION || "v21.0";
  const templateName = process.env.META_WHATSAPP_TEMPLATE_NAME;
  const templateLanguage =
    process.env.META_WHATSAPP_TEMPLATE_LANGUAGE || "en_US";
  const endpoint = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        to: phone,
        type: "template",
        template: {
          name: templateName,
          language: { code: templateLanguage },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: row.title },
                { type: "text", text: row.message },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: { body: row.message, preview_url: false },
      };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error(
        `Meta WhatsApp API returned ${response.status}${detail ? `: ${detail}` : ""}`,
      );
    }
    await updateNotificationDelivery(notificationId, row.attempts + 1, {
      status: "sent",
      sentAt: new Date(),
      lastError: null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown WhatsApp delivery error.";
    logger.error(`WhatsApp delivery failed for notification ${notificationId}: ${message}`);
    await updateNotificationDelivery(notificationId, row.attempts + 1, {
      status: "failed",
      sentAt: null,
      lastError: message,
    });
  }
}

export async function getSettings() {
  const [settings] = await db.select().from(portalSettingsTable).limit(1);
  if (settings) return settings;

  const [inserted] = await db
    .insert(portalSettingsTable)
    .values({
      referralBaseUrl: process.env.PORTAL_PUBLIC_URL ?? "",
    })
    .onConflictDoNothing()
    .returning();
  if (inserted) return inserted;
  const [reloaded] = await db.select().from(portalSettingsTable).limit(1);
  if (!reloaded) throw new Error("Portal settings are not available.");
  return reloaded;
}

export async function getAffiliateForUser(userId: string) {
  const [affiliate] = await db
    .select()
    .from(affiliatesTable)
    .where(eq(affiliatesTable.userId, userId))
    .limit(1);
  return affiliate;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  if (!phone) return null;
  const normalized = normalizeKenyanPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export async function notificationsForAffiliate(affiliateId: string) {
  const rows = await db
    .select({
      id: notificationsTable.id,
      eventType: notificationsTable.eventType,
      title: notificationsTable.title,
      message: notificationsTable.message,
      deliveryStatus: notificationsTable.deliveryStatus,
      attempts: notificationsTable.attempts,
      createdAt: notificationsTable.createdAt,
      phone: usersTable.phone,
    })
    .from(notificationsTable)
    .innerJoin(affiliatesTable, eq(notificationsTable.affiliateId, affiliatesTable.id))
    .innerJoin(usersTable, eq(affiliatesTable.userId, usersTable.id))
    .where(eq(notificationsTable.affiliateId, affiliateId));
  return rows
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map(({ phone, ...row }) => ({
      ...row,
      recipientPhone: phone ?? null,
      whatsappUrl: buildWhatsAppUrl(phone, row.message),
    }));
}

export async function sendPasswordResetEmail(
  email: string,
  token: string,
  origin: string,
): Promise<boolean> {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM,
    PORTAL_PUBLIC_URL,
  } = process.env;
  if (
    !SMTP_HOST ||
    !SMTP_PORT ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !SMTP_FROM
  ) {
    logger.warn("Password reset email skipped because SMTP is not configured");
    return false;
  }

  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });
  const baseUrl = (PORTAL_PUBLIC_URL || origin).replace(/\/+$/, "");
  const resetLink = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await transport.sendMail({
      from: SMTP_FROM,
      to: email,
      subject: "Reset your Uptown Gas Hub affiliate password",
      text: `Use this one-time link to reset your password. It expires in 30 minutes: ${resetLink}`,
    });
    return true;
  } catch (error) {
    logger.error({ err: error }, "Password reset email delivery failed");
    return false;
  } finally {
    transport.close();
  }
}

export function passwordResetTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

export async function auditSnapshot(
  entityType: string,
  entityId: string,
): Promise<unknown> {
  if (entityType === "affiliate") {
    const [row] = await db
      .select({
        id: affiliatesTable.id,
        referralCode: affiliatesTable.referralCode,
        status: usersTable.status,
      })
      .from(affiliatesTable)
      .innerJoin(usersTable, eq(affiliatesTable.userId, usersTable.id))
      .where(eq(affiliatesTable.id, entityId))
      .limit(1);
    return row ?? null;
  }
  return null;
}

