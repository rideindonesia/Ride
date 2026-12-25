import { pgTable, serial, integer, varchar, text, timestamp, boolean, doublePrecision, primaryKey } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
export const travelListingsTable = pgTable("travel_listings", {
 id: serial("id").primaryKey(), providerId: integer("provider_id").notNull().references(() => usersTable.id),
 category: varchar("category",{length:20}).notNull(), vehicleType: varchar("vehicle_type",{length:20}), rentalMode: varchar("rental_mode",{length:20}),
 title: varchar("title",{length:160}).notNull(), description: text("description"), origin: text("origin"), destination: text("destination"),
 departureAt: timestamp("departure_at"), seats: integer("seats").notNull().default(1), price: integer("price").notNull(),
 city: varchar("city",{length:100}), offlineSeats: integer("offline_seats").notNull().default(0), isActive: boolean("is_active").notNull().default(true), createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const travelBookingsTable = pgTable("travel_bookings", {
 id: serial("id").primaryKey(), bookingCode: varchar("booking_code",{length:32}).notNull().unique(), listingId: integer("listing_id").notNull().references(() => travelListingsTable.id),
 customerId: integer("customer_id").notNull().references(() => usersTable.id), providerId: integer("provider_id").notNull().references(() => usersTable.id), driverId: integer("driver_id").references(() => travelDriversTable.id),
 quantity: integer("quantity").notNull().default(1), startDate: timestamp("start_date"), endDate: timestamp("end_date"),
 totalAmount: integer("total_amount").notNull(), paymentMethod: varchar("payment_method",{length:20}).notNull().default("transfer"), paymentStatus: varchar("payment_status",{length:24}).notNull().default("unpaid"), paymentProofUrl: text("payment_proof_url"), status: varchar("status",{length:24}).notNull().default("pending"),
 notes: text("notes"), pickupAddress: text("pickup_address"), pickupLat: doublePrecision("pickup_lat"), pickupLng: doublePrecision("pickup_lng"), destinationAddress: text("destination_address"), destinationLat: doublePrecision("destination_lat"), destinationLng: doublePrecision("destination_lng"), createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const travelDriversTable = pgTable("travel_drivers", {
 id: serial("id").primaryKey(), providerId: integer("provider_id").notNull().references(() => usersTable.id),
 name: varchar("name",{length:160}).notNull(), photoUrl: text("photo_url"), vehiclePhotoUrl: text("vehicle_photo_url"), simDocumentUrl: text("sim_document_url"), stnkDocumentUrl: text("stnk_document_url"),
 vehicleType: varchar("vehicle_type",{length:20}).notNull(), vehicleBrand: varchar("vehicle_brand",{length:100}).notNull(),
 vehicleModel: varchar("vehicle_model",{length:100}).notNull(), vehicleColor: varchar("vehicle_color",{length:60}),
 plateNumber: varchar("plate_number",{length:20}).notNull(), isActive: boolean("is_active").notNull().default(true),
 createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const travelListingDriversTable = pgTable("travel_listing_drivers", {
 listingId: integer("listing_id").notNull().references(() => travelListingsTable.id, { onDelete: "cascade" }),
 driverId: integer("driver_id").notNull().references(() => travelDriversTable.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.listingId, table.driverId] })]);
