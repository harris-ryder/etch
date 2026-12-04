"use client";

import { setAlgorithm, useAlgorithm, type Algorithm } from "@/lib/algorithm";
import { Checkbox } from "./ui/checkbox";

const OPTIONS: Array<{ key: keyof Algorithm; label: string; about: string }> = [
  {
    key: "pocket",
    label: "Optimise for the pocket",
    about: "A simpler picture for a small screen: a few large shapes, each line drawn once, no small detail, enlarged to fill the screen.",
  },
  {
    key: "press",
    label: "Go over dark lines",
    about: "Draws the firm pencil lines several times so that they read darker. Slower, and heavy on a small screen.",
  },
];

/** How dreams are turned into drawings. A change applies from the next dream. */
export function AlgorithmPanel() {
  const algorithm = useAlgorithm();
  return (
    <main className="flex w-full flex-col gap-5 px-6 pb-6 pt-4">
      <header>
        <p className="text-muted">How a dream is drawn, from the next one</p>
      </header>
      <section className="flex flex-col gap-4">
        {OPTIONS.map(({ key, label, about }) => (
          <label key={key} className="flex cursor-pointer items-start gap-2.5">
            <Checkbox className="mt-[0.2em]" checked={algorithm[key]} onCheckedChange={(checked) => setAlgorithm({ [key]: checked === true })} />
            <span>
              {label}
              <span className="block text-muted">{about}</span>
            </span>
          </label>
        ))}
      </section>
    </main>
  );
}
