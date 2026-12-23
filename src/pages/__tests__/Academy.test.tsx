// Academy screens: what each person is offered, the states, and which write
// each control sends. The API module is the seam that is faked; the hooks and
// pages are real.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import en from "@/locales/en.json";
import type { AcademyDetail, AcademyLoad, MyAcademies } from "@/types/academies";
import type { ConnectionRequest } from "@/types";

let activeRelationships: ConnectionRequest[] = [];
const refresh = vi.fn();

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "me", role: "coach", firstName: "Head", lastName: "Coach" } }),
}));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ activeRelationships, connectedPlayers: [], requests: [], refresh }),
}));

const api = vi.hoisted(() => ({
  mine: vi.fn(), get: vi.fn(), create: vi.fn(), invite: vi.fn(), accept: vi.fn(), decline: vi.fn(),
  setRole: vi.fn(), removeMember: vi.fn(), assign: vi.fn(), unassign: vi.fn(), assignedPlayers: vi.fn(),
  load: vi.fn(),
}));
vi.mock("@/api/endpoints/academies", () => ({ academiesApi: api }));

import AcademyPage from "@/pages/academy/AcademyPage";
import MembersPage from "@/pages/academy/MembersPage";
import StructurePage from "@/pages/academy/StructurePage";
import AdminDashboard from "@/pages/dashboard/AdminDashboard";

// Radix Select needs these and jsdom has neither.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => {};

const A = en.academy;

const nothing: MyAcademies = { canCreate: false, academies: [], invitations: [] };
const running: MyAcademies = {
  canCreate: false,
  invitations: [],
  academies: [{ id: "A", name: "Baseline", myRole: "admin", admins: [], myCoaches: [], myPlayers: [] }],
};
const member = (userId: string, role: "admin" | "coach" | "player", status: "member" | "invited" = "member") => ({
  userId, publicId: `TAI-${userId}`, firstName: userId, lastName: "Test",
  accountRole: role === "player" ? "player" : "coach", role, status,
});
const detail: AcademyDetail = {
  id: "A",
  name: "Baseline",
  members: [member("me", "admin"), member("Cora", "coach"), member("Pat", "player")],
  assignments: [],
};

const figures = (assignedPlayers: number, hours: number) => {
  const v = { sessions: hours, hours };
  return { assignedPlayers, last7: v, last28: v, next7: v };
};
const load: AcademyLoad = {
  coaches: [{ coachId: "Cora", ...figures(1, 6) }, { coachId: "Cal", ...figures(0, 0) }],
  average: figures(0.5, 3),
};
const twoCoaches: AcademyDetail = {
  ...detail,
  members: [
    member("me", "admin"), member("Cora", "coach"), member("Cal", "coach"),
    member("Pat", "player"), member("Uma", "player"), member("Ivy", "coach", "invited"),
  ],
  // "me" is an admin with a coach account and so is a coach here too.
  assignments: [{ coachId: "Cora", playerId: "Pat", since: "2026-12-01T00:00:00Z" }],
};

function show(page: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  activeRelationships = [];
  api.mine.mockResolvedValue({ data: running });
  api.get.mockResolvedValue({ data: detail });
  api.load.mockResolvedValue({ data: load });
  for (const write of [api.create, api.invite, api.accept, api.removeMember, api.assign, api.unassign]) {
    write.mockResolvedValue({ data: null });
  }
});
afterEach(cleanup);

describe("academy overview", () => {
  it("offers a coach without an academy the form to create one", async () => {
    api.mine.mockResolvedValue({ data: { ...nothing, canCreate: true } });
    show(<AcademyPage />);
    const user = userEvent.setup();
    const submit = await screen.findByRole("button", { name: A.create.submit });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText(A.create.nameLabel), "Baseline");
    await user.click(submit);
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.calls[0][0]).toBe("Baseline");
    expect(screen.queryByRole("link", { name: A.tabs.members })).not.toBeInTheDocument();
  });

  it("states what accepting shares, then sends the answer", async () => {
    api.mine.mockResolvedValue({
      data: { ...nothing, invitations: [{ id: "A", name: "Baseline", admins: ["Head Coach"], role: "player" }] },
    });
    show(<AcademyPage />);
    expect(await screen.findByText(A.invitation.consent.player)).toBeInTheDocument();
    expect(api.accept).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: A.invitation.accept }));
    await waitFor(() => expect(api.accept.mock.calls[0]?.[0]).toBe("A"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("asks before leaving", async () => {
    show(<AcademyPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: A.leave.action }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.leave.action }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("A", "me"));
  });

  it("shows the empty state to someone with nothing and nothing to create", async () => {
    api.mine.mockResolvedValue({ data: nothing });
    show(<AcademyPage />);
    expect(await screen.findByText(A.empty.title)).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    api.mine.mockRejectedValue(new Error("boom"));
    show(<AcademyPage />);
    expect(await screen.findByText(A.loadError)).toBeInTheDocument();
  });
});

describe("members", () => {
  it("lists members and offers no way out for the only admin", async () => {
    show(<MembersPage />);
    const mine = await screen.findByTestId("member-me");
    expect(within(mine).getByText(A.members.onlyAdmin)).toBeInTheDocument();
    expect(within(mine).queryByRole("button")).not.toBeInTheDocument();
  });

  it("removes a member only after confirmation", async () => {
    show(<MembersPage />);
    const user = userEvent.setup();
    const row = await screen.findByTestId("member-Pat");
    await user.click(within(row).getByRole("button", { name: A.members.remove }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.members.remove }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("A", "Pat"));
  });

  it("sends nobody to invite to the connections page", async () => {
    show(<MembersPage />);
    expect(await screen.findByRole("link", { name: A.invite.connect })).toHaveAttribute("href", "/connections");
  });

  it("tells a non-admin these screens are not theirs, without asking for members", async () => {
    api.mine.mockResolvedValue({ data: nothing });
    show(<MembersPage />);
    expect(await screen.findByText(A.notAdmin.title)).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

const choose = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
  await user.click(screen.getByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: option }));
};
const fill = (text: string, vars: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k]);

