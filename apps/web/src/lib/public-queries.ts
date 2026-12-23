import type {
  BusinessInfo,
  ProfessionalOption,
  Receipt,
  ServiceOption,
} from "@agendacerta/api/contracts";
import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";

export const infoQuery = queryOptions({
  queryKey: ["info"],
  queryFn: () => api<BusinessInfo>("/public/info"),
});

export const servicesQuery = queryOptions({
  queryKey: ["public-services"],
  queryFn: () => api<ServiceOption[]>("/public/services"),
});

export const professionalsQuery = (serviceId: number | undefined) =>
  queryOptions({
    queryKey: ["public-professionals", serviceId],
    queryFn: () => api<ProfessionalOption[]>(`/public/professionals?serviceId=${serviceId}`),
    enabled: serviceId !== undefined,
  });

export const receiptQuery = (token: string) =>
  queryOptions({
    queryKey: ["receipt", token],
    queryFn: () => api<Receipt>(`/public/appointments/${token}`),
  });
