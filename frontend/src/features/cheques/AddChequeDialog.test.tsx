import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n";
import { LocaleProvider } from "../locale/LocaleProvider";
import type { Account } from "../../lib/api/useAccounts";
import type { Cheque } from "../../lib/api/useCheques";
import { AddChequeDialog } from "./AddChequeDialog";

// ---------------------------------------------------------------------------
// The cheque CRUD hooks + data hooks are module-mocked so each test declares
// its fixtures and asserts the exact mutation payloads. The shared attachment
// components are mocked for composition assertions: the staged uploader exposes
// its `uploadStaged` handle (spied via h.uploadStaged) so the create-after-save
// wiring can be asserted without a real upload; the gallery records its target.
// DateObject/date helpers stay REAL (Pitfall 6 discipline).
// ---------------------------------------------------------------------------
const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  calendarPref: "gregorian" as "gregorian" | "jalali",
  createCheque: vi.fn(),
  updateCheque: vi.fn(),
  uploadStaged: vi.fn(),
}));

vi.mock("../../lib/api/useAccounts", () => ({
  useAccountsQuery: () => ({ data: h.accounts, isLoading: false, isError: false }),
}));

vi.mock("../../lib/api/useUserSettings", () => ({
  useUserSettingsQuery: () => ({
    data: { locale: "en", calendar_pref: h.calendarPref, default_currency: "IRR" },
    isLoading: false,
    isError: false,
  }),
}));

vi.mock("../../lib/api/useCheques", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/api/useCheques")>();
  return {
    ...actual,
    useCreateCheque: () => ({ mutateAsync: h.createCheque, isPending: false }),
    useUpdateCheque: () => ({ mutateAsync: h.updateCheque, isPending: false }),
  };
});

vi.mock("../shared/AttachmentUploader", async () => {
  const { forwardRef, useImperativeHandle, createElement } = await import("react");
  return {
    AttachmentUploader: forwardRef(function MockUploader(
      props: { mode: string },
      ref: unknown,
    ) {
      useImperativeHandle(ref as never, () => ({
        uploadStaged: h.uploadStaged,
        hasStagedFiles: () => false,
      }));
      return createElement("div", { "data-testid": `uploader-${props.mode}` });
    }),
  };
});

vi.mock("../shared/AttachmentGallery", async () => {
  const { createElement } = await import("react");
  return {
    AttachmentGallery: (props: { target: { id: number } }) =>
      createElement("div", {
        "data-testid": "attachment-gallery",
        "data-target-id": String(props.target.id),
      }),
  };
});

// Deterministic stand-in for react-multi-date-picker (jsdom can't drive the
// real popup). DateObject stays REAL, so the submit conversion is genuine.
vi.mock("react-multi-date-picker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-multi-date-picker")>();
  const { createElement } = await import("react");
  function MockDatePicker(props: {
    id?: string;
    value?: InstanceType<typeof actual.DateObject> | null;
    onChange: (d: unknown) => void;
    calendar?: unknown;
    locale?: unknown;
    ["aria-label"]?: string;
  }) {
    return createElement("input", {
      id: props.id,
      "aria-label": props["aria-label"] ?? "date",
      value: props.value ? props.value.format("YYYY/MM/DD") : "",
      onChange: (e: { target: { value: string } }) => {
        const [year, month, day] = e.target.value.split("/").map((p) => parseInt(p, 10));
        props.onChange(
          new actual.DateObject({
            calendar: props.calendar as never,
            locale: props.locale as never,
            year,
            month,
            day,
          }),
        );
      },
    });
  }
  return { ...actual, default: MockDatePicker };
});

