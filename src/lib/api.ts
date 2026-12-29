import { MutationCache, QueryCache, QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AssistantReply, EventRow, Invoice, Me, PatientFile, PatientRow, Prescription, PatientBrief, Appointment, Report, Slot, StaffMember, Today, VisitPage } from "../../shared/types.js";

export class ApiProblem extends Error {
  constructor(readonly status: number, readonly code: string, readonly data?: unknown) {
    super(code);
  }
  /** Field → problem, when the server refused the form. */
  get fields(): Record<string, string> {
    return this.code === "invalid" && this.data ? (this.data as Record<string, string>) : {};
  }
}

export async function send<T = { ok: true }>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { "x-rifq": "1", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiProblem(0, "offline");
  }
  const json = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const problem = json as { code?: string; data?: unknown } | null;
    throw new ApiProblem(response.status, problem?.code ?? "server", problem?.data);
  }
  return json as T;
}

/** A session that ended anywhere brings the sign-in page back, once the server confirms it is over. */
const leaveIfSignedOut = (error: unknown) => {
  if (error instanceof ApiProblem && error.code === "signed_out") void queryClient.invalidateQueries({ queryKey: ["me"] });
};

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: leaveIfSignedOut }),
  mutationCache: new MutationCache({ onError: leaveIfSignedOut }),
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: (count, error) => count < 2 && !(error instanceof ApiProblem && error.status >= 400 && error.status < 500)
    }
  }
});

const get = <T>(path: string) => () => send<T>("GET", path);

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: get<Me | null>("/me"), staleTime: 60_000 });
/** Both roles watch the same day, so it refreshes on its own. */
export const useToday = () => useQuery({ queryKey: ["today"], queryFn: get<Today>("/today"), refetchInterval: 8_000 });
export const usePatients = (q: string, page: number, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ["patients", q, page],
    queryFn: get<{ items: PatientRow[]; total: number; page: number; pages: number }>(`/patients?q=${encodeURIComponent(q)}&page=${page}`),
    placeholderData: (old) => old
  });
export const usePatient = (id: string | null) =>
  useQuery({ queryKey: ["patient", id], queryFn: get<PatientFile>(`/patients/${id}`), enabled: id !== null });
export const useSlots = (day: string) => useQuery({ queryKey: ["slots", day], queryFn: get<Slot[]>(`/slots?day=${day}`) });
export const useAppointments = (from: string, to: string) =>
  useQuery({ queryKey: ["appointments", from, to], queryFn: get<Appointment[]>(`/appointments?from=${from}&to=${to}`), refetchInterval: 20_000, placeholderData: (old) => old });
export const useVisit = (id: string) => useQuery({ queryKey: ["visit", id], queryFn: get<VisitPage>(`/visits/${id}`), refetchOnWindowFocus: false });
export const useInvoices = (filter: string) => useQuery({ queryKey: ["invoices", filter], queryFn: get<Invoice[]>(`/invoices?${filter}`) });
export const useInvoice = (id: string) => useQuery({ queryKey: ["invoice", id], queryFn: get<Invoice>(`/invoices/${id}`) });
export const useReport = (days: 7 | 30) => useQuery({ queryKey: ["report", days], queryFn: get<Report>(`/reports?days=${days}`), placeholderData: (old) => old });
export const useStaff = () => useQuery({ queryKey: ["staff"], queryFn: get<StaffMember[]>("/staff") });
export const useEvents = () => useQuery({ queryKey: ["events"], queryFn: get<EventRow[]>("/events") });
export const useRx = (id: string) =>
  useQuery({
    queryKey: ["rx", id],
    queryFn: get<{ rx: Prescription; doctor: { nameAr: string; nameEn: string; licenseNo: string }; patient: PatientBrief }>(`/prescriptions/${id}`)
  });

export const askAssistant = (body: unknown) => send<AssistantReply>("POST", "/assistant", body);

/** Any change can touch the day, a file and a bill, so everything on screen is refreshed after it. */
export function useChange<Input, Output = unknown>(run: (input: Input) => Promise<Output>, onDone?: (output: Output, input: Input) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (output, input) => {
      onDone?.(output, input);
      await client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "visit" });
    }
  });
}
