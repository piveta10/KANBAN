"use server";

import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  changePassword,
  endSession,
  getCurrentUser,
  getSessionIdFromCookie,
  hashPassword,
  startSession,
  verifyCredentials,
} from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  calculateFuelMetrics,
  calculateReviewKm,
  canManageUserAccount,
  DomainError,
  getOperationalUnitNumbers,
  getShiftWindow,
  normalizeUserUnitNumbers,
  parseConeCount,
  parseCurrencyCents,
  parseLitersMilli,
  REVIEW_ITEMS,
} from "@/lib/domain";
import {
  createFuelMessage,
  createReviewMessage,
} from "@/lib/messages";
import {
  fuelRecords,
  reviews,
  sessions,
  units,
  users,
  userUnits,
  vehicleReadings,
  vehicles,
  vehicleStatusEvents,
  reviewItems as reviewItemsTable,
} from "@/lib/schema";

const loginInput = z.object({
  fibra: z.string().regex(/^\d{4,30}$/),
  password: z.string().min(4).max(200),
});

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function rawField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function fields(formData: FormData, name: string): string[] {
  return formData
    .getAll(name)
    .flatMap((value) => (typeof value === "string" ? [value.trim()] : []));
}

function errorRedirect(
  tab: string,
  code: string,
  focusId?: string,
): never {
  const params = new URLSearchParams({ tab, error: code });
  if (focusId) params.set("focus", focusId);
  redirect(`/?${params.toString()}`);
}

function adminReturnPath(formData: FormData, notice: string): never {
  const requestedSection = field(formData, "adminSection");
  const section = ["users", "fleet", "history"].includes(requestedSection)
    ? requestedSection
    : "overview";
  redirect(`/?tab=admin&adminSection=${section}&notice=${notice}`);
}

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/?error=session");
  if (user.forcePasswordChange) {
    redirect("/?tab=perfil&error=change-password");
  }
  return user;
}

async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/?error=admin-only");
  return user;
}

export async function loginAction(formData: FormData): Promise<void> {
  const parsed = loginInput.safeParse({
    fibra: field(formData, "fibra"),
    password: rawField(formData, "password"),
  });
  if (!parsed.success) errorRedirect("kanban", "invalid-login");

  const user = await verifyCredentials(
    parsed.data.fibra,
    parsed.data.password,
  );
  if (!user) errorRedirect("kanban", "invalid-login");

  await startSession(user.id);
  redirect(
    user.forcePasswordChange
      ? "/?tab=perfil&notice=change-password"
      : "/?tab=kanban",
  );
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/");
}

export async function changePasswordAction(
  formData: FormData,
): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/?error=session");

  const currentPassword = rawField(formData, "currentPassword");
  const nextPassword = rawField(formData, "nextPassword");
  const confirmation = rawField(formData, "confirmation");
  if (nextPassword.length < 4 || nextPassword.length > 200) {
    errorRedirect("perfil", "password-length");
  }
  if (nextPassword !== confirmation) {
    errorRedirect("perfil", "password-mismatch");
  }

  try {
    await changePassword(user.id, currentPassword, nextPassword);
  } catch (error) {
    if (error instanceof Error && error.message === "A senha atual não confere.") {
      errorRedirect("perfil", "current-password");
    }
    if (error instanceof Error && error.message === "A nova senha deve ser diferente da senha atual.") {
      errorRedirect("perfil", "password-same");
    }
    throw error;
  }

  const currentSessionId = await getSessionIdFromCookie();
  if (currentSessionId) {
    await getDatabase()
      .delete(sessions)
      .where(
        and(
          eq(sessions.userId, user.id),
          // Retain only the session that completed this password change.
          ne(sessions.id, currentSessionId),
        ),
      );
  }
  revalidatePath("/");
  redirect("/?tab=kanban&notice=password-changed");
}

const accountFields = z.object({
  name: z.string().trim().min(2).max(140),
  fibra: z.string().regex(/^\d{4,30}$/),
});

const createAccountInput = accountFields.extend({
  role: z.enum(["motorista", "estagiario"]),
  unitNumbers: z.array(z.coerce.number().int().min(1).max(10)).min(1).max(10),
});

const updateAccountInput = accountFields.extend({
  role: z.enum(["admin", "motorista", "estagiario"]),
  unitNumbers: z.array(z.coerce.number().int().min(1).max(10)).max(10),
});

