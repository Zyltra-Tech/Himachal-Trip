import { cn } from "@/lib/utils";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-sky-200/50 dark:bg-slate-800/80",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
