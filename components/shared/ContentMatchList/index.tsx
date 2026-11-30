import { cn } from "@/lib/utils";

export function ContentMatchList({ matches, className }: { matches: string[]; className?: string }) {
  if (!matches.length) return null;
  return (
    <ul className={cn("mb-4 flex max-h-48 flex-wrap content-start items-start gap-1.5 overflow-y-auto text-left text-sm", className)}>
      {matches.map((match) => (
        <li key={match} className="w-fit max-w-full rounded-md border border-current/20 px-3 py-1.5 wrap-anywhere whitespace-pre-wrap">
          {match}
        </li>
      ))}
    </ul>
  );
}
