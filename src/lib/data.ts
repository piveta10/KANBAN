import "server-only";

import { and, desc, eq, gte, inArray, lt, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDatabase } from "./db";
import { getShiftWindow } from "./domain";
import {
  fuelRecords,
  reviewItems,
  reviews,
  units,
  users,
  userUnits,
  vehicleReadings,
  vehicles,
  type User,
} from "./schema";

const reviewDriver = alias(users, "review_driver");

export type VehicleCard = {
  id: string;
  name: string;
  unitNumber: number;
  unitName: string;
  fuel: "gasolina" | "diesel_s10";
  fuelName: string;
  refuelLimitKm: 100 | 200;
  status: "disponivel" | "revisada" | "manutencao";
  maintenanceNote: string | null;
  lastReviewAt: Date | null;
  lastReviewName: string | null;
  lastKm: number | null;
  lastFuelKm: number | null;
  kmSinceLastFuel: number | null;
  fuelWarning: boolean;
};

export type ReviewHistoryRow = {
  id: string;
  createdAt: Date;
  vehicleName: string;
  unitName: string;
  km: number;
  kmDriven: number | null;
  coneCount: number;
  arlaPercent: number;
  driverName: string;
  recordedByName: string;
  internName: string | null;
  generalNotes: string;
  defects: string;
  whatsappMessage: string;
};

export type FuelHistoryRow = {
  id: string;
  createdAt: Date;
  vehicleName: string;
  unitName: string;
  km: number;
  kmSinceLastRefuel: number | null;
  litersMilli: number;
  totalCents: number;
  averageKmPerLiter: string | null;
  recordedByName: string;
  whatsappMessage: string;
};

export type HistoryFilters = {
  unitNumber?: number;
  vehicleId?: string;
  userId?: string;
};

export async function getUnits() {
  return getDatabase().select().from(units).orderBy(units.number);
}

export async function getVehiclesForBoard(
  user: Pick<User, "id" | "role" | "unitNumber">,
  now = new Date(),
): Promise<VehicleCard[]> {
  const db = getDatabase();
  const shift = getShiftWindow(now);
  const assignedUnits =
    user.role === "admin"
      ? []
      : await db
          .select({ unitNumber: userUnits.unitNumber })
          .from(userUnits)
          .where(eq(userUnits.userId, user.id));
  const allowedUnitNumbers = assignedUnits.map((unit) => unit.unitNumber);
  const baseQuery = db
    .select({
      id: vehicles.id,
      name: vehicles.name,
      unitNumber: vehicles.unitNumber,
      unitName: units.name,
      fuel: vehicles.fuel,
      refuelLimitKm: vehicles.refuelLimitKm,
      maintenanceAt: vehicles.maintenanceAt,
      maintenanceNote: vehicles.maintenanceNote,
    })
    .from(vehicles)
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .where(
      user.role === "admin"
        ? eq(vehicles.active, true)
        : and(
            eq(vehicles.active, true),
            inArray(
              vehicles.unitNumber,
              allowedUnitNumbers.length
                ? allowedUnitNumbers
                : user.unitNumber !== null
                  ? [user.unitNumber]
                  : [-1],
            ),
          ),
    )
    .orderBy(units.number, vehicles.name);

  const baseVehicles = await baseQuery;
  return Promise.all(
    baseVehicles.map(async (vehicle) => {
      const [lastReading] = await db
        .select({ km: vehicleReadings.km })
        .from(vehicleReadings)
        .where(eq(vehicleReadings.vehicleId, vehicle.id))
        .orderBy(desc(vehicleReadings.createdAt), desc(vehicleReadings.id))
        .limit(1);
      const [lastRefuel] = await db
        .select({ km: vehicleReadings.km })
        .from(fuelRecords)
        .innerJoin(vehicleReadings, eq(fuelRecords.readingId, vehicleReadings.id))
        .where(eq(fuelRecords.vehicleId, vehicle.id))
        .orderBy(desc(fuelRecords.createdAt), desc(fuelRecords.id))
        .limit(1);
      const [lastReview] = await db
        .select({
          createdAt: reviews.createdAt,
          driverName: users.name,
        })
        .from(reviews)
        .innerJoin(users, eq(reviews.driverUserId, users.id))
        .where(
          and(
            eq(reviews.vehicleId, vehicle.id),
            gte(reviews.shiftStartedAt, shift.start),
            lt(reviews.shiftStartedAt, shift.end),
          ),
        )
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(1);

      const kmSinceLastFuel =
        lastReading && lastRefuel ? lastReading.km - lastRefuel.km : null;
      const status = vehicle.maintenanceAt
        ? "manutencao"
        : lastReview
          ? "revisada"
          : "disponivel";

      return {
        id: vehicle.id,
        name: vehicle.name,
        unitNumber: vehicle.unitNumber,
        unitName: vehicle.unitName,
        fuel: vehicle.fuel,
        fuelName: vehicle.fuel === "gasolina" ? "Gasolina" : "Diesel S10",
        refuelLimitKm: vehicle.refuelLimitKm as 100 | 200,
        status,
        maintenanceNote: vehicle.maintenanceNote,
        lastReviewAt: lastReview?.createdAt ?? null,
        lastReviewName: lastReview?.driverName ?? null,
        lastKm: lastReading?.km ?? null,
        lastFuelKm: lastRefuel?.km ?? null,
        kmSinceLastFuel,
        fuelWarning:
          kmSinceLastFuel !== null &&
          kmSinceLastFuel >= vehicle.refuelLimitKm,
      };
    }),
  );
}

