import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const investigations = pgTable(
  'investigations',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    caseKey: text('case_key').notNull(),
    title: text('title').notNull(),
    question: text('question').notNull().default(''),
    status: text('status').notNull().default('active'),
    payloadJson: text('payload_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('investigations_user_case_key_idx').on(table.userId, table.caseKey),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  investigations: many(investigations),
}));

export const investigationsRelations = relations(investigations, ({ one }) => ({
  owner: one(users, {
    fields: [investigations.userId],
    references: [users.id],
  }),
}));
