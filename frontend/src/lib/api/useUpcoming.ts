import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./client";

// One unified row shape for both cheques and occurrences (06-04 UpcomingView).
export type UpcomingRow = {
  type: "cheque" | "occurrence";
  kind: string; // cheque direction ("issued"|"received") or recurring kind ("bill"|"installment")
  id: number;
  // WR-02: present ONLY on occurrence rows -- the parent RecurringItem id, so the
  // dashboard resolves occurrence -> item by id (occurrence ids are global)
  // instead of by name (which collided when two items shared a name).
  recurring_item?: number;
  name: string;
  amount: string; // Decimal serialized as a string -- never parse to Number
  currency: string;
  due_date: string; // "YYYY-MM-DD" (Gregorian on the wire)
  status: string;
};

export type Upcoming = {
  // Per-currency Expected (incoming/outgoing) -- a structural dict keyed by
  // currency so a blended cross-currency total is impossible by construction.
  expected: Record<string, { incoming: string; outgoing: string }>;
  overdue: UpcomingRow[];
  upcoming: UpcomingRow[];
};

const UPCOMING_PATH = "/api/upcoming/";

// The combined dashboard read (06-04). A single, un-paginated payload -- the
// three partitions are computed against one Asia/Tehran `today` boundary that
// matches 06-05's reminder scan.
export function useUpcomingQuery() {
  return useQuery({
    queryKey: ["upcoming"],
    queryFn: async (): Promise<Upcoming> => {
      const res = await apiFetch(UPCOMING_PATH);
      if (!res.ok) throw new Error("Failed to load the upcoming dashboard");
      return res.json();
    },
  });
}