export async function getReviewHistory(
  user: Pick<User, "id" | "role">,
  limit = 100,
  filters: HistoryFilters = {},
): Promise<ReviewHistoryRow[]> {
  const conditions = [eq(reviews.id, reviews.id)];
  if (user.role !== "admin") {
    conditions.push(
      or(
        eq(reviews.recordedByUserId, user.id),
        eq(reviews.driverUserId, user.id),
        eq(reviews.internUserId, user.id),
      )!,
    );
  } else if (filters.userId) {
    conditions.push(
      or(
        eq(reviews.recordedByUserId, filters.userId),
        eq(reviews.driverUserId, filters.userId),
        eq(reviews.internUserId, filters.userId),
      )!,
    );
  }
  if (filters.unitNumber) {
    conditions.push(eq(vehicles.unitNumber, filters.unitNumber));
  }
  if (filters.vehicleId) {
    conditions.push(eq(reviews.vehicleId, filters.vehicleId));
  }
  const rows = await getDatabase()
    .select({
      id: reviews.id,
      createdAt: reviews.createdAt,
      vehicleName: vehicles.name,
      unitName: units.name,
      km: vehicleReadings.km,
      kmDriven: reviews.kmDriven,
      coneCount: reviews.coneCount,
      arlaPercent: reviews.arlaPercent,
      driverName: reviewDriver.name,
      recordedByName: users.name,
      internUserId: reviews.internUserId,
      generalNotes: reviews.generalNotes,
      whatsappMessage: reviews.whatsappMessage,
    })
    .from(reviews)
    .innerJoin(vehicles, eq(reviews.vehicleId, vehicles.id))
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .innerJoin(vehicleReadings, eq(reviews.readingId, vehicleReadings.id))
    .innerJoin(users, eq(reviews.recordedByUserId, users.id))
    .innerJoin(reviewDriver, eq(reviews.driverUserId, reviewDriver.id))
    .where(and(...conditions))
    .orderBy(desc(reviews.createdAt))
    .limit(limit);
  const internIds = [
    ...new Set(
      rows.flatMap((row) => (row.internUserId ? [row.internUserId] : [])),
    ),
  ];
  const internRows = internIds.length
    ? await getDatabase()
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, internIds))
    : [];
  const internNames = new Map(
    internRows.map((intern) => [intern.id, intern.name]),
  );
  const failedItems = rows.length
    ? await getDatabase()
        .select({
          reviewId: reviewItems.reviewId,
          label: reviewItems.label,
          defect: reviewItems.defect,
        })
        .from(reviewItems)
        .where(
          and(
            inArray(
              reviewItems.reviewId,
              rows.map((row) => row.id),
            ),
            eq(reviewItems.passed, false),
          ),
        )
    : [];
  const defectsByReview = new Map<string, string[]>();
  for (const item of failedItems) {
    const list = defectsByReview.get(item.reviewId) ?? [];
    list.push(`${item.label}: ${item.defect ?? "Não conforme"}`);
    defectsByReview.set(item.reviewId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    vehicleName: row.vehicleName,
    unitName: row.unitName,
    km: row.km,
    kmDriven: row.kmDriven,
    coneCount: row.coneCount,
    arlaPercent: row.arlaPercent,
    driverName: row.driverName,
    recordedByName: row.recordedByName,
    internName: row.internUserId
      ? internNames.get(row.internUserId) ?? null
      : null,
    generalNotes: row.generalNotes,
    defects: (defectsByReview.get(row.id) ?? []).join("; "),
    whatsappMessage: row.whatsappMessage,
  }));
}

