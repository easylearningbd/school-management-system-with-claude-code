"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { TextInput, type TextInputProps } from "@/components/ui/text-input";

export function PasswordInput(
  props: Omit<TextInputProps, "type" | "trailing">,
) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <TextInput
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        // A toggle button: the label stays the same and aria-pressed carries
        // the state. The ::after pads the 32px button to a 40px touch target.
        <button
          type="button"
          aria-label="Show password"
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
          className="relative inline-flex size-8 flex-none cursor-pointer items-center justify-center rounded-md bg-transparent text-muted-foreground after:absolute after:-inset-1 after:content-['']"
        >
          <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      }
    />
  );
}