function makeAccount(overrides: Partial<Account>): Account {
  return {
    id: 1,
    name: "Account",
    currency: "IRR",
    opening_balance: "0",
    current_balance: "0",
    is_archived: false,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCheque(overrides: Partial<Cheque>): Cheque {
  return {
    id: 1,
    direction: "issued",
    counterparty: "Acme Ltd",
    amount: "5000.000",
    currency: "IRR",
    due_date: "2026-08-01",
    linked_account: 1,
    cheque_number: "",
    bank_name: "",
    note: "",
    status: "pending",
    transaction: null,
    owner: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

const alphaIrr = makeAccount({ id: 1, name: "Alpha IRR", currency: "IRR" });

function renderDialog(props?: { editTarget?: Cheque | null }) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  const onError = vi.fn();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AddChequeDialog open onClose={onClose} onSaved={onSaved} onError={onError} {...props} />
        </LocaleProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return { onClose, onSaved, onError };
}

async function fillIssuedCheque(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^payee/i), "Acme Ltd");
  await user.type(screen.getByLabelText(/^amount/i), "5000");
  await user.click(screen.getByRole("combobox", { name: /linked account/i }));
  await user.click(await screen.findByRole("option", { name: "Alpha IRR" }));
}

describe("AddChequeDialog", () => {
  beforeEach(() => {
    h.accounts = [alphaIrr];
    h.calendarPref = "gregorian";
    h.createCheque.mockReset();
    h.updateCheque.mockReset();
    h.uploadStaged.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows an Attachments section with a staged uploader in create mode (D-08)", () => {
    renderDialog();
    expect(screen.getByRole("heading", { name: /^attachments$/i })).toBeInTheDocument();
    expect(screen.getByTestId("uploader-staged")).toBeInTheDocument();
    expect(screen.queryByTestId("attachment-gallery")).not.toBeInTheDocument();
    expect(screen.queryByTestId("uploader-immediate")).not.toBeInTheDocument();
  });

  it("uploads staged files against the NEW cheque id AFTER the parent save, adding no attachment field to the payload (D-08, T-07-13)", async () => {
    h.createCheque.mockResolvedValue(makeCheque({ id: 321 }));
    const { onClose } = renderDialog();
    const user = userEvent.setup();

    await fillIssuedCheque(user);
    await user.click(screen.getByRole("button", { name: /^add cheque$/i }));

    await waitFor(() =>
      expect(h.createCheque).toHaveBeenCalledWith(
        expect.objectContaining({
          direction: "issued",
          counterparty: "Acme Ltd",
          amount: "5000",
          currency: "IRR",
          linked_account: 1,
        }),
      ),
    );
    await waitFor(() =>
      expect(h.uploadStaged).toHaveBeenCalledWith({ type: "cheque", id: 321 }),
    );
    // Upload fires strictly AFTER the cheque is created.
    expect(h.uploadStaged.mock.invocationCallOrder[0]).toBeGreaterThan(
      h.createCheque.mock.invocationCallOrder[0],
    );
    // The cheque payload carries NO attachment/file field (separate resource).
    const payload = h.createCheque.mock.calls[0][0];
    expect(payload).not.toHaveProperty("attachments");
    expect(payload).not.toHaveProperty("file");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the gallery + an immediate uploader (no staged) in edit mode", () => {
    renderDialog({ editTarget: makeCheque({ id: 88 }) });
    expect(screen.getByRole("heading", { name: /^attachments$/i })).toBeInTheDocument();
    expect(screen.getByTestId("attachment-gallery")).toHaveAttribute("data-target-id", "88");
    expect(screen.getByTestId("uploader-immediate")).toBeInTheDocument();
    expect(screen.queryByTestId("uploader-staged")).not.toBeInTheDocument();
  });

  it("saves the cheque and closes with no staged upload when no files are attached (regression)", async () => {
    h.createCheque.mockResolvedValue(makeCheque({ id: 12 }));
    const { onClose, onSaved } = renderDialog();
    const user = userEvent.setup();

    await fillIssuedCheque(user);
    await user.click(screen.getByRole("button", { name: /^add cheque$/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
  });
});
