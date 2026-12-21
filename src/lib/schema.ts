import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const userRole = pgEnum("user_role", [
  "admin",
  "motorista",
  "estagiario",
]);
export const fuelType = pgEnum("fuel_type", ["gasolina", "diesel_s10"]);
export const readingSource = pgEnum("reading_source", ["revisao", "abastecimento"]);
export const maintenanceAction = pgEnum("maintenance_action", [
  "entrada",
  "retorno",
]);

export const units = pgTable("units", {
  number: integer("number").primaryKey(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 140 }).notNull(),
    fibra: varchar("fibra", { length: 30 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull(),
    unitNumber: integer("unit_number").references(() => units.number),
    isMasterAdmin: boolean("is_master_admin").notNull().default(false),
    active: boolean("active").notNull().default(true),
    forcePasswordChange: boolean("force_password_change")
      .notNull()
      .default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("users_unit_role_active_idx").on(
      table.unitNumber,
      table.role,
      table.active,
    ),
    uniqueIndex("users_single_master_admin_idx")
      .on(table.isMasterAdmin)
      .where(sql`${table.isMasterAdmin} = true`),
    check(
      "users_unit_required_for_non_admin",
      sql`(${table.role} = 'admin' AND ${table.unitNumber} IS NULL) OR (${table.role} <> 'admin' AND ${table.unitNumber} IS NOT NULL)`,
    ),
  ],
);

export const userUnits = pgTable(
  "user_units",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    unitNumber: integer("unit_number")
      .notNull()
      .references(() => units.number),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.unitNumber] }),
    index("user_units_unit_user_idx").on(table.unitNumber, table.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("sessions_user_expiry_idx").on(table.userId, table.expiresAt)],
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    unitNumber: integer("unit_number")
      .notNull()
      .references(() => units.number),
    name: varchar("name", { length: 50 }).notNull(),
    fuel: fuelType("fuel").notNull(),
    refuelLimitKm: integer("refuel_limit_km").notNull(),
    maintenanceAt: timestamp("maintenance_at", { withTimezone: true }),
    maintenanceNote: text("maintenance_note"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("vehicles_unit_name_unique").on(table.unitNumber, table.name),
    index("vehicles_unit_active_idx").on(table.unitNumber, table.active),
    check("vehicles_refuel_limit_check", sql`${table.refuelLimitKm} IN (100, 200)`),
  ],
);

export const vehicleReadings = pgTable(
  "vehicle_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    km: integer("km").notNull(),
    source: readingSource("source").notNull(),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("vehicle_readings_vehicle_time_idx").on(
      table.vehicleId,
      table.createdAt,
    ),
  ],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    readingId: uuid("reading_id")
      .notNull()
      .unique()
      .references(() => vehicleReadings.id),
    recordedByUserId: uuid("recorded_by_user_id")
      .notNull()
      .references(() => users.id),
    driverUserId: uuid("driver_user_id")
      .notNull()
      .references(() => users.id),
    internUserId: uuid("intern_user_id").references(() => users.id),
    supervisorUserId: uuid("supervisor_user_id").references(() => users.id),
    arlaPercent: integer("arla_percent").notNull(),
    coneCount: integer("cone_count").notNull().default(0),
    kmDriven: integer("km_driven"),
    over300KmWarning: boolean("over_300_km_warning").notNull().default(false),
    generalNotes: text("general_notes").notNull().default(""),
    shiftStartedAt: timestamp("shift_started_at", {
      withTimezone: true,
    }).notNull(),
    whatsappMessage: text("whatsapp_message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("reviews_vehicle_shift_idx").on(
      table.vehicleId,
      table.shiftStartedAt,
      table.createdAt,
    ),
    index("reviews_recorded_by_time_idx").on(
      table.recordedByUserId,
      table.createdAt,
    ),
    check(
      "reviews_arla_percent_check",
      sql`${table.arlaPercent} IN (25, 50, 75, 100)`,
    ),
    check("reviews_cone_count_check", sql`${table.coneCount} >= 0`),
  ],
);

export const reviewItems = pgTable(
  "review_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    itemKey: varchar("item_key", { length: 40 }).notNull(),
    label: varchar("label", { length: 80 }).notNull(),
    passed: boolean("passed").notNull(),
    defect: text("defect"),
  },
  (table) => [
    uniqueIndex("review_items_review_key_unique").on(
      table.reviewId,
      table.itemKey,
    ),
    check(
      "review_items_defect_required_when_failed",
      sql`(${table.passed} = true AND ${table.defect} IS NULL) OR (${table.passed} = false AND length(trim(${table.defect})) > 0)`,
    ),
  ],
);

export const fuelRecords = pgTable(
  "fuel_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    readingId: uuid("reading_id")
      .notNull()
      .unique()
      .references(() => vehicleReadings.id),
    recordedByUserId: uuid("recorded_by_user_id")
      .notNull()
      .references(() => users.id),
    litersMilli: integer("liters_milli").notNull(),
    totalCents: integer("total_cents").notNull(),
    kmSinceLastRefuel: integer("km_since_last_refuel"),
    averageKmPerLiter: varchar("average_km_per_liter", { length: 20 }),
    whatsappMessage: text("whatsapp_message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("fuel_records_vehicle_time_idx").on(
      table.vehicleId,
      table.createdAt,
    ),
    index("fuel_records_recorded_by_time_idx").on(
      table.recordedByUserId,
      table.createdAt,
    ),
    check("fuel_records_liters_positive", sql`${table.litersMilli} > 0`),
    check("fuel_records_total_positive", sql`${table.totalCents} > 0`),
  ],
);

export const vehicleStatusEvents = pgTable(
  "vehicle_status_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    action: maintenanceAction("action").notNull(),
    note: text("note").notNull(),
    changedByUserId: uuid("changed_by_user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("vehicle_status_events_vehicle_time_idx").on(
      table.vehicleId,
      table.createdAt,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type Vehicle = typeof vehicles.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type FuelRecord = typeof fuelRecords.$inferSelect;
