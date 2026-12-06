import { Router, type IRouter } from "express";
import { rateLimit } from "express-rate-limit";
import { and, eq } from "drizzle-orm";
import {
  db,
  affiliatesTable,
  customerOrderRequestsTable,
  referralClicksTable,
  usersTable,
} from "@workspace/db";
import {
  CreateCustomerOrderRequestBody,
  CreateCustomerOrderRequestResponse,
  TrackReferralClickBody,
} from "@workspace/api-zod";
import { normalizeKenyanPhone } from "../lib/portal";

const router: IRouter = Router();

const clickLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const orderRequestLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  "/referral-clicks",
  clickLimiter,
  async (req, res): Promise<void> => {
    const body = TrackReferralClickBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const referralCode = body.data.referralCode.trim().toUpperCase();
    const [affiliate] = await db
      .select({ id: affiliatesTable.id })
      .from(affiliatesTable)
      .innerJoin(usersTable, eq(affiliatesTable.userId, usersTable.id))
      .where(
        and(
          eq(affiliatesTable.referralCode, referralCode),
          eq(usersTable.status, "approved"),
        ),
      )
      .limit(1);
    if (!affiliate) {
      res.status(404).json({ error: "This referral link is not active." });
      return;
    }

    await db.insert(referralClicksTable).values({ affiliateId: affiliate.id });
    res.json({
      success: true,
      message: "Referral click recorded.",
    });
  },
);

router.post(
  "/customer-order-requests",
  orderRequestLimiter,
  async (req, res): Promise<void> => {
    const body = CreateCustomerOrderRequestBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: body.error.message });
      return;
    }

    const customerPhone = normalizeKenyanPhone(body.data.customerPhone);
    if (!customerPhone) {
      res.status(400).json({
        error: "Enter a valid Kenyan mobile number, such as 0712345678.",
      });
      return;
    }

    const referralCode = body.data.referralCode.trim().toUpperCase();
    const [affiliate] = await db
      .select({
        id: affiliatesTable.id,
        referralCode: affiliatesTable.referralCode,
      })
      .from(affiliatesTable)
      .innerJoin(usersTable, eq(affiliatesTable.userId, usersTable.id))
      .where(
        and(
          eq(affiliatesTable.referralCode, referralCode),
          eq(usersTable.status, "approved"),
        ),
      )
      .limit(1);
    if (!affiliate) {
      res.status(404).json({ error: "This referral link is not active." });
      return;
    }

    const request = await db.transaction(async (tx) => {
      await tx
        .insert(referralClicksTable)
        .values({ affiliateId: affiliate.id });
      const [created] = await tx
        .insert(customerOrderRequestsTable)
        .values({
          affiliateId: affiliate.id,
          customerName: body.data.customerName.trim(),
          customerPhone: `+${customerPhone}`,
          cylinderSize: body.data.cylinderSize.trim(),
          quantity: body.data.quantity,
          notes: body.data.notes?.trim() || null,
        })
        .returning();
      return created;
    });

    res.status(201).json(
      CreateCustomerOrderRequestResponse.parse({
        ...request,
        referralCode: affiliate.referralCode,
      }),
    );
  },
);

export default router;
