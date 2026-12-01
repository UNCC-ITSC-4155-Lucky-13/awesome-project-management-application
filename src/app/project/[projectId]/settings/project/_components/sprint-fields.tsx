import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

import type { FieldErrors, ProjectFormValues } from "./settings-form-state";

export function SprintFields({
  values,
  errors,
  onChange,
  disabled = false,
}: {
  values: ProjectFormValues;
  errors: FieldErrors;
  onChange: (changes: Partial<ProjectFormValues>) => void;
  disabled?: boolean;
}) {
  const fieldsDisabled = disabled || !values.sprintsEnabled;

  return (
    <FieldGroup>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="sprints-enabled">Enable sprints</FieldLabel>
          <FieldDescription>
            Plan work in repeating, fixed-length sprints.
          </FieldDescription>
        </FieldContent>
        <Switch
          id="sprints-enabled"
          checked={values.sprintsEnabled}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ sprintsEnabled: checked })}
        />
      </Field>
      <Field
        data-invalid={!!errors.sprintStartDate}
        data-disabled={fieldsDisabled}
      >
        <FieldLabel htmlFor="sprint-start-date">Sprint start date</FieldLabel>
        <Input
          id="sprint-start-date"
          type="date"
          value={values.sprintStartDate}
          disabled={fieldsDisabled}
          aria-invalid={!!errors.sprintStartDate}
          aria-describedby={
            errors.sprintStartDate ? "sprint-start-date-error" : undefined
          }
          onChange={(event) =>
            onChange({ sprintStartDate: event.target.value })
          }
        />
        <FieldError id="sprint-start-date-error">
          {errors.sprintStartDate}
        </FieldError>
      </Field>
      <Field
        data-invalid={!!errors.sprintDurationWeeks}
        data-disabled={fieldsDisabled}
      >
        <FieldLabel htmlFor="sprint-duration">
          Sprint duration (weeks)
        </FieldLabel>
        <Input
          id="sprint-duration"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={values.sprintDurationWeeks}
          disabled={fieldsDisabled}
          aria-invalid={!!errors.sprintDurationWeeks}
          aria-describedby={
            errors.sprintDurationWeeks ? "sprint-duration-error" : undefined
          }
          onChange={(event) =>
            onChange({ sprintDurationWeeks: event.target.value })
          }
        />
        <FieldError id="sprint-duration-error">
          {errors.sprintDurationWeeks}
        </FieldError>
      </Field>
    </FieldGroup>
  );
}
