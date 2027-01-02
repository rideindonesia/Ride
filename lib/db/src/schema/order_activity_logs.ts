import { pgTable, serial, integer, varchar, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { ordersTable } from "./orders";
import { usersTable } from "./users";

export const orderActivityLogsTable = pgTable("order_activity_logs", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().references(() => ordersTable.id, { onDelete: "cascade" }),
  actorId: integer("actor_id").references(() => usersTable.id, { onDelete: "set null" }),
  actorRole: varchar("actor_role", { length: 24 }).notNull(),
  actorName: varchar("actor_name", { length: 160 }),
  action: varchar("action", { length: 60 }).notNull(),
  fromValue: text("from_value"),
  toValue: text("to_value"),
  message: text("message").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type OrderActivityLog = typeof orderActivityLogsTable.$inferSelect;
export type NewOrderActivityLog = typeof orderActivityLogsTable.$inferInsert;