function getAccountUnitNumbers(
  role: "motorista" | "estagiario",
  values: number[],
): number[] {
  try {
    return normalizeUserUnitNumbers(role, values);
  } catch (error) {
    if (error instanceof DomainError) errorRedirect("admin", "user-invalid");
    throw error;
  }
}

export async function createUserAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = createAccountInput.safeParse({
    name: field(formData, "name"),
    fibra: field(formData, "fibra"),
    role: field(formData, "role"),
    unitNumbers: fields(formData, "unitNumbers"),
  });
  if (!parsed.success) errorRedirect("admin", "user-invalid");
  const unitNumbers = getAccountUnitNumbers(
    parsed.data.role,
    parsed.data.unitNumbers,
  );

  const db = getDatabase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.fibra, parsed.data.fibra))
    .limit(1);
  if (existing) errorRedirect("admin", "fibra-in-use");

  const validUnits = await db
    .select({ number: units.number })
    .from(units)
    .where(inArray(units.number, unitNumbers));
  if (validUnits.length !== unitNumbers.length) {
    errorRedirect("admin", "unit-invalid");
  }

  const passwordHash = await hashPassword(parsed.data.fibra);
  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(users)
      .values({
        name: parsed.data.name,
        fibra: parsed.data.fibra,
        passwordHash,
        role: parsed.data.role,
        unitNumber: unitNumbers[0],
        forcePasswordChange: true,
      })
      .returning({ id: users.id });
    if (!created) throw new Error("Não foi possível cadastrar a conta.");
    await tx.insert(userUnits).values(
      unitNumbers.map((unitNumber) => ({
        userId: created.id,
        unitNumber,
      })),
    );
  });

  revalidatePath("/");
  adminReturnPath(formData, "user-created");
}

export async function updateUserAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = field(formData, "userId");
  const parsed = updateAccountInput.safeParse({
    name: field(formData, "name"),
    fibra: field(formData, "fibra"),
    role: field(formData, "role"),
    unitNumbers: fields(formData, "unitNumbers"),
  });
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    errorRedirect("admin", "user-invalid");
  }
  const db = getDatabase();
  const [target] = await db
    .select({
      id: users.id,
      role: users.role,
      isMasterAdmin: users.isMasterAdmin,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (
    !target ||
    !canManageUserAccount({
      actorIsMasterAdmin: admin.isMasterAdmin,
      actorId: admin.id,
      targetIsMasterAdmin: target.isMasterAdmin,
      targetId: target.id,
      targetRole: target.role,
      requestedRole: parsed.data.role,
    })
  ) {
    errorRedirect("admin", "user-not-editable");
  }
  const unitNumbers =
    parsed.data.role === "admin"
      ? []
      : getAccountUnitNumbers(parsed.data.role, parsed.data.unitNumbers);
  const [duplicate] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.fibra, parsed.data.fibra), eq(users.id, id)))
    .limit(1);
  const [fiberOwner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.fibra, parsed.data.fibra))
    .limit(1);
  if (fiberOwner && !duplicate) errorRedirect("admin", "fibra-in-use");

  const validUnits = unitNumbers.length
    ? await db
        .select({ number: units.number })
        .from(units)
        .where(inArray(units.number, unitNumbers))
    : [];
  if (validUnits.length !== unitNumbers.length) {
    errorRedirect("admin", "unit-invalid");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        name: parsed.data.name,
        fibra: parsed.data.fibra,
        role: parsed.data.role,
        unitNumber: unitNumbers[0] ?? null,
      })
      .where(eq(users.id, id));
    await tx.delete(userUnits).where(eq(userUnits.userId, id));
    if (unitNumbers.length) {
      await tx.insert(userUnits).values(
        unitNumbers.map((unitNumber) => ({
          userId: id,
          unitNumber,
        })),
      );
    }
  });
  if (target.role !== parsed.data.role) {
    await db.delete(sessions).where(eq(sessions.userId, id));
  }
  revalidatePath("/");
  adminReturnPath(formData, "user-updated");
}

