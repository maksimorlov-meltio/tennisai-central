// ============================================================================
// Session check-in: what a player does walking off court. Saved by the second
// tap; the session is chosen for them; a failure keeps both picks. The last
// block checks the saved shape against the functions the coach's file reads.
// ============================================================================
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { subDays } from "date-fns";
import { installVaulJsdomShims } from "@/test/vaulJsdom";
import { feedbackBy, pastSessionsOf } from "@/lib/roster/playerFile";
import type { PlayerSessionFeedback, TrainingSession } from "@/types";

beforeAll(installVaulJsdomShims);

const save = { mutateAsync: vi.fn(), isPending: false };
const query = { data: [] as TrainingSession[] | undefined, isLoading: false, error: null as unknown, refetch: vi.fn() };

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "p1", firstName: "Ana", lastName: "Test", role: "player" } }),
}));
vi.mock("@/hooks/api/queries", () => ({
  useTrainings: () => query,
  useSaveTrainingFeedback: () => save,
  usePlayerTournaments: () => ({ data: [] }),
}));

import { QuickActions } from "@/components/mobile/QuickActions";
import { SessionCheckInNudge } from "@/components/dashboard/SessionCheckInNudge";

function session(id: string, daysAgo: number, over: Partial<TrainingSession> = {}): TrainingSession {
  const start = subDays(new Date(), daysAgo);
  start.setMinutes(start.getMinutes() - 90);
  return {
    id, title: `Session ${id}`, trainingType: "individual", coachId: "c1", playerIds: ["p1"],
    startDate: start.toISOString(), endDate: new Date(start.getTime() + 60 * 60_000).toISOString(),
    createdAt: start.toISOString(), ...over,
  };
}
const said = (submittedBy: string): PlayerSessionFeedback => ({
  feeling: "good", energyLevel: 3, tags: [], submittedAt: new Date().toISOString(), submittedBy,
});

beforeEach(() => {
  localStorage.clear();
  query.data = [session("a", 0)];
  query.isLoading = false;
  query.error = null;
  query.refetch.mockReset();
  // What the server does: stamps who and when, and returns the whole session.
  save.mutateAsync.mockReset().mockImplementation(async ({ id, feedback }) => {
    const row = query.data!.find((s) => s.id === id)!;
    const others = (row.sessionCheckIns ?? []).filter((c) => c.submittedBy !== "p1");
    const updated = { ...row, sessionCheckIns: [...others, { ...feedback, submittedBy: "p1" }] };
    query.data = query.data!.map((s) => (s.id === id ? updated : s));
    return { data: updated };
  });
});
afterEach(cleanup);

async function openCheckIn() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Quick actions" }));
  const sheet = await screen.findByRole("dialog");
  await user.click(within(sheet).getByRole("button", { name: /session check-in/i }));
  return { user, sheet };
}
const energy = (sheet: HTMLElement, n: number) =>
  within(within(sheet).getByRole("group", { name: "Energy Level" })).getByRole("button", { name: String(n) });

