import QRCode from "qrcode";
import type { FoodIcon, LabelModel, SlotIcon } from "./label.js";
import type { Language } from "./types.js";

const PER_PAGE = 10;

const ICONS: Record<SlotIcon | FoodIcon, string> = {
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3"/>',
  "half-sun": '<path d="M5 17a7 7 0 0 1 14 0z"/><path d="M12 4v4M3 13l2 1M21 13l-2 1M1 20h22"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  "before-food": '<path d="M4 4v7a3 3 0 0 0 3 3v8M7 4v6M10 4v7a3 3 0 0 1-3 3M18 22V4c-3 2-4 6-4 9h4"/><path d="M1 1l22 22"/>',
  "after-food": '<path d="M4 4v7a3 3 0 0 0 3 3v8M7 4v6M10 4v7a3 3 0 0 1-3 3M18 22V4c-3 2-4 6-4 9h4"/><path d="M2 22h4"/>',
  "any-time": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
};

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const icon = (name: SlotIcon | FoodIcon): string =>
  `<svg class="ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${ICONS[name]}</svg>`;

function qrSvg(payload: string): string {
  const { size, data } = QRCode.create(payload, { errorCorrectionLevel: "M" }).modules;
  let d = "";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (data[y * size + x]) d += `M${x} ${y}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" width="64" height="64" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
}

function labelHtml(m: LabelModel): string {
  const rows = m.slots
    .map(
      (s) =>
        `<li>${icon(s.icon)}<span>${esc(s.slotText)}</span>${icon(s.foodIcon)}<span>${esc(s.foodText)}</span><b>${esc(s.quantityText)}</b></li>`,
    )
    .join("");
  return [
    `<article class="label${m.expired ? " expired" : ""}">`,
    m.expiredText ? `<div class="band">${esc(m.expiredText)}</div>` : "",
    `<div class="name">${esc(m.title)}</div>`,
    m.purpose ? `<div class="purpose">${esc(m.purpose)}</div>` : "",
    rows ? `<ul>${rows}</ul>` : "",
    m.noScheduleText ? `<div class="note">${esc(m.noScheduleText)}</div>` : "",
    m.frequencyText ? `<div class="note">${esc(m.frequencyText)}</div>` : "",
    m.expiry ? `<div class="expiry">${esc(m.expiry)}</div>` : "",
    m.qrPayload ? qrSvg(m.qrPayload) : "",
    '<i class="dot tl"></i><i class="dot tr"></i><i class="dot bl"></i><i class="dot br"></i>',
    "</article>",
  ].join("");
}

const CSS = `@page{size:A4;margin:0}
body{margin:0;font-family:sans-serif;color:#000}
.page{width:210mm;height:297mm;box-sizing:border-box;padding:8mm;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:4mm;break-after:page;page-break-after:always}
.label{position:relative;box-sizing:border-box;padding:4mm;overflow:hidden;break-inside:avoid;page-break-inside:avoid}
.name{font-size:16pt;font-weight:700}
.purpose{font-size:11pt}
ul{list-style:none;margin:2mm 0;padding:0;font-size:11pt}
li{display:flex;align-items:center;gap:2mm}
.note{font-size:10pt}
.expiry{font-size:14pt;font-weight:700}
.label.expired{border:2px solid #c00}
.band{background:#c00;color:#fff;font-weight:700;font-size:12pt;margin:-4mm -4mm 2mm;padding:1mm 4mm}
.qr{position:absolute;right:4mm;bottom:4mm}
.dot{position:absolute;width:1mm;height:1mm;border-radius:50%;background:#000}
.tl{left:0;top:0}.tr{right:0;top:0}.bl{left:0;bottom:0}.br{right:0;bottom:0}`;

/** Pure A4 print sheet: models[i] repeated copies[i] times, 10 labels per page. */
export function renderLabelSheetHtml(models: LabelModel[], copies: number[], lang: Language = "en"): string {
  const labels = models.flatMap((m, i) => Array.from({ length: copies[i] ?? 1 }, () => labelHtml(m)));
  const pages: string[] = [];
  for (let i = 0; i < labels.length; i += PER_PAGE)
    pages.push(`<section class="page">${labels.slice(i, i + PER_PAGE).join("")}</section>`);
  return `<!doctype html>\n<html lang="${lang}"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${pages.join("\n")}</body></html>\n`;
}
