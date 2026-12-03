/**
 * Test fixtures for the discovery store (epic #1111): build a discovery folder and run `nexus discover`.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach } from "vitest";
import { runDiscover } from "./discovery-graph-cli.js";

export interface TicketSpec {
    nn: string;
    slug?: string;
    title?: string;
    status?: "open" | "resolved";
    blockedBy?: string[];
    origin?: string[];
    claimedBy?: string;
    claimedAt?: string;
    resolvedAt?: string;
    resolvedOn?: string;
    ruled?: boolean;
    inferred?: boolean;
    raw?: string;
}

const roots: string[] = [];

afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

export function ticketFile(t: TicketSpec): string {
    return `ticket-${t.nn}-${t.slug ?? `q${t.nn}`}.md`;
}

export function ticketText(t: TicketSpec): string {
    if (t.raw !== undefined) return t.raw;
    const list = (xs: string[] | undefined): string => (xs === undefined || xs.length === 0 ? "none" : `[${xs.join(", ")}]`);
    const lines: string[] = [
        "---",
        `title: "${t.title ?? `Question ${t.nn}?`}"`,
        "type: research",
        `status: ${t.status ?? "open"}`,
        `blocked_by: ${list(t.blockedBy)}`,
    ];
    if (t.origin !== undefined) lines.push(`origin: ${list(t.origin)}`);
    lines.push(`claimed_by: ${t.claimedBy ?? ""}`, `claimed_at: ${t.claimedAt ?? ""}`);
    if (t.resolvedAt !== undefined) lines.push(`resolved_at: ${t.resolvedAt}`);
    if (t.ruled === true) lines.push("ruled: true");
    lines.push("---", "", "## Question", "", `${t.inferred === true ? "[inferred]" : '[asked: "a b c d"]'} Which way?`, "");
    if (t.status === "resolved") {
        lines.push("## Resolution", "", "- **Decided:** yes", "- **Why:** because", `- **Resolved by:** someone on ${t.resolvedOn ?? "2026-11-01"}`, "");
    }
    return lines.join("\n");
}

export interface StoreSpec {
    tickets: TicketSpec[];
    fog?: string[];
    outOfScope?: string[];
}

export function makeDiscovery(spec: StoreSpec): { root: string; folder: string } {
    const root: string = fs.mkdtempSync(path.join(os.tmpdir(), "disc-graph-"));
    roots.push(root);
    const folder: string = path.join(root, ".nexus", "discovery", "discover-thing-0a1b2c3d");
    fs.mkdirSync(folder, { recursive: true });
    const doc: string[] = [
        "---",
        "destination_accepted: 2026-11-01",
        'feature: "Thing"',
        "feature_path: docs/features/thing",
        "status: open",
        "---",
        "",
        "# Discovery: Thing",
        "",
        "## Destination",
        "",
        "This discovery is done when every functional goal of **Thing** can be stated as a backlog stub.",
        "",
        "## Resolved decisions",
        "",
        "<!-- Append-only. One line per resolved ticket, order-insensitive. -->",
        "",
        "## Not yet specified",
        "",
        ...(spec.fog ?? []).map((f: string) => `- ${f}`),
        "",
        "## Out of scope",
        "",
        ...(spec.outOfScope ?? []).map((f: string) => `- ${f}`),
        "",
    ];
    fs.writeFileSync(path.join(folder, "discovery.md"), doc.join("\n"));
    for (const t of spec.tickets) fs.writeFileSync(path.join(folder, ticketFile(t)), ticketText(t));
    return { root, folder };
}

export interface Run {
    code: number;
    stdout: string;
    stderr: string;
}

export async function discover(argv: string[], cwd: string, now?: string): Promise<Run> {
    const out: string[] = [];
    const err: string[] = [];
    const code: number = await runDiscover(argv, { cwd, stdout: (l: string) => out.push(l), stderr: (l: string) => err.push(l), now: now === undefined ? undefined : new Date(now) });
    return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