export async function getFuelHistory(
  user: Pick<User, "id" | "role">,
  limit = 100,
  filters: HistoryFilters = {},
): Promise<FuelHistoryRow[]> {
  const conditions = [eq(fuelRecords.id, fuelRecords.id)];
  if (user.role !== "admin") {
    conditions.push(eq(fuelRecords.recordedByUserId, user.id));
  } else if (filters.userId) {
    conditions.push(eq(fuelRecords.recordedByUserId, filters.userId));
  }
  if (filters.unitNumber) {
    conditions.push(eq(vehicles.unitNumber, filters.unitNumber));
  }
  if (filters.vehicleId) {
    conditions.push(eq(fuelRecords.vehicleId, filters.vehicleId));
  }
  return getDatabase()
    .select({
      id: fuelRecords.id,
      createdAt: fuelRecords.createdAt,
      vehicleName: vehicles.name,
      unitName: units.name,
      km: vehicleReadings.km,
      kmSinceLastRefuel: fuelRecords.kmSinceLastRefuel,
      litersMilli: fuelRecords.litersMilli,
      totalCents: fuelRecords.totalCents,
      averageKmPerLiter: fuelRecords.averageKmPerLiter,
      recordedByName: users.name,
      whatsappMessage: fuelRecords.whatsappMessage,
    })
    .from(fuelRecords)
    .innerJoin(vehicles, eq(fuelRecords.vehicleId, vehicles.id))
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .innerJoin(vehicleReadings, eq(fuelRecords.readingId, vehicleReadings.id))
    .innerJoin(users, eq(fuelRecords.recordedByUserId, users.id))
    .where(and(...conditions))
    .orderBy(desc(fuelRecords.createdAt))
    .limit(limit);
}

export async function getUsersForAdmin() {
  const db = getDatabase();
  const [accounts, assignments] = await Promise.all([
    db
    .select({
      id: users.id,
      name: users.name,
      fibra: users.fibra,
      role: users.role,
      unitNumber: users.unitNumber,
      unitName: units.name,
      isMasterAdmin: users.isMasterAdmin,
      active: users.active,
      forcePasswordChange: users.forcePasswordChange,
    })
    .from(users)
    .leftJoin(units, eq(users.unitNumber, units.number))
    .orderBy(users.role, users.name),
    db.select().from(userUnits),
  ]);
  const assignedByUser = new Map<string, number[]>();
  for (const assignment of assignments) {
    const assigned = assignedByUser.get(assignment.userId) ?? [];
    assigned.push(assignment.unitNumber);
    assignedByUser.set(assignment.userId, assigned);
  }
  return accounts.map((account) => ({
    ...account,
    unitNumbers:
      assignedByUser.get(account.id) ??
      (account.unitNumber === null ? [] : [account.unitNumber]),
  }));
}

export async function getAssignedUnitsForUser(userId: string) {
  const rows = await getDatabase()
    .select({
      number: units.number,
      name: units.name,
    })
    .from(userUnits)
    .innerJoin(units, eq(userUnits.unitNumber, units.number))
    .where(eq(userUnits.userId, userId))
    .orderBy(units.number);
  return rows;
}

export async function getUnitPeople(unitNumber: number) {
  return getDatabase()
    .select({
      id: users.id,
      name: users.name,
      fibra: users.fibra,
      role: users.role,
    })
    .from(users)
    .innerJoin(userUnits, eq(users.id, userUnits.userId))
    .where(
      and(
        eq(userUnits.unitNumber, unitNumber),
        eq(users.active, true),
      ),
    )
    .orderBy(users.name);
}

