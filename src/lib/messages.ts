import {
  formatCurrency,
  formatKm,
  formatLiters,
  TIME_ZONE,
} from "./domain";

function formatTimestamp(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

export type ReviewMessageData = {
  unitName: string;
  vehicleName: string;
  driverName: string;
  internName: string | null;
  supervisorName: string | null;
  km: number;
  kmDriven: number | null;
  coneCount: number;
  arlaPercent: number;
  createdAt: Date;
  over300KmWarning: boolean;
  checklist: Array<{ label: string; passed: boolean; defect: string | null }>;
  generalNotes: string;
};

export function createReviewMessage(data: ReviewMessageData): string {
  const checklist = data.checklist
    .map((item) =>
      item.passed
        ? `✅ ${item.label}`
        : `❌ ${item.label}: ${item.defect ?? "Não conforme"}`,
    )
    .join("\n");
  const crew = data.internName
    ? `\n🧑‍🎓 Estagiário: ${data.internName}\n👨‍🚒 Motorista supervisor: ${data.supervisorName ?? data.driverName}`
    : "";
  const warning = data.over300KmWarning
    ? "\n⚠️ Atenção: diferença acima de 300 km; confira a leitura."
    : "";
  const notes = data.generalNotes.trim() || "Sem observações adicionais.";

  return `🚒 *BOMBEIROS VOLUNTÁRIOS DE JOINVILLE*
🧾 *REVISÃO DE VIATURA*

📍 ${data.unitName} · ${formatTimestamp(data.createdAt)}
🚑 Viatura: *${data.vehicleName}*
👨‍🚒 Motorista: ${data.driverName}${crew}
🛣️ KM atual: ${formatKm(data.km)}
↔️ KM rodado: ${formatKm(data.kmDriven)}
🚧 Cones: ${data.coneCount}
🧪 ARLA: ${data.arlaPercent}%

*Checklist*
${checklist}

🟢 *Status: Revisada*
📝 Observações: ${notes}${warning}`;
}

export type FuelMessageData = {
  unitName: string;
  vehicleName: string;
  driverName: string;
  fuelName: string;
  km: number;
  kmSinceLastRefuel: number | null;
  litersMilli: number;
  totalCents: number;
  pricePerLiterCents: number;
  averageKmPerLiter: number | null;
  createdAt: Date;
};

export function createFuelMessage(data: FuelMessageData): string {
  const average =
    data.averageKmPerLiter === null
      ? "Não calculada (primeiro abastecimento)"
      : `${new Intl.NumberFormat("pt-BR", {
          maximumFractionDigits: 2,
        }).format(data.averageKmPerLiter)} km/l`;

  return `🚒 *BOMBEIROS VOLUNTÁRIOS DE JOINVILLE*
⛽ *REGISTRO DE ABASTECIMENTO*

📍 ${data.unitName} · ${formatTimestamp(data.createdAt)}
🚑 Viatura: *${data.vehicleName}*
👨‍🚒 Motorista: ${data.driverName}
🛢️ Combustível: ${data.fuelName}
🛣️ KM atual: ${formatKm(data.km)}
↔️ KM rodado desde o último abastecimento: ${formatKm(data.kmSinceLastRefuel)}
⛽ Litros: ${formatLiters(data.litersMilli)} L
💰 Valor total: ${formatCurrency(data.totalCents)}
📊 Preço por litro: ${formatCurrency(data.pricePerLiterCents)}
📈 Média de consumo: ${average}`;
}

export function whatsappHref(message: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}
