import { names, parsed, printed, valuesOf, type RememberedAnswer } from "./issue-memory.js";
import { PARTIAL } from "./jq-subset.js";

/**
 * The call whose canned answer states a repository: the one named, or else the checkout's own.
 * Every other read of that repository is made from this answer.
 */
export function statedBy(repo?: string): string {
    return `repo view${repo === undefined ? "" : ` ${repo}`} --json nameWithOwner,url,isPrivate`;
}

export interface StatedRepository {
    nameWithOwner: string;
    url: string;
    isPrivate: boolean;
}

/** What the canned table states of a repository; undefined asks for the checkout's own. */
type Stated = (repo: string | undefined) => StatedRepository | undefined;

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

function readView(stated: Stated, args: string[]): RememberedAnswer | undefined {
    const named: string[] | undefined = positionals(args.slice(2), ["--json", "--jq", "-q", "--repo", "-R"], []);
    const asked: string[] = names(args, ["--json"]);
    if (named === undefined || asked.length === 0) {
        return undefined;
    }
    const target: string | undefined = named[0] ?? valuesOf(args, ["--repo", "-R"])[0];
    const repo: StatedRepository | undefined = stated(target?.replace(/^(https:\/\/)?github\.com\//, ""));
    if (repo === undefined) {
        return undefined;
    }
    const known: Record<string, unknown> = { ...repo, visibility: repo.isPrivate ? "PRIVATE" : "PUBLIC" };
    return asked.some((field: string) => known[field] === undefined) ? undefined : printed(Object.fromEntries(asked.map((field: string) => [field, known[field]])), args);
}

/** `gh api repos/<owner>/<name>`. Only the flags of a read are taken, so a write is never answered here. */
function readApi(stated: Stated, args: string[]): RememberedAnswer | undefined {
    const named: string[] | undefined = positionals(args.slice(1), ["--jq", "-q", "--header", "-H", "--method", "-X"], ["--paginate"]);
    const address: string | undefined = named?.length === 1 ? /^\/?repos\/([^/?]+\/[^/?]+)$/.exec(named[0])?.[1] : undefined;
    if (address === undefined || valuesOf(args, ["--method", "-X"]).some((m: string) => m !== "GET")) {
        return undefined;
    }
    const repo: StatedRepository | undefined = stated(address === "{owner}/{repo}" ? undefined : address);
    if (repo === undefined) {
        return undefined;
    }
    return printed({ [PARTIAL]: true, full_name: repo.nameWithOwner, html_url: repo.url, private: repo.isPrivate, visibility: repo.isPrivate ? "private" : "public" }, args);
}

/**
 * The answer to a read of a repository the canned table states, or undefined when the table itself
 * must answer: another repository, a field that is not stated, or a call that may write. `answerTo`
 * gives the table's answer to a call.
 */
export function repositoryRead(args: string[], answerTo: (call: string) => string | undefined): RememberedAnswer | undefined {
    const stated: Stated = (repo) => {
        const found = parsed(answerTo(statedBy(repo))) as StatedRepository | undefined;
        return typeof found?.isPrivate === "boolean" ? found : undefined;
    };
    if (args[0] === "repo" && args[1] === "view") {
        return readView(stated, args);
    }
    return args[0] === "api" ? readApi(stated, args) : undefined;
}