export async function toggleUserActiveAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const id = field(formData, "userId");
  if (!z.string().uuid().safeParse(id).success) {
    errorRedirect("admin", "user-invalid");
  }
  const [target] = await getDatabase()
    .select({
      id: users.id,
      role: users.role,
      isMasterAdmin: users.isMasterAdmin,
      active: users.active,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (
    !target ||
    !canManageUserAccount({
      actorIsMasterAdmin: admin.isMasterAdmin,
      targetIsMasterAdmin: target.isMasterAdmin,
      targetRole: target.role,
    })
  ) {
    errorRedirect("admin", "user-not-editable");
  }
  await getDatabase()
    .update(users)
    .set({ active: !target.active })
    .where(eq(users.id, id));
  if (target.active) {
    await getDatabase().delete(sessions).where(eq(sessions.userId, id));
  }
  revalidatePath("/");
  adminReturnPath(formData, "user-updated");
}

export async function resetUserPasswordAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const id = field(formData, "userId");
  if (!z.string().uuid().safeParse(id).success) {
    errorRedirect("admin", "user-invalid");
  }
  const [target] = await getDatabase()
    .select({
      id: users.id,
      fibra: users.fibra,
      role: users.role,
      isMasterAdmin: users.isMasterAdmin,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (
    !target ||
    !canManageUserAccount({
      actorIsMasterAdmin: admin.isMasterAdmin,
      targetIsMasterAdmin: target.isMasterAdmin,
      targetRole: target.role,
    })
  ) {
    errorRedirect("admin", "user-not-editable");
  }
  await getDatabase()
    .update(users)
    .set({
      passwordHash: await hashPassword(target.fibra),
      forcePasswordChange: true,
    })
    .where(eq(users.id, id));
  await getDatabase().delete(sessions).where(eq(sessions.userId, id));
  revalidatePath("/");
  adminReturnPath(formData, "password-reset");
}

const vehicleInput = z.object({
  name: z.string().trim().min(1).max(50),
  unitNumber: z.coerce.number().int().min(1).max(10),
  fuel: z.enum(["gasolina", "diesel_s10"]),
  refuelLimitKm: z.coerce.number().int().refine((value) => value === 100 || value === 200),
});

export async function createVehicleAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();
  const parsed = vehicleInput.safeParse({
    name: field(formData, "name"),
    unitNumber: field(formData, "unitNumber"),
    fuel: field(formData, "fuel"),
    refuelLimitKm: field(formData, "refuelLimitKm"),
  });
  if (!parsed.success) errorRedirect("admin", "vehicle-invalid");
  const [existing] = await getDatabase()
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.unitNumber, parsed.data.unitNumber),
        eq(vehicles.name, parsed.data.name),
      ),
    )
    .limit(1);
  if (existing) errorRedirect("admin", "vehicle-name-in-use");
  await getDatabase().insert(vehicles).values(parsed.data);
  revalidatePath("/");
  adminReturnPath(formData, "vehicle-created");
}

export async function updateVehicleAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();
  const id = field(formData, "vehicleId");
  const parsed = vehicleInput.safeParse({
    name: field(formData, "name"),
    unitNumber: field(formData, "unitNumber"),
    fuel: field(formData, "fuel"),
    refuelLimitKm: field(formData, "refuelLimitKm"),
  });
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    errorRedirect("admin", "vehicle-invalid");
  }
  const [duplicate] = await getDatabase()
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.unitNumber, parsed.data.unitNumber),
        eq(vehicles.name, parsed.data.name),
        ne(vehicles.id, id),
      ),
    )
    .limit(1);
  if (duplicate) errorRedirect("admin", "vehicle-name-in-use");
  await getDatabase()
    .update(vehicles)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(vehicles.id, id));
  revalidatePath("/");
  adminReturnPath(formData, "vehicle-updated");
}

export async function setMaintenanceAction(
  formData: FormData,
): Promise<void> {
  const admin = await requireAdmin();
  const id = field(formData, "vehicleId");
  const action = field(formData, "action");
  const note = field(formData, "note");
  if (!z.string().uuid().safeParse(id).success) {
    errorRedirect("admin", "vehicle-invalid");
  }
  if (action !== "entrada" && action !== "retorno") {
    errorRedirect("admin", "vehicle-invalid");
  }
  if (action === "entrada" && note.length < 3) {
    errorRedirect("admin", "maintenance-note-required");
  }

  const db = getDatabase();
  await db.transaction(async (tx) => {
    const [vehicle] = await tx
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, id))
      .for("update")
      .limit(1);
    if (!vehicle) throw new DomainError("VTR não encontrada.");
    if (action === "entrada" && vehicle.maintenanceAt) return;
    if (action === "retorno" && !vehicle.maintenanceAt) return;

    await tx
      .update(vehicles)
      .set({
        maintenanceAt: action === "entrada" ? new Date() : null,
        maintenanceNote: action === "entrada" ? note : null,
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, id));
    await tx.insert(vehicleStatusEvents).values({
      vehicleId: id,
      action,
      note: action === "entrada" ? note : "Retorno ao serviço.",
      changedByUserId: admin.id,
    });
  });

  revalidatePath("/");
  adminReturnPath(formData, "vehicle-status-updated");
}

