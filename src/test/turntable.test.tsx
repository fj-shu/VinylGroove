import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Turntable } from "@/components/Turntable";
import { getRecord } from "@/lib/records";
import { VinylAudio } from "@/lib/audio";

vi.mock("@/lib/audio", () => ({
  VinylAudio: vi.fn(function () {
    return { play: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
  }),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Simulated turntable lifecycle", () => {
  it("plays without Spotify and disposes audio when leaving the player", () => {
    const record = getRecord("dragongroove.blonde");
    const view = render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    expect(audio.play).toHaveBeenCalledWith(record.sides.A[0]!.seed);
    fireEvent.keyDown(screen.getByRole("slider"), { key: "Home" });
    expect(audio.stop).toHaveBeenCalled();
    view.unmount();
    expect(audio.dispose).toHaveBeenCalledTimes(1);
  });
  it("disables flipping into an empty B side", () => {
    const record = getRecord("dragongroove.blonde");
    render(<Turntable record={{ ...record, sides: { A: [record.sides.A[0]!], B: [] } }} />);
    expect(screen.getByRole("button", { name: "Flip to side B" })).toBeDisabled();
  });
  it("locks controls during a flip and cancels the flip timer on exit", () => {
    vi.useFakeTimers();
    const view = render(<Turntable record={getRecord("dragongroove.blonde")} />);
    fireEvent.click(screen.getByRole("button", { name: "Flip to side B" }));
    expect(screen.getByRole("button", { name: "Flip to side B" })).toBeDisabled();
    act(() => vi.advanceTimersByTime(600));
    fireEvent.click(screen.getByRole("button", { name: "Flip to side A" }));
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
