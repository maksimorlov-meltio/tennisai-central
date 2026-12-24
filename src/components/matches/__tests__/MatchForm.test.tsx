// The long form's result follows a finished score, the way the phone sheet's
// does, and a pick still wins.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MatchForm } from "@/components/matches/MatchForm";
import { installVaulJsdomShims } from "@/test/vaulJsdom";
import type { MatchView } from "@/types";

beforeAll(() => {
  installVaulJsdomShims();
  Element.prototype.scrollIntoView = vi.fn();
});
const onSubmit = vi.fn();
beforeEach(() => {
  localStorage.clear();
  onSubmit.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

const stored = (over: Partial<MatchView>): MatchView =>
  ({
    id: "m1", date: "2026-05-01T00:00:00.000Z", surface: "clay", indoorOutdoor: "outdoor", format: "best_of_3",
    scoreSets: [{ player: 6, opponent: 3 }, { player: 6, opponent: 4 }], stats: {}, ...over,
  }) as MatchView;
const mount = (initial?: MatchView) =>
  render(<MatchForm mode={initial ? "edit" : "create"} initial={initial} opponents={[]} onSubmit={onSubmit} onCancel={vi.fn()} />);

const result = () => screen.getByRole("combobox", { name: "Result" });
const type = async (id: string, value: string) => {
  const box = document.getElementById(id)!;
  await userEvent.clear(box);
  await userEvent.type(box, value);
};
const submitted = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^(Log match|Save changes)$/ }));
  return onSubmit.mock.calls[0][0].result;
};

describe("MatchForm result", () => {
  it("fills in from a finished score and is saved", async () => {
    mount();
    expect(result()).toHaveTextContent("Not recorded");
    await type("set-0-player", "6");
    await type("set-0-opponent", "3");
    expect(result()).toHaveTextContent("Win");
    expect(screen.getByText(/Read from the score/)).toBeInTheDocument();
    expect(await submitted()).toBe("win");
  });

  it("stays empty while the score is unfinished", async () => {
    mount();
    await type("set-0-player", "3");
    await type("set-0-opponent", "2");
    expect(result()).toHaveTextContent("Not recorded");
    expect(await submitted()).toBeNull();
  });

  it("lets a pick overrule the score and says what the score reads as", async () => {
    mount(stored({ result: "win" }));
    result().focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("option", { name: "Not recorded" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("option", { name: "Loss" }));
    expect(screen.getByText(/The score reads as a win/)).toBeInTheDocument();
    expect(await submitted()).toBe("loss");
  });

  it("keeps a stored result that differs from the score, and follows one that repeats it", async () => {
    mount(stored({ result: "loss" }));
    expect(result()).toHaveTextContent("Loss");
    cleanup();
    mount(stored({ result: "win" }));
    await type("set-0-player", "3");
    await type("set-0-opponent", "6");
    await type("set-1-player", "2");
    await type("set-1-opponent", "6");
    expect(result()).toHaveTextContent("Loss");
  });
});
