import "server-only";

import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { getDatabase } from "./db";
import { sessions, users, type User } from "./schema";

const SESSION_COOKIE = "kanban_session";
const SESSION_DURATION_DAYS = 14;

export type SafeUser = Pick<
  User,
  | "id"
  | "name"
  | "fibra"
  | "role"
  | "unitNumber"
  | "isMasterAdmin"
  | "active"
  | "forcePasswordChange"
>;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getCurrentUser(): Promise<SafeUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const now = new Date();
  const [session] = await getDatabase()
    .select({
      user: users,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, now),
        eq(users.active, true),
      ),
    )
    .limit(1);

  if (!session) return null;
  const user = session.user;
  return {
    id: user.id,
    name: user.name,
    fibra: user.fibra,
    role: user.role,
    unitNumber: user.unitNumber,
    isMasterAdmin: user.isMasterAdmin,
    active: user.active,
    forcePasswordChange: user.forcePasswordChange,
  };
}

export async function verifyCredentials(
  fibra: string,
  password: string,
): Promise<User | null> {
  const [user] = await getDatabase()
    .select()
    .from(users)
    .where(and(eq(users.fibra, fibra), eq(users.active, true)))
    .limit(1);
  if (!user || !(await compare(password, user.passwordHash))) return null;
  return user;
}

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000,
  );
  await getDatabase().insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await getDatabase()
      .delete(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  nextPassword: string,
): Promise<void> {
  if (nextPassword.length < 4) {
    throw new Error("A nova senha precisa ter pelo menos 4 caracteres.");
  }
  const [user] = await getDatabase()
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || !(await compare(currentPassword, user.passwordHash))) {
    throw new Error("A senha atual não confere.");
  }
  if (await compare(nextPassword, user.passwordHash)) {
    throw new Error("A nova senha deve ser diferente da senha atual.");
  }
  await getDatabase()
    .update(users)
    .set({
      passwordHash: await hash(nextPassword, 12),
      forcePasswordChange: false,
    })
    .where(eq(users.id, userId));
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 4) {
    throw new Error("A senha precisa ter pelo menos 4 caracteres.");
  }
  return hash(password, 12);
}

export async function getSessionIdFromCookie(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [session] = await getDatabase()
    .select({ id: sessions.id })
    .from(sessions)
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return session?.id ?? null;
}
