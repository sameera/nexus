import { names, parsed, printed, valuesOf, type RememberedAnswer } from "./issue-memory.js";
import { PARTIAL } from "./jq-subset.js";

/** The call whose canned answer states the issues repository; every other read of it is made from that answer. */
export const REPOSITORY_STATED_BY = "repo view --json nameWithOwner,url,isPrivate";

export interface StatedRepository {
    nameWithOwner: string;
    url: string;
    isPrivate: boolean;
}

/** The arguments that are not flags, or undefined when a flag is not one of those named. */
function positionals(args: string[], valued: string[], bare: string[]): string[] | undefined {
    const found: string[] = [];
    for (let i = 0; i < args.length; i++) {
        const arg: string = args[i];
        if (valued.includes(arg)) {
            i++;
        } else if (!arg.startsWith("-")) {
            found.push(arg);
        } else if (!bare.includes(arg) && !valued.some((flag: string) => flag.startsWith("--") && arg.startsWith(`${flag}=`))) {
            return undefined;
        }
    }
    return found;
}

function readView(repo: StatedRepository, args: string[]): RememberedAnswer | undefined {
    const named: string[] | undefined = positionals(args.slice(2), ["--json", "--jq", "-q", "--repo", "-R"], []);
    const asked: string[] = names(args, ["--json"]);
    const target: string | undefined = named?.[0] ?? valuesOf(args, ["--repo", "-R"])[0];
    if (named === undefined || asked.length === 0 || (target !== undefined && target.replace(/^(https:\/\/)?github\.com\//, "") !== repo.nameWithOwner)) {
        return undefined;
    }
    const known: Record<string, unknown> = { ...repo, visibility: repo.isPrivate ? "PRIVATE" : "PUBLIC" };
    return asked.some((field: string) => known[field] === undefined) ? undefined : printed(Object.fromEntries(asked.map((field: string) => [field, known[field]])), args);
}

/** `gh api repos/<owner>/<name>`. Only the flags of a read are taken, so a write is never answered here. */
function readApi(repo: StatedRepository, args: string[]): RememberedAnswer | undefined {
    const named: string[] | undefined = positionals(args.slice(1), ["--jq", "-q", "--header", "-H", "--method", "-X"], ["--paginate"]);
    const address: string | undefined = named?.length === 1 ? /^\/?repos\/([^/?]+\/[^/?]+)$/.exec(named[0])?.[1] : undefined;
    if (address === undefined || ![repo.nameWithOwner, "{owner}/{repo}"].includes(address) || valuesOf(args, ["--method", "-X"]).some((m: string) => m !== "GET")) {
        return undefined;
    }
    return printed({ [PARTIAL]: true, full_name: repo.nameWithOwner, html_url: repo.url, private: repo.isPrivate, visibility: repo.isPrivate ? "private" : "public" }, args);
}

/**
 * The answer to a read of the issues repository itself, or undefined when the canned table must
 * answer: another repository, a field that is not stated, or a call that may write.
 */
export function repositoryRead(args: string[], stated: () => string | undefined): RememberedAnswer | undefined {
    const view: boolean = args[0] === "repo" && args[1] === "view";
    if (!view && args[0] !== "api") {
        return undefined;
    }
    const repo = parsed(stated()) as StatedRepository | undefined;
    if (typeof repo?.isPrivate !== "boolean") {
        return undefined;
    }
    return view ? readView(repo, args) : readApi(repo, args);
}
