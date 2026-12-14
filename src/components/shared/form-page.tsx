"use client";

import { useId, type FormEventHandler, type ReactNode } from "react";
import type { BreadcrumbItem } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardHeader } from "@/components/shared/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// A whole add / edit page (Class Setup Add 2.png, Subject Add.png): the page
// title and breadcrumb, one card with the form's fields, and Cancel / Submit
// at the bottom right. The fields lay themselves out (a grid, as designed).

type FormPageProps = {
  /** The page title, e.g. "Create Subject". */
  title: string;
  breadcrumb: readonly BreadcrumbItem[];
  /** The card title; often the same as the page title. */
  cardTitle: string;
  /** Where Cancel goes: the list. */
  cancelHref: string;
  /** "Submit", or "Update" on an edit page. */
  submitLabel: string;
  /** "Submitting…" / "Updating…" while the action runs. */
  savingLabel: string;
  saving: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
};

export function FormPage({
  title,
  breadcrumb,
  cardTitle,
  cancelHref,
  submitLabel,
  savingLabel,
  saving,
  onSubmit,
  children,
}: FormPageProps) {
  const titleId = useId();
  return (
    <>
      <PageHeader title={title} breadcrumb={breadcrumb} />
      <Card>
        <CardHeader title={cardTitle} titleId={titleId} />
        <form
          noValidate
          onSubmit={onSubmit}
          aria-labelledby={titleId}
          className="flex flex-col gap-6 p-6"
        >
          {children}
          <div className="flex justify-end gap-2 pt-4">
            <ButtonLink
              href={cancelHref}
              variant="outline"
              size="lg"
              // A link can't be disabled; while saving it just doesn't react.
              aria-disabled={saving || undefined}
              tabIndex={saving ? -1 : undefined}
              className={cn(saving && "pointer-events-none opacity-50")}
            >
              Cancel
            </ButtonLink>
            <Button
              type="submit"
              size="lg"
              loading={saving}
              loadingText={savingLabel}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
