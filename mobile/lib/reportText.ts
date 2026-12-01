import type { IconName } from '@/components/ui/Icon';
import { CONCERNS } from '@/data/seed';
import type { ConcernKey, Scan } from '@/data/types';
import type { Profile } from '@/store/state';
import { rankedConcerns } from '@/lib/analysis';
import { dayMonth } from '@/lib/format';
import { zoneName } from '@/lib/selectors';

/** Plain words for the scan report (C5). Everything is built from the scan itself, so it never claims more than the
 * scores show. */

const ROMAN = ['', 'I', 'II', 'III', 'IV'];

function list(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? '';
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function zonesOf(scan: Scan, k: ConcernKey): string {
  // Same names as the face map and Home ("T-zone", "left cheek").
  return list((scan.where[k] ?? []).map((z) => (z === 'nose' ? zoneName(z) : zoneName(z).toLowerCase())));
}

function band(score: number): string {
  if (score >= 85) return 'very healthy';
  if (score >= 70) return 'generally healthy';
  if (score >= 55) return 'fairly balanced';
  return 'stressed';
}

/** "Your scan shows generally healthy skin with moderate redness and mild acne. ..." */
export function glanceText(scan: Scan): string {
  const ranked = rankedConcerns(scan).filter((k) => scan.concerns[k].level !== 'Clear');
  const parts = ranked.slice(0, 3).map((k) => `${scan.concerns[k].level === 'High' ? 'marked' : scan.concerns[k].level.toLowerCase()} ${CONCERNS[k].label.toLowerCase()}`);
  const first = parts.length ? `Your scan shows ${band(scan.score)} skin with ${list(parts)}.` : `Your scan shows ${band(scan.score)} skin, with every concern reading clear.`;
  const top = ranked[0];
  const where = top ? zonesOf(scan, top) : '';
  const second = top && where ? ` ${CONCERNS[top].label} shows most on your ${where}.` : '';
  const care = !top
    ? ' Keep up a gentle routine and daily sunscreen.'
    : top === 'dryness' || top === 'sensitivity' || top === 'redness'
      ? ' A gentle, fragrance-free routine with steady hydration and daily sunscreen can help it settle.'
      : top === 'acne' || top === 'pores'
        ? ' A light, non-clogging routine with a targeted active and daily sunscreen can help.'
        : ' Daily sunscreen and a brightening step can help even out your tone.';
  return first + second + care;
}

/** One line under each concern tile. */
export function concernLine(scan: Scan, k: ConcernKey): string {
  const r = scan.concerns[k];
  const where = zonesOf(scan, k);
  const on = where ? ` on your ${where}` : '';
  if (r.level === 'Clear') {
    return {
      acne: 'No active breakouts stood out.',
      dryness: 'Skin looks well hydrated.',
      redness: 'Tone looks calm and even.',
      darkSpots: 'Tone looks even.',
      sensitivity: 'No signs of irritation.',
      pores: 'Pores look refined.',
    }[k];
  }
  switch (k) {
    case 'acne':
      return r.grade ? `Grade ${ROMAN[r.grade]}, ${r.lesions} spot${r.lesions === 1 ? '' : 's'}${on}.` : `Some breakouts${on}.`;
    case 'dryness':
      return `Signs of dryness${on}. Extra hydration may help.`;
    case 'redness':
      return `Visible redness, mostly${on || ' across the face'}.`;
    case 'darkSpots':
      return `Some uneven tone${on}.`;
    case 'sensitivity':
      return `Signs of irritation${on}. Keep products gentle.`;
    case 'pores':
      return `Pores more visible${on}.`;
  }
}

/** Three or four short takeaways, most important first. */
export function keyInsights(scan: Scan, prev: Scan | undefined, profile: Profile): string[] {
  const out: string[] = [];
  const ranked = rankedConcerns(scan).filter((k) => scan.concerns[k].level !== 'Clear');
  const top = ranked[0];
  if (top) {
    out.push(`${CONCERNS[top].label} is the main area to improve.`);
    const where = zonesOf(scan, top);
    if (where) out.push(`${CONCERNS[top].label} is most visible on your ${where}.`);
  } else {
    out.push('Every concern reads clear on this scan.');
  }
  if (prev) {
    const moves = rankedConcerns(scan).map((k) => ({ k, d: scan.concerns[k].pct - prev.concerns[k].pct }));
    const best = [...moves].sort((a, b) => a.d - b.d)[0];
    const worst = [...moves].sort((a, b) => b.d - a.d)[0];
    if (best && best.d <= -5) out.push(`${CONCERNS[best.k].label} eased by ${-best.d} points since ${dayMonth(prev.date)}.`);
    else if (worst && worst.d >= 5) out.push(`${CONCERNS[worst.k].label} rose by ${worst.d} points since ${dayMonth(prev.date)}.`);
  }
  const st = scan.insights?.skinType;
  if (st) {
    const said = profile.feel;
    out.push(said && said !== st.type ? `This photo leans ${st.type.toLowerCase()}, while you told us ${said.toLowerCase()}.` : `This photo reads as ${st.type.toLowerCase()} skin.`);
  }
  if (scan.concerns.darkSpots.level !== 'Clear' || scan.concerns.redness.level !== 'Clear') out.push('Daily sunscreen can help stop uneven tone from deepening.');
  return out.slice(0, 4);
}

export interface Rec {
  key: string;
  icon: IconName;
  hue: 'brand' | 'peach' | 'butter' | 'good' | 'act';
  title: string;
  subtitle: string;
  concern?: ConcernKey;
  href?: '/doctors' | '/routine';
}

/** What helps for the top concerns, then the next scan, and a dermatologist when something reads High. */
export function recommendations(scan: Scan, rescanDays: number): Rec[] {
  const ranked = rankedConcerns(scan).filter((k) => scan.concerns[k].level !== 'Clear');
  const recs: Rec[] = [];
  const seen = new Set<string>();
  for (const k of ranked.slice(0, 3)) {
    const h = CONCERNS[k].helps[0];
    if (h && !seen.has(h.title)) {
      seen.add(h.title);
      recs.push({ key: `${k}-${h.title}`, icon: h.icon, hue: 'brand', title: h.title, subtitle: `For ${CONCERNS[k].label.toLowerCase()}: ${h.subtitle}`, concern: k });
    }
  }
  if (scan.concerns.darkSpots.level !== 'Clear' || scan.concerns.redness.level !== 'Clear' || recs.length < 3) {
    recs.push({ key: 'spf', icon: 'wb-sunny', hue: 'butter', title: 'Sun protection', subtitle: 'SPF 30 or higher every morning, even indoors near windows', href: '/routine' });
  }
  if (ranked.some((k) => scan.concerns[k].level === 'High')) {
    const k = ranked.find((x) => scan.concerns[x].level === 'High')!;
    recs.push({ key: 'derm', icon: 'medical-services', hue: 'act', title: 'Talk to a dermatologist', subtitle: CONCERNS[k].doctorHint, href: '/doctors' });
  }
  recs.push({ key: 'next', icon: 'event', hue: 'good', title: 'Next steps', subtitle: `Follow your routine and rescan in ${rescanDays} days, in the same light`, href: '/routine' });
  return recs;
}
