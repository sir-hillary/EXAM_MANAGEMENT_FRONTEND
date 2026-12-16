import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Dialog from "../src/components/ui/Dialog.jsx";
import ConfirmDialog from "../src/components/ui/ConfirmDialog.jsx";
import FormField from "../src/components/ui/FormField.jsx";
import StatusBadge from "../src/components/ui/StatusBadge.jsx";
import Pagination from "../src/components/ui/Pagination.jsx";
import EmptyState from "../src/components/ui/EmptyState.jsx";
import SelectField from "../src/components/ui/SelectField.jsx";
import Tabs from "../src/components/ui/Tabs.jsx";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close() { this.open = false; };
});

afterEach(cleanup);

describe("Dialog", () => {
  it("opens, associates title/description, closes on Escape and backdrop, and restores focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const outside = document.createElement("button");
    outside.textContent = "outside";
    document.body.appendChild(outside);
    outside.focus();
    expect(document.activeElement).toBe(outside);

    const { rerender } = render(
      <Dialog isOpen title="Confirm thing" description="A helpful description" onClose={onClose}>
        <button type="button">Inside action</button>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Confirm thing" });
    const description = screen.getByText("A helpful description");
    expect(dialog.getAttribute("aria-describedby")).toBe(description.id);
    expect(document.activeElement.textContent).toBe("Inside action");

    // Internal click must not close; backdrop click (target = dialog) does.
    await user.click(screen.getByRole("button", { name: "Inside action" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape (native cancel) closes when not busy.
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(<Dialog isOpen={false} title="Confirm thing" onClose={onClose}><button type="button">x</button></Dialog>);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("does not close on Escape or backdrop while busy", () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen title="Busy dialog" onClose={onClose} busy>
        <button type="button">Working</button>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Busy dialog" });
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ConfirmDialog", () => {
  it("supports custom labels and tones, and prevents duplicate submission while pending", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={onConfirm}
        title="Publish announcement"
        message="Publish now?"
        confirmLabel="Publish"
        cancelLabel="Not now"
        tone="primary"
      />,
    );
    const publish = screen.getByRole("button", { name: "Publish" });
    expect(publish.className).toContain("btn-primary");
    await user.click(publish);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();

    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete announcement"
        message="Delete it?"
        isLoading
      />,
    );
    expect(screen.getByRole("button", { name: /delete/i }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Cancel" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: /delete/i }).className).toContain("btn-danger");
  });
});

describe("FormField", () => {
  it("associates label, help and error text with the control", () => {
    render(
      <FormField label="Email address" htmlFor="email-field" required helpText="We never share it." error="Email is required.">
        <input id="email-field" type="email" className="input-field" />
      </FormField>,
    );
    const input = screen.getByLabelText(/email address/i);
    expect(input.id).toBe("email-field");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby").split(" ");
    expect(describedBy).toHaveLength(2);
    expect(screen.getByText("We never share it.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Email is required.");
  });
});

describe("StatusBadge", () => {
  it("maps known statuses, preserves unknown text neutrally, and honours tone overrides", () => {
    const { rerender } = render(<StatusBadge status="PUBLISHED" />);
    expect(screen.getByText("PUBLISHED").className).toContain("bg-green-100");
    rerender(<StatusBadge status="SOMETHING_ELSE" />);
    expect(screen.getByText("SOMETHING_ELSE").className).toContain("bg-slate-100");
    rerender(<StatusBadge status="DRAFT" tone="bg-blue-100 text-blue-800">Custom label</StatusBadge>);
    const badge = screen.getByText("Custom label");
    expect(badge.className).toContain("bg-blue-100");
  });
});

describe("Pagination", () => {
  it("navigates boundaries and disables unavailable actions", async () => {
    const user = userEvent.setup();
    const setPage = vi.fn();
    render(<Pagination meta={{ total: 42, page: 2, total_pages: 5 }} page={2} setPage={setPage} />);
    expect(screen.getByText(/42 records · Page 2 of 5/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(setPage).toHaveBeenCalledWith(3);
    await user.click(screen.getByRole("button", { name: "Last" }));
    expect(setPage).toHaveBeenCalledWith(5);
    cleanup();

    render(<Pagination meta={{ total: 42, page: 5, total_pages: 5 }} page={5} onPageChange={setPage} />);
    expect(screen.getByRole("button", { name: "Next" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Last" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Previous" }).disabled).toBe(false);
  });
});

describe("EmptyState", () => {
  it("renders title, description and optional action", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <EmptyState
        title="Nothing here yet"
        description="Published announcements will appear here."
        action={<button type="button" onClick={onAction}>Create one</button>}
      />,
    );
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
    expect(screen.getByText("Published announcements will appear here.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Create one" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("SelectField and Tabs accessibility", () => {
  it("SelectField associates label and error with the select control", () => {
    render(
      <SelectField label="Class" id="class-select" error="Select a class.">
        <option value="">Choose</option>
      </SelectField>,
    );
    const select = screen.getByLabelText("Class");
    expect(select.id).toBe("class-select");
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Select a class.");
  });

  it("Tabs expose tablist semantics and move selection with arrow keys", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Tabs
        ariaLabel="Sections"
        tabs={[{ key: "one", label: "One" }, { key: "two", label: "Two" }]}
        active="one"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeTruthy();
    const first = screen.getByRole("tab", { name: "One" });
    const second = screen.getByRole("tab", { name: "Two" });
    expect(first.getAttribute("aria-selected")).toBe("true");
    expect(second.getAttribute("aria-selected")).toBe("false");
    expect(second.tabIndex).toBe(-1);
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("two");
    expect(document.activeElement).toBe(second);
  });
});
