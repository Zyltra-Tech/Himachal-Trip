import React from "react";
import { Snowflake } from "lucide-react";

export function MountainBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1440 240"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-36 sm:h-52 text-sky-200/45 dark:text-sky-950/60"
        preserveAspectRatio="none"
      >
        <path
          d="M0 240L0 170L140 95L275 155L420 55L575 140L720 40L880 135L1035 65L1185 150L1320 85L1440 145L1440 240Z"
          fill="currentColor"
        />
        <path
          d="M0 240L0 195L190 128L340 185L510 92L665 178L825 84L995 170L1160 110L1310 175L1440 135L1440 240Z"
          className="text-sky-300/35 dark:text-slate-900/70"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

export function FloatingSnowflakes() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <Snowflake className="animate-float-slow absolute top-14 left-[8%] h-6 w-6 text-sky-400/25 dark:text-sky-300/20" />
      <Snowflake
        className="animate-float-slow absolute top-28 right-[12%] h-8 w-8 text-blue-400/20 dark:text-sky-200/15"
        style={{ animationDelay: "1.5s" }}
      />
      <Snowflake
        className="animate-float-slow absolute bottom-20 left-[22%] h-5 w-5 text-sky-500/20 dark:text-sky-300/15"
        style={{ animationDelay: "3s" }}
      />
    </div>
  );
}
