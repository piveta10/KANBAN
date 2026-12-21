import { describe, expect, it } from "vitest";
import {
  canManageUserAccount,
  calculateFuelMetrics,
  calculateReviewKm,
  getOperationalUnitNumbers,
  getShiftWindow,
  normalizeUserUnitNumbers,
  parseConeCount,
  parseCurrencyCents,
  parseLitersMilli,
} from "../src/lib/domain";

describe("plantão de Joinville", () => {
  it("troca de plantão exatamente às 6:30 e 18:30", () => {
    const beforeDay = getShiftWindow(new Date("2026-12-21T09:29:00Z"));
    const day = getShiftWindow(new Date("2026-12-21T09:30:00Z"));
    const beforeNight = getShiftWindow(new Date("2026-12-21T21:29:00Z"));
    const night = getShiftWindow(new Date("2026-12-21T21:30:00Z"));

    expect(beforeDay.start.toISOString()).toBe("2026-12-20T21:30:00.000Z");
    expect(day.start.toISOString()).toBe("2026-12-21T09:30:00.000Z");
    expect(beforeNight.label).toBe("diurno");
    expect(night.start.toISOString()).toBe("2026-12-21T21:30:00.000Z");
    expect(night.end.toISOString()).toBe("2026-12-22T09:30:00.000Z");
  });
});

describe("unidades vinculadas a contas", () => {
  it("reserva promoção a Admin ao mestre e protege a função mestre", () => {
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: false,
        targetIsMasterAdmin: false,
        targetRole: "motorista",
        requestedRole: "admin",
      }),
    ).toBe(false);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: true,
        targetIsMasterAdmin: false,
        targetRole: "motorista",
        requestedRole: "admin",
      }),
    ).toBe(true);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: false,
        targetIsMasterAdmin: false,
        targetRole: "admin",
        requestedRole: "motorista",
      }),
    ).toBe(false);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: true,
        targetIsMasterAdmin: false,
        targetRole: "admin",
        requestedRole: "motorista",
      }),
    ).toBe(true);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: true,
        targetIsMasterAdmin: true,
        targetRole: "admin",
        requestedRole: "motorista",
      }),
    ).toBe(false);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: true,
        actorId: "master",
        targetIsMasterAdmin: true,
        targetId: "master",
        targetRole: "admin",
        requestedRole: "admin",
      }),
    ).toBe(true);
    expect(
      canManageUserAccount({
        actorIsMasterAdmin: true,
        actorId: "master",
        targetIsMasterAdmin: true,
        targetId: "another-user",
        targetRole: "admin",
        requestedRole: "admin",
      }),
    ).toBe(false);
  });

  it("permite ao Admin operar em todas as unidades", () => {
    expect(
      getOperationalUnitNumbers("admin", [1, 2, 3], [], null),
    ).toEqual([1, 2, 3]);
  });

  it("permite várias unidades ao motorista e as normaliza", () => {
    expect(normalizeUserUnitNumbers("motorista", [4, 2])).toEqual([2, 4]);
  });

  it("mantém estagiário em uma unidade e rejeita duplicatas", () => {
    expect(() => normalizeUserUnitNumbers("estagiario", [1, 2])).toThrow(
      "Estagiário deve estar vinculado a apenas uma unidade.",
    );
    expect(() => normalizeUserUnitNumbers("motorista", [1, 1])).toThrow(
      "Selecione unidades válidas sem duplicação.",
    );
  });
});

describe("revisão e hodômetro", () => {
  it("aceita quantidade de cones inteira, inclusive zero, e rejeita valores inválidos", () => {
    expect(parseConeCount("12")).toBe(12);
    expect(parseConeCount("0")).toBe(0);
    expect(() => parseConeCount("-1")).toThrow(
      "Informe a quantidade de cones como número inteiro.",
    );
    expect(() => parseConeCount("1.5")).toThrow(
      "Informe a quantidade de cones como número inteiro.",
    );
  });

  it("calcula KM rodado e só avisa quando passa de 300 km", () => {
    expect(calculateReviewKm(1300, 1000)).toEqual({
      kmDriven: 300,
      over300KmWarning: false,
    });
    expect(calculateReviewKm(1301, 1000).over300KmWarning).toBe(true);
    expect(calculateReviewKm(500, null).kmDriven).toBeNull();
  });

  it("rejeita uma leitura menor que a última registrada", () => {
    expect(() => calculateReviewKm(999, 1000)).toThrow(
      "O KM atual não pode ser menor que a última leitura.",
    );
  });
});

describe("abastecimento", () => {
  it("calcula distância, consumo e alerta pelo limite específico da VTR", () => {
    expect(
      calculateFuelMetrics({
        currentKm: 1200,
        lastVehicleKm: 1150,
        lastRefuelKm: 1100,
        litersMilli: 25000,
        refuelLimitKm: 100,
      }),
    ).toEqual({
      kmSinceLastRefuel: 100,
      averageKmPerLiter: 4,
      refuelWarning: true,
    });
  });

  it("não inventa média no primeiro abastecimento e rejeita KM regressivo", () => {
    expect(
      calculateFuelMetrics({
        currentKm: 1200,
        lastVehicleKm: 1150,
        lastRefuelKm: null,
        litersMilli: 30000,
        refuelLimitKm: 200,
      }).averageKmPerLiter,
    ).toBeNull();
    expect(() =>
      calculateFuelMetrics({
        currentKm: 1100,
        lastVehicleKm: 1150,
        lastRefuelKm: null,
        litersMilli: 30000,
        refuelLimitKm: 200,
      }),
    ).toThrow("O KM atual não pode ser menor que a última leitura.");
  });

  it("interpreta litros e moeda em formatos brasileiros", () => {
    expect(parseLitersMilli("60,5")).toBe(60500);
    expect(parseCurrencyCents("R$ 1.234,56")).toBe(123456);
    expect(parseCurrencyCents("342.00")).toBe(34200);
  });
});
