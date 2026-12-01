"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { errorCode } from "@/lib/comments";
import { formatSprintLabel } from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";

type Member = RouterOutputs["member"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];

export type IssueEditorValues = {
  name?: string;
  description?: string | null;
  column?: string;
  storyPoints?: number | null;
  sprintNumber?: string | null;
  assigneeIds?: string[];
};

type IssueEditorProps = {
  projectId: string;
  issueId?: string;
  initialValues?: IssueEditorValues;
  statusOptions: string[];
  members: Member[];
  sprints: Sprint[];
  onSaved: () => void;
  onCancel: () => void;
};

const DEFAULT_STATUSES = ["backlog", "todo", "in_progress", "done"];

function statusLabel(status: string) {
  const label = status.replace(/[-_]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function writeErrorMessage(error: unknown) {
  const code = errorCode(error);
  if (code === "BAD_REQUEST" && error instanceof Error) return error.message;
  if (code === "FORBIDDEN") {
    return "You no longer have permission to change issues in this project.";
  }
  if (code === "NOT_FOUND") return "This issue is no longer available.";
  return "Could not save this issue. Your changes are still here. Please try again.";
}

export function IssueEditor({
  projectId,
  issueId,
  initialValues,
  statusOptions,
  members,
  sprints,
  onSaved,
  onCancel,
}: IssueEditorProps) {
  const utils = api.useUtils();
  const createStory = api.story.create.useMutation();
  const updateStory = api.story.update.useMutation();
  const submitting = useRef(false);
  const [name, setName] = useState(initialValues?.name ?? "");
  const [description, setDescription] = useState(
    initialValues?.description ?? "",
  );
  const [column, setColumn] = useState(initialValues?.column ?? "backlog");
  const [storyPoints, setStoryPoints] = useState(
    initialValues?.storyPoints?.toString() ?? "",
  );
  const [sprintNumber, setSprintNumber] = useState(
    initialValues?.sprintNumber ?? "",
  );
  const [assigneeIds, setAssigneeIds] = useState(
    initialValues?.assigneeIds ?? [],
  );
  const [errorMessage, setErrorMessage] = useState<string>();
  const isPending = createStory.isPending || updateStory.isPending;
  const statuses = [
    ...new Set([...DEFAULT_STATUSES, ...statusOptions, column]),
  ];
  const sprintOptions = [
    ...new Set([
      ...sprints.map((sprint) => sprint.sprintNumber),
      ...(sprintNumber ? [sprintNumber] : []),
    ]),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage("Enter an issue title.");
      return;
    }
    if (trimmedName.length > 255) {
      setErrorMessage("Issue titles must be 255 characters or fewer.");
      return;
    }
    const parsedPoints =
      storyPoints === "" ? null : Number.parseInt(storyPoints, 10);
    if (
      storyPoints !== "" &&
      (!Number.isInteger(parsedPoints) || Number(storyPoints) !== parsedPoints)
    ) {
      setErrorMessage("Story points must be a whole number.");
      return;
    }

    submitting.current = true;
    setErrorMessage(undefined);
    try {
      if (issueId) {
        await updateStory.mutateAsync({
          id: issueId,
          name: trimmedName,
          description: description.trim() || null,
          column,
          storyPoints: parsedPoints,
          sprintNumber: sprintNumber || null,
          assigneeIds,
        });
      } else {
        await createStory.mutateAsync({
          projectId,
          name: trimmedName,
          ...(description.trim() ? { description: description.trim() } : {}),
          column,
          ...(parsedPoints !== null ? { storyPoints: parsedPoints } : {}),
          sprintNumber: sprintNumber || null,
          assigneeIds,
        });
      }
    } catch (error) {
      setErrorMessage(writeErrorMessage(error));
      submitting.current = false;
      return;
    }

    try {
      await Promise.all([
        utils.story.list.invalidate({ projectId }),
        ...(issueId ? [utils.story.getById.invalidate({ id: issueId })] : []),
      ]);
    } catch {
      toast.add({
        type: "error",
        title: "Issue saved, but the issue list could not be refreshed",
      });
      onSaved();
      submitting.current = false;
      return;
    }

    toast.add({
      type: "success",
      title: issueId ? "Issue updated" : "Issue created",
    });
    onSaved();
    submitting.current = false;
  }

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <label className="grid gap-1.5 text-sm font-medium">
        Title
        <Input
          required
          maxLength={255}
          value={name}
          disabled={isPending}
          aria-invalid={errorMessage && !name.trim() ? true : undefined}
          onChange={(event) => {
            setName(event.target.value);
            setErrorMessage(undefined);
          }}
        />
      </label>

      <label className="grid gap-1.5 text-sm font-medium">
        Description
        <Textarea
          value={description}
          disabled={isPending}
          className="min-h-28 resize-y"
          onChange={(event) => {
            setDescription(event.target.value);
            setErrorMessage(undefined);
          }}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Status
          <select
            className="bg-background h-9 rounded-md border px-2 text-sm"
            value={column}
            disabled={isPending}
            onChange={(event) => {
              setColumn(event.target.value);
              setErrorMessage(undefined);
            }}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5 text-sm font-medium">
          Story points
          <Input
            type="number"
            step="1"
            value={storyPoints}
            disabled={isPending}
            onChange={(event) => {
              setStoryPoints(event.target.value);
              setErrorMessage(undefined);
            }}
          />
        </label>
      </div>

      <label className="grid gap-1.5 text-sm font-medium">
        Sprint
        <select
          className="bg-background h-9 rounded-md border px-2 text-sm"
          value={sprintNumber}
          disabled={isPending}
          onChange={(event) => {
            setSprintNumber(event.target.value);
            setErrorMessage(undefined);
          }}
        >
          <option value="">No sprint</option>
          {sprintOptions.map((sprint) => (
            <option key={sprint} value={sprint}>
              {formatSprintLabel(sprint) ?? sprint}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Assignees</legend>
        {members.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {members.map((member) => (
              <label
                key={member.userId}
                className="flex items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={assigneeIds.includes(member.userId)}
                  disabled={isPending}
                  onChange={(event) => {
                    setAssigneeIds((selected) =>
                      event.target.checked
                        ? [...selected, member.userId]
                        : selected.filter((id) => id !== member.userId),
                    );
                    setErrorMessage(undefined);
                  }}
                />
                {member.name}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No project members are available to assign.
          </p>
        )}
      </fieldset>

      {errorMessage && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending && <Spinner aria-hidden role="presentation" />}
          {isPending
            ? issueId
              ? "Saving…"
              : "Creating…"
            : issueId
              ? "Save changes"
              : "Create issue"}
        </Button>
      </div>
    </form>
  );
}
