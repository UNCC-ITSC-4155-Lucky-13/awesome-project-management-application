import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import type { FieldErrors, ProjectFormValues } from "./settings-form-state";

export function ProjectDetailsFields({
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
  return (
    <FieldGroup>
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor="project-name">Project name</FieldLabel>
        <Input
          id="project-name"
          value={values.name}
          disabled={disabled}
          maxLength={255}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "project-name-error" : undefined}
          onChange={(event) => onChange({ name: event.target.value })}
        />
        <FieldError id="project-name-error">{errors.name}</FieldError>
      </Field>
      <Field data-invalid={!!errors.description}>
        <FieldLabel htmlFor="project-description">
          Description (optional)
        </FieldLabel>
        <Textarea
          id="project-description"
          value={values.description}
          disabled={disabled}
          onChange={(event) => onChange({ description: event.target.value })}
        />
        <FieldError>{errors.description}</FieldError>
      </Field>
    </FieldGroup>
  );
}