export async function toggleVehicleActiveAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();
  const id = field(formData, "vehicleId");
  if (!z.string().uuid().safeParse(id).success) {
    errorRedirect("admin", "vehicle-invalid");
  }
  const [target] = await getDatabase()
    .select({ active: vehicles.active, maintenanceAt: vehicles.maintenanceAt })
    .from(vehicles)
    .where(eq(vehicles.id, id))
    .limit(1);
  if (!target) errorRedirect("admin", "vehicle-invalid");
  if (target.active && target.maintenanceAt) {
    errorRedirect("admin", "vehicle-maintenance-active");
  }
  await getDatabase()
    .update(vehicles)
    .set({ active: !target.active, updatedAt: new Date() })
    .where(eq(vehicles.id, id));
  revalidatePath("/");
  adminReturnPath(formData, "vehicle-updated");
}

function parseKm(value: string): number {
  if (!/^\d{1,9}$/.test(value)) {
    throw new DomainError("Informe o KM como número inteiro.");
  }
  return Number(value);
}

function buildChecklist(formData: FormData) {
  return REVIEW_ITEMS.map((item) => {
    const answer = field(formData, `check-${item.key}`);
    const defect = field(formData, `defect-${item.key}`);
    if (answer !== "sim" && answer !== "nao") {
      throw new DomainError("Responda os 11 itens do checklist.");
    }
    if (answer === "nao" && defect.length < 2) {
      throw new DomainError(`Descreva o defeito em “${item.label}”.`);
    }
    return {
      key: item.key,
      label: item.label,
      passed: answer === "sim",
      defect: answer === "nao" ? defect : null,
    };
  });
}

