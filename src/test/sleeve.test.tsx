import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordSleeve, Sleeve } from "@/components/Sleeve";
import { getRecord } from "@/lib/records";

const record = getRecord("dragongroove.blonde");
const cover = () => screen.getByRole("button", { name: "Flip sleeve" });
const advance = (milliseconds: number) => act(() => vi.advanceTimersByTime(milliseconds));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Automatic sleeve flipping", () => {
  it("alternates front and back every ten seconds", () => {
    render(<Sleeve record={record} />);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(9999);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(1);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
    advance(10000);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(10000);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
  });

  it("restarts the full countdown after every manual flip", () => {
    render(<Sleeve record={record} />);
    advance(9999);
    fireEvent.click(cover());
    expect(cover()).toHaveAttribute("aria-pressed", "true");
    advance(1);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
    advance(8999);
    fireEvent.click(cover());
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(9999);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(1);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the countdown through player state rerenders", () => {
    const view = render(
      <RecordSleeve record={record} artwork={<span>Cover</span>} footer="Album" />,
    );
    advance(9000);
    view.rerender(
      <RecordSleeve record={{ ...record }} artwork={<span>Cover</span>} footer="Album" />,
    );
    advance(1000);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
  });

  it("starts a new record on its front with a fresh countdown", () => {
    const view = render(<Sleeve record={record} />);
    advance(9000);
    fireEvent.click(cover());
    view.rerender(<Sleeve record={getRecord("dragongroove.monica")} />);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(9999);
    expect(cover()).toHaveAttribute("aria-pressed", "false");
    advance(1);
    expect(cover()).toHaveAttribute("aria-pressed", "true");
  });

  it("cancels the scheduled flip when leaving the page", () => {
    const view = render(<Sleeve record={record} />);
    advance(10000);
    fireEvent.click(cover());
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    advance(20000);
    expect(screen.queryByRole("button", { name: "Flip sleeve" })).not.toBeInTheDocument();
  });
});
