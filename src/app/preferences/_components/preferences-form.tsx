"use client";

import { MonitorIcon, MoonIcon, SunIcon, UserCogIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";
import { Typography } from "@/app/_components/typography";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api } from "@/trpc/react";

type Theme = "light" | "dark" | "system";

const THEMES: {
  value: Theme;
  label: string;
  description: string;
  icon: typeof SunIcon;
}[] = [
  {
    value: "system",
    label: "System",
    description: "Match your device.",
    icon: MonitorIcon,
  },
  {
    value: "light",
    label: "Light",
    description: "Always light.",
    icon: SunIcon,
  },
  { value: "dark", label: "Dark", description: "Always dark.", icon: MoonIcon },
];

export function PreferencesForm() {
  const utils = api.useUtils();
  const preferences = api.user.getPreferences.useQuery();
  const updatePreferences = api.user.updatePreferences.useMutation({
    onSuccess: () => utils.user.getPreferences.invalidate(),
    onError: () =>
      toast.add({
        type: "error",
        title: "Could not save your theme",
        description: "Please try again.",
      }),
  });
  const theme =
    (updatePreferences.isPending
      ? updatePreferences.variables?.theme
      : preferences.data?.theme) ?? "system";

  return (
    <PageContainer>
      <PageHeader title="Preferences" icon={<UserCogIcon />} />
      <section className="space-y-3">
        <div>
          <Typography variant="h2">Appearance</Typography>
          <Typography variant="caption">
            Applies on every device you sign in to.
          </Typography>
        </div>
        {preferences.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <RadioGroup
            value={theme}
            onValueChange={(value) =>
              updatePreferences.mutate({ theme: value as Theme })
            }
            className="grid gap-3 sm:grid-cols-3"
            aria-label="Theme"
          >
            {THEMES.map(({ value, label, description, icon: Icon }) => (
              <FieldLabel key={value} htmlFor={`theme-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>
                      <Icon
                        aria-hidden
                        className="text-muted-foreground size-4"
                      />
                      {label}
                    </FieldTitle>
                    <FieldDescription>{description}</FieldDescription>
                  </FieldContent>
                  <RadioGroupItem value={value} id={`theme-${value}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        )}
      </section>
    </PageContainer>
  );
}
