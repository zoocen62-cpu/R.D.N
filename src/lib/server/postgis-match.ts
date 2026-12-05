import { decodeRoadId } from "../spatial-id";

export type SpatialCandidate = {
  id: number; from: number; to: number; distance: number; angle: number | null; along: number;
  length: number; name: string | null; kind: number; route_name: string | null; facility: number | null;
};
export type SpatialSample = { group: number; meters: number; candidates: SpatialCandidate[] };
type Ranked = SpatialCandidate & { cost: number; nameMatch: boolean; nameConflict: boolean; structureMatch: boolean };
const facilityKinds = [0, 3, 4, 1, 2];
const standardName = (value: string | null) => (value ?? "").replace(/\s+/gu, "").toLowerCase();

function transition(a: SpatialCandidate, b: SpatialCandidate) {
  if (a.id === b.id && b.along >= a.along - 5) return 0;
  if (a.to === b.from && a.id !== b.id) return a.length - a.along + b.along <= 55 ? 2 : 16;
  return 28;
}

function candidates(sample: SpatialSample) {
  return sample.candidates.flatMap((row): Ranked[] => {
    const expected = row.facility == null ? undefined : facilityKinds[row.facility];
    if ((expected !== undefined && row.kind !== expected) || (row.angle !== null && row.angle > 75)) return [];
    const a = standardName(row.route_name), b = standardName(row.name);
    const nameMatch = Boolean(a && a === b), nameConflict = Boolean(a && b && a !== b);
    const structureMatch = expected !== undefined && expected !== 0 && row.kind === expected;
    const cost = row.distance * .65 + (row.angle === null ? 16 : row.angle * .27)
      - 9 * Number(nameMatch) + 10 * Number(nameConflict) - 7 * Number(structureMatch);
    return [{ ...row, cost, nameMatch, nameConflict, structureMatch }];
  }).sort((a,b) => a.cost - b.cost || a.id - b.id).slice(0,10);
}

export function matchSpatialSamples(samples: SpatialSample[]) {
  const options = samples.map(candidates);
  const matches = samples.map(({ group, meters }, i) => {
    const same = (j: number) => samples[j]?.group === group ? options[j] : [];
    const previous = same(i - 1), following = same(i + 1);
    const ranked = options[i].map((candidate) => {
      const before = previous.length ? Math.min(...previous.map((item) => transition(item,candidate) + (item.cost-previous[0].cost)*.5)) : 0;
      const after = following.length ? Math.min(...following.map((item) => transition(candidate,item) + (item.cost-following[0].cost)*.5)) : 0;
      return { candidate, before, after, score: candidate.cost + before + after };
    }).sort((a,b) => a.score-b.score || a.candidate.id-b.candidate.id);
    const first = ranked[0];
    if (!first) return { group, meters, status: "unconfirmed" as const, candidate: null };
    const c = first.candidate;
    const verified = Boolean(previous.length || following.length) && first.before <= 8 && first.after <= 8
      && c.angle !== null && c.angle <= 35 && c.distance <= 18 && !c.nameConflict && (c.nameMatch || c.structureMatch)
      && (!ranked[1] || ranked[1].score-first.score >= 10);
    return { group, meters, status: verified ? "verified" as const : "uncertain" as const, candidate: c };
  });
  const downgrade = new Set<number>();
  for (let i=1; i<matches.length; i++) {
    const a = matches[i-1], b = matches[i];
    if (a.group === b.group && a.status === "verified" && b.status === "verified" && a.candidate && b.candidate
      && transition(a.candidate,b.candidate) >= 16) {
      downgrade.add(i-1);
      downgrade.add(i);
    }
  }
  return matches.map((row,i) => ({ ...row, status: downgrade.has(i) ? "uncertain" as const : row.status,
    sourceId: row.candidate ? decodeRoadId(row.candidate.id) : null }));
}
