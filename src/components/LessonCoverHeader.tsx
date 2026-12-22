import {
  Atom,
  BookOpen,
  Calculator,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  Globe,
  Layers,
  Lightbulb,
  Palette,
  PenTool,
  TrendingUp,
} from "lucide-react";
import { colorHex, isSafeSvg, svgDataUrl } from "@/lib/presentation";
import { isValidImageUrl } from "@/lib/image-utils";
import { coverColorDarkHex, coverColorHex, parseCoverPreset, type CoverPatternKey } from "@/lib/lesson-cover";

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function pickCategoryIcon(categoryName: string, title: string) {
  const text = `${categoryName} ${title}`.toLowerCase();
  if (/sql|database|query|schema|prisma|table/.test(text)) return Database;
  if (/algorithm|data structure|code|program|python|java|script|web|html|css|react|api/.test(text)) return Code2;
  if (/cpu|computer|system|network|hardware|operating/.test(text)) return Cpu;
  if (/math|angle|area|shape|algebra|geometry|fraction|number|calc|equation/.test(text)) return Calculator;
  if (/physics|quantum|electric|force|energy|atom/.test(text)) return Atom;
  if (/chem|bio|science|lab|experiment/.test(text)) return FlaskConical;
  if (/history|geography|world|society|social|culture/.test(text)) return Globe;
  if (/finance|business|econ|market|account|manage|lead/.test(text)) return TrendingUp;
  if (/design|art|color|colour|ui|ux|draw|paint/.test(text)) return Palette;
  if (/write|essay|english|language|grammar|literature|read/.test(text)) return PenTool;
  if (/layer|stack|module|concept|overview/.test(text)) return Layers;
  if (/idea|think|logic|reason|strategy/.test(text)) return Lightbulb;
  return BookOpen;
}

const PATTERN_MAP: Record<CoverPatternKey, { image: string; size?: string }> = {
  dots: {
    image: "radial-gradient(rgba(255,255,255,0.22) 1.25px, transparent 1.25px)",
    size: "20px 20px",
  },
  diagonal: {
    image: "repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 1px, transparent 1px, transparent 14px)",
  },
  grid: {
    image: "linear-gradient(rgba(255,255,255,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.10) 1px, transparent 1px)",
    size: "20px 20px",
  },
  rings: {
    image: "repeating-radial-gradient(circle at 82% 28%, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 1px, transparent 1px, transparent 22px)",
  },
  crosshatch: {
    image: "repeating-linear-gradient(45deg, rgba(255,255,255,0.11) 0px, rgba(255,255,255,0.11) 1px, transparent 1px, transparent 16px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.11) 0px, rgba(255,255,255,0.11) 1px, transparent 1px, transparent 16px)",
  },
  stripes: {
    image: "repeating-linear-gradient(90deg, rgba(255,255,255,0.10) 0px, rgba(255,255,255,0.10) 2px, transparent 2px, transparent 18px)",
  },
  waves: {
    image: "repeating-radial-gradient(circle at 0 0, transparent 0, rgba(255,255,255,0.10) 10px, transparent 20px), repeating-radial-gradient(circle at 100% 100%, transparent 0, rgba(255,255,255,0.10) 10px, transparent 20px)",
  },
  checker: {
    image: "repeating-conic-gradient(rgba(255,255,255,0.10) 0% 25%, transparent 0% 50%)",
    size: "24px 24px",
  },
  bubbles: {
    image: "radial-gradient(circle at 25% 25%, rgba(255,255,255,0.16) 4px, transparent 5px), radial-gradient(circle at 75% 75%, rgba(255,255,255,0.12) 7px, transparent 8px)",
    size: "36px 36px",
  },
  mesh: {
    image: "radial-gradient(rgba(255,255,255,0.20) 1.25px, transparent 1.25px), linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
    size: "24px 24px",
  },
  none: {
    image: "none",
  },
};

const AUTO_PATTERN_KEYS: CoverPatternKey[] = [
  "dots",
  "diagonal",
  "grid",
  "rings",
  "crosshatch",
  "stripes",
  "waves",
  "checker",
  "bubbles",
  "mesh",
];

const ACCENT_OVERLAYS = [
  "rgba(14, 165, 233, 0.35)",
  "rgba(20, 184, 166, 0.35)",
  "rgba(168, 85, 247, 0.30)",
  "rgba(245, 158, 11, 0.30)",
  "rgba(244, 63, 94, 0.28)",
  "rgba(99, 102, 241, 0.34)",
];

export default function LessonCoverHeader({
  title,
  categoryName,
  categoryColor,
  coverImageUrl,
  visualSvg,
  className = "",
}: {
  title: string;
  categoryName: string;
  categoryColor: string | null;
  coverImageUrl?: string | null;
  visualSvg?: string | null;
  className?: string;
}) {
  // 1. Custom uploaded image (PNG/JPG/WebP/GIF or https URL)
  const preset = parseCoverPreset(coverImageUrl);
  if (coverImageUrl && !preset && isValidImageUrl(coverImageUrl)) {
    return (
      <div className={`relative h-full w-full overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={coverImageUrl}
          alt=""
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-slate-950/20"
        />
      </div>
    );
  }

  // 2. Backwards-compatible saved SVG art (only when no preset override is selected)
  if (!preset && visualSvg && isSafeSvg(visualSvg)) {
    return (
      <div className={`relative h-full w-full overflow-hidden bg-slate-950 ${className}`}>
        <img
          src={svgDataUrl(visualSvg)}
          alt=""
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
      </div>
    );
  }

  // 3. Modern zero-maintenance dynamic gradient + subtle pattern + category icon
  const seed = hashString(`${categoryName}:${title}`);
  const presetColor = preset && preset.color !== "auto" ? preset.color : null;
  const hex = presetColor ? coverColorHex(presetColor) : colorHex(categoryColor);
  const darkStop = presetColor ? coverColorDarkHex(presetColor) : "#1e293b";
  const angle = 115 + (seed % 50);
  const patternKey =
    preset && preset.pattern !== "auto"
      ? preset.pattern
      : AUTO_PATTERN_KEYS[seed % AUTO_PATTERN_KEYS.length];
  const pattern = PATTERN_MAP[patternKey];
  const accent = ACCENT_OVERLAYS[(seed >>> 3) % ACCENT_OVERLAYS.length];
  const Icon = pickCategoryIcon(categoryName, title);

  return (
    <div
      className={`relative h-full w-full overflow-hidden transition duration-500 group-hover:scale-[1.03] ${className}`}
      style={{
        background: `linear-gradient(${angle}deg, ${darkStop} 0%, ${hex} 62%, ${hex}dd 100%)`,
      }}
    >
      {/* Accent glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full blur-2xl"
        style={{ backgroundColor: accent }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -left-8 h-40 w-40 rounded-full bg-white/20 blur-2xl"
      />
      {/* Subtle geometric pattern */}
      {patternKey !== "none" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            backgroundImage: pattern.image,
            backgroundSize: pattern.size,
          }}
        />
      )}
      {/* Decorative translucent icon motif */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/30 bg-white/20 text-white shadow-lg backdrop-blur-md transition duration-500 group-hover:-rotate-3 group-hover:scale-110"
      >
        <Icon className="h-6 w-6 stroke-[1.8]" />
      </div>
      {/* Soft top/bottom scrim so the category pill stays crisp (inline to avoid dark-mode bg-gradient-to-b override) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(to bottom, rgba(2, 6, 23, 0.22), transparent, rgba(2, 6, 23, 0.22))" }}
      />
    </div>
  );
}
