/**
 * `nexus record-serves` — the serves check (epic #1096, story #1203; decisions D1, D2 and D3).
 *
 * When an epic's criteria carry IDs, every guarantee of a drafted decision record ends with a
 * serves statement naming the criteria it serves, or saying it serves none. Before the record is
 * created or updated, the stage runs this command: it reads the epic's stories from GitHub as they
 * stand now, counts the record's own pending story changes as applied, and reports every guarantee
 * whose statement is missing, malformed or cites a criterion that is not live.
 *
 * The command writes nothing: no file, and no issue. It exits 1 with each fault named when filing
 * must stop, and when a story cannot be read, because unread is not "no criteria".
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { resolvePublishingKey } from "@nexus/delivery-config/resolve";
import { commitmentsIn, type Commitment, type UnreadableCommitment } from "@nexus/scope-razor/amendments";
import { recordFormat } from "@nexus/scope-razor/record";
import { applyPendingChanges, epicCarriesIds, isCitingRecord, servesFindings, type PendingChange, type ServesFinding } from "@nexus/scope-razor/serves";
import { defaultRunner, type Runner } from "@nexus/workspace/run";

export interface ServesIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
}

const USAGE: string = "usage: nexus record-serves --draft <path> --epic <epic.md> [--approved <path>] [--root <dir>]";

/** The story issue numbers an epic document lists under `### Story #<n>:` headings. */
function storyNumbers(epic: string): number[] {
    return [...epic.matchAll(/^###[ \t]+Story[ \t]+#(\d+)[ \t]*:/gm)].map((m: RegExpMatchArray) => Number(m[1]));
}

export async function runRecordServes(argv: string[], io: ServesIo, run: Runner = defaultRunner): Promise<number> {
    const args: Map<string, string> = new Map();
    for (let i = 0; i < argv.length; i += 2) {
        const flag: string = argv[i];
        if (!["--draft", "--epic", "--approved", "--root"].includes(flag) || argv[i + 1] === undefined || argv[i + 1] === "") {
            io.stderr(flag.startsWith("--") && !["--draft", "--epic", "--approved", "--root"].includes(flag) ? `unknown argument for record-serves: ${flag}\n${USAGE}` : USAGE);
            return 2;
        }
        args.set(flag, argv[i + 1]);
    }
    const draftPath: string | undefined = args.get("--draft");
    const epicPath: string | undefined = args.get("--epic");
    if (draftPath === undefined || epicPath === undefined) {
        io.stderr(USAGE);
        return 2;
    }
    const root: string = path.resolve(io.cwd, args.get("--root") ?? ".");
    const read = (p: string): string | undefined => {
        try {
            return fs.readFileSync(path.resolve(io.cwd, p), "utf8");
        } catch {
            return undefined;
        }
    };
    const draft: string | undefined = read(draftPath);
    const epic: string | undefined = read(epicPath);
    if (draft === undefined || epic === undefined) {
        io.stderr(`record-serves: cannot read ${draft === undefined ? draftPath : epicPath}`);
        return 1;
    }
    const skip = (reason: string): number => {
        io.stdout(JSON.stringify({ command: "record-serves", applies: false, reason, findings: [] }, null, 2));
        return 0;
    };

    // A revision of a record approved with no serves statements adds none, and the check does not apply.
    const approvedPath: string | undefined = args.get("--approved");
    if (approvedPath !== undefined) {
        const approved: string | undefined = read(approvedPath);
        if (approved === undefined) {
            io.stderr(`record-serves: cannot read ${approvedPath}`);
            return 1;
        }
        if (!isCitingRecord(approved)) return skip("the approved record was filed without serves statements");
    }
    if (recordFormat(draft) !== "new") return skip("the draft is not in the approval-first format");

    const commitments: Array<Commitment | UnreadableCommitment> = commitmentsIn(draft);
    const unreadable: UnreadableCommitment[] = commitments.filter((c): c is UnreadableCommitment => c.problem !== undefined);
    if (unreadable.length > 0) {
        for (const u of unreadable) io.stderr(`record-serves commitment-unreadable: ${u.decision} (${draftPath}:${u.line}): ${u.problem}`);
        return 1;
    }

    const repo: string = resolvePublishingKey(root, "story-repo") || resolvePublishingKey(root, "epic-repo");
    const stories: Map<number, string> = new Map();
    for (const story of storyNumbers(epic)) {
        const r = run("gh", ["api", `repos/${repo === "" ? "{owner}/{repo}" : repo}/issues/${story}`], { cwd: root });
        let body: string | undefined;
        if (r.status === 0) {
            try {
                const doc: unknown = JSON.parse(r.stdout);
                const raw: unknown = doc !== null && typeof doc === "object" ? (doc as Record<string, unknown>)["body"] : undefined;
                body = typeof raw === "string" ? raw : r.stdout.trim() === "" ? undefined : "";
            } catch {
                body = undefined;
            }
        }
        if (body === undefined) {
            io.stderr(`record-serves story-unreadable: story ${story} cannot be read (${r.stderr.trim() || "no usable answer from gh"}), so the guarantees' criteria cannot be checked; nothing is filed`);
            return 1;
        }
        const changes: PendingChange[] = (commitments as Commitment[])
            .filter((c: Commitment) => c.issue === story && c.old !== undefined && c.new !== undefined && !/^unresolved\b/i.test(c.recorded))
            .map((c: Commitment) => ({ story, old: c.old as string, new: c.new as string }));
        stories.set(story, applyPendingChanges(body, changes));
    }

    if (!epicCarriesIds(stories)) return skip("no criterion of the epic carries an ID");
    const findings: ServesFinding[] = servesFindings(draft, stories);
    io.stdout(JSON.stringify({ command: "record-serves", applies: true, stories: [...stories.keys()], findings }, null, 2));
    if (findings.length === 0) return 0;
    for (const f of findings) io.stderr(`record-serves ${draftPath}:${f.line}: ${f.message}`);
    return 1;
}
