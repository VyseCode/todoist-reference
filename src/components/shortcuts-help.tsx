"use client";

import { Modal } from "./ui/overlays";
import { Kbd } from "./ui/primitives";

const ROWS: [string, string][] = [
  ["q", "Focus quick-add"],
  ["/", "Focus search"],
  ["1", "Go to Inbox"],
  ["2", "Go to Today"],
  ["3", "Go to Upcoming"],
  ["?", "Show this help"],
  ["Esc", "Close panel / dialog"],
  ["Enter", "Submit quick-add, search, or form"],
];

export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <ul className="flex flex-col gap-2.5">
        {ROWS.map(([key, desc]) => (
          <li key={key} className="flex items-center justify-between text-sm">
            <span className="text-text-secondary">{desc}</span>
            <Kbd>{key}</Kbd>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-text-muted">
        Shortcuts are ignored while typing in a field. Press <Kbd>Esc</Kbd> to close the topmost layer.
      </p>
    </Modal>
  );
}
