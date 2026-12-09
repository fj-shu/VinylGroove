import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Turntable } from "@/components/Turntable";
import { getRecord } from "@/lib/records";
import { VinylAudio } from "@/lib/audio";
import { collection, useCollection } from "@/lib/collection";
import { stubBrowserStorage } from "./browser-storage";

vi.mock("@/lib/audio", () => ({
  VinylAudio: vi.fn(function () {
    return { play: vi.fn(), stop: vi.fn(), dispose: vi.fn() };
  }),
}));
vi.mock("@/lib/collection", () => ({
  useCollection: vi.fn(),
  collection: { addRecord: vi.fn(), addBox: vi.fn(() => "new-box") },
}));
beforeEach(() => {
  stubBrowserStorage();
  vi.mocked(useCollection).mockReturnValue({
    boxes: [{ id: "box", name: "Favourites", recordIds: [] }],
    ready: true,
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Simulated turntable lifecycle", () => {
  it("keeps the needle on the record when the first frame timestamp precedes the click", () => {
    vi.spyOn(performance, "now").mockReturnValue(100);
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frame = callback;
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    render(<Turntable record={getRecord("dragongroove.blonde")} />);
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    act(() => frame!(99));
    expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled();
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "0% of side A");
    act(() => frame!(1099));
    expect(screen.getByText(/0:06 \/.*· Side A/)).toBeInTheDocument();
  });

  it("drops the needle and resumes the same position after lifting it", () => {
    const record = getRecord("dragongroove.blonde");
    render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.A[0]!.seed);
    for (let i = 0; i < 15; i++)
      fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    const position = screen.getByRole("slider").getAttribute("aria-valuetext");
    const time = screen.getByText(/\/.*· Side A/).textContent;
    fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
    expect(audio.stop).toHaveBeenCalled();
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "Needle up");
    expect(screen.getByText(/\/.*· Side A/)).toHaveTextContent(time!);
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", position!);
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.A[0]!.seed);
  });

  it("skips within the current side and replays that side after reaching its end", () => {
    const record = getRecord("dragongroove.blonde");
    render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.A[1]!.seed);
    fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
    fireEvent.click(screen.getByRole("button", { name: "Prev" }));
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.A[0]!.seed);
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("slider"), { key: "End" });
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByText("end of side")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.A[0]!.seed);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "0");
  });

  it("collects the original record into an existing or new box without interrupting playback", () => {
    const record = getRecord("dragongroove.blonde");
    render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    const stops = audio.stop.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Add to collection" }));
    fireEvent.click(screen.getByRole("button", { name: "Favourites" }));
    expect(collection.addRecord).toHaveBeenCalledWith("box", record.id);
    fireEvent.change(screen.getByRole("textbox", { name: "New collection box name" }), {
      target: { value: "  Evening  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(collection.addBox).toHaveBeenCalledWith("Evening");
    expect(collection.addRecord).toHaveBeenLastCalledWith("new-box", record.id);
    expect(audio.stop).toHaveBeenCalledTimes(stops);
    expect(screen.getByRole("button", { name: "Lift needle" })).toBeEnabled();
    expect(localStorage.getItem("vinylgroove.spotify.collection.v1")).toBeNull();
  });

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
    const record = getRecord("dragongroove.blonde");
    const view = render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    fireEvent.click(screen.getByRole("button", { name: "Flip to side B" }));
    expect(screen.getByRole("button", { name: "Flip to side B" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Drop needle" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Add to collection" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /A1 / })).toBeDisabled();
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "Needle up");
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    expect(audio.play).toHaveBeenLastCalledWith(record.sides.B[0]!.seed);
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Flip to side A" }));
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the paused position and pending flip when changing records", () => {
    vi.useFakeTimers();
    const record = getRecord("dragongroove.blonde");
    const view = render(<Turntable record={record} />);
    const audio = vi.mocked(VinylAudio).mock.results[0]!.value;
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Lift needle" }));
    fireEvent.click(screen.getByRole("button", { name: "Flip to side B" }));
    const next = getRecord("dragongroove.monica");
    view.rerender(<Turntable record={next} />);
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByRole("button", { name: "Flip to side B" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Drop needle" }));
    expect(audio.play).toHaveBeenLastCalledWith(next.sides.A[0]!.seed);
  });
});
