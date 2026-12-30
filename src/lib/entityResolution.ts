import type { Entity, InvestigationCase } from '../types/investigation.ts';
import { norm } from './scav.ts';

export interface CrossCaseAppearance {
  caseId: string;
  caseTitle: string;
  caseStatus: InvestigationCase['status'];
  entityId: string;
  entityName: string;
  entityType: Entity['type'];
  edgeCount: number;
  docCount: number;
  relations: string[];
}

export interface CrossCaseEntityMatch {
  canonicalKey: string;
  displayName: string;
  entityType: Entity['type'];
  variants: string[];
  caseAppearances: CrossCaseAppearance[];
  totalCases: number;
  totalEdges: number;
}

const CORP_SUFFIX_RE =
  /\s+\b(?:incorporated|inc|corporation|corp|limited|ltd|llc|llp|lp|plc|pty|gmbh|ag|sa|co|company|holdings|group|partners|associates)\b$/i;

/**
 * Normalizes entity names and strips trailing legal/corporate suffixes so
 * variants like "Acme Corp" and "Acme Incorporated" resolve together across cases.
 */
export function normalizeEntityKey(raw: string): string {
  let cleaned = norm(raw);
  if (!cleaned) return '';
  let prev = '';
  while (cleaned !== prev) {
    prev = cleaned;
    const next = cleaned.replace(CORP_SUFFIX_RE, '').trim();
    if (next.length >= 2) {
      cleaned = next;
    }
  }
  return cleaned;
}

export function findCrossCaseEntities(
  cases: InvestigationCase[]
): CrossCaseEntityMatch[] {
  const byKey = new Map<
    string,
    {
      displayName: string;
      entityType: Entity['type'];
      variants: Set<string>;
      perCase: Map<string, CrossCaseAppearance>;
    }
  >();

  // Index aliases across all cases so alias matches resolve into the same bucket
  const aliasToKey = new Map<string, string>();
  for (const c of cases) {
    for (const ent of c.entities || []) {
      const primaryKey = normalizeEntityKey(ent.name);
      if (!primaryKey || primaryKey.length < 3) continue;
      if (!aliasToKey.has(primaryKey)) aliasToKey.set(primaryKey, primaryKey);
      for (const alias of ent.aliases || []) {
        const ak = normalizeEntityKey(alias);
        if (ak.length >= 3 && !aliasToKey.has(ak)) {
          aliasToKey.set(ak, primaryKey);
        }
      }
    }
  }

  for (const c of cases) {
    for (const ent of c.entities || []) {
      const rawKey = normalizeEntityKey(ent.name);
      if (!rawKey || rawKey.length < 3) continue;

      let resolvedKey = aliasToKey.get(rawKey) || rawKey;
      if (resolvedKey === rawKey) {
        for (const alias of ent.aliases || []) {
          const ak = normalizeEntityKey(alias);
          if (ak && aliasToKey.has(ak)) {
            resolvedKey = aliasToKey.get(ak)!;
            break;
          }
        }
      }

      const matchingEdges = (c.edges || []).filter(
        (e) => e.from === ent.id || e.to === ent.id
      );
      const relations = Array.from(new Set(matchingEdges.map((e) => e.rel)));

      let bucket = byKey.get(resolvedKey);
      if (!bucket) {
        bucket = {
          displayName: ent.name,
          entityType: ent.type,
          variants: new Set([ent.name]),
          perCase: new Map(),
        };
        byKey.set(resolvedKey, bucket);
      } else {
        if (ent.name.length > bucket.displayName.length) {
          bucket.displayName = ent.name;
        }
        bucket.variants.add(ent.name);
      }
      for (const alias of ent.aliases || []) {
        if (alias.trim()) bucket.variants.add(alias.trim());
      }

      const existingApp = bucket.perCase.get(c.id);
      if (existingApp) {
        existingApp.edgeCount += matchingEdges.length;
        existingApp.docCount = Math.max(existingApp.docCount, ent.docs?.length || 0);
        existingApp.relations = Array.from(new Set([...existingApp.relations, ...relations]));
      } else {
        bucket.perCase.set(c.id, {
          caseId: c.id,
          caseTitle: c.title,
          caseStatus: c.status,
          entityId: ent.id,
          entityName: ent.name,
          entityType: ent.type,
          edgeCount: matchingEdges.length,
          docCount: ent.docs?.length || 0,
          relations,
        });
      }
    }
  }

  const results: CrossCaseEntityMatch[] = [];
  for (const [canonicalKey, bucket] of byKey.entries()) {
    const caseAppearances = Array.from(bucket.perCase.values());
    if (caseAppearances.length < 2) continue;
    const totalEdges = caseAppearances.reduce((sum, a) => sum + a.edgeCount, 0);
    results.push({
      canonicalKey,
      displayName: bucket.displayName,
      entityType: bucket.entityType,
      variants: Array.from(bucket.variants),
      caseAppearances,
      totalCases: caseAppearances.length,
      totalEdges,
    });
  }

  return results.sort(
    (a, b) =>
      b.totalCases - a.totalCases ||
      b.totalEdges - a.totalEdges ||
      a.displayName.localeCompare(b.displayName)
  );
}
