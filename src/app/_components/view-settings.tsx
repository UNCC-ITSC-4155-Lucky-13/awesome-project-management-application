"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react";

import { IconPicker } from "@/app/_components/icon-picker";
import { PageActions } from "@/app/_components/page-header";
import { SelectField, type SelectOption } from "@/app/_components/select-field";
import { StatusLabel } from "@/app/_components/status-icon";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { closedScopeFor, RECENTLY_CLOSED_DAYS } from "@/lib/closed-issues";
import { ISSUE_STATUSES, ISSUE_STATUS_KEYS } from "@/lib/status";
import { formatSprintLabel } from "@/lib/sprint";
import { isViewIconKey } from "@/lib/view-icons";
import { api, type RouterOutputs } from "@/trpc/react";
import type {
  ViewClosedScope,
  ViewConfiguration,
  ViewIssueField,
  ViewSortField,
} from "@/server/db/schema";

type View = RouterOutputs["view"]["getById"];
type Scope = "workspace" | "personal";

const ANY = "__any__";
const NONE = "__none__";

const GROUP_OPTIONS: SelectOption[] = [
  { value: "status", label: "Status" },
  { value: "assignee", label: "Assignees" },
  { value: "sprint", label: "Sprint" },
];
const ROW_OPTIONS: SelectOption[] = [
  { value: NONE, label: "None" },
  ...GROUP_OPTIONS,
];
const SORT_OPTIONS: SelectOption[] = [
  { value: NONE, label: "Manual order" },
  { value: "createdAt", label: "Created" },
  { value: "lastMovedAt", label: "Last moved" },
  { value: "storyPoints", label: "Story points" },
];
const DIRECTION_OPTIONS: SelectOption[] = [
  { value: "desc", label: "Descending" },
  { value: "asc", label: "Ascending" },
];
const CLOSED_OPTIONS: SelectOption[] = [
  { value: "recent", label: `Closed in the last ${RECENTLY_CLOSED_DAYS} days` },
  { value: "all", label: "All closed issues" },
];
const SCOPE_OPTIONS: SelectOption[] = [
  { value: "personal", label: "My views (only you)" },
  { value: "workspace", label: "Workspace views (everyone)" },
];

const rowOf = (configuration: ViewConfiguration) =>
  configuration.grouping?.row !== undefined
    ? configuration.grouping.row
    : configuration.rowSplit !== undefined
      ? configuration.rowSplit
      : (configuration.rowGroup ?? null);

const groupOf = (configuration: ViewConfiguration) =>
  configuration.grouping?.column ?? configuration.groupBy ?? "status";

function sortOf(configuration: ViewConfiguration) {
  if (!configuration.sort) return { field: NONE, direction: "desc" as const };
  if (typeof configuration.sort === "string") {
    return { field: configuration.sort, direction: "desc" as const };
  }
  return {
    field: configuration.sort.field,
    direction: configuration.sort.direction ?? "desc",
  };
}

/**
 * The "…" menu in the top bar of a view, with its edit and delete dialogs.
 * Opening `?edit=1` or `?delete=1` opens the matching dialog, which is how the
 * sidebar's view menu reaches them.
 */
