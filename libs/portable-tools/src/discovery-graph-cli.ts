/**
 * `nexus discover` — the plain, model-free commands `/nxs.discover` runs over its committed store
 * (epic #1111). `graph` draws the whole discovery as one picture file.
 */
import * as path from "node:path";
import { computeChoice, cutOffSet, namedTicket, type Choice, type CutOff } from "./discovery-choice.js";
import { DiscoveryError, drawDiscovery, readDiscovery, type Discovery } from "./discovery-graph.js";

export interface DiscoverIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
    /** The clock a claim's staleness is judged against; the real clock when absent. */
    now?: Date;
}

export const DISCOVER_SUBVERBS: readonly string[] = ["graph", "choice"];

export const DISCOVER_USAGE: string = [
    "  nexus discover graph <discovery-folder>",
    "      Draw the whole discovery as one self-contained SVG under the gitignored .nexus/tmp tree, at a",
    "      path that stays the same for the folder, and print that path and nothing else. Runs no model",
    "      and needs no network. A missing folder, an unreadable ticket or an edge naming a ticket that",
    "      does not exist exits 1 with a diagnostic and leaves the previous drawing unchanged.",
    "  nexus discover choice <discovery-folder> [--name <nn> | --rule <nn>]",
    "      Read-only. Print the resume choice as { ask, claimable, continuing, options[, named] }: ask is",
    "      true with more than one claimable ticket; options holds at most four, the ticket continuing the",
    "      last resolved line first, then the least explored. --name checks one ticket the lead named and",
    "      exits 1 with the reason when it is blocked, freshly claimed, resolved, unknown or shares its",
    "      number. --rule checks the same and adds ruling: { ticket, tickets, fog }, the open tickets and",
    "      fog entries reachable only through that ticket, which a ruling beyond the destination cuts off.",
    "      Writes nothing.",
].join("\n");

function fail(io: DiscoverIo, e: unknown): number {
    if (e instanceof DiscoveryError) {
        io.stderr(`discover ${e.problem}: ${e.message}`);
        return 1;
    }
    throw e;
}

export async function runDiscover(argv: string[], io: DiscoverIo): Promise<number> {
    const [verb, ...rest] = argv;
    const now: Date = io.now ?? new Date();
    if (verb === "graph") {
        if (rest.length !== 1) {
            io.stderr(`usage:\n${DISCOVER_USAGE}`);
            return 2;
        }
        try {
            io.stdout(drawDiscovery(path.resolve(io.cwd, rest[0]), now));
            return 0;
        } catch (e) {
            return fail(io, e);
        }
    }
    if (verb === "choice") {
        const ruleAt: number = rest.indexOf("--rule");
        const nameAt: number = ruleAt >= 0 ? ruleAt : rest.indexOf("--name");
        const name: string | undefined = nameAt < 0 ? undefined : rest[nameAt + 1];
        const positional: string[] = rest.filter((_a: string, i: number) => nameAt < 0 || (i !== nameAt && i !== nameAt + 1));
        if (positional.length !== 1 || (nameAt >= 0 && name === undefined) || (ruleAt >= 0 && rest.includes("--name"))) {
            io.stderr(`usage:\n${DISCOVER_USAGE}`);
            return 2;
        }
        try {
            const d: Discovery = readDiscovery(path.resolve(io.cwd, positional[0]));
            const out: Choice & { named?: unknown; ruling?: unknown } = computeChoice(d, now);
            if (name !== undefined) {
                const t = namedTicket(d, name, now);
                out.named = { number: t.number, title: t.title, file: t.file };
                if (ruleAt >= 0) {
                    const cut: CutOff = cutOffSet(d, t.file);
                    out.ruling = {
                        ticket: out.named,
                        tickets: d.tickets.filter((x) => cut.tickets.includes(x.file)).map((x) => ({ number: x.number, title: x.title, file: x.file })),
                        fog: d.fog.filter((g) => cut.fog.includes(g.id)).map((g) => g.text),
                    };
                }
            }
            io.stdout(JSON.stringify(out, null, 2));
            return 0;
        } catch (e) {
            return fail(io, e);
        }
    }
    io.stderr(`usage:\n${DISCOVER_USAGE}`);
    return 2;
}
