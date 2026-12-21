import "server-only";

import { eq } from "drizzle-orm";
import { hashPassword } from "./auth";
import { getDatabase } from "./db";
import { units, users } from "./schema";

export async function bootstrapTestDatabase(): Promise<void> {
  const db = getDatabase();
  await db
    .insert(units)
    .values(
      Array.from({ length: 10 }, (_, index) => ({
        number: index + 1,
        name: `Unidade ${index + 1}`,
      })),
    )
    .onConflictDoNothing();

  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  if (admin) return;

  const fibra = process.env.BOOTSTRAP_ADMIN_FIBRA?.trim();
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (
    !fibra ||
    !/^\d{4,30}$/.test(fibra) ||
    !name ||
    !password ||
    password.length < 4
  ) {
    throw new Error(
      "Configure BOOTSTRAP_ADMIN_FIBRA (numérica), BOOTSTRAP_ADMIN_NAME e BOOTSTRAP_ADMIN_PASSWORD (mínimo 4 caracteres) para criar o primeiro Admin.",
    );
  }

  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.fibra, fibra))
    .limit(1);
  if (existingUser) {
    throw new Error(
      "A Fibra informada para o primeiro Admin já pertence a outra conta.",
    );
  }

  await db.insert(users).values({
    name,
    fibra,
    passwordHash: await hashPassword(password),
    role: "admin",
    unitNumber: null,
    isMasterAdmin: true,
    forcePasswordChange: true,
  });
}
