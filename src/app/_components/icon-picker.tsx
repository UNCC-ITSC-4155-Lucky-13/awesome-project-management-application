"use client";

import { useState } from "react";

import { VIEW_ICON_COMPONENTS, ViewIcon } from "@/app/_components/view-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { VIEW_ICONS, type ViewIconKey } from "@/lib/view-icons";
import { cn } from "@/lib/utils";

/** A searchable grid of icons, like Notion's page icon picker. */
export function IconPicker({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (icon: ViewIconKey) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const icons = VIEW_ICONS.filter(
    (icon) =>
      !query ||
      icon.label.toLowerCase().includes(query) ||
      icon.key.includes(query),
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label="Choose icon"
          />
        }
      >
        <ViewIcon icon={value} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-2 p-2">
        <Input
          autoFocus
          value={search}
          placeholder="Search icons"
          aria-label="Search icons"
          onChange={(event) => setSearch(event.target.value)}
        />
        <div
          role="listbox"
          aria-label="Icons"
          className="grid grid-cols-8 gap-1"
        >
          {icons.map((icon) => {
            const Icon = VIEW_ICON_COMPONENTS[icon.key];
            const selected = icon.key === value;
            return (
              <button
                key={icon.key}
                type="button"
                role="option"
                aria-selected={selected}
                aria-label={icon.label}
                title={icon.label}
                onClick={() => {
                  onChange(icon.key);
                  setOpen(false);
                  setSearch("");
                }}
                className={cn(
                  "hover:bg-muted focus-visible:ring-ring flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-2",
                  selected && "bg-muted text-foreground",
                )}
              >
                <Icon aria-hidden className="size-4" />
              </button>
            );
          })}
        </div>
        {icons.length === 0 && (
          <p className="text-muted-foreground py-4 text-center text-sm">
            No icons found.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
