import { getCurrentUser } from "@/lib/auth";
import { getFuelHistory, getReviewHistory } from "@/lib/data";
import { formatCurrency, formatLiters, TIME_ZONE } from "@/lib/domain";
import { createPdf, createXlsx, type ReportCell } from "@/lib/reports";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  const user = await getCurrentUser();
  if (!user || user.forcePasswordChange) {
    return Response.json({ error: "Autenticação necessária." }, { status: 401 });
  }

  const { kind } = await params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  if ((kind !== "reviews" && kind !== "fuel") || (format !== "pdf" && format !== "xlsx")) {
    return Response.json({ error: "Relatório ou formato inválido." }, { status: 400 });
  }
  const unitValue = url.searchParams.get("unit") ?? "";
  const unitResult = unitValue
    ? z.coerce.number().int().min(1).max(10).safeParse(unitValue)
    : null;
  const vehicleValue = url.searchParams.get("vehicle") ?? "";
  const vehicleResult = vehicleValue
    ? z.string().uuid().safeParse(vehicleValue)
    : null;
  const driverValue = url.searchParams.get("driver") ?? "";
  const driverResult = driverValue
    ? z.string().uuid().safeParse(driverValue)
    : null;
  if (
    (unitResult && !unitResult.success) ||
    (vehicleResult && !vehicleResult.success) ||
    (driverResult && !driverResult.success)
  ) {
    return Response.json({ error: "Filtro inválido." }, { status: 400 });
  }
  const filters = {
    ...(unitResult?.success ? { unitNumber: unitResult.data } : {}),
    ...(vehicleResult?.success ? { vehicleId: vehicleResult.data } : {}),
    ...(driverResult?.success ? { userId: driverResult.data } : {}),
  };

  const filename = kind === "reviews" ? "revisoes" : "abastecimentos";
  const reportTitle =
    kind === "reviews" ? "Histórico de revisões — Kanban Motorista" : "Histórico de abastecimentos — Kanban Motorista";

  if (kind === "reviews") {
    const records = await getReviewHistory(user, 10000, filters);
    const rows: ReportCell[][] = [
      ["Data", "Unidade", "Viatura", "Motorista responsável", "Registrado por", "KM", "KM rodado", "Cones", "ARLA", "Observações", "Defeitos"],
      ...records.map((record) => [
        dateTime(record.createdAt),
        record.unitName,
        record.vehicleName,
        record.driverName,
        record.recordedByName,
        record.km,
        record.kmDriven ?? "Não calculado",
        record.coneCount,
        `${record.arlaPercent}%`,
        record.generalNotes || "Sem observações",
        record.defects || "—",
      ]),
    ];
    if (format === "xlsx") {
      const body = createXlsx(rows);
      return new Response(new Blob([new Uint8Array(body)]), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    const body = await createPdf(
      reportTitle,
      rows[0].map(String),
      rows.slice(1).map((row) => row.map(String)),
    );
    return new Response(new Blob([new Uint8Array(body)]), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const records = await getFuelHistory(user, 10000, filters);
  const rows: ReportCell[][] = [
    ["Data", "Unidade", "Viatura", "Motorista", "KM", "KM desde último abastecimento", "Litros", "Valor total", "Preço por litro", "Média km/l"],
    ...records.map((record) => [
      dateTime(record.createdAt),
      record.unitName,
      record.vehicleName,
      record.recordedByName,
      record.km,
      record.kmSinceLastRefuel ?? "Primeiro abastecimento",
      formatLiters(record.litersMilli),
      formatCurrency(record.totalCents),
      formatCurrency(Math.round(record.totalCents / (record.litersMilli / 1000))),
      record.averageKmPerLiter
        ? `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(Number(record.averageKmPerLiter))} km/l`
        : "Não calculada",
    ]),
  ];
  if (format === "xlsx") {
    const body = createXlsx(rows);
    return new Response(new Blob([new Uint8Array(body)]), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  const body = await createPdf(
    reportTitle,
    rows[0].map(String),
    rows.slice(1).map((row) => row.map(String)),
  );
  return new Response(new Blob([new Uint8Array(body)]), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
