"use client";

import { AnimatePresence, motion } from "framer-motion";
import { FormEvent, useState } from "react";

const SUGGESTIONS = [
  "Unlock your potential.",
  "The future starts here.",
  "Act now before it is too late.",
];

type PromptComposerProps = {
  visible: boolean;
  busy: boolean;
  onSubmit: (value: string) => void;
  className?: string;
};

export function PromptComposer({ visible, busy, onSubmit, className }: PromptComposerProps) {
  const [value, setValue] = useState("Unlock your potential.");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || busy) {
      return;
    }
    onSubmit(trimmed);
  }

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="composer"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 92, transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] } }}
          transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
          className={`pointer-events-none inset-x-0 bottom-0 z-40 px-4 pb-8 sm:px-6 lg:px-8 ${className ?? "fixed"}`}
        >
          <div className="pointer-events-auto mx-auto max-w-[820px]">
            <form
              onSubmit={handleSubmit}
              className="border border-slate-200 bg-white/96 px-6 py-5 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur-xl"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
                <div className="flex-1">
                  <div className="text-[10px] uppercase tracking-[0.34em] text-slate-400">
                    Enter narrative to predict cortical response...
                  </div>
                  <input
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    placeholder="Write a phrase worth testing."
                    className="mt-3 h-12 w-full border-b border-slate-200 bg-transparent px-0 text-[1.12rem] text-slate-950 outline-none placeholder:text-slate-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="h-14 min-w-[260px] border border-slate-950 bg-slate-950 px-6 text-[11px] uppercase tracking-[0.42em] text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busy ? "Decode in progress" : "Decode cycle"}
                </button>
              </div>

              <div className="mt-5 flex flex-col gap-3 text-[10px] uppercase tracking-[0.34em] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
                <span>Click cortex to lateralize hemispheres</span>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => setValue(suggestion)}
                      className="border border-slate-200 px-3 py-1.5 text-[10px] uppercase tracking-[0.24em] text-slate-500 transition hover:border-slate-300 hover:text-slate-950"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
