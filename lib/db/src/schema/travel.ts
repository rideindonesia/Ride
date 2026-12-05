import { pgTable, serial, integer, varchar, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
export const travelListingsTable = pgTable("travel_listings", {
 id: serial("id").primaryKey(), providerId: integer("provider_id").notNull().references(() => usersTable.id),
 category: varchar("category",{length:20}).notNull(), vehicleType: varchar("vehicle_type",{length:20}), rentalMode: varchar("rental_mode",{length:20}),
 title: varchar("title",{length:160}).notNull(), description: text("description"), origin: text("origin"), destination: text("destination"),
 departureAt: timestamp("departure_at"), seats: integer("seats").notNull().default(1), price: integer("price").notNull(),
 city: varchar("city",{length:100}), isActive: boolean("is_active").notNull().default(true), createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const travelBookingsTable = pgTable("travel_bookings", {
 id: serial("id").primaryKey(), bookingCode: varchar("booking_code",{length:32}).notNull().unique(), listingId: integer("listing_id").notNull().references(() => travelListingsTable.id),
 customerId: integer("customer_id").notNull().references(() => usersTable.id), providerId: integer("provider_id").notNull().references(() => usersTable.id),
 quantity: integer("quantity").notNull().default(1), startDate: timestamp("start_date"), endDate: timestamp("end_date"),
 totalAmount: integer("total_amount").notNull(), paymentMethod: varchar("payment_method",{length:20}).notNull().default("transfer"), paymentStatus: varchar("payment_status",{length:24}).notNull().default("unpaid"), paymentProofUrl: text("payment_proof_url"), status: varchar("status",{length:24}).notNull().default("pending"),
 notes: text("notes"), createdAt: timestamp("created_at").notNull().defaultNow(),
});
