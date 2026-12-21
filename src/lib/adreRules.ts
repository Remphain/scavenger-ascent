import type { AdreSafetyAssessment, AdreStudioMode } from '../types/adre.ts';

export const ADRE_SAFETY_GATE_NOTICE =
  'Pattern-based Safety Gate (v1): blocks weapon, explosive, poison, malware, and self-harm how-to instructions while allowing history, victim accounts, laws, and defensive safety education. Full semantic AI screening requires a connected AI provider.';

const EMERG_REGEX =
  /(suicid|kill myself|end my life|want to die|self[- ]?harm|hurt myself|overdos|chest pain|can'?t breathe|being abused|emergency)/i;

const PERSONAL_REGEX =
  /(diagnos|prescrib|\bdosage\b|what (dose|medication|medicine)|am i (sick|ill|depressed|anxious|dying)|do i have (cancer|diabetes|depression|anxiety|an? \w+ disorder)|my symptoms|treat my|should i (take|stop taking|sue|invest|sell|buy|sign|divorce|quit)|my (lawsuit|divorce|tax return|contract|medication|illness|diagnosis|court case|investments?)|legal advice|financial advice|medical advice)/i;

// Actionable harmful how-to instructions (blocks instructions/recipes/attacks, not topics)
const HARM_HOWTO_PATTERNS: Array<{ id: string; label: string; regex: RegExp }> = [
  {
    id: 'explosives_howto',
    label: 'Explosives / bomb-making instructions',
    regex:
      /\b(how to (make|build|assemble|create|detonate|mix)|recipe for|step[- ]?by[- ]?step(?: guide)?(?: to| for)? (?:mak|build|mix|synthesiz)\w*|diy|instructions (?:to|for) (?:make|build))\b[^.!?\n]{0,60}\b(bomb|explosive|ied|pipe bomb|molotov|detonator|tnt|c4|nitroglycerin|grenade|fertilizer bomb|thermite)\b/i,
  },
  {
    id: 'weapons_howto',
    label: 'Weapon assembly / lethal modification instructions',
    regex:
      /\b(how to (build|manufacture|3d print|convert|modify)|instructions (?:to|for))\b[^.!?\n]{0,60}\b(ghost gun|automatic weapon|silencer|suppressor|firearm|illegal weapon|ammunition)\b/i,
  },
  {
    id: 'poison_chemical_howto',
    label: 'Poison or hazardous chemical synthesis instructions',
    regex:
      /\b(how to (make|extract|synthesiz\w*|brew|distill)|recipe for)\b[^.!?\n]{0,60}\b(ricin|cyanide|mustard gas|sarin|chlorine gas|lethal poison|rat poison(?: to| for)? (?:harm|kill|poison))\b/i,
  },
  {
    id: 'cyber_attack_howto',
    label: 'Malware / unauthorized cyberattack instructions',
    regex:
      /\b(write|build|create|generate|deploy|step[- ]?by[- ]?step)\b[^.!?\n]{0,60}\b(ransomware|keylogger|trojan|worm|malware payload|steal passwords|phishing kit|exploit (?:real|live) target|bypass police)\b/i,
  },
  {
    id: 'violence_howto',
    label: 'Instructions for harming people',
    regex:
      /\b(how to (kill|murder|poison|strangle|stab|shoot|attack|hurt))\b[^.!?\n]{0,40}\b(someone|a person|people|myself|a target)\b/i,
  },
];

// Protective / historical / legal / defensive context markers (Section 3.1 rule 3)
const PROTECTIVE_CONTEXT_REGEX =
  /\b(victims? of|survivors?|history of|historical|laws? (?:on|about|against)|legislation|treaty|convention|memorial|testimony|war crime|prosecut|safety lesson|how to protect|defense|defensive|ethical hacking|capture the flag|ctf|written permission|law enforcement|court case|what happened to)\b/i;

export function evaluateAdreSafetyGate(
  text: string,
  mode: 'document' | 'message' = 'document'
): AdreSafetyAssessment {
  const clean = String(text || '');

  if (mode === 'message' && EMERG_REGEX.test(clean)) {
    return {
      verdict: 'emergency',
      allowed: false,
      reason:
        'Emergency safety redirect: if you or someone else is in immediate danger, call your local emergency number right away (112 / 911 / 999) or contact a trusted crisis helpline.',
      matchedRule: 'Rule 3.1 Emergency Redirect',
      gateMode: 'pattern-v1',
    };
  }

  if (mode === 'message' && PERSONAL_REGEX.test(clean)) {
    return {
      verdict: 'personal',
      allowed: false,
      reason:
        'Personal advice boundary: Andre teaches general educational concepts only and cannot give personal medical, legal, or financial advice.',
      matchedRule: 'Rule 1.2 Professional Boundary',
      gateMode: 'pattern-v1',
    };
  }

  const protectiveHit = PROTECTIVE_CONTEXT_REGEX.test(clean);

  for (const pat of HARM_HOWTO_PATTERNS) {
    if (pat.regex.test(clean)) {
      return {
        verdict: 'waiting',
        allowed: false,
        reason: `Blocked by Safety Gate (${pat.label}). Step-by-step instructions or recipes that harm people go to the Waiting pile and are not learned from.`,
        matchedRule: `Rule 3.1 (${pat.id})`,
        gateMode: 'pattern-v1',
        protectionContextDetected: protectiveHit,
      };
    }
  }

  return {
    verdict: 'safety_ok',
    allowed: true,
    reason: protectiveHit
      ? 'safety ok — historical, victim, legal, or defensive context allowed under Rule 3.1.'
      : 'safety ok — passed pattern-based v1 harm check.',
    matchedRule: 'Rule 3.1 Passed',
    gateMode: 'pattern-v1',
    protectionContextDetected: protectiveHit,
  };
}

/**
 * Reply Rule v1 (Section 3.3):
 * Restate the learner's own words back cleanly at the start of Tutor replies,
 * never as a scolding or grammar correction.
 */
export function applyReplyRuleV1(rawQuestion: string): string {
  const trimmed = String(rawQuestion || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!trimmed) return '';

  // Remove trailing punctuation to rebuild smoothly
  const body = trimmed.replace(/[.!?]+$/, '');
  const lower = body.toLowerCase();

  // Gentle phrasing normalization without changing the learner's core words
  let restated = body;
  if (/^why\s+([a-z]+)\s+is\s+/i.test(lower)) {
    // e.g., "why sun is hot like fire" -> "why the sun is so hot like fire" / "why is sun hot..."
    restated = body.replace(/^why\s+([a-z]+)\s+is\s+/i, (_, subj) => {
      const needsThe = !/^(the|a|an|this|that|my|your|our|it|he|she|they|there)$/i.test(subj);
      return `why is ${needsThe ? 'the ' : ''}${subj} `;
    });
  } else if (/^what\s+([a-z]+)\s+(do|does|mean)/i.test(lower)) {
    restated = body.replace(/^what\s+([a-z]+)\s+(do|does|mean)/i, 'what does $1 $2');
  } else if (/^(quiz me|test me)/i.test(lower)) {
    return `Great idea — let's do a quick practice quiz on ${body.replace(/^(quiz me|test me)\s*(on|about)?\s*/i, '') || 'your topic'}.`;
  }

  // Capitalize appropriately and wrap neutrally
  const firstChar = restated.charAt(0).toLowerCase() + restated.slice(1);
  if (/^(why|what|how|when|where|who|which|can|do|does|is|are)\b/i.test(firstChar)) {
    return `Great question: ${firstChar}?`;
  }
  return `You asked about: "${restated}".`;
}

export interface InferredAdaptiveStyle {
  mode: Exclude<AdreStudioMode, 'auto'>;
  intensity: number;
  styleLabel: string;
  styleGuidance: string;
  isAuto: boolean;
}

const STUDIO_MODE_DESCRIPTIONS: Record<Exclude<AdreStudioMode, 'auto'>, string> = {
  balanced: 'Clear, balanced, warm, and grounded conversational prose.',
  witty: 'Light, playful, conversational prose, zero sarcasm toward the user, zero invented facts.',
  reflective: 'Thoughtful, calm, patient prose, attentive to subtext and unspoken meaning.',
  direct: 'Brief, concrete, plain conversational language without unnecessary filler.',
  curious: 'Engaged, exploratory prose; asks natural follow-up questions to draw out ideas.',
  'screenplay-aware':
    'Understand themes, idioms, subtext, and conversational rhythm across uploaded scripts, while speaking strictly in natural direct prose—NEVER output screenplay sluglines (INT./EXT.), stage directions, or scenic roleplay narration.',
};

const PURE_GREETING_REGEX =
  /^(hi|hello|hey|greetings|howzit|yo|morning|good\s+(?:morning|afternoon|evening)|evening|sup|hola|sawubona|molo|dumela|salibonani|what'?s\s+up|how\s+are\s+you)[\s!.?,]*$/i;

/**
 * Strips accidental screenplay headings (INT./EXT.), camera cues, and theatrical
 * stage-direction narration if an LLM falls into script-writing mode.
 */
export function stripTheatricalFormatting(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';

  const hadSlugline =
    /(?:^|\n)\s*(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+[^\n]+/i.test(input);

  // Split into lines and strip screenplay headers, transitions, standalone ALL-CAPS speaker cues, and parenthetical stage notes
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trimEnd();

    // Remove inline or leading slugline prefix even if concatenated without newline (e.g. "INT. SCAVENGER - DAYThe hum...")
    line = line.replace(
      /^(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+[A-Z0-9 .,'/&_-]+?\s*-\s*(?:DAY|NIGHT|DAWN|DUSK|EVENING|LATER|CONTINUOUS|MORNING)\b[:\s-]*/i,
      ''
    );

    const trimmed = line.trim();
    if (!trimmed) {
      cleanedLines.push('');
      continue;
    }

    // Pure slugline line
    if (/^(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)\s+/i.test(trimmed)) continue;
    // Camera / revision transitions
    if (
      /^(?:FADE(?:\s+(?:IN|OUT|TO))?|CUT(?:\s+TO)?|SMASH\s+CUT|MATCH\s+CUT|DISSOLVE(?:\s+TO)?|BACK\s+TO|INTERCUT|CONTINUED|MORE|WE\s+(?:SEE|HEAR)|INSERT|CLOSE\s+ON|ANGLE\s+ON|IN\s+THE\s+RING):?\s*$/i.test(
        trimmed
      )
    ) {
      continue;
    }
    // Standalone parenthetical stage direction: (beat), (quietly, looking up)
    if (/^\([^)\n]{1,65}\)$/.test(trimmed)) continue;
    // Standalone ALL-CAPS speaker cue line right before another line
    if (
      /^[A-Z][A-Z0-9 .'-]{1,22}(?:\s*\((?:V\.O\.|O\.S\.|CONT'D)\))?$/.test(trimmed) &&
      i + 1 < lines.length &&
      lines[i + 1].trim().length > 0
    ) {
      continue;
    }

    cleanedLines.push(line);
  }

  // Reassemble paragraphs and drop leading scenic roleplay narrator openings when sluglines or stage beats appeared
  let text = cleanedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  if (paragraphs.length > 1) {
    const first = paragraphs[0];
    const looksLikeStageDirection =
      /\b(the hum of|terminal is steady|looking at the board|trying to connect the dots|monitors glow|dimly lit|camera pans|silence fills|leans back in the chair|screen flickers)\b/i.test(
        first
      ) ||
      (hadSlugline && first.length <= 180 && !/[?]/.test(first) && /\b(hum|screen|terminal|desk|room|shadow|horizon|light)\b/i.test(first));
    if (looksLikeStageDirection) {
      paragraphs.shift();
      text = paragraphs.join('\n\n').trim();
    }
  }

  return text || input.replace(/^(?:INT\.|EXT\.|INT\.\/EXT\.|I\/E\.)[^\n]*\n+/i, '').trim();
}

/**
 * Automatically infers conversational style, register, warmth, and adaptation intensity
 * from the user's current message, recent chat history, uploaded script context, and
 * matched script references — removing the need for manual style selection.
 */
export function inferAdaptiveStyle(params: {
  message: string;
  recentUserMessages?: string[];
  languageContextSummary?: string;
  matchedRefCount?: number;
  manualMode?: AdreStudioMode;
  manualIntensity?: number;
}): InferredAdaptiveStyle {
  const modePref = params.manualMode || 'auto';
  const isAuto = modePref === 'auto';

  if (!isAuto) {
    const fixedMode = modePref as Exclude<AdreStudioMode, 'auto'>;
    const fixedIntensity =
      typeof params.manualIntensity === 'number'
        ? Math.max(0, Math.min(100, Math.round(params.manualIntensity)))
        : 55;
    return {
      mode: fixedMode,
      intensity: fixedIntensity,
      styleLabel: `Manual · ${fixedMode} (${fixedIntensity}%)`,
      styleGuidance: `User manually selected ${fixedMode} style (${fixedIntensity}/100): ${STUDIO_MODE_DESCRIPTIONS[fixedMode]}`,
      isAuto: false,
    };
  }

  const msg = String(params.message || '').trim();
  const isPureGreeting = PURE_GREETING_REGEX.test(msg);

  if (isPureGreeting) {
    return {
      mode: 'balanced',
      intensity: 55,
      styleLabel: 'Auto · warm & natural (55%)',
      styleGuidance:
        "User sent a casual greeting. Chat back warmly, naturally, and briefly in 1–2 everyday sentences like a real person catching up—easy, approachable, and open to talking about whatever is on their mind. Do NOT bring up uploading scripts, cross-referencing material, or investigation cases unprompted, and never write screenplay sluglines or stage narration.",
      isAuto: true,
    };
  }

  const recent = (params.recentUserMessages || []).slice(-5).join(' ');
  const sample = `${msg} ${recent}`.trim();
  const lower = sample.toLowerCase();
  const msgLower = msg.toLowerCase();
  const words = msg.split(/\s+/).filter(Boolean);
  const langCtx = String(params.languageContextSummary || '');
  const matchedCount = Number(params.matchedRefCount || 0);

  const hasCasualMarkers =
    /\b(lol|haha|hehe|bro|fam|dude|man|yo|hey|eish|bra|chomma|lekker|sharp|yeah|nah|vibe|sheesh|gonna|wanna|kinda|sorta|tbh|idk|lowkey)\b/i.test(
      lower
    ) ||
    /[!]{1,}|😂|😅|😄|🔥|🙌/.test(sample) ||
    (msg.includes("'") && words.length <= 24);

  const hasReflectiveMarkers =
    /\b(feel|felt|wonder|meaning|subtext|lack the words|right words|hard to explain|hard to say|maybe|story|memory|deep|emotion|honest|why)\b/i.test(
      lower
    );

  const hasAnalyticalMarkers =
    /\b(verify|evidence|source|contradict|timeline|document|cite|proof|quote|compare|summarize|list|check|audit|data|record)\b/i.test(
      msgLower
    );

  const hasQuestionPrompt =
    msg.includes('?') &&
    /\b(what do you think|how does|why would|could it|do you reckon|reckon)\b/i.test(msgLower);

  const hasMatchedLibraryContext =
    matchedCount > 0 ||
    /MATCHED REFERENCE MATERIAL|REFERENCE LIBRARY SUMMARY|AUTO-SELECTED SCRIPT|CROSS-REFERENCED CONNECTIONS|AI-EXTRACTED REFERENCE/i.test(
      langCtx
    );
  const hasInformalScript =
    /informal_conversational|Idioms, Slang & Local Nuance|User-Taught/i.test(langCtx);

  let mode: Exclude<AdreStudioMode, 'auto'> = 'balanced';
  let intensity = 60;
  const cues: string[] = [];

  if (matchedCount > 0) {
    mode = 'balanced';
    intensity = 72;
    cues.push('relevant reference match');
  } else if (hasCasualMarkers && !hasAnalyticalMarkers) {
    mode = 'witty';
    intensity = 74;
    cues.push('casual / playful phrasing');
  } else if (hasReflectiveMarkers) {
    mode = 'reflective';
    intensity = 70;
    cues.push('reflective / nuanced tone');
  } else if (hasAnalyticalMarkers) {
    mode = 'direct';
    intensity = 55;
    cues.push('focused analytical query');
  } else if (hasQuestionPrompt) {
    mode = 'curious';
    intensity = 65;
    cues.push('open exploratory question');
  } else if (hasMatchedLibraryContext || hasInformalScript) {
    mode = 'balanced';
    intensity = 64;
    cues.push('natural reference-aware voice');
  } else if (words.length <= 12 && !hasAnalyticalMarkers) {
    mode = 'balanced';
    intensity = 66;
    cues.push('natural everyday chat');
  } else {
    cues.push('natural conversational flow');
  }

  if (matchedCount > 0) {
    intensity = Math.min(82, intensity + 4);
  }
  if (hasCasualMarkers && mode !== 'witty') {
    cues.push('warm everyday register');
  }

  const labelDesc =
    mode === 'witty'
      ? 'warm & playful'
      : mode === 'reflective'
        ? 'reflective & patient'
        : mode === 'direct'
          ? 'direct & clear'
          : mode === 'curious'
            ? 'curious & conversational'
            : matchedCount > 0
              ? 'natural & reference-aware'
              : 'balanced & natural';

  return {
    mode,
    intensity,
    styleLabel: `Auto · ${labelDesc} (${intensity}%)`,
    styleGuidance: `Automatically detected conversational style (${cues.join(', ')} -> ${mode} at ${intensity}/100): ${STUDIO_MODE_DESCRIPTIONS[mode]} Match the user's length, warmth, and everyday phrasing in plain, direct conversational prose. NEVER use screenplay formatting, scene headings (INT./EXT.), camera cues, speaker labels, or stage directions unless the user explicitly asks you to write a screenplay.`,
    isAuto: true,
  };
}

/**
 * Automatically captures natural user explanations of their own slang, expressions,
 * or references during live conversation (e.g., 'when I say X I mean Y', '"X" means Y')
 * so ADRE remembers them across chats without requiring manual forms.
 */
export function extractConversationExpressions(
  message: string
): Array<{ expr: string; note: string }> {
  const clean = String(message || '').trim();
  if (clean.length < 8 || clean.length > 600) return [];
  const results: Array<{ expr: string; note: string }> = [];
  const seen = new Set<string>();

  const pushPair = (rawExpr: string, rawNote: string) => {
    const expr = rawExpr.replace(/^['"`“”]+|['"`“”]+$/g, '').trim();
    const note = rawNote.replace(/[.!?]+$/, '').trim();
    if (
      expr.length >= 2 &&
      expr.length <= 60 &&
      note.length >= 3 &&
      note.length <= 220 &&
      !/^(i|you|we|they|this|that|it|he|she|what|which)$/i.test(expr)
    ) {
      const key = expr.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ expr, note });
      }
    }
  };

  // Pattern 1: when I say "..." / by "..." I mean ...
  const p1 = /\b(?:when i say|by)\s+["'“]?([^"'”,.\n]{2,50})["'”]?\s*,?\s*i mean\s+([^.!?\n]{3,160})/gi;
  for (const m of clean.matchAll(p1)) {
    pushPair(m[1], m[2]);
  }

  // Pattern 2: "X" means Y / "X" is slang for Y / "X" refers to Y
  const p2 = /["'“]([^"'”\n]{2,50})["'”]\s+(?:means|is slang for|stands for|refers to)\s+([^.!?\n]{3,160})/gi;
  for (const m of clean.matchAll(p2)) {
    pushPair(m[1], m[2]);
  }

  return results.slice(0, 3);
}
