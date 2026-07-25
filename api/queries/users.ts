import { eq } from "drizzle-orm";
import * as schema from "@db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";

export async function findUserById(id: number) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, id))
    .limit(1);
  return rows.at(0);
}

export async function findUserByEmail(email: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  return rows.at(0);
}

export async function createUser(data: {
  email: string;
  name?: string;
  passwordHash: string;
}) {
  const role =
    data.email.toLowerCase() === env.ownerEmail.toLowerCase()
      ? "admin"
      : "user";
  await getDb().insert(schema.users).values({
    email: data.email,
    name: data.name || null,
    passwordHash: data.passwordHash,
    role,
    lastSignInAt: new Date(),
  });
  // MySQL insert 不返回完整行，用 email 唯一索引查回
  return findUserByEmail(data.email);
}

export async function updateLastSignIn(userId: number) {
  await getDb()
    .update(schema.users)
    .set({ lastSignInAt: new Date() })
    .where(eq(schema.users.id, userId));
}