describe("check-in sheet", () => {
  it("saves on the second tap, with nothing else asked, and then says what changed", async () => {
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    expect(within(sheet).getByText(/Session a/)).toBeInTheDocument();
    expect(within(sheet).getByText("Your coach can see this check-in.")).toBeInTheDocument();
    expect(within(sheet).queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(energy(sheet, 4));
    expect(save.mutateAsync).not.toHaveBeenCalled();
    await user.click(within(sheet).getByRole("button", { name: "Good" }));

    await waitFor(() => expect(save.mutateAsync).toHaveBeenCalledTimes(1));
    expect(save.mutateAsync.mock.calls[0][0]).toMatchObject({
      id: "a",
      feedback: { feeling: "good", energyLevel: 4, tags: [] },
    });
    expect(await within(sheet).findByText(/First check-in on file/)).toBeInTheDocument();
  });

  it("offers tags and a note after the save, and sends them on top of what was saved", async () => {
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    await user.click(within(sheet).getByRole("button", { name: "Okay" }));
    await user.click(energy(sheet, 2));
    await user.click(await within(sheet).findByRole("button", { name: "Felt tired" }));
    await user.click(within(sheet).getByRole("button", { name: "Add to check-in" }));

    expect(await within(sheet).findByText("Added.")).toBeInTheDocument();
    expect(save.mutateAsync.mock.calls[1][0]).toMatchObject({
      id: "a",
      feedback: { feeling: "okay", energyLevel: 2, tags: ["Felt tired"] },
    });
  });

  it("pre-selects the latest session without a check-in", async () => {
    query.data = [
      session("answered", 0, { sessionCheckIns: [said("p1")] }),
      session("older", 3),
      session("latest", 1),
      session("called-off", 0, { status: "cancelled" }),
      session("missed", 0, { attendance: [{ playerId: "p1", status: "absent" }] }),
    ];
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    const picker = within(sheet).getByRole("group", { name: "Which session?" });
    expect(within(picker).getAllByRole("button")).toHaveLength(2);
    expect(within(picker).getByRole("button", { name: /Session latest/ })).toHaveAttribute("aria-pressed", "true");

    await user.click(energy(sheet, 5));
    await user.click(within(sheet).getByRole("button", { name: "Great" }));
    await waitFor(() => expect(save.mutateAsync.mock.calls[0][0].id).toBe("latest"));
  });

  it("saves to the session the player picks among several", async () => {
    query.data = [session("latest", 0), session("older", 2)];
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    await user.click(within(sheet).getByRole("button", { name: /Session older/ }));
    await user.click(energy(sheet, 1));
    await user.click(within(sheet).getByRole("button", { name: "Bad" }));
    await waitFor(() => expect(save.mutateAsync.mock.calls[0][0].id).toBe("older"));
  });

  it("offers a group session a team-mate has answered, and says nothing about them", async () => {
    // A coach-shaped response, to show the sheet does not depend on the server's filtering.
    query.data = [session("group", 0, { playerIds: ["p1", "p2"], sessionCheckIns: [said("p2")] })];
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    expect(within(sheet).queryByText(/team-mate|Others in it/)).not.toBeInTheDocument();
    await user.click(energy(sheet, 4));
    await user.click(within(sheet).getByRole("button", { name: "Good" }));
    await waitFor(() => expect(save.mutateAsync.mock.calls[0][0].id).toBe("group"));
    expect(feedbackBy("p2", query.data![0])).toMatchObject({ energyLevel: 3 });
  });

  it("keeps both picks when the save fails, says why, and can retry", async () => {
    save.mutateAsync.mockRejectedValueOnce(new Error("offline"));
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    await user.click(energy(sheet, 3));
    await user.click(within(sheet).getByRole("button", { name: "Okay" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Could not save the check-in");
    expect(energy(sheet, 3)).toHaveAttribute("aria-pressed", "true");
    expect(within(sheet).getByRole("button", { name: "Okay" })).toHaveAttribute("aria-pressed", "true");

    await user.click(within(sheet).getByRole("button", { name: "Save check-in" }));
    expect(await within(sheet).findByText(/First check-in on file/)).toBeInTheDocument();
  });

  it("offers a retry when the sessions cannot be loaded", async () => {
    query.data = undefined;
    query.error = new Error("down");
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Could not load your sessions.");
    await user.click(within(sheet).getByRole("button", { name: "Try again" }));
    expect(query.refetch).toHaveBeenCalled();
  });
});

describe("home screen line", () => {
  it("opens the check-in, and is gone once it is saved", async () => {
    render(<SessionCheckInNudge playerId="p1" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Session a\. Check in when you like\./ }));
    const sheet = await screen.findByRole("dialog");
    await user.click(energy(sheet, 4));
    await user.click(within(sheet).getByRole("button", { name: "Good" }));
    expect(await within(sheet).findByText(/First check-in on file/)).toBeInTheDocument();
    expect(screen.queryByText(/Check in when you like/)).not.toBeInTheDocument();
  });

  it.each<[string, TrainingSession[]]>([
    ["the session is more than three days old", [session("a", 5)]],
    ["the latest one is answered, whatever is behind it", [session("a", 0, { sessionCheckIns: [said("p1")] }), session("b", 1)]],
    ["there is no session", []],
  ])("shows nothing when %s", (_why, rows) => {
    query.data = rows;
    render(<SessionCheckInNudge playerId="p1" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("what the coach's file reads", () => {
  it("finds the saved check-in as this player's word on a past session", async () => {
    query.data = [session("a", 0, { playerIds: ["p1", "p2"] })];
    render(<QuickActions />);
    const { user, sheet } = await openCheckIn();
    await user.click(energy(sheet, 4));
    await user.click(within(sheet).getByRole("button", { name: "Great" }));
    await waitFor(() => expect(save.mutateAsync).toHaveBeenCalled());

    const [latest] = pastSessionsOf("p1", query.data!, new Date());
    expect(feedbackBy("p1", latest)).toMatchObject({ feeling: "great", energyLevel: 4 });
    expect(feedbackBy("p2", latest)).toBeNull();
  });
});
