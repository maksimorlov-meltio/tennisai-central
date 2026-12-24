// Aces and double faults after a save: a dash is stored as nothing, a zero is
// a zero, and quick taps cannot arrive out of order.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mutateAsync = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api/matches", () => ({ useUpdateMatch: () => ({ mutateAsync }) }));

import { QuickMatchCounts } from "@/components/mobile/QuickMatchCounts";

const sent = () => mutateAsync.mock.calls.map(([v]) => v.input);
const aces = () => within(screen.getByRole("group", { name: "Aces" }));
const more = () => userEvent.click(aces().getByRole("button", { name: "Aces: one more" }));
const less = () => userEvent.click(aces().getByRole("button", { name: "Aces: one less" }));

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue({ data: {} });
  render(<QuickMatchCounts matchId="m1" onChange={vi.fn()} />);
});
afterEach(cleanup);

it("sends nothing until touched, then a zero, then takes it back", async () => {
  expect(aces().getByRole("status")).toHaveTextContent("—");
  expect(mutateAsync).not.toHaveBeenCalled();
  await less();
  expect(aces().getByRole("status")).toHaveTextContent("0");
  await less();
  expect(aces().getByRole("status")).toHaveTextContent("—");
  expect(sent()).toEqual([{ aces: 0, doubleFaults: null }, { aces: null, doubleFaults: null }]);
});

it("runs one save at a time and finishes on the latest number", async () => {
  let finish: () => void = () => {};
  mutateAsync.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  await more();
  await more();
  await more();
  expect(sent()).toEqual([{ aces: 1, doubleFaults: null }]);
  await act(async () => finish());
  expect(sent()).toEqual([{ aces: 1, doubleFaults: null }, { aces: 3, doubleFaults: null }]);
});

it("goes back to what is stored when a save fails, and says so", async () => {
  await more();
  mutateAsync.mockRejectedValueOnce(new Error("offline"));
  await more();
  expect(await screen.findByRole("alert")).toHaveTextContent("That count was not saved");
  expect(aces().getByRole("status")).toHaveTextContent("1");
});
