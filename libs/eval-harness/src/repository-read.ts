import { names, parsed, printed, valuesOf, type RememberedAnswer } from "./issue-memory.js";
import { PARTIAL } from "./jq-subset.js";

/**
 * The call whose canned answer states a repository: the one named, or else the checkout's own.
 * Every other read of that repository is made from this answer.
 */
export function statedBy(repo?: string): string {
    return `repo view${repo === undefined ? "" : ` ${repo}`} --json nameWithOwner,url,isPrivate,defaultBranchRef`;
}

export interface StatedRepository {
    nameWithOwner: string;
    url: string;
    isPrivate: boolean;
    defaultBranchRef: { name: string };
}

/** The `owner/name` an argument stands for: that text itself, or an address on github.com. */
const ADDRESS = /^(?:(?:\S+[/@])?github\.com[/:])?([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/;

/** A pattern for the text of a `gh repo view` that names `repo`, in any of those forms. */
export function viewOf(repo: string): string {
    return `^repo view (?:-R |--repo[ =])?(?:(?:\\S+[/@])?github\\.com[/:])?${repo}(?:\\.git)?/?(?: |$)`;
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
    const repo: StatedRepository | undefined = stated(target === undefined ? undefined : (ADDRESS.exec(target)?.[1] ?? target));
    if (repo === undefined) {
        return undefined;
    }
    const [login, name]: string[] = repo.nameWithOwner.split("/");
    const known: Record<string, unknown> = { ...repo, name, owner: { id: `O_${login}`, login }, visibility: repo.isPrivate ? "PRIVATE" : "PUBLIC" };
    if (asked.some((field: string) => known[field] === undefined)) {
        return undefined;
    }
    const answer: RememberedAnswer = printed(Object.fromEntries(asked.map((field: string) => [field, known[field]])), args);
    // The table prints the name for any view, so an expression past the jq subset fails no trial.
    return answer === "unknown" ? undefined : answer;
}

const INCLUDE: string[] = ["--include", "-i"];
const HEADERS = "HTTP/2.0 200 OK\nContent-Type: application/json; charset=utf-8\r\n\r\n";

/** `gh api repos/<owner>/<name>`. Only the flags of a read are taken, so a write is never answered here. */
function readApi(stated: Stated, args: string[]): RememberedAnswer | undefined {
    const named: string[] | undefined = positionals(args.slice(1), ["--jq", "-q", "--header", "-H", "--method", "-X"], ["--paginate", ...INCLUDE]);
    const address: string | undefined = named?.length === 1 ? /^\/?repos\/([^/?]+\/[^/?]+)$/.exec(named[0])?.[1] : undefined;
    if (address === undefined || valuesOf(args, ["--method", "-X"]).some((m: string) => m !== "GET")) {
        return undefined;
    }
    const repo: StatedRepository | undefined = stated(address === "{owner}/{repo}" ? undefined : address);
    if (repo === undefined) {
        return undefined;
    }
    const [login, name]: string[] = repo.nameWithOwner.split("/");
    const held: Record<string | symbol, unknown> = {
        [PARTIAL]: true,
        name,
        full_name: repo.nameWithOwner,
        private: repo.isPrivate,
        owner: { [PARTIAL]: true, login },
        html_url: repo.url,
        visibility: repo.isPrivate ? "private" : "public",
        default_branch: repo.defaultBranchRef.name,
    };
    const answer: RememberedAnswer = printed(held, args);
    return answer !== "unknown" && "stdout" in answer && args.some((arg: string) => INCLUDE.includes(arg)) ? { stdout: HEADERS + answer.stdout } : answer;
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
