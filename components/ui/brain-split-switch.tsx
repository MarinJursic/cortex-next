"use client";

import { AnimatePresence, motion } from "framer-motion";

type BrainSplitSwitchProps = {
  visible: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
  tooltipsChecked: boolean;
  onTooltipsChange: (checked: boolean) => void;
  centerX?: number | null;
};

export function BrainSplitSwitch({
  visible,
  checked,
  onChange,
  tooltipsChecked,
  onTooltipsChange,
  centerX,
}: BrainSplitSwitchProps) {
  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="brain-split-switch"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 22 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute bottom-8 z-40 -translate-x-1/2"
          style={{ left: centerX ? `${centerX}px` : "50%" }}
        >
          <div className="pointer-events-auto inline-flex items-center gap-4 rounded-full border border-slate-200/75 bg-white/50 px-3 py-3 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-xl">
            <Toggle label="Brain split" checked={checked} onChange={onChange} />
            <div className="h-8 w-px bg-slate-200/80" />
            <Toggle label="Region labels" checked={tooltipsChecked} onChange={onTooltipsChange} />
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <>
      <span className="pl-2 text-[10px] uppercase tracking-[0.32em] text-slate-500">
        {label}
      </span>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative inline-flex h-10 w-[104px] cursor-pointer items-center rounded-full border border-slate-200/80 bg-white/55 px-1 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7)] transition duration-300"
      >
        <span
          className={`absolute top-1 h-8 w-[48px] rounded-full bg-slate-950/92 shadow-[0_10px_24px_rgba(15,23,42,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            checked ? "translate-x-[50px]" : "translate-x-0"
          }`}
        />
        <span className="relative z-10 flex w-full items-center justify-between px-3 text-[10px] uppercase tracking-[0.28em]">
          <span className={checked ? "text-slate-400" : "text-white"}>Off</span>
          <span className={checked ? "text-white" : "text-slate-400"}>On</span>
        </span>
      </button>
    </>
  );
}
