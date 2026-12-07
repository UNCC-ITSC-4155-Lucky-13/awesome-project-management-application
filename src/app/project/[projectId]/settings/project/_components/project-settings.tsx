"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Typography } from "@/app/_components/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { recoveryPath } from "@/lib/project-navigation";
import { api } from "@/trpc/react";
import {
  toSettingsValues,
  toUpdateInput,
  validateSettings,
  type SettingsErrors,
  type SettingsValues,
} from "./settings-form-state";

export function ProjectSettings({ projectId }: { projectId: string }) {
  const router = useRouter();
  const utils = api.useUtils();
  const project = api.project.getById.useQuery({ projectId });
  const [draft, setDraft] = useState<SettingsValues | null>(null);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [confirming, setConfirming] = useState<"disable" | "delete" | null>(
    null,
  );

  const update = api.project.update.useMutation({
    onSuccess: async () => {
      setDraft(null);
      setConfirming(null);
      await Promise.all([
        utils.project.invalidate(),
        utils.story.invalidate(),
        utils.view.invalidate(),
        utils.sprint.invalidate(),
      ]);
    },
  });
  const remove = api.project.delete.useMutation({
    onSuccess: async () => {
      const remaining = await utils.project.list.fetch();
      router.replace(recoveryPath(remaining));
    },
  });

  if (project.isError)
    return (
      <Typography role="alert">
        Could not load project settings. {project.error.message}
      </Typography>
    );
  if (!project.data)
    return <Typography role="status">Loading project settings...</Typography>;

  const saved = project.data;
  const values = draft ?? toSettingsValues(saved);
  const canEdit = saved.role === "owner" || saved.role === "admin";
  const busy = update.isPending || remove.isPending || remove.isSuccess;
  const locked = !canEdit || busy;

  function change(changes: Partial<SettingsValues>) {
    setDraft({ ...values, ...changes });
    setErrors({});
    update.reset();
  }

  function save(confirmed = false) {
    const found = validateSettings(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (saved.sprintStartDate && !values.sprintsEnabled && !confirmed)
      return setConfirming("disable");
    update.mutate(toUpdateInput(saved, values));
  }

  return (
    <>
      {!canEdit && (
        <Typography variant="caption">
          Only project owners and admins can change these settings.
        </Typography>
      )}
      <form
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Project details
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="project-name">Project name</FieldLabel>
                <Input
                  id="project-name"
                  value={values.name}
                  maxLength={255}
                  disabled={locked}
                  aria-invalid={!!errors.name}
                  onChange={(event) => change({ name: event.target.value })}
                />
                <FieldError>{errors.name}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="project-description">
                  Description (optional)
                </FieldLabel>
                <Textarea
                  id="project-description"
                  value={values.description}
                  disabled={locked}
                  onChange={(event) =>
                    change({ description: event.target.value })
                  }
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Sprint settings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="sprints-enabled">
                    Enable sprints
                  </FieldLabel>
                  <FieldDescription>
                    Plan work in repeating, fixed-length sprints.
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id="sprints-enabled"
                  checked={values.sprintsEnabled}
                  disabled={locked}
                  onCheckedChange={(checked) =>
                    change({ sprintsEnabled: checked })
                  }
                />
              </Field>
              <Field data-invalid={!!errors.sprintStartDate}>
                <FieldLabel htmlFor="sprint-start-date">
                  Sprint start date
                </FieldLabel>
                <Input
                  id="sprint-start-date"
                  type="date"
                  value={values.sprintStartDate}
                  disabled={locked || !values.sprintsEnabled}
                  aria-invalid={!!errors.sprintStartDate}
                  onChange={(event) =>
                    change({ sprintStartDate: event.target.value })
                  }
                />
                <FieldError>{errors.sprintStartDate}</FieldError>
              </Field>
              <Field data-invalid={!!errors.sprintDurationWeeks}>
                <FieldLabel htmlFor="sprint-duration">
                  Sprint duration (weeks)
                </FieldLabel>
                <Input
                  id="sprint-duration"
                  type="number"
                  min={1}
                  step={1}
                  value={values.sprintDurationWeeks}
                  disabled={locked || !values.sprintsEnabled}
                  aria-invalid={!!errors.sprintDurationWeeks}
                  onChange={(event) =>
                    change({ sprintDurationWeeks: event.target.value })
                  }
                />
                <FieldError>{errors.sprintDurationWeeks}</FieldError>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {update.isError && (
              <FieldError role="alert">
                Could not save settings. {update.error.message}
              </FieldError>
            )}
            {update.isSuccess && (
              <Typography role="status" variant="caption">
                Project settings saved.
              </Typography>
            )}
            <Button type="submit" disabled={busy}>
              {update.isPending && <Spinner />}
              {update.isPending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        )}
      </form>
      {saved.role === "owner" && (
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>
              Delete project
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Typography variant="caption">
              Permanently delete this project and its issues, comments, views,
              and memberships.
            </Typography>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => setConfirming("delete")}
            >
              Delete project
            </Button>
          </CardContent>
        </Card>
      )}
      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => !open && !busy && setConfirming(null)}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle render={<Typography variant="h5" as="h2" />}>
              {confirming === "delete" ? "Delete project?" : "Disable sprints?"}
            </DialogTitle>
            <DialogDescription className="break-words">
              {confirming === "delete"
                ? `Permanently delete "${saved.name}" and all its issues, comments, views, and memberships? This cannot be undone.`
                : `Disable sprints for "${saved.name}"? All existing issue sprint assignments will be cleared.`}
            </DialogDescription>
          </DialogHeader>
          {(confirming === "delete" ? remove : update).isError && (
            <FieldError role="alert">
              {(confirming === "delete" ? remove : update).error?.message}
            </FieldError>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirming(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                confirming === "delete"
                  ? remove.mutate({ projectId })
                  : save(true)
              }
            >
              {busy && <Spinner />}
              {confirming === "delete"
                ? "Delete project"
                : "Disable sprints and save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
