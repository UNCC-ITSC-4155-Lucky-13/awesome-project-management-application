// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProjectSettings } from "./project-settings";

const mocks = vi.hoisted(() => {
  const invalidate = vi.fn().mockResolvedValue(undefined);
  let data: unknown;
  const callbacks: Record<
    string,
    { onSuccess: (data?: unknown) => Promise<void> }
  > = {};
  return {
    replace: vi.fn(),
    query: {
      data,
      isPending: false,
      isError: false,
      error: { message: "Unavailable" },
      isFetching: false,
      refetch: vi.fn(),
    },
    update: {
      mutate: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      isSuccess: false,
      isError: false,
      error: { message: "Save failed" },
    },
    remove: {
      mutate: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      isSuccess: false,
      isError: false,
      error: { message: "Delete failed" },
    },
    callbacks,
    utils: {
      project: {
        invalidate: vi.fn().mockResolvedValue(undefined),
        getById: { setData: vi.fn() },
        list: {
          invalidate,
          setData: vi.fn(),
          fetch: vi.fn().mockResolvedValue([]),
        },
      },
      story: { invalidate: vi.fn().mockResolvedValue(undefined) },
      view: { invalidate: vi.fn().mockResolvedValue(undefined) },
      sprint: { invalidate: vi.fn().mockResolvedValue(undefined) },
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => mocks.utils,
    project: {
      getById: { useQuery: () => mocks.query },
      update: {
        useMutation: (options: NonNullable<typeof mocks.callbacks.update>) => {
          mocks.callbacks.update = options;
          return mocks.update;
        },
      },
      delete: {
        useMutation: (options: NonNullable<typeof mocks.callbacks.remove>) => {
          mocks.callbacks.remove = options;
          return mocks.remove;
        },
      },
    },
  },
}));

const project = {
  id: "project-id",
  name: "Apollo",
  description: "Description",
  role: "owner",
  sprintStartDate: new Date("2026-11-02T05:00:00Z"),
  sprintDuration: 2,
  currentSprint: null,
};
let container: HTMLDivElement;
let root: Root;

async function render() {
  await act(async () => {
    root.render(createElement(ProjectSettings, { projectId: project.id }));
  });
}

function button(
  text: string,
  parent: ParentNode = document,
): HTMLButtonElement {
  const found = Array.from(parent.querySelectorAll("button")).find(
    (item) => item.textContent?.trim() === text,
  );
  if (!found) throw new Error(`Missing button: ${text}`);
  return found;
}

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

