import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

const passwordHashPrefix = "bcrypt-sha256$";
const bcryptInputMaxBytes = 72;
const bcryptRounds = 12;

function preparePassword(password: string): string {
  return createHash("sha256").update(password, "utf8").digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const hash = await bcrypt.hash(preparePassword(password), bcryptRounds);
  return `${passwordHashPrefix}${hash}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<{ matches: boolean; upgradedHash?: string }> {
  if (storedHash.startsWith(passwordHashPrefix)) {
    return {
      matches: await bcrypt.compare(
        preparePassword(password),
        storedHash.slice(passwordHashPrefix.length),
      ),
    };
  }

  // Legacy bcrypt hashes cannot safely verify candidates beyond its 72-byte limit.
  if (Buffer.byteLength(password, "utf8") > bcryptInputMaxBytes) {
    return { matches: false };
  }

  const matches = await bcrypt.compare(password, storedHash);
  if (!matches) return { matches: false };

  return { matches: true, upgradedHash: await hashPassword(password) };
}