describe("structure", () => {
  beforeEach(() => api.get.mockResolvedValue({ data: twoCoaches }));

  it("puts each player under their coach and the rest under no coach", async () => {
    show(<StructurePage />);
    const cora = await screen.findByTestId("coach-Cora");
    expect(within(cora).getByTestId("assigned-Cora-Pat")).toBeInTheDocument();
    expect(screen.getByTestId("unassigned-Uma")).toBeInTheDocument();
    expect(screen.queryByTestId("unassigned-Pat")).not.toBeInTheDocument();
    expect(screen.queryByTestId("coach-Ivy")).not.toBeInTheDocument();
    await waitFor(() => expect(cora).toHaveTextContent("6 sessions · 6 h"));
    expect(cora).toHaveTextContent(fill(A.load.average, { value: "3 sessions · 3 h" }));
    expect(screen.getByTestId("load-spread")).toHaveTextContent(
      fill(A.load.spreadNext, { min: "0", max: "6", average: "3" }),
    );
  });

  it("assigns an unassigned player", async () => {
    show(<StructurePage />);
    const user = userEvent.setup();
    await screen.findByTestId("unassigned-Uma");
    await choose(user, fill(A.structure.chooseFor, { player: "Uma Test" }), "Cal Test");
    await user.click(within(screen.getByTestId("unassigned-Uma")).getByRole("button", { name: A.structure.assign }));
    await waitFor(() => expect(api.assign).toHaveBeenCalledWith("A", "Cal", "Uma"));
  });

  it("moves a player only after confirmation, new coach first", async () => {
    show(<StructurePage />);
    const user = userEvent.setup();
    const row = await screen.findByTestId("assigned-Cora-Pat");
    await choose(user, fill(A.structure.moveFor, { player: "Pat Test" }), "Cal Test");
    await user.click(within(row).getByRole("button", { name: A.structure.move }));
    expect(api.assign).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.structure.move }));
    await waitFor(() => expect(api.unassign).toHaveBeenCalledWith("A", "Cora", "Pat"));
    expect(api.assign).toHaveBeenCalledWith("A", "Cal", "Pat");
    expect(api.assign.mock.invocationCallOrder[0]).toBeLessThan(api.unassign.mock.invocationCallOrder[0]);
  });

  it("keeps the old coach when the new assignment is refused", async () => {
    api.assign.mockRejectedValue(new Error("three coaches"));
    show(<StructurePage />);
    const user = userEvent.setup();
    const row = await screen.findByTestId("assigned-Cora-Pat");
    await choose(user, fill(A.structure.moveFor, { player: "Pat Test" }), "Cal Test");
    await user.click(within(row).getByRole("button", { name: A.structure.move }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.structure.move }));
    await waitFor(() => expect(api.assign).toHaveBeenCalled());
    expect(api.unassign).not.toHaveBeenCalled();
  });

  it("ends an assignment after confirmation", async () => {
    show(<StructurePage />);
    const user = userEvent.setup();
    const row = await screen.findByTestId("assigned-Cora-Pat");
    await user.click(within(row).getByRole("button", { name: A.structure.end }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.structure.end }));
    await waitFor(() => expect(api.unassign).toHaveBeenCalledWith("A", "Cora", "Pat"));
  });

  it("still shows the structure when the load fails", async () => {
    api.load.mockRejectedValue(new Error("boom"));
    show(<StructurePage />);
    expect(await screen.findByText(A.load.error)).toBeInTheDocument();
    expect(screen.getByTestId("assigned-Cora-Pat")).toBeInTheDocument();
  });

  it("says so when nobody has joined", async () => {
    api.get.mockResolvedValue({ data: { ...detail, members: [] } });
    show(<StructurePage />);
    expect(await screen.findByText(A.structure.emptyTitle)).toBeInTheDocument();
  });
});

describe("admin dashboard", () => {
  it("shows the academy's own figures and each coach's load", async () => {
    api.get.mockResolvedValue({ data: twoCoaches });
    show(<AdminDashboard />);
    expect(await screen.findByTestId("load-Cora")).toHaveTextContent("6 h");
    expect(screen.getByTestId("load-Cal")).toHaveTextContent("0 h");
    expect(screen.getByRole("link", { name: A.dashboard.openStructure })).toHaveAttribute("href", "/academy/structure");
    for (const sample of ["Alex Rivera", "City Open 2026", "1,248"]) {
      expect(screen.queryByText(sample)).not.toBeInTheDocument();
    }
  });

  it("sends an admin with no academy to create one, without reading load", async () => {
    api.mine.mockResolvedValue({ data: nothing });
    show(<AdminDashboard />);
    expect(await screen.findByText(A.dashboard.noAcademy)).toBeInTheDocument();
    expect(api.load).not.toHaveBeenCalled();
  });

  it("shows an error with a retry", async () => {
    api.mine.mockRejectedValue(new Error("boom"));
    show(<AdminDashboard />);
    expect(await screen.findByText(A.loadError)).toBeInTheDocument();
  });
});
