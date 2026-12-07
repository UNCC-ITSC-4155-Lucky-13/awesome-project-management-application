import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const typographyVariants = cva("", {
  variants: {
    variant: {
      // App scale: page titles live in the top bar, so in-page headings stay
      // small. Marketing pages pass their own sizes through className.
      h1: "font-heading text-2xl font-semibold tracking-tight",
      h2: "font-heading text-lg font-semibold tracking-tight",
      h3: "font-heading text-base font-semibold",
      h4: "text-sm font-semibold",
      h5: "text-sm font-medium",
      h6: "text-sm font-medium",
      p: "text-sm leading-6",
      lead: "text-lg",
      subtitle: "text-sm text-muted-foreground",
      caption: "text-sm text-muted-foreground",
      meta: "text-xs text-muted-foreground",
    },
  },
  defaultVariants: {
    variant: "p",
  },
});

type TypographyVariant = NonNullable<
  VariantProps<typeof typographyVariants>["variant"]
>;

const defaultElement: Record<
  TypographyVariant,
  "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p"
> = {
  h1: "h1",
  h2: "h2",
  h3: "h3",
  h4: "h4",
  h5: "h5",
  h6: "h6",
  p: "p",
  lead: "p",
  subtitle: "p",
  caption: "p",
  meta: "p",
};

type TypographyProps = React.HTMLAttributes<HTMLElement> &
  VariantProps<typeof typographyVariants> & {
    as?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "span" | "div";
  };

function Typography({
  className,
  variant = "p",
  as,
  ...props
}: TypographyProps) {
  const Component = as ?? defaultElement[variant ?? "p"];

  return (
    <Component
      data-slot="typography"
      className={cn(typographyVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Typography, typographyVariants };