export async function saveReviewAction(
  formData: FormData,
): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin" && user.unitNumber === null) {
    errorRedirect("kanban", "drivers-only");
  }
  const vehicleId = field(formData, "vehicleId");
  if (!z.string().uuid().safeParse(vehicleId).success) {
    errorRedirect("kanban", "vehicle-invalid");
  }

  try {
    const km = parseKm(field(formData, "km"));
    const coneCount = parseConeCount(field(formData, "coneCount"));
    const arlaPercent = Number(field(formData, "arlaPercent"));
    if (![25, 50, 75, 100].includes(arlaPercent)) {
      throw new DomainError("Selecione uma faixa válida de ARLA.");
    }
    const checklist = buildChecklist(formData);
    const generalNotes = field(formData, "generalNotes").slice(0, 2000);
    const internUserId = field(formData, "internUserId") || null;
    const supervisorUserId = field(formData, "supervisorUserId") || null;
    const db = getDatabase();
    const now = new Date();
    const shift = getShiftWindow(now);

    const reviewId = await db.transaction(async (tx) => {
      const allUnits =
        user.role === "admin"
          ? await tx.select({ number: units.number }).from(units)
          : [];
      const assignments =
        user.role === "admin"
          ? []
          : await tx
              .select({ unitNumber: userUnits.unitNumber })
              .from(userUnits)
              .where(eq(userUnits.userId, user.id));
      const allowedUnitNumbers = getOperationalUnitNumbers(
        user.role,
        allUnits.map((unit) => unit.number),
        assignments.map((assignment) => assignment.unitNumber),
        user.unitNumber,
      );
      const [vehicle] = await tx
        .select()
        .from(vehicles)
        .where(
          and(
            eq(vehicles.id, vehicleId),
            eq(vehicles.active, true),
            inArray(vehicles.unitNumber, allowedUnitNumbers),
          ),
        )
        .for("update")
        .limit(1);
      if (!vehicle) throw new DomainError("VTR indisponível nesta unidade.");
      if (vehicle.maintenanceAt) {
        throw new DomainError("VTR em manutenção não pode ser revisada.");
      }

      const [lastReading] = await tx
        .select({ km: vehicleReadings.km })
        .from(vehicleReadings)
        .where(eq(vehicleReadings.vehicleId, vehicleId))
        .orderBy(desc(vehicleReadings.createdAt), desc(vehicleReadings.id))
        .limit(1);
      const metrics = calculateReviewKm(km, lastReading?.km ?? null);

      let driverUserId: string;
      let internId: string | null;
      let supervisorId: string | null;
      let driverName: string;
      let internName: string | null = null;
      let supervisorName: string | null = null;

      if (user.role === "estagiario") {
        if (internUserId) {
          throw new DomainError("O estagiário da revisão é a conta autenticada.");
        }
        if (!supervisorUserId) {
          throw new DomainError("Selecione o motorista supervisor.");
        }
        const [supervisor] = await tx
          .select()
          .from(users)
          .where(
            and(
              eq(users.id, supervisorUserId),
              eq(users.role, "motorista"),
              eq(users.active, true),
            ),
          )
          .limit(1);
        const [supervisorAssignment] = supervisor
          ? await tx
              .select({ userId: userUnits.userId })
              .from(userUnits)
              .where(
                and(
                  eq(userUnits.userId, supervisor.id),
                  eq(userUnits.unitNumber, vehicle.unitNumber),
                ),
              )
              .limit(1)
          : [];
        if (!supervisor || !supervisorAssignment) {
          throw new DomainError("O supervisor deve ser motorista ativo da mesma unidade.");
        }
        driverUserId = supervisor.id;
        internId = user.id;
        supervisorId = supervisor.id;
        driverName = supervisor.name;
        internName = user.name;
        supervisorName = supervisor.name;
      } else {
        if (supervisorUserId) {
          throw new DomainError("O motorista autenticado será o supervisor.");
        }
        driverUserId = user.id;
        supervisorId = internUserId ? user.id : null;
        driverName = user.name;
        internId = internUserId;
        if (internUserId) {
          const [intern] = await tx
            .select()
            .from(users)
            .where(
              and(
                eq(users.id, internUserId),
                eq(users.role, "estagiario"),
                eq(users.active, true),
              ),
            )
            .limit(1);
          const [internAssignment] = intern
            ? await tx
                .select({ userId: userUnits.userId })
                .from(userUnits)
                .where(
                  and(
                    eq(userUnits.userId, intern.id),
                    eq(userUnits.unitNumber, vehicle.unitNumber),
                  ),
                )
                .limit(1)
            : [];
          if (!intern || !internAssignment) {
            throw new DomainError("O estagiário deve pertencer à mesma unidade.");
          }
          internName = intern.name;
          supervisorName = user.name;
        }
      }

      const [unit] = await tx
        .select({ name: units.name })
        .from(units)
        .where(eq(units.number, vehicle.unitNumber))
        .limit(1);
      if (!unit) throw new DomainError("Unidade da VTR não encontrada.");

      const [reading] = await tx
        .insert(vehicleReadings)
        .values({
          vehicleId,
          km,
          source: "revisao",
          createdByUserId: user.id,
          createdAt: now,
        })
        .returning({ id: vehicleReadings.id });
      if (!reading) throw new Error("Não foi possível registrar a leitura do KM.");

      const message = createReviewMessage({
        unitName: unit.name,
        vehicleName: vehicle.name,
        driverName,
        internName,
        supervisorName,
        km,
        kmDriven: metrics.kmDriven,
        coneCount,
        arlaPercent,
        createdAt: now,
        over300KmWarning: metrics.over300KmWarning,
        checklist: checklist.map((item) => ({
          label: item.label,
          passed: item.passed,
          defect: item.defect,
        })),
        generalNotes,
      });

      const [review] = await tx
        .insert(reviews)
        .values({
          vehicleId,
          readingId: reading.id,
          recordedByUserId: user.id,
          driverUserId,
          internUserId: internId,
          supervisorUserId: supervisorId,
          arlaPercent,
          coneCount,
          kmDriven: metrics.kmDriven,
          over300KmWarning: metrics.over300KmWarning,
          generalNotes,
          shiftStartedAt: shift.start,
          whatsappMessage: message,
          createdAt: now,
        })
        .returning({ id: reviews.id });
      if (!review) throw new Error("Não foi possível salvar a revisão.");

      await tx.insert(reviewItemsTable).values(
        checklist.map((item) => ({
          reviewId: review.id,
          itemKey: item.key,
          label: item.label,
          passed: item.passed,
          defect: item.defect,
        })),
      );
      return review.id;
    });

    revalidatePath("/");
    redirect(`/?tab=kanban&saved=review&record=${reviewId}`);
  } catch (error) {
    if (error instanceof DomainError) {
      errorRedirect("kanban", "review-validation", vehicleId);
    }
    throw error;
  }
}

