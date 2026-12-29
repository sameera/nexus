/**
 * The pinned address the renderer answers about: the whole commit-pinned address a team's
 * link template produced, parsed into the store, the commit and the path inside it. The
 * renderer defines no address form of its own (decision record #653).
 */
import { type RefusalKind } from "./refusal.js";

export interface PinnedAddress {
    readonly store: string;
    readonly commit: string;
    readonly path: string;
}

export type ParseResult =
    | { readonly ok: true; readonly address: PinnedAddress }
    | { readonly ok: false; readonly refusal: RefusalKind };

/** The host the pinned address form belongs to. */
const STORE_HOST = "github.com";
const FULL_COMMIT = /^[0-9a-f]{40}$|^[0-9a-f]{64}$/;
const HTML_PAGE = /\.html?$/i;

/** An owner or a repository as GitHub names one, and never a dot segment. */
const NAME = /^(?!\.{1,2}$)[A-Za-z0-9_.-]+$/;

/**
 * Whether a decoded segment is one name. A separator or a dot segment that was hidden behind an
 * escape would move the request to another repository after the store was checked.
 */
function isOneName(segment: string): boolean {
    return segment !== "" && segment !== "." && segment !== ".." && !/[/\\]/.test(segment);
}

export function parsePinnedAddress(value: string): ParseResult {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return { ok: false, refusal: "no-address" };
    }
    if (url.protocol !== "https:" || url.hostname !== STORE_HOST) {
        return { ok: false, refusal: "no-address" };
    }

    const segments = url.pathname.split("/").filter((segment) => segment.length > 0);
    const [owner, repo, marker, ref, ...rest] = segments;
    if (marker !== "blob" || owner === undefined || repo === undefined || ref === undefined) {
        return { ok: false, refusal: "no-address" };
    }
    if (!NAME.test(owner) || !NAME.test(repo)) return { ok: false, refusal: "no-address" };
    if (rest.length === 0) return { ok: false, refusal: "no-address" };

    if (!FULL_COMMIT.test(ref)) return { ok: false, refusal: "unpinned-reference" };

    let names: string[];
    try {
        names = rest.map(decodeURIComponent);
    } catch {
        return { ok: false, refusal: "no-address" };
    }
    if (!names.every(isOneName)) return { ok: false, refusal: "no-address" };

    const path = names.join("/");
    if (!HTML_PAGE.test(path)) return { ok: false, refusal: "not-html" };

    return { ok: true, address: { store: `${owner}/${repo}`, commit: ref, path } };
}