async function submit() {
  await act(async () => {
    container
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

async function typeName(value: string, selector = "#project-name") {
  const input = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mocks.query, {
    data: { ...project },
    isPending: false,
    isError: false,
    isFetching: false,
  });
  Object.assign(mocks.update, {
    isPending: false,
    isSuccess: false,
    isError: false,
  });
  Object.assign(mocks.remove, {
    isPending: false,
    isSuccess: false,
    isError: false,
  });
  mocks.utils.project.list.fetch.mockResolvedValue([]);
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("project settings", () => {
  it("shows loading, load errors, and retry", async () => {
    mocks.query.data = undefined;
    mocks.query.isPending = true;
    await render();
    expect(container.textContent).toContain("Loading project settings");
    mocks.query.isPending = false;
    mocks.query.isError = true;
    await render();
    expect(container.textContent).toContain("Could not load project settings");
    await click(button("Retry"));
    expect(mocks.query.refetch).toHaveBeenCalledOnce();
  });

  it.each(["owner", "admin", "member"])(
    "matches %s permissions",
    async (role) => {
      mocks.query.data = { ...project, role };
      await render();
      expect(
        container.querySelector<HTMLInputElement>("#project-name")!.disabled,
      ).toBe(role === "member");
      expect(container.textContent?.includes("Save changes")).toBe(
        role !== "member",
      );
      expect(container.textContent?.includes("Delete project")).toBe(
        role === "owner",
      );
      if (role === "member") {
        await submit();
        expect(mocks.update.mutate).not.toHaveBeenCalled();
      }
    },
  );

  it("validates before submission and accepts keyboard form submission", async () => {
    await render();
    await typeName("   ");
    await submit();
    expect(mocks.update.mutate).not.toHaveBeenCalled();
    expect(
      container.querySelector("#project-name")?.getAttribute("aria-invalid"),
    ).toBe("true");
    await typeName("  New name  ");
    await submit();
    expect(mocks.update.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        settings: { name: "New name", description: "Description" },
      }),
    );
  });

  it("retains edits after a failed save and background refresh", async () => {
    await render();
    await typeName("Unsaved name");
    await submit();
    mocks.update.isError = true;
    mocks.query.isError = true;
    mocks.query.data = { ...project, name: "Background name" };
    await render();
    expect(
      container.querySelector<HTMLInputElement>("#project-name")!.value,
    ).toBe("Unsaved name");
    expect(container.textContent).toContain("Save failed");
    expect(container.textContent).toContain("Could not refresh settings");
  });

  it("blocks duplicate submissions and edits while saving", async () => {
    mocks.update.isPending = true;
    await render();
    expect(button("Saving...").disabled).toBe(true);
    expect(
      container.querySelector<HTMLInputElement>("#project-name")!.disabled,
    ).toBe(true);
    await submit();
    expect(mocks.update.mutate).not.toHaveBeenCalled();
  });

  it("confirms sprint cleanup and leaves the server unchanged on cancellation", async () => {
    await render();
    await click(container.querySelector<HTMLElement>("#sprints-enabled")!);
    await submit();
    expect(mocks.update.mutate).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "All existing issue sprint assignments will be cleared",
    );
    await click(button("Cancel"));
    expect(mocks.update.mutate).not.toHaveBeenCalled();
    await submit();
    await click(button("Disable sprints and save"));
    expect(mocks.update.mutate.mock.calls[0]?.[0]).toHaveProperty(
      "settings.sprintStartDate",
      null,
    );
  });

  it("names the project before deletion and cancellation makes no request", async () => {
    await render();
    await click(button("Delete project", container));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      'Permanently delete "Apollo"',
    );
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
    await click(button("Cancel"));
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
    await click(button("Delete project", container));
    await click(
      button("Delete project", document.querySelector('[role="dialog"]')!),
    );
    expect(mocks.remove.mutate).toHaveBeenCalledWith({ projectId: project.id });
  });

  it("refreshes all affected queries after saving", async () => {
    await render();
    await act(() => mocks.callbacks.update!.onSuccess(project));
    expect(mocks.utils.project.getById.setData).toHaveBeenCalled();
    for (const key of ["project", "story", "view", "sprint"] as const)
      expect(mocks.utils[key].invalidate).toHaveBeenCalledOnce();
  });

  it("lets managers apply cadence changes to the next sprint", async () => {
    mocks.query.data = {
      ...project,
      currentSprint: { sprintNumber: "2026-1" },
    };
    await render();
    await typeName("3", "#sprint-duration");
    await click(container.querySelector<HTMLElement>("#apply-next")!);
    await submit();
    expect(mocks.update.mutate.mock.calls[0]?.[0]).toHaveProperty(
      "applyTo",
      "next",
    );
    expect(mocks.update.mutate.mock.calls[0]?.[0]).toHaveProperty(
      "settings.sprintDuration",
      3,
    );
  });

  it("shows deletion errors and blocks repeat clicks while deleting", async () => {
    await render();
    await click(button("Delete project", container));
    mocks.remove.isError = true;
    await render();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Delete failed",
    );
    mocks.remove.isPending = true;
    await render();
    expect(
      button("Delete project", document.querySelector('[role="dialog"]')!)
        .disabled,
    ).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
    await click(
      button("Delete project", document.querySelector('[role="dialog"]')!),
    );
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
  });

  it.each([
    [[], "/projects/create"],
    [[{ id: "remaining-project" }], "/projects"],
  ])(
    "navigates after deletion based on remaining memberships",
    async (remaining, path) => {
      mocks.utils.project.list.fetch.mockResolvedValue(remaining);
      await render();
      await act(() => mocks.callbacks.remove!.onSuccess());
      expect(mocks.utils.project.list.invalidate).toHaveBeenCalled();
      expect(mocks.replace).toHaveBeenCalledWith(path);
    },
  );

  it("retries navigation without repeating a successful deletion", async () => {
    mocks.utils.project.list.fetch.mockRejectedValueOnce(new Error("Offline"));
    await render();
    await act(() => mocks.callbacks.remove!.onSuccess());
    mocks.remove.isSuccess = true;
    await render();
    expect(container.textContent).toContain("The project was deleted");
    await click(button("Retry opening projects"));
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
    expect(mocks.replace).toHaveBeenCalledWith("/projects/create");
  });
});
