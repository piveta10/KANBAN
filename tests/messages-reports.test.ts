import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  createFuelMessage,
  createReviewMessage,
  whatsappHref,
} from "../src/lib/messages";
import { createPdf, createXlsx } from "../src/lib/reports";

describe("mensagens do histórico", () => {
  it("preserva defeitos e identifica o motorista supervisor", () => {
    const message = createReviewMessage({
      unitName: "Unidade 1",
      vehicleName: "UCIR-75",
      driverName: "Motorista",
      internName: "Estagiário",
      supervisorName: "Motorista",
      km: 1200,
      kmDriven: 301,
      coneCount: 6,
      arlaPercent: 75,
      createdAt: new Date("2026-12-21T12:00:00Z"),
      over300KmWarning: true,
      checklist: [
        { label: "Pneus", passed: false, defect: "Pneu traseiro baixo" },
      ],
      generalNotes: "",
    });

    expect(message).toContain("Motorista supervisor: Motorista");
    expect(message).toContain("🚧 Cones: 6");
    expect(message).toContain("❌ Pneus: Pneu traseiro baixo");
    expect(message).toContain("diferença acima de 300 km");
  });

  it("usa o texto do registro para abrir WhatsApp sem envio automático", () => {
    const message = createFuelMessage({
      unitName: "Unidade 1",
      vehicleName: "UCIR-75",
      driverName: "Motorista",
      fuelName: "Gasolina",
      km: 1200,
      kmSinceLastRefuel: null,
      litersMilli: 30000,
      totalCents: 18000,
      pricePerLiterCents: 600,
      averageKmPerLiter: null,
      createdAt: new Date("2026-12-21T12:00:00Z"),
    });
    const href = new URL(whatsappHref(message));

    expect(href.origin + href.pathname).toBe("https://api.whatsapp.com/send");
    expect(href.searchParams.get("text")).toBe(message);
    expect(message).toContain("Não calculada (primeiro abastecimento)");
  });
});

describe("relatórios", () => {
  it("gera um XLSX com estrutura OOXML e texto escapado", () => {
    const archive = unzipSync(
      createXlsx([
        ["VTR", "Observação", "KM"],
        ["UCIR-75", "A&B <ok>", 123],
      ]),
    );
    const sheet = new TextDecoder().decode(archive["xl/worksheets/sheet1.xml"]);

    expect(Object.keys(archive)).toContain("[Content_Types].xml");
    expect(sheet).toContain("A&amp;B &lt;ok&gt;");
    expect(sheet).toContain('r="B2"');
    expect(sheet).toContain('<c r="C2"><v>123</v></c>');
  });

  it("gera um PDF legível por leitores comuns", async () => {
    const pdf = await createPdf("Histórico", ["Data", "VTR"], [["21/12/2026", "UCIR-75"]]);
    const content = pdf.toString("utf8");

    expect(content.startsWith("%PDF-")).toBe(true);
    expect(content).toContain("%%EOF");
  });
});