export function ViewSettings({
  view,
  projectId,
}: {
  view: View;
  projectId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const utils = api.useUtils();
  const { data: me } = api.user.me.useQuery();
  const { data: members = [] } = api.member.list.useQuery({ projectId });
  const myRole = members.find((member) => member.userId === me?.id)?.role;
  const canManageWorkspace = myRole === "admin" || myRole === "owner";
  const isWorkspaceView = view.ownerUserId === null;
  const canEdit = !isWorkspaceView || canManageWorkspace;

  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(view.name);
  const [nameError, setNameError] = useState<string>();
  const [icon, setIcon] = useState<string>(view.icon);
  const [scope, setScope] = useState<Scope>(
    isWorkspaceView ? "workspace" : "personal",
  );
  const [configuration, setConfiguration] = useState(view.configuration);

  const clearQuery = () => {
    if (searchParams.has("edit") || searchParams.has("delete")) {
      router.replace(pathname);
    }
  };

  const openEdit = () => {
    setName(view.name);
    setNameError(undefined);
    setIcon(view.icon);
    setScope(view.ownerUserId === null ? "workspace" : "personal");
    setConfiguration(view.configuration);
    setEditing(true);
  };

  useEffect(() => {
    if (!canEdit) return;
    if (searchParams.get("edit") === "1") openEdit();
    if (searchParams.get("delete") === "1") setDeleting(true);
    // Only react to the URL, not to every render of the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit, searchParams]);

  const update = api.view.update.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.view.getById.invalidate({ projectId, id: view.id }),
        utils.view.list.invalidate({ projectId }),
      ]);
      toast.add({ type: "success", title: "View saved" });
      setEditing(false);
      clearQuery();
    },
    onError: (error) =>
      toast.add({
        type: "error",
        title: "Could not save view",
        description: error.message,
      }),
  });

  const remove = api.view.delete.useMutation({
    onSuccess: async () => {
      await utils.view.list.invalidate({ projectId });
      toast.add({ type: "success", title: "View deleted" });
      router.push(`/project/${encodeURIComponent(projectId)}`);
    },
    onError: (error) =>
      toast.add({
        type: "error",
        title: "Could not delete view",
        description: error.message,
      }),
  });

  const change = (next: (current: ViewConfiguration) => ViewConfiguration) =>
    setConfiguration((current) => next(current));
  const setFilter = (
    filter: Partial<NonNullable<ViewConfiguration["filters"]>>,
  ) =>
    change((current) => ({
      ...current,
      filters: { ...current.filters, ...filter },
    }));

  const group = groupOf(configuration);
  const row = rowOf(configuration);
  const sort = sortOf(configuration);
  const columns = configuration.columns ?? ISSUE_STATUS_KEYS;
  const filters = configuration.filters ?? {};

  const legacySprint =
    !filters.sprintScope && filters.sprintNumber ? filters.sprintNumber : null;
  const sprintOptions: SelectOption[] = [
    { value: ANY, label: "Any sprint" },
    { value: "current", label: "Current sprint" },
    { value: "upcoming", label: "Current and upcoming sprints" },
    { value: "none", label: "No sprint (backlog)" },
    ...(legacySprint
      ? [
          {
            value: legacySprint,
            label: formatSprintLabel(legacySprint) ?? legacySprint,
          },
        ]
      : []),
  ];
  const sprintValue = filters.sprintScope ?? legacySprint ?? ANY;

  const assigneeOptions: SelectOption[] = [
    { value: ANY, label: "Anyone" },
    { value: "me", label: "Me" },
    { value: NONE, label: "No assignee" },
    ...members.map((member) => ({ value: member.userId, label: member.name })),
  ];
  const assigneeValue =
    filters.assigneeId === null ? NONE : (filters.assigneeId ?? ANY);

  const statusFilter = filters.column ?? filters.status ?? ANY;
  const statusOptions: SelectOption[] = [
    { value: ANY, label: "Any status" },
    ...ISSUE_STATUSES.map((status) => ({
      value: status.key,
      label: <StatusLabel status={status.key} />,
    })),
  ];

  const save = () => {
    if (!name.trim()) {
      setNameError("Enter a view name.");
      return;
    }
    if (group === "status" && columns.length === 0) {
      toast.add({ type: "error", title: "Pick at least one status column" });
      return;
    }
    update.mutate({
      id: view.id,
      projectId,
      name: name.trim(),
      icon: isViewIconKey(icon) ? icon : "layout-dashboard",
      configuration,
      ...(canManageWorkspace
        ? {
            scope,
            ownerUserId: scope === "workspace" ? null : me?.id,
          }
        : {}),
    });
  };

  if (!canEdit) return null;

  return (
    <>
      <PageActions last>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="View options"
              />
            }
          >
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={openEdit}>
              <PencilIcon />
              Edit view
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2Icon />
              Delete view
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </PageActions>

      <Dialog
        open={editing}
        onOpenChange={(open) => {
          setEditing(open);
          if (!open) clearQuery();
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit view</DialogTitle>
            <DialogDescription className="sr-only">
              Change how this view groups, filters and sorts issues.
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <FieldGroup>
              <Field data-invalid={nameError ? true : undefined}>
                <FieldLabel htmlFor="view-name">Name</FieldLabel>
                <div className="flex gap-2">
                  <IconPicker value={icon} onChange={setIcon} />
                  <Input
                    id="view-name"
                    value={name}
                    aria-invalid={nameError ? true : undefined}
                    onChange={(event) => {
                      setName(event.target.value);
                      setNameError(undefined);
                    }}
                  />
                </div>
                <FieldError>{nameError}</FieldError>
              </Field>

              {canManageWorkspace && (
                <SelectField
                  id="view-scope"
                  label="Visible to"
                  value={scope}
                  options={SCOPE_OPTIONS}
                  onChange={(value) => setScope(value as Scope)}
                />
              )}

              <FieldSeparator />

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  id="view-group"
                  label="Columns"
                  value={group}
                  options={GROUP_OPTIONS}
                  onChange={(value) => {
                    const field = value as ViewIssueField;
                    change((current) => ({
                      ...current,
                      groupBy: field,
                      grouping: { ...current.grouping, column: field },
                    }));
                  }}
                />
                <SelectField
                  id="view-rows"
                  label="Rows"
                  value={row ?? NONE}
                  options={ROW_OPTIONS}
                  onChange={(value) => {
                    const field =
                      value === NONE ? null : (value as ViewIssueField);
                    change((current) => ({
                      ...current,
                      rowSplit: field,
                      rowGroup: field,
                      grouping: { ...current.grouping, row: field },
                    }));
                  }}
                />
              </div>

              {group === "status" && (
                <FieldSet>
                  <FieldLegend variant="label">Status columns</FieldLegend>
                  <div className="grid grid-cols-2 gap-3">
                    {ISSUE_STATUSES.map((status) => {
                      const id = `view-column-${status.key}`;
                      return (
                        <Field key={status.key} orientation="horizontal">
                          <Checkbox
                            id={id}
                            checked={columns.includes(status.key)}
                            onCheckedChange={(checked) =>
                              change((current) => {
                                const list =
                                  current.columns ?? ISSUE_STATUS_KEYS;
                                return {
                                  ...current,
                                  columns: checked
                                    ? ISSUE_STATUS_KEYS.filter(
                                        (key) =>
                                          key === status.key ||
                                          list.includes(key),
                                      )
                                    : list.filter((key) => key !== status.key),
                                };
                              })
                            }
                          />
                          <FieldLabel htmlFor={id} className="font-normal">
                            <StatusLabel status={status.key} />
                          </FieldLabel>
                        </Field>
                      );
                    })}
                  </div>
                </FieldSet>
              )}

              <FieldSeparator />

              <FieldSet>
                <FieldLegend variant="label">Filters</FieldLegend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    id="view-sprint"
                    label="Sprint"
                    value={sprintValue}
                    options={sprintOptions}
                    onChange={(value) =>
                      setFilter(
                        value === ANY
                          ? { sprintScope: null, sprintNumber: null }
                          : value === "current" ||
                              value === "upcoming" ||
                              value === "none"
                            ? { sprintScope: value, sprintNumber: null }
                            : { sprintScope: null, sprintNumber: value },
                      )
                    }
                  />
                  <SelectField
                    id="view-assignee"
                    label="Assignee"
                    value={assigneeValue}
                    options={assigneeOptions}
                    onChange={(value) =>
                      setFilter({
                        assigneeId:
                          value === ANY
                            ? undefined
                            : value === NONE
                              ? null
                              : value,
                      })
                    }
                  />
                  <SelectField
                    id="view-status"
                    label="Status"
                    value={statusFilter}
                    options={statusOptions}
                    onChange={(value) =>
                      setFilter({
                        column: value === ANY ? null : value,
                        status: undefined,
                      })
                    }
                  />
                  <SelectField
                    id="view-closed"
                    label="Closed issues"
                    value={closedScopeFor(configuration)}
                    options={CLOSED_OPTIONS}
                    onChange={(value) =>
                      setFilter({ closed: value as ViewClosedScope })
                    }
                  />
                </div>
              </FieldSet>

              <FieldSeparator />

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  id="view-sort"
                  label="Sort by"
                  value={sort.field}
                  options={SORT_OPTIONS}
                  onChange={(value) =>
                    change((current) => ({
                      ...current,
                      sort:
                        value === NONE
                          ? null
                          : {
                              field: value as ViewSortField,
                              direction: sort.direction,
                            },
                    }))
                  }
                />
                {sort.field !== NONE && (
                  <SelectField
                    id="view-direction"
                    label="Direction"
                    value={sort.direction}
                    options={DIRECTION_OPTIONS}
                    onChange={(value) =>
                      change((current) => ({
                        ...current,
                        sort: {
                          field: sort.field as ViewSortField,
                          direction: value as "asc" | "desc",
                        },
                      }))
                    }
                  />
                )}
              </div>
            </FieldGroup>
            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditing(false);
                  clearQuery();
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={update.isPending}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          if (!open) clearQuery();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{view.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {isWorkspaceView
                ? "Everyone in the project loses this view. Issues are not affected."
                : "This removes the view from My views. Issues are not affected."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate({ id: view.id, projectId })}
            >
              Delete view
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
