"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ProjectDetailsFields } from "@/app/_components/project-details-fields";
import { SprintFields } from "@/app/_components/sprint-fields";
import { Typography } from "@/app/_components/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import {
  validateDetails,
  validateSprints,
  type FieldErrors,
  type ProjectFormValues,
} from "@/lib/project-form";
import { recoveryPath } from "@/lib/project-navigation";
import { api } from "@/trpc/react";
import { projectFormValues, projectUpdateInput } from "./settings-form-state";

export function ProjectSettings({ projectId }: { projectId: string }) {
  const router = useRouter();
  const utils = api.useUtils();
  const project = api.project.getById.useQuery({ projectId });
  const [draft, setDraft] = useState<ProjectFormValues | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [applyTo, setApplyTo] = useState<"current" | "next">("current");
  const [confirmation, setConfirmation] = useState<"disable" | "delete" | null>(
    null,
  );
  const [navigationError, setNavigationError] = useState(false);

  async function leaveDeletedProject() {
    setNavigationError(false);
    try {
      await utils.project.list.invalidate(undefined, { refetchType: "none" });
      const remaining = await utils.project.list.fetch();
      router.replace(recoveryPath(remaining));
    } catch {
      setNavigationError(true);
    }
  }

  const update = api.project.update.useMutation({
    onSuccess: async (updated) => {
      utils.project.getById.setData({ projectId }, (current) =>
        current ? { ...current, ...updated } : current,
      );
      setDraft(null);
      setConfirmation(null);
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
      await leaveDeletedProject();
    },
  });
  const deleting = remove.isPending || remove.isSuccess;
  const busy = update.isPending || deleting;
  const canEdit =
    project.data?.role === "owner" || project.data?.role === "admin";
  const values =
    draft ?? (project.data ? projectFormValues(project.data) : null);

  function change(changes: Partial<ProjectFormValues>) {
    if (!values || busy || !canEdit) return;
    setDraft({ ...values, ...changes });
    setErrors({});
    update.reset();
  }

  function save(confirmed = false) {
    if (!project.data || !values || busy || !canEdit) return;
    const found = { ...validateDetails(values), ...validateSprints(values) };
    setErrors(found);
    if (Object.keys(found).length) return;
    if (project.data.sprintStartDate && !values.sprintsEnabled && !confirmed) {
      setConfirmation("disable");
      return;
    }
    update.mutate(projectUpdateInput(project.data, values, applyTo));
  }

  if (deleting && remove.isSuccess) {
    return (
      <div className="space-y-3">
        <Typography role="status">
          Project deleted. Opening your remaining projects...
        </Typography>
        {navigationError && (
          <>
            <Typography role="alert">
              The project was deleted, but your remaining projects could not be
              loaded.
            </Typography>
            <Button onClick={() => void leaveDeletedProject()}>
              Retry opening projects
            </Button>
          </>
        )}
      </div>
    );
  }
  if (!project.data || !values) {
    return project.isError ? (
      <div className="space-y-3">
        <Typography role="alert">
          Could not load project settings. {project.error.message}
        </Typography>
        <Button
          variant="outline"
          disabled={project.isFetching}
          onClick={() => void project.refetch()}
        >
          Retry
        </Button>
      </div>
    ) : (
      <Typography role="status">Loading project settings...</Typography>
    );
  }

  return (
    <>
      {project.isError && (
        <Typography role="alert" className="text-destructive">
          Could not refresh settings. Your entered values are still here.{" "}
          {project.error.message}
        </Typography>
      )}
      {!canEdit && (
        <Typography variant="caption">
          You can view these settings. Only project owners and admins can change
          them.
        </Typography>
      )}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="space-y-6"
        aria-busy={busy}
      >
        <Card>
          <CardHeader>
            <Typography variant="h3" as="h2">
              Project details
            </Typography>
          </CardHeader>
          <CardContent>
            <ProjectDetailsFields
              values={values}
              errors={errors}
              onChange={change}
              disabled={!canEdit || busy || confirmation !== null}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Typography variant="h3" as="h2">
              Sprint settings
            </Typography>
          </CardHeader>
          <CardContent className="space-y-6">
            <SprintFields
              values={values}
              errors={errors}
              onChange={change}
              disabled={!canEdit || busy || confirmation !== null}
            />
            {canEdit && values.sprintsEnabled && project.data.currentSprint && (
              <FieldSet disabled={busy || confirmation !== null}>
                <FieldLegend>Apply schedule changes</FieldLegend>
                <FieldDescription>
                  Choose when the new cadence takes effect. Changing the
                  schedule may move issues with conflicting sprint numbers to
                  the backlog.
                </FieldDescription>
                <RadioGroup
                  value={applyTo}
                  onValueChange={(value) => {
                    if (value === "current" || value === "next") {
                      setApplyTo(value === "next" ? "next" : "current");
                      update.reset();
                    }
                  }}
                >
                  <Field orientation="horizontal">
                    <RadioGroupItem id="apply-current" value="current" />
                    <FieldLabel htmlFor="apply-current">
                      Current sprint
                    </FieldLabel>
                  </Field>
                  <Field orientation="horizontal">
                    <RadioGroupItem id="apply-next" value="next" />
                    <FieldLabel htmlFor="apply-next">Next sprint</FieldLabel>
                  </Field>
                </RadioGroup>
              </FieldSet>
            )}
          </CardContent>
        </Card>
        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            {update.isError && (
              <FieldError role="alert" className="text-right">
                Could not save settings. {update.error.message} Your entered
                values are still here.
              </FieldError>
            )}
            {Object.keys(errors).length > 0 && (
              <FieldError role="alert" className="text-right">
                Check the highlighted fields before saving.
              </FieldError>
            )}
            {update.isSuccess && (
              <Typography role="status" variant="caption">
                Project settings saved.
              </Typography>
            )}
            <Button type="submit" disabled={busy || confirmation !== null}>
              {update.isPending && <Spinner />}
              {update.isPending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        )}
      </form>
      {project.data.role === "owner" && (
        <Card>
          <CardHeader>
            <Typography variant="h3" as="h2">
              Delete project
            </Typography>
          </CardHeader>
          <CardContent className="space-y-4">
            <Typography variant="caption">
              Permanently delete this project and its issues, comments, views,
              and memberships.
            </Typography>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                remove.reset();
                setConfirmation("delete");
              }}
            >
              Delete project
            </Button>
          </CardContent>
        </Card>
      )}
      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle render={<Typography variant="h5" as="h2" />}>
              {confirmation === "delete"
                ? "Delete project?"
                : "Disable sprints?"}
            </DialogTitle>
            <DialogDescription className="break-words">
              {confirmation === "delete"
                ? `Permanently delete "${project.data.name}" and all its issues, comments, views, and memberships? This cannot be undone.`
                : `Disable sprints for "${project.data.name}"? All existing issue sprint assignments will be cleared. Your other settings changes will also be saved.`}
            </DialogDescription>
          </DialogHeader>
          {confirmation === "delete" && remove.isError && (
            <FieldError role="alert">
              Could not delete project. {remove.error.message}
            </FieldError>
          )}
          {confirmation === "disable" && update.isError && (
            <FieldError role="alert">
              Could not save settings. {update.error.message}
            </FieldError>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              autoFocus
              onClick={() => setConfirmation(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                if (confirmation === "delete" && project.data.role === "owner")
                  remove.mutate({ projectId });
                else if (confirmation === "disable") save(true);
              }}
            >
              {busy && <Spinner />}
              {confirmation === "delete"
                ? "Delete project"
                : "Disable sprints and save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
