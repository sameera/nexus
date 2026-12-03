/**
 * `nexus discover` — the plain, model-free commands `/nxs.discover` runs over its committed store
 * (epic #1111). `graph` draws the whole discovery as one picture file.
 */
import * as path from "node:path";
import { DiscoveryError, drawDiscovery } from "./discovery-graph.js";

export interface DiscoverIo {
    cwd: string;
    stdout: (line: string) => void;
    stderr: (line: string) => void;
    /** The clock a claim's staleness is judged against; the real clock when absent. */
    now?: Date;
}

export const DISCOVER_SUBVERBS: readonly string[] = ["graph"];

export const DISCOVER_USAGE: string = [
    "  nexus discover graph <discovery-folder>",
    "      Draw the whole discovery as one self-contained SVG under the gitignored .nexus/tmp tree, at a",
    "      path that stays the same for the folder, and print that path and nothing else. Runs no model",
    "      and needs no network. A missing folder, an unreadable ticket or an edge naming a ticket that",
    "      does not exist exits 1 with a diagnostic and leaves the previous drawing unchanged.",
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
    io.stderr(`usage:\n${DISCOVER_USAGE}`);
    return 2;
}
