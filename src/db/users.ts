import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { investigations, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listInvestigationsForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: investigations.id,
        caseKey: investigations.caseKey,
        title: investigations.title,
        question: investigations.question,
        status: investigations.status,
        payloadJson: investigations.payloadJson,
        createdAt: investigations.createdAt,
        updatedAt: investigations.updatedAt,
      })
      .from(investigations)
      .innerJoin(users, eq(investigations.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(investigations.updatedAt));
  } catch (error) {
    console.error('Database investigation list query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertInvestigationForUser(input: {
  userId: number;
  caseKey: string;
  title: string;
  question: string;
  status: string;
  payloadJson: string;
}) {
  try {
    const result = await db
      .insert(investigations)
      .values({
        userId: input.userId,
        caseKey: input.caseKey,
        title: input.title,
        question: input.question,
        status: input.status,
        payloadJson: input.payloadJson,
      })
      .onConflictDoUpdate({
        target: [investigations.userId, investigations.caseKey],
        set: {
          title: input.title,
          question: input.question,
          status: input.status,
          payloadJson: input.payloadJson,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database investigation upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteInvestigationForUser(userId: number, caseKey: string) {
  try {
    const deleted = await db
      .delete(investigations)
      .where(and(eq(investigations.userId, userId), eq(investigations.caseKey, caseKey)))
      .returning({ caseKey: investigations.caseKey });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database investigation delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