export async function saveFuelAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (user.role !== "admin" && user.unitNumber === null) {
    errorRedirect("abastecimento", "drivers-only");
  }
  const vehicleId = field(formData, "vehicleId");
  if (!z.string().uuid().safeParse(vehicleId).success) {
    errorRedirect("abastecimento", "vehicle-invalid");
  }

  try {
    const km = parseKm(field(formData, "km"));
    const litersMilli = parseLitersMilli(field(formData, "liters"));
    const totalCents = parseCurrencyCents(field(formData, "total"));
    const db = getDatabase();
    const now = new Date();

    const fuelId = await db.transaction(async (tx) => {
      const allUnits =
        user.role === "admin"
          ? await tx.select({ number: units.number }).from(units)
          : [];
      const assignments =
        user.role === "admin"
          ? []
          : await tx
              .select({ unitNumber: userUnits.unitNumber })
              .from(userUnits)
              .where(eq(userUnits.userId, user.id));
      const allowedUnitNumbers = getOperationalUnitNumbers(
        user.role,
        allUnits.map((unit) => unit.number),
        assignments.map((assignment) => assignment.unitNumber),
        user.unitNumber,
      );
      const [vehicle] = await tx
        .select()
        .from(vehicles)
        .where(
          and(
            eq(vehicles.id, vehicleId),
            eq(vehicles.active, true),
            inArray(vehicles.unitNumber, allowedUnitNumbers),
          ),
        )
        .for("update")
        .limit(1);
      if (!vehicle) throw new DomainError("VTR indisponível nesta unidade.");

      const [lastReading] = await tx
        .select({ km: vehicleReadings.km })
        .from(vehicleReadings)
        .where(eq(vehicleReadings.vehicleId, vehicleId))
        .orderBy(desc(vehicleReadings.createdAt), desc(vehicleReadings.id))
        .limit(1);
      const [lastFuelReading] = await tx
        .select({ km: vehicleReadings.km })
        .from(fuelRecords)
        .innerJoin(vehicleReadings, eq(fuelRecords.readingId, vehicleReadings.id))
        .where(eq(fuelRecords.vehicleId, vehicleId))
        .orderBy(desc(fuelRecords.createdAt), desc(fuelRecords.id))
        .limit(1);
      const metrics = calculateFuelMetrics({
        currentKm: km,
        lastVehicleKm: lastReading?.km ?? null,
        lastRefuelKm: lastFuelReading?.km ?? null,
        litersMilli,
        refuelLimitKm: vehicle.refuelLimitKm as 100 | 200,
      });
      const [unit] = await tx
        .select({ name: units.name })
        .from(units)
        .where(eq(units.number, vehicle.unitNumber))
        .limit(1);
      if (!unit) throw new DomainError("Unidade da VTR não encontrada.");

      const pricePerLiterCents = Math.round(
        totalCents / (litersMilli / 1000),
      );
      const message = createFuelMessage({
        unitName: unit.name,
        vehicleName: vehicle.name,
        driverName: user.name,
        fuelName: vehicle.fuel === "gasolina" ? "Gasolina" : "Diesel S10",
        km,
        kmSinceLastRefuel: metrics.kmSinceLastRefuel,
        litersMilli,
        totalCents,
        pricePerLiterCents,
        averageKmPerLiter: metrics.averageKmPerLiter,
        createdAt: now,
      });

      const [reading] = await tx
        .insert(vehicleReadings)
        .values({
          vehicleId,
          km,
          source: "abastecimento",
          createdByUserId: user.id,
          createdAt: now,
        })
        .returning({ id: vehicleReadings.id });
      if (!reading) throw new Error("Não foi possível registrar a leitura do KM.");

      const [record] = await tx
        .insert(fuelRecords)
        .values({
          vehicleId,
          readingId: reading.id,
          recordedByUserId: user.id,
          litersMilli,
          totalCents,
          kmSinceLastRefuel: metrics.kmSinceLastRefuel,
          averageKmPerLiter:
            metrics.averageKmPerLiter === null
              ? null
              : metrics.averageKmPerLiter.toFixed(3),
          whatsappMessage: message,
          createdAt: now,
        })
        .returning({ id: fuelRecords.id });
      if (!record) throw new Error("Não foi possível salvar o abastecimento.");
      return record.id;
    });

    revalidatePath("/");
    redirect(`/?tab=abastecimento&saved=fuel&record=${fuelId}`);
  } catch (error) {
    if (error instanceof DomainError) {
      errorRedirect("abastecimento", "fuel-validation", vehicleId);
    }
    throw error;
  }
}
