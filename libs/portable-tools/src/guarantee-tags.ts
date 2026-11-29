/**
 * The epic-qualified guarantee tag (epic #1087, decision record #1092, D1).
 *
 * A named test carries the epic's issue number, a colon and the guarantee's ID, with no spaces,
 * such as `1087:G3`, anywhere in its full name. Guarantee IDs restart at G1 in every record, so a
 * bare ID would credit an old epic's test to a new epic's guarantee: a bare ID never counts. A tag
 * counts only when no letter or digit touches it on either side, so `1087:G30` and `11087:G3` never
 * match `1087:G3`. The implement instructions and every reader of test names share this one form.
 */

/** One epic-qualified tag found in a test name. */
export interface GuaranteeTag {
    epic: number;
    /** The guarantee ID, such as `G3`. */
    id: string;
    /** The tag as written, such as `1087:G3`. */
    tag: string;
}

const TAG = /(?<![A-Za-z0-9])([1-9]\d*):(G[1-9]\d*)(?![A-Za-z0-9])/g;

/** The tag a test for guarantee `id` of epic `epic` carries in its name. */
export function guaranteeTag(epic: number, id: string): string {
    return `${epic}:${id}`;
}

/** Every epic-qualified tag in `name`, in order of appearance. */
export function tagsIn(name: string): GuaranteeTag[] {
    return [...name.matchAll(TAG)].map((m) => ({ epic: Number(m[1]), id: m[2], tag: m[0] }));
}

/** The guarantee IDs `name` carries for epic `epic`, each once, in order of appearance. */
export function guaranteesNamed(name: string, epic: number): string[] {
    return [...new Set(tagsIn(name).filter((t) => t.epic === epic).map((t) => t.id))];
}
