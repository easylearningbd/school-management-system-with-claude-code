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
// A long form splits its fields into several FormPageCards instead
// (Guardian Create.png); Cancel / Submit then sit below the last card.

type FormPageProps = {
  /** The page title, e.g. "Create Subject". */
  title: string;
  breadcrumb: readonly BreadcrumbItem[];
  /**
   * The title of the one card that holds the fields; often the same as the
   * page title. Leave it out when the children are FormPageCards.
   */
  cardTitle?: string;
  /** Buttons at the right of the page title, e.g. "+ Import". */
  actions?: ReactNode;
  /** Where Cancel goes: the list. */
  cancelHref: string;
  /** "Submit", or "Update" on an edit page. */
  submitLabel: string;
  /** "Submitting…" / "Updating…" while the action runs. */
  savingLabel: string;
  /** An icon before the Submit label, where the design draws one. */
  submitIcon?: ReactNode;
  saving: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
};

export function FormPage({
  title,
  breadcrumb,
  cardTitle,
  actions,
  cancelHref,
  submitLabel,
  savingLabel,
  submitIcon,
  saving,
  onSubmit,
  children,
}: FormPageProps) {
  const titleId = useId();
  const buttons = (
    <FormButtons
      cancelHref={cancelHref}
      submitLabel={submitLabel}
      savingLabel={savingLabel}
      submitIcon={submitIcon}
      saving={saving}
    />
  );
  return (
    <>
      <PageHeader title={title} breadcrumb={breadcrumb} actions={actions} />
      {cardTitle === undefined ? (
        <form
          noValidate
          onSubmit={onSubmit}
          aria-label={title}
          className="flex flex-col gap-6"
        >
          {children}
          {buttons}
        </form>
      ) : (
        <Card>
          <CardHeader title={cardTitle} titleId={titleId} />
          <form
            noValidate
            onSubmit={onSubmit}
            aria-labelledby={titleId}
            className="flex flex-col gap-6 p-6"
          >
            {children}
            <div className="pt-4">{buttons}</div>
          </form>
        </Card>
      )}
    </>
  );
}

/** One titled card of a FormPage's fields, e.g. "Basic Information". */
export function FormPageCard({
  title,
  description,
  action,
  children,
}: {
  title: string;
  /** The muted line under the title (Homework Add Document.png). */
  description?: string;
  /** A button at the right of the title, e.g. "+ Add" (Upload Documents). */
  action?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <Card aria-labelledby={titleId}>
      <CardHeader
        title={title}
        titleId={titleId}
        description={description}
        action={action}
      />
      <div className="p-6">{children}</div>
    </Card>
  );
}

function FormButtons({
  cancelHref,
  submitLabel,
  savingLabel,
  submitIcon,
  saving,
}: Pick<
  FormPageProps,
  "cancelHref" | "submitLabel" | "savingLabel" | "submitIcon" | "saving"
>) {
  return (
    <div className="flex justify-end gap-2">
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
        icon={submitIcon}
      >
        {submitLabel}
      </Button>
    </div>
  );
}
