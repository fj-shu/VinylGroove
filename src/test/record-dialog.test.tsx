import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordDialog } from "@/components/RecordDialog";
import { RecordMetadata } from "@/components/RecordMetadata";
import { collection, useCollection } from "@/lib/collection";
import { getRecord } from "@/lib/records";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
    className,
  }: {
    to: string;
    search: Record<string, string>;
    children: ReactNode;
    className: string;
  }) => (
    <a href={`${to}?${new URLSearchParams(search)}`} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/collection", () => ({
  useCollection: vi.fn(),
  collection: { addRecord: vi.fn(), removeRecord: vi.fn(), addBox: vi.fn(() => "new-box") },
}));

const record = {
  ...getRecord("dragongroove.blonde"),
  curatorNote: "A shop's personal recommendation.",
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCollection).mockReturnValue({
    boxes: [{ id: "first", name: "Evening records", recordIds: [] }],
    ready: true,
  });
});
afterEach(cleanup);

describe("Record detail card", () => {
  it.each(["2026-11-04", "2026-12-12"])(
    "hides the catalog snapshot date %s while retaining edition details",
    (date) => {
      const added = getRecord("dragongroove.greatest-heat");
      render(
        <RecordMetadata
          record={{
            ...added,
            catalog: {
              ...added.catalog!,
              editionNote: `2000 album · 12 tracks. Static catalog snapshot: ${date}.`,
            },
          }}
          section="edition"
        />,
      );
      expect(screen.getByText("2000 album · 12 tracks.")).toBeInTheDocument();
      expect(screen.queryByText(/Static catalog snapshot/)).not.toBeInTheDocument();
    },
  );

  it("groups actual metadata, sources and the shop note while retaining the record playback destination", () => {
    render(<RecordDialog record={record} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Blonde" })).toBeInTheDocument();
    expect(screen.getByText("Label")).toBeInTheDocument();
    expect(screen.getByText(record.label)).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Edition" })).getByText(
        record.catalog!.editionNote,
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Shop note" })).getByText(record.curatorNote),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Sources" })).getByRole("link", {
        name: /Discogs/,
      }),
    ).toHaveAttribute("href", record.catalog!.sources[0]!.url);
    expect(
      within(screen.getByRole("region", { name: "Playback" })).getByRole("link"),
    ).toHaveAttribute("href", "/play?record=dragongroove.blonde");
    expect(screen.queryByText(/Virtual A\/B sides/)).not.toBeInTheDocument();
  });

  it("preserves adding, removing and creating collection boxes", () => {
    const view = render(<RecordDialog record={record} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Evening records/ }));
    expect(collection.addRecord).toHaveBeenCalledWith("first", record.id);
    vi.mocked(useCollection).mockReturnValue({
      boxes: [{ id: "first", name: "Evening records", recordIds: [record.id] }],
      ready: true,
    });
    view.rerender(<RecordDialog record={record} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: /Evening records/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: /Evening records/ }));
    expect(collection.removeRecord).toHaveBeenCalledWith("first", record.id);
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "New box name" }), {
      target: { value: "  Favourites  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(collection.addBox).toHaveBeenCalledWith("Favourites");
    expect(collection.addRecord).toHaveBeenCalledWith("new-box", record.id);
  });

  it("omits absent sections for generated demo records", () => {
    render(<RecordDialog record={getRecord("starter.jazz.1")} onClose={() => {}} />);
    expect(screen.queryByRole("region", { name: "Edition" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Shop note" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Sources" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Listen on the turntable/ })).toBeInTheDocument();
  });

  it("keeps draft previews read only and shows metadata warnings", () => {
    render(
      <RecordDialog
        record={{
          ...record,
          catalog: { ...record.catalog!, managed: true, metadataStatus: "unavailable" },
        }}
        readOnly
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Source metadata could not be refreshed");
    expect(screen.getByText(/Publish the shop/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Collection" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Listen/ })).not.toBeInTheDocument();
    expect(collection.addRecord).not.toHaveBeenCalled();
  });

  it("closes with Escape", () => {
    const close = vi.fn();
    render(<RecordDialog record={record} onClose={close} />);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("retains the existing playback page metadata presentation", () => {
    render(<RecordMetadata record={record} audioSource="spotify" showPlaybackSummary={false} />);
    expect(screen.getByText(record.catalog!.editionNote)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Discogs/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByText(/Virtual A\/B sides/)).not.toBeInTheDocument();
  });
  it("removes the snapshot sentence while retaining album edition details", () => {
    render(
      <RecordMetadata
        record={{
          ...record,
          catalog: {
            ...record.catalog!,
            editionNote: "2016 album · 17 tracks. Static catalog snapshot: 2026-11-04.",
          },
        }}
        showPlaybackSummary={false}
      />,
    );
    expect(screen.getByText("2016 album · 17 tracks.")).toBeInTheDocument();
    expect(screen.queryByText(/Static catalog snapshot/)).not.toBeInTheDocument();
  });
});
