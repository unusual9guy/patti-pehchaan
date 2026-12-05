/**
 * Runs a whole WhatsApp conversation locally with no keys and prints it like a chat.
 *   pnpm --filter @pp/api simulate            (English)
 *   pnpm --filter @pp/api simulate -- hi      (Hindi) | bn (Bangla)
 */
import { isLanguage } from "@pp/shared";
import { renderText } from "../src/adapters/whatsapp-fake.js";
import { harness } from "../test/harness.js";

const lang = isLanguage(process.argv.at(-1)) ? (process.argv.at(-1) as "en" | "hi" | "bn") : "en";
const PHONE = "919830012345";
const h = await harness();
let shown = 0;
const flush = () => {
  for (const s of h.wa.sent.slice(shown)) console.log(`\n🤖  ${renderText(s.msg)}`);
  shown = h.wa.sent.length;
};
const you = (what: string) => console.log(`\n🧑  ${what}`);

you("hi");
await h.text(PHONE, "hi");
flush();
you(`[taps ${lang}]`);
await h.tap(PHONE, `lang:${lang}`);
flush();
you("[taps I agree]");
await h.tap(PHONE, "consent:yes");
flush();
you("[photo of a Telma 40 strip]");
await h.photo(PHONE, "default");
flush();
const [confirm] = h.lastIds(PHONE);
you("[taps Yes, correct]");
await h.tap(PHONE, confirm!);
flush();
const mid = confirm!.split(":")[1]!;
you("[picks Morning + Night]");
await h.pick(PHONE, `slots:${mid}:morning,night`);
flush();
you("[taps After food]");
await h.tap(PHONE, `food:${mid}:morning,night:after`);
flush();
you("[taps Print labels]");
await h.tap(PHONE, h.lastIds(PHONE)[0]!);
flush();
console.log("\n⏰  …clock moves to 21:01 IST");
h.setNow("2026-11-28T15:31:00Z");
await h.queue.drain();
flush();
you("[taps Taken]");
await h.tap(PHONE, h.lastIds(PHONE)[0]!);
flush();
you('"what is this" + [photo of a loose piece]');
await h.text(PHONE, "what is this");
await h.photo(PHONE, "default");
flush();
await h.close();
