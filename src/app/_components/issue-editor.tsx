"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { errorCode } from "@/lib/comments";
import {
  formatSprintLabel,
  isPastSprint,
  isPastSprintNumber,
} from "@/lib/sprint";
import { Typography } from "@/app/_components/typography";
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
const NO_SPRINT = "__none__";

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
  const [titleError, setTitleError] = useState<string>();
  const [pointsError, setPointsError] = useState<string>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const isPending = createStory.isPending || updateStory.isPending;
  const statuses = [
    ...new Set([...DEFAULT_STATUSES, ...statusOptions, column]),
  ];
  const statusItems = statuses.map((status) => ({
    value: status,
    label: statusLabel(status),
  }));
  // Issues can only be planned into current or future sprints. An issue that
  // already sits in an ended sprint keeps that sprint as an option.
  const initialSprint = initialValues?.sprintNumber;
  const openSprints = sprints
    .filter((sprint) => !isPastSprint(sprint))
    .map((sprint) => sprint.sprintNumber);
  const sprintChoices =
    initialSprint && !openSprints.includes(initialSprint)
      ? [initialSprint, ...openSprints]
      : openSprints;
  const sprintItems = [
    { value: NO_SPRINT, label: "No sprint" },
    ...sprintChoices.map((sprint) => ({
      value: sprint,
      label: `${formatSprintLabel(sprint) ?? sprint}${
        isPastSprintNumber(sprint, sprints) ? " (ended)" : ""
      }`,
    })),
  ];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const trimmedName = name.trim();
    const nextTitleError = !trimmedName
      ? "Enter an issue title."
      : trimmedName.length > 255
        ? "Issue titles must be 255 characters or fewer."
        : undefined;
    const parsedPoints =
      storyPoints === "" ? null : Number.parseInt(storyPoints, 10);
    const nextPointsError =
      storyPoints !== "" &&
      (!Number.isInteger(parsedPoints) || Number(storyPoints) !== parsedPoints)
        ? "Story points must be a whole number."
        : parsedPoints !== null && parsedPoints < 0
          ? "Story points can't be negative."
          : undefined;
    setTitleError(nextTitleError);
    setPointsError(nextPointsError);
    if (nextTitleError || nextPointsError) {
      setErrorMessage(undefined);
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
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <Field data-invalid={titleError ? true : undefined}>
          <FieldLabel htmlFor="issue-title">Title</FieldLabel>
          <Input
            id="issue-title"
            required
            maxLength={255}
            value={name}
            disabled={isPending}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "issue-title-error" : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setTitleError(undefined);
              setErrorMessage(undefined);
            }}
          />
          <FieldError id="issue-title-error">{titleError}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="issue-description">Description</FieldLabel>
          <Textarea
            id="issue-description"
            value={description}
            disabled={isPending}
            className="min-h-28 resize-y"
            onChange={(event) => {
              setDescription(event.target.value);
              setErrorMessage(undefined);
            }}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="issue-status">Status</FieldLabel>
            <Select
              items={statusItems}
              value={column}
              disabled={isPending}
              onValueChange={(value) => {
                if (value) setColumn(value);
                setErrorMessage(undefined);
              }}
            >
              <SelectTrigger id="issue-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {statusItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field data-invalid={pointsError ? true : undefined}>
            <FieldLabel htmlFor="issue-points">Story points</FieldLabel>
            <Input
              id="issue-points"
              type="number"
              min={0}
              step={1}
              value={storyPoints}
              disabled={isPending}
              aria-invalid={pointsError ? true : undefined}
              aria-describedby={pointsError ? "issue-points-error" : undefined}
              onChange={(event) => {
                setStoryPoints(event.target.value);
                setPointsError(undefined);
                setErrorMessage(undefined);
              }}
            />
            <FieldError id="issue-points-error">{pointsError}</FieldError>
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="issue-sprint">Sprint</FieldLabel>
          <Select
            items={sprintItems}
            value={sprintNumber || NO_SPRINT}
            disabled={isPending}
            onValueChange={(value) => {
              setSprintNumber(!value || value === NO_SPRINT ? "" : value);
              setErrorMessage(undefined);
            }}
          >
            <SelectTrigger id="issue-sprint" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sprintItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Assignees</FieldLegend>
          {members.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {members.map((member) => {
                const id = `issue-assignee-${member.userId}`;
                return (
                  <Field key={member.userId} orientation="horizontal">
                    <Checkbox
                      id={id}
                      checked={assigneeIds.includes(member.userId)}
                      disabled={isPending}
                      onCheckedChange={(checked) => {
                        setAssigneeIds((selected) =>
                          checked
                            ? [...selected, member.userId]
                            : selected.filter((id) => id !== member.userId),
                        );
                        setErrorMessage(undefined);
                      }}
                    />
                    <FieldLabel htmlFor={id}>{member.name}</FieldLabel>
                  </Field>
                );
              })}
            </div>
          ) : (
            <Typography variant="caption">
              No project members are available to assign.
            </Typography>
          )}
        </FieldSet>

        <FieldError>{errorMessage}</FieldError>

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
      </FieldGroup>
    </form>
  );
}