export async function getVehiclesForAdmin() {
  return getDatabase()
    .select({
      id: vehicles.id,
      name: vehicles.name,
      unitNumber: vehicles.unitNumber,
      unitName: units.name,
      fuel: vehicles.fuel,
      refuelLimitKm: vehicles.refuelLimitKm,
      maintenanceAt: vehicles.maintenanceAt,
      maintenanceNote: vehicles.maintenanceNote,
      active: vehicles.active,
    })
    .from(vehicles)
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .orderBy(units.number, vehicles.name);
}

export async function getReviewMessage(
  id: string,
  user: Pick<User, "id" | "role">,
) {
  const where =
    user.role === "admin"
      ? eq(reviews.id, id)
      : and(
          eq(reviews.id, id),
          or(
            eq(reviews.recordedByUserId, user.id),
            eq(reviews.driverUserId, user.id),
            eq(reviews.internUserId, user.id),
          ),
        );
  const [record] = await getDatabase()
    .select({
      id: reviews.id,
      message: reviews.whatsappMessage,
      recordedByUserId: reviews.recordedByUserId,
    })
    .from(reviews)
    .where(where)
    .limit(1);
  return record?.message ?? null;
}

export async function getFuelMessage(
  id: string,
  user: Pick<User, "id" | "role">,
) {
  const where =
    user.role === "admin"
      ? eq(fuelRecords.id, id)
      : and(
          eq(fuelRecords.id, id),
          eq(fuelRecords.recordedByUserId, user.id),
        );
  const [record] = await getDatabase()
    .select({
      id: fuelRecords.id,
      message: fuelRecords.whatsappMessage,
    })
    .from(fuelRecords)
    .where(where)
    .limit(1);
  return record?.message ?? null;
}

export async function getReviewRecord(id: string) {
  const [record] = await getDatabase()
    .select({
      review: reviews,
      vehicleName: vehicles.name,
      unitName: units.name,
      km: vehicleReadings.km,
    })
    .from(reviews)
    .innerJoin(vehicles, eq(reviews.vehicleId, vehicles.id))
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .innerJoin(vehicleReadings, eq(reviews.readingId, vehicleReadings.id))
    .where(eq(reviews.id, id))
    .limit(1);
  return record ?? null;
}

export async function getFuelRecord(id: string) {
  const [record] = await getDatabase()
    .select({
      fuelRecord: fuelRecords,
      vehicleName: vehicles.name,
      unitName: units.name,
      fuel: vehicles.fuel,
      km: vehicleReadings.km,
    })
    .from(fuelRecords)
    .innerJoin(vehicles, eq(fuelRecords.vehicleId, vehicles.id))
    .innerJoin(units, eq(vehicles.unitNumber, units.number))
    .innerJoin(vehicleReadings, eq(fuelRecords.readingId, vehicleReadings.id))
    .where(eq(fuelRecords.id, id))
    .limit(1);
  return record ?? null;
}

export async function getReviewChecklist(reviewId: string) {
  return getDatabase()
    .select({
      itemKey: reviewItems.itemKey,
      label: reviewItems.label,
      passed: reviewItems.passed,
      defect: reviewItems.defect,
    })
    .from(reviewItems)
    .where(eq(reviewItems.reviewId, reviewId))
    .orderBy(reviewItems.itemKey);
}

export async function getLatestRefuelKm(vehicleId: string) {
  const [row] = await getDatabase()
    .select({ km: vehicleReadings.km })
    .from(fuelRecords)
    .innerJoin(vehicleReadings, eq(fuelRecords.readingId, vehicleReadings.id))
    .where(eq(fuelRecords.vehicleId, vehicleId))
    .orderBy(desc(fuelRecords.createdAt), desc(fuelRecords.id))
    .limit(1);
  return row?.km ?? null;
}

export async function getLastVehicleReadingKm(vehicleId: string) {
  const [row] = await getDatabase()
    .select({ km: vehicleReadings.km })
    .from(vehicleReadings)
    .where(eq(vehicleReadings.vehicleId, vehicleId))
    .orderBy(desc(vehicleReadings.createdAt), desc(vehicleReadings.id))
    .limit(1);
  return row?.km ?? null;
}
