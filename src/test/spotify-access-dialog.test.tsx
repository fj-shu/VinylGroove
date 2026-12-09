import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpotifyAccessDialog } from "@/components/SpotifyAccessDialog";

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});
afterEach(() => {
  cleanup();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

describe("Spotify access email options", () => {
  it("makes the email action reveal browser-based choices without launching a mail handler", () => {
    render(<SpotifyAccessDialog open onOpenChange={() => {}} />);
    const email = screen.getByRole("button", { name: "Email developer" });
    expect(email).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Gmail" })).not.toBeInTheDocument();
    fireEvent.click(email);
    expect(email).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Gmail" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Outlook" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Use mail app" })).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "How to request access" }).children).toHaveLength(3);
    expect(screen.getByText("Send your Spotify Email to the Developer.")).toBeVisible();
    expect(screen.getByText("Refresh this Page after receiving confirmation.")).toBeVisible();
    fireEvent.click(email);
    expect(screen.queryByRole("region", { name: "Choose email app" })).not.toBeInTheDocument();
  });

  it("copies the complete request and gives visible confirmation", async () => {
    render(<SpotifyAccessDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy request" }));
    await screen.findByRole("button", { name: "Copied request" });
    expect(screen.getByRole("status")).toHaveTextContent("Paste it into any email app");
    const request = writeText.mock.calls[0]![0];
    expect(request).toContain("To: fj.shu@outlook.com");
    expect(request).toContain("Subject: VinylGroove Spotify Access Request");
    expect(request).toContain(
      "Spotify account email: [Enter the email linked to your Spotify account]",
    );
    expect(request).not.toMatch(/name\s*:/i);
  });

  it.each(["unavailable", "denied"])(
    "provides a selected message for manual copying when clipboard access is %s",
    async (reason) => {
      if (reason === "unavailable")
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      else writeText.mockRejectedValue(new Error("Clipboard permission denied"));
      render(<SpotifyAccessDialog open onOpenChange={() => {}} />);
      fireEvent.click(screen.getByRole("button", { name: "Copy request" }));
      const message = await screen.findByRole("textbox", { name: "Email request" });
      expect(message).toHaveAttribute("readonly");
      expect(message).toHaveFocus();
      const textarea = message as HTMLTextAreaElement;
      expect(textarea.value).toContain("To: fj.shu@outlook.com");
      expect(textarea.selectionStart).toBe(0);
      expect(textarea.selectionEnd).toBe(textarea.value.length);
      expect(screen.getByRole("status")).toHaveTextContent("Select and copy the message below.");
    },
  );

  it("clears the chooser and copy feedback when reopened", async () => {
    const view = render(<SpotifyAccessDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Email developer" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy request" }));
    await screen.findByRole("button", { name: "Copied request" });
    view.rerender(<SpotifyAccessDialog open={false} onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    view.rerender(<SpotifyAccessDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Email developer" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: "Copy request" })).toBeVisible();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
