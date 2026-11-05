import type { ReactNode } from "react";

/** The heading every admin screen shares. */
export function AdminPageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-[2.05rem] leading-[1.15] font-medium tracking-[-0.02em] text-foreground">
          {title}
        </h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-moss-bright">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-moss-bright">
      {children}
    </div>
  );
}
