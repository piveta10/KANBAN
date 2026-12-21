export const TIME_ZONE = "America/Sao_Paulo";
export const REVIEW_ITEMS = [
  { key: "farol", label: "Farol" },
  { key: "farolete-frontal", label: "Farolete frontal" },
  { key: "farolete-traseiro", label: "Farolete traseiro" },
  { key: "estrobos", label: "Estrobos" },
  { key: "giroflex-sirene", label: "Giroflex e sirene" },
  { key: "lataria", label: "Lataria" },
  { key: "pneus", label: "Pneus" },
  { key: "bomba", label: "Bomba" },
  { key: "motor", label: "Motor" },
  { key: "acessorios", label: "Acessórios da VTR" },
  { key: "cabine-interna", label: "Cabine interna" },
] as const;

export type ReviewItemKey = (typeof REVIEW_ITEMS)[number]["key"];

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}

export function getOperationalUnitNumbers(
  role: "admin" | "motorista" | "estagiario",
  allUnitNumbers: number[],
  assignedUnitNumbers: number[],
  primaryUnitNumber: number | null,
): number[] {
  if (role === "admin") return allUnitNumbers;
  if (assignedUnitNumbers.length) return assignedUnitNumbers;
  return primaryUnitNumber === null ? [] : [primaryUnitNumber];
}

export function canManageUserAccount(input: {
  actorIsMasterAdmin: boolean;
  actorId?: string;
  targetIsMasterAdmin: boolean;
  targetId?: string;
  targetRole: "admin" | "motorista" | "estagiario";
  requestedRole?: "admin" | "motorista" | "estagiario";
}): boolean {
  if (input.targetIsMasterAdmin) {
    return (
      input.actorIsMasterAdmin &&
      input.actorId !== undefined &&
      input.actorId === input.targetId &&
      input.requestedRole === "admin"
    );
  }
  if (!input.actorIsMasterAdmin && input.targetRole === "admin") return false;
  if (!input.actorIsMasterAdmin && input.requestedRole === "admin") return false;
  return true;
}

export function normalizeUserUnitNumbers(
  role: "motorista" | "estagiario",
  unitNumbers: number[],
): number[] {
  const uniqueNumbers = [...new Set(unitNumbers)];
  if (
    uniqueNumbers.length === 0 ||
    uniqueNumbers.length !== unitNumbers.length ||
    uniqueNumbers.some(
      (unitNumber) =>
        !Number.isInteger(unitNumber) || unitNumber < 1 || unitNumber > 10,
    )
  ) {
    throw new DomainError("Selecione unidades válidas sem duplicação.");
  }
  if (role === "estagiario" && uniqueNumbers.length !== 1) {
    throw new DomainError("Estagiário deve estar vinculado a apenas uma unidade.");
  }
  return uniqueNumbers.sort((left, right) => left - right);
}

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

function getZonedParts(date: Date, timeZone = TIME_ZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

function localTimeAsUtc(parts: ZonedParts): Date {
  const desiredUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );
  let guess = desiredUtc;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const formatted = getZonedParts(new Date(guess));
    const representedUtc = Date.UTC(
      formatted.year,
      formatted.month - 1,
      formatted.day,
      formatted.hour,
      formatted.minute,
    );
    const correction = representedUtc - desiredUtc;
    if (correction === 0) return new Date(guess);
    guess -= correction;
  }

  return new Date(guess);
}

function shiftCalendarDay(parts: ZonedParts, offset: number): ZonedParts {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: 0,
    minute: 0,
  };
}

export type ShiftWindow = {
  start: Date;
  end: Date;
  label: "diurno" | "noturno";
};

