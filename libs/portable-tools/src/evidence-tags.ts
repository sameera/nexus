/**
 * Epic-qualified guarantee tags (epic #1087, D1): the one form the implement instructions ask for
 * and the one form the test check matches. A tag is the epic's issue number, a colon and the
 * guarantee's ID, such as `1087:G3`, and counts only when no letter or digit touches it.
 */

export interface GuaranteeTag {
    epic: number;
    id: string;
}

const TAG: RegExp = /(?<![A-Za-z0-9])([1-9]\d*):(G[1-9]\d*)(?![A-Za-z0-9])/g;

/** The tag a test name carries for guarantee `id` of `epic`. */
export function guaranteeTag(epic: number, id: string): string {
    return `${epic}:${id}`;
}

/** Every epic-qualified tag in a test name, in order. */
export function tagsIn(name: string): GuaranteeTag[] {
    return [...name.matchAll(TAG)].map((m) => ({ epic: Number(m[1]), id: m[2] }));
}

/** Whether a test name carries the tag for guarantee `id` of `epic`; a bare ID never counts. */
export function namesGuarantee(name: string, epic: number, id: string): boolean {
    return tagsIn(name).some((t) => t.epic === epic && t.id === id);
}

/** The naming rule the implement instructions give a build stage built from an approved record (D2). */
export function namingRule(epic: number): string {
    return (
        "Give every guarantee of the record, including those under 'Existing behaviour to preserve', at least one test " +
        `whose name carries the epic-qualified tag ${guaranteeTag(epic, "G<n>")} — the epic's issue number, a colon and the ID, ` +
        `with no letter or digit touching it, such as (${guaranteeTag(epic, "G3")}, ${guaranteeTag(epic, "G5")}). A bare ID such as (G3) does not count. ` +
        "A guarantee about pure logic gets at least one property test, written with the repository's existing test runner " +
        "or property-testing library; add no dependency the repository does not already have."
    );
}
