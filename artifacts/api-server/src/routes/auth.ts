import { randomBytes } from "node:crypto";
import { Router, type IRouter } from "express";
import { rateLimit } from "express-rate-limit";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, affiliatesTable, auditLogsTable, passwordResetTokensTable, sessionsTable, usersTable } from "@workspace/db";
import {
  GetCsrfTokenResponse,
  GetCurrentUserResponse,
  LoginUserBody,
  LoginUserResponse,
  LogoutUserResponse,
  RegisterAffiliateBody,
  RegisterAffiliateResponse,
  RequestPasswordResetBody,
  RequestPasswordResetResponse,
  ResetPasswordBody,
  ResetPasswordResponse,
} from "@workspace/api-zod";
import {
  clearSessionCookies,
  createSession,
  csrfGuard,
  getPortalUser,
  issueCsrfCookie,
  requireAuth,
} from "../lib/auth";
import {
  isUniqueViolation,
  makeReferralCode,
  normalizeEmail,
  normalizeKenyanPhone,
  passwordResetTokenHash,
  sendPasswordResetEmail,
  writeAudit,
} from "../lib/portal";
import { hashPassword, verifyPassword } from "../lib/password";

const router: IRouter = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait and try again." },
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many registration attempts. Try again later." },
});

router.get("/auth/csrf", async (req, res): Promise<void> => {
  const token = await issueCsrfCookie(req, res);
  res.json(GetCsrfTokenResponse.parse({ token }));
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const user = await getPortalUser(req.auth!.userId);
  if (!user) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  res.json(GetCurrentUserResponse.parse(user));
});

router.post(
  "/auth/register",
  registerLimiter,
  csrfGuard,
  async (req, res): Promise<void> => {
    const parsed = RegisterAffiliateBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter valid registration details." });
      return;
    }
    const phone = normalizeKenyanPhone(parsed.data.phone);
    if (!phone) {
      res.status(400).json({ error: "Enter a valid Kenyan phone number." });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    try {
      let referredByAffiliateId: string | null = null;
      const referralCode = parsed.data.referralCode?.trim().toUpperCase();
      if (referralCode) {
        const [referrer] = await db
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
        if (!referrer) {
          res.status(400).json({
            error: "That referral code is invalid or inactive. Check the code or leave it blank.",
          });
          return;
        }
        referredByAffiliateId = referrer.id;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      let created:
        | {
            user: typeof usersTable.$inferSelect;
            affiliate: typeof affiliatesTable.$inferSelect;
          }
        | { conflict: true }
        | undefined;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          created = await db.transaction(async (tx) => {
            const [existingUser] = await tx
              .select()
              .from(usersTable)
              .where(eq(usersTable.email, email))
              .for("update")
              .limit(1);
            if (existingUser) {
              if (
                existingUser.role !== "affiliate" ||
                existingUser.status !== "rejected"
              ) {
                return { conflict: true as const };
              }
              const [existingAffiliate] = await tx
                .select()
                .from(affiliatesTable)
                .where(eq(affiliatesTable.userId, existingUser.id))
                .for("update")
                .limit(1);
              if (!existingAffiliate) {
                throw new Error("Rejected affiliate profile is missing.");
              }
              const [user] = await tx
                .update(usersTable)
                .set({
                  name: parsed.data.name.trim(),
                  phone,
                  passwordHash,
                  status: "pending",
                  updatedAt: new Date(),
                })
                .where(eq(usersTable.id, existingUser.id))
                .returning();
              const [affiliate] = await tx
                .update(affiliatesTable)
                .set({ referredByAffiliateId })
                .where(eq(affiliatesTable.id, existingAffiliate.id))
                .returning();
              await tx
                .delete(sessionsTable)
                .where(eq(sessionsTable.userId, user.id));
              await tx
                .delete(passwordResetTokensTable)
                .where(eq(passwordResetTokensTable.userId, user.id));
              await writeAudit(
                null,
                "affiliate.reapplied",
                "affiliate",
                affiliate.id,
                { status: existingUser.status },
                { status: user.status },
                tx,
              );
              return { user, affiliate };
            }

            const [user] = await tx
              .insert(usersTable)
              .values({
                name: parsed.data.name.trim(),
                email,
                passwordHash,
                phone,
                role: "affiliate",
                status: "pending",
              })
              .returning();
            const [affiliate] = await tx
              .insert(affiliatesTable)
              .values({
                userId: user.id,
                referralCode: makeReferralCode(user.name),
                referredByAffiliateId,
              })
              .returning();
            await writeAudit(
              null,
              "affiliate.registered",
              "affiliate",
              affiliate.id,
              null,
              { userId: user.id, status: user.status },
              tx,
            );
            return { user, affiliate };
          });
          break;
        } catch (error) {
          if (
            !isUniqueViolation(error, "affiliates_referral_code_unique") ||
            attempt === 4
          ) {
            throw error;
          }
        }
      }
      if (created && "conflict" in created) {
        res.status(409).json({
          error: "An account with this email already exists.",
        });
        return;
      }
      if (!created) throw new Error("Could not assign a unique referral code.");

      await createSession(created.user.id, req, res);
      const response = {
        id: created.user.id,
        name: created.user.name,
        email: created.user.email,
        phone: created.user.phone,
        role: created.user.role,
        status: created.user.status,
        referralCode: created.affiliate.referralCode,
        createdAt: created.user.createdAt,
      };
      res.status(201).json(RegisterAffiliateResponse.parse(response));
    } catch (error) {
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }
      req.log.error({ err: error }, "Affiliate registration failed");
      res.status(500).json({ error: "Could not complete registration." });
    }
  },
);