export function getShiftWindow(now: Date): ShiftWindow {
  const local = getZonedParts(now);
  const minutes = local.hour * 60 + local.minute;
  const dayStart = 6 * 60 + 30;
  const nightStart = 18 * 60 + 30;

  if (minutes >= dayStart && minutes < nightStart) {
    return {
      start: localTimeAsUtc({ ...local, hour: 6, minute: 30 }),
      end: localTimeAsUtc({ ...local, hour: 18, minute: 30 }),
      label: "diurno",
    };
  }

  if (minutes >= nightStart) {
    const tomorrow = shiftCalendarDay(local, 1);
    return {
      start: localTimeAsUtc({ ...local, hour: 18, minute: 30 }),
      end: localTimeAsUtc({ ...tomorrow, hour: 6, minute: 30 }),
      label: "noturno",
    };
  }

  const yesterday = shiftCalendarDay(local, -1);
  return {
    start: localTimeAsUtc({ ...yesterday, hour: 18, minute: 30 }),
    end: localTimeAsUtc({ ...local, hour: 6, minute: 30 }),
    label: "noturno",
  };
}

export function calculateReviewKm(currentKm: number, lastKm: number | null) {
  if (!Number.isSafeInteger(currentKm) || currentKm < 0) {
    throw new DomainError("Informe um KM atual inteiro e não negativo.");
  }
  if (lastKm !== null && currentKm < lastKm) {
    throw new DomainError("O KM atual não pode ser menor que a última leitura.");
  }
  const kmDriven = lastKm === null ? null : currentKm - lastKm;
  return {
    kmDriven,
    over300KmWarning: kmDriven !== null && kmDriven > 300,
  };
}

export function parseConeCount(value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new DomainError("Informe a quantidade de cones como número inteiro.");
  }
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count > 2_147_483_647) {
    throw new DomainError("A quantidade de cones informada é inválida.");
  }
  return count;
}

export type FuelMetrics = {
  kmSinceLastRefuel: number | null;
  averageKmPerLiter: number | null;
  refuelWarning: boolean;
};

export function calculateFuelMetrics(input: {
  currentKm: number;
  lastVehicleKm: number | null;
  lastRefuelKm: number | null;
  litersMilli: number;
  refuelLimitKm: 100 | 200;
}): FuelMetrics {
  const { currentKm, lastVehicleKm, lastRefuelKm, litersMilli, refuelLimitKm } =
    input;
  if (!Number.isSafeInteger(currentKm) || currentKm < 0) {
    throw new DomainError("Informe um KM atual inteiro e não negativo.");
  }
  if (!Number.isSafeInteger(litersMilli) || litersMilli <= 0) {
    throw new DomainError("A quantidade de litros deve ser maior que zero.");
  }
  if (lastVehicleKm !== null && currentKm < lastVehicleKm) {
    throw new DomainError("O KM atual não pode ser menor que a última leitura.");
  }

  const kmSinceLastRefuel =
    lastRefuelKm === null ? null : currentKm - lastRefuelKm;
  const averageKmPerLiter =
    kmSinceLastRefuel === null
      ? null
      : kmSinceLastRefuel / (litersMilli / 1000);

  return {
    kmSinceLastRefuel,
    averageKmPerLiter,
    refuelWarning:
      kmSinceLastRefuel !== null && kmSinceLastRefuel >= refuelLimitKm,
  };
}

export function parseLitersMilli(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,3})?$/.test(normalized)) {
    throw new DomainError("Informe litros com até três casas decimais.");
  }
  const milli = Math.round(Number(normalized) * 1000);
  if (!Number.isSafeInteger(milli) || milli <= 0) {
    throw new DomainError("A quantidade de litros deve ser maior que zero.");
  }
  return milli;
}

export function parseCurrencyCents(value: string): number {
  let normalized = value.trim().replace(/[R$\s]/g, "");
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = normalized.replace(",", ".");
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new DomainError("Informe um valor em reais com até duas casas decimais.");
  }
  const cents = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new DomainError("O valor total deve ser maior que zero.");
  }
  return cents;
}

export function formatKm(value: number | null): string {
  return value === null
    ? "Não calculado"
    : `${new Intl.NumberFormat("pt-BR").format(value)} km`;
}

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}

export function formatLiters(litersMilli: number): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(litersMilli / 1000);
}
