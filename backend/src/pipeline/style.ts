import type { Style } from "../types";

/**
 * The house style: how every etch drawing looks, whatever the dream.
 *
 * This is the one place to change it. The planner is told about it so that it
 * composes for it, and it is appended to every image prompt.
 *
 * It has one job: taste. The image model draws the rough pencil sketch
 * itself, with its searching lines and faint and firm
 * strokes, because a real sketch is loose where the form is uncertain and no
 * filter added afterwards can know where that is. The tracer is built to keep
 * all of it (`sketchMask`, `pressureStrokes`); it only needs black pencil on
 * white paper, with no wash or smudging.
 */
export const HOUSE_STYLE = [
  "A fast, rough gesture drawing in black pencil on plain white paper, done from memory in about a minute by someone who draws every day.",
  "The lines search for the form: contours are drawn two or three times, loosely, never in quite the same place. Some lines are pressed hard and dark, most are light and faint.",
  "People are real people, never mannequins or robots: every face is drawn, with eyes, brows, a nose and a mouth in a few quick strokes, and an expression that shows what that person feels. Hair, clothes and hands are drawn too. No blank oval heads, no guide lines across a face, no circles for joints.",
  "The whole scene is seen through a fisheye lens from very close, low or high: strong wide-angle distortion, straight lines bowing into curves, the horizon curved, whatever is nearest the viewer looming large and everything else swinging away to small in the distance.",
  "Mass is built with quick scribbled coils and a few dashes of hatching, not with shading. Much of it is unfinished and trails off into bare paper.",
  "Human, awkward and unpolished, with observed gestures and lively faces. The impossible thing in the dream is drawn as plainly as everything else.",
  "Not a cartoon, not an illustration, not cute, not tidy.",
  "Black pencil line only: no grey wash, no smudging, no tone, no colour, no text, no border, no signature. One drawing of a whole scene on a landscape sheet: a place with figures in it and something happening, never a single object on its own, with a margin of bare paper on every side.",
].join(" ");

/** A short description of the house style for the planner, so that it composes for it. */
export const HOUSE_STYLE_BRIEF =
  "a fast, rough pencil gesture drawing done from memory: searching overlapping lines, scribbled mass, people with real drawn faces and clear expressions, the scene bent by a fisheye lens seen from very close, much of it unfinished and trailing off into bare paper. Never cartoonish, cute or tidy";

/** Extra direction for the tracing styles that read tone rather than line. */
const TONAL: Record<Exclude<Style, "line">, string> = {
  hatch: "Exception to the above: fill the main forms with flat areas of pale grey and deep black, with crisp edges between tones.",
  tsp: "Exception to the above: shade the main forms softly in graphite, with a full range from white to black.",
  spiral: "Exception to the above: render the main forms in smooth greyscale gradients with strong contrast.",
};

/** How much a picture may hold. A pocket screen is small and slow to draw on. */
export enum Detail {
  Full = "full",
  Pocket = "pocket",
}

/**
 * The style for a pocket screen. The machine draws about 1.5 mm a second and
 * loses time at every turn, so a picture must be a few long, clean lines.
 * Thick outlines trace to one clean centre line each; a sketch's many thin
 * searching lines trace to tangles.
 */
export const POCKET_STYLE = [
  "A simple line drawing in thick black marker on plain white paper, like a bold picture-book illustration.",
  "Three to five clear shapes fill the sheet. Each is drawn with clean, confident, unbroken outlines, drawn once, plus a few inner lines that say what it is.",
  "No shading, no hatching, no texture, no scribbles, no patterns. A face is simple: eyes, brows and a mouth.",
  "Large areas of bare white paper between the shapes. Black outline only: no grey, no fill, no colour, no text, no border, no signature.",
].join(" ");

/** The full image prompt: the planner's description of the picture, then the house style. */
export function imagePromptFor(picture: string, style: Style, detail = Detail.Full): string {
  if (detail === Detail.Pocket) {
    return `${picture.trim()}\n\n${POCKET_STYLE}`;
  }

  return style === "line" ? `${picture.trim()}\n\n${HOUSE_STYLE}` : `${picture.trim()}\n\n${HOUSE_STYLE} ${TONAL[style]}`;
}
