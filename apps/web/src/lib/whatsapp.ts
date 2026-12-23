import type { Receipt } from "@agendacerta/api/contracts";
import { formatMoment } from "./format";

/**
 * Link do WhatsApp do negócio com o resumo do agendamento pronto. Sem número
 * configurado, o WhatsApp abre e a pessoa escolhe para quem mandar.
 */
export function bookingLink(receipt: Receipt, whatsapp: string): string {
  const text = [
    "Olá! Marquei um horário pelo site.",
    "",
    `Código: ${receipt.code}`,
    `Serviço: ${receipt.service}`,
    `Profissional: ${receipt.professional}`,
    `Quando: ${formatMoment(receipt.date, receipt.time)}`,
    `Nome: ${receipt.customerName}`,
  ].join("\n");
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}`;
}