router.post(
  "/auth/login",
  authLimiter,
  csrfGuard,
  async (req, res): Promise<void> => {
    const parsed = LoginUserBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid email address and password." });
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, normalizeEmail(parsed.data.email)))
      .limit(1);
    const verification = user
      ? await verifyPassword(parsed.data.password, user.passwordHash)
      : { matches: false };
    if (!user || !verification.matches) {
      res.status(401).json({ error: "Email or password is incorrect." });
      return;
    }
    if (user.role === "affiliate" && user.status === "rejected") {
      clearSessionCookies(res);
      res.status(403).json({
        error:
          "Your application was rejected. Submit a new application to be considered again.",
      });
      return;
    }
    if (user.role === "affiliate" && user.status === "suspended") {
      clearSessionCookies(res);
      res.status(403).json({
        error: "This affiliate account is suspended. Contact an administrator.",
      });
      return;
    }

    if (verification.upgradedHash) {
      await db
        .update(usersTable)
        .set({ passwordHash: verification.upgradedHash })
        .where(
          and(
            eq(usersTable.id, user.id),
            eq(usersTable.passwordHash, user.passwordHash),
          ),
        );
    }

    await createSession(user.id, req, res);
    const portalUser = await getPortalUser(user.id);
    res.json(LoginUserResponse.parse(portalUser));
  },
);

router.post(
  "/auth/logout",
  csrfGuard,
  requireAuth,
  async (req, res): Promise<void> => {
    await db.delete(sessionsTable).where(eq(sessionsTable.id, req.auth!.sessionId));
    clearSessionCookies(res);
    res.json(LogoutUserResponse.parse({ success: true, message: "Signed out." }));
  },
);

router.post(
  "/auth/forgot-password",
  authLimiter,
  csrfGuard,
  async (req, res): Promise<void> => {
    const parsed = RequestPasswordResetBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    const email = normalizeEmail(parsed.data.email);
    const [user] = await db
      .select({ id: usersTable.id, email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);

    if (user) {
      const token = randomBytes(32).toString("hex");
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokensTable)
          .set({ usedAt: now })
          .where(
            and(
              eq(passwordResetTokensTable.userId, user.id),
              isNull(passwordResetTokensTable.usedAt),
            ),
          );
        await tx.insert(passwordResetTokensTable).values({
          userId: user.id,
          tokenHash: passwordResetTokenHash(token),
          expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
        });
      });
      const origin = req.get("Origin") ?? `${req.protocol}://${req.get("host")}`;
      await sendPasswordResetEmail(user.email, token, origin);
    }

    res.json(
      RequestPasswordResetResponse.parse({
        success: true,
        message: "If the account exists, a reset link will be sent.",
      }),
    );
  },
);

router.post(
  "/auth/reset-password",
  authLimiter,
  csrfGuard,
  async (req, res): Promise<void> => {
    const parsed = ResetPasswordBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a valid reset token and password." });
      return;
    }
    const tokenHash = passwordResetTokenHash(parsed.data.token);
    const [resetToken] = await db
      .select()
      .from(passwordResetTokensTable)
      .where(
        and(
          eq(passwordResetTokensTable.tokenHash, tokenHash),
          gt(passwordResetTokensTable.expiresAt, new Date()),
          isNull(passwordResetTokensTable.usedAt),
        ),
      )
      .limit(1);
    if (!resetToken) {
      res.status(400).json({ error: "This reset link is invalid or has expired." });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const now = new Date();
    await db.transaction(async (tx) => {
      const [consumed] = await tx
        .update(passwordResetTokensTable)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokensTable.id, resetToken.id),
            isNull(passwordResetTokensTable.usedAt),
            gt(passwordResetTokensTable.expiresAt, now),
          ),
        )
        .returning({ id: passwordResetTokensTable.id });
      if (!consumed) throw new Error("Reset token was already used.");
      await tx
        .update(usersTable)
        .set({ passwordHash })
        .where(eq(usersTable.id, resetToken.userId));
      await tx
        .delete(sessionsTable)
        .where(eq(sessionsTable.userId, resetToken.userId));
      await tx.insert(auditLogsTable).values({
        actorUserId: resetToken.userId,
        action: "account.password_reset",
        entityType: "user",
        entityId: resetToken.userId,
      });
    });
    res.json(
      ResetPasswordResponse.parse({
        success: true,
        message: "Password updated. Sign in with your new password.",
      }),
    );
  },
);

export default router;
