/**
 * The resume choice (epic #1111, story #1117): a read-only companion to the graph command lists the
 * claimable tickets, continuing ticket first, and checks a ticket the lead names by number.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runDiscover } from "./discovery-graph-cli.js";

function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

interface T {
    nn: string;
    status?: "open" | "resolved";
    blockedBy?: string[];
    origin?: string[];
    claimedBy?: string;
    claimedAt?: string;
    resolvedAt?: string;
    slug?: string;
}

const NOW = "2026-12-03T12:00:00Z";
const roots: string[] = [];
afterEach(() => {
    for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true });
});

const file = (t: T): string => `ticket-${t.nn}-${t.slug ?? `q${t.nn}`}.md`;

function store(tickets: T[]): string {
    const root: string = fs.mkdtempSync(path.join(os.tmpdir(), "disc-choice-"));
    roots.push(root);
    const folder: string = path.join(root, ".nexus", "discovery", "discover-x-12345678");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "discovery.md"), "---\nstatus: open\n---\n\n# Discovery: X\n\n## Not yet specified\n\n## Out of scope\n");
    const list = (xs?: string[]): string => (xs === undefined || xs.length === 0 ? "none" : `[${xs.join(", ")}]`);
    for (const t of tickets) {
        fs.writeFileSync(
            path.join(folder, file(t)),
            [
                "---",
                `title: "Question ${t.nn}?"`,
                "type: research",
                `status: ${t.status ?? "open"}`,
                `blocked_by: ${list(t.blockedBy)}`,
                `origin: ${list(t.origin)}`,
                `claimed_by: ${t.claimedBy ?? ""}`,
                `claimed_at: ${t.claimedAt ?? ""}`,
                ...(t.resolvedAt === undefined ? [] : [`resolved_at: ${t.resolvedAt}`]),
                "---",
                "",
                "## Question",
                "",
                "[inferred] Which?",
                "",
            ].join("\n"),
        );
    }
    return folder;
}

interface Option {
    number: string;
    title: string;
    file: string;
}
interface Choice {
    ask: boolean;
    claimable: Option[];
    continuing: string | null;
    options: Option[];
    named?: Option;
}

async function choice(folder: string, extra: string[] = []): Promise<{ code: number; out: Choice; stderr: string }> {
    const out: string[] = [];
    const err: string[] = [];
    const code: number = await runDiscover(["choice", folder, ...extra], { cwd: path.dirname(folder), stdout: (l) => out.push(l), stderr: (l) => err.push(l), now: new Date(NOW) });
    return { code, out: out.length === 0 ? ({} as Choice) : (JSON.parse(out.join("\n")) as Choice), stderr: err.join("\n") };
}

function snapshot(folder: string): string {
    return fs
        .readdirSync(folder)
        .sort()
        .map((f: string) => f + fs.readFileSync(path.join(folder, f), "utf8"))
        .join("\n");
}

describe("nexus discover choice", () => {
    it("asks with more than one claimable ticket, labelling each option with its number and title as drawn (1111:G20)", async () => {
        const { code, out } = await choice(store([{ nn: "01" }, { nn: "02" }]));
        expect(code).toBe(0);
        expect(out.ask).toBe(true);
        expect(out.options.map((o) => `${o.number} ${o.title}`)).toEqual(["01 Question 01?", "02 Question 02?"]);
    });

    it("asks nothing with exactly one claimable ticket and offers that one (1111:G20)", async () => {
        const { out } = await choice(store([{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }]));
        expect(out.ask).toBe(false);
        expect(out.options.map((o) => o.file)).toEqual(["ticket-01-q01.md"]);
    });

    it("lists the ticket continuing the last resolved line first (1111:G21)", async () => {
        const { out } = await choice(
            store([
                { nn: "01", status: "resolved", resolvedAt: "2026-12-01T00:00:00Z" },
                { nn: "02", status: "resolved", resolvedAt: "2026-12-02T00:00:00Z" },
                { nn: "03", origin: ["ticket-01-q01.md"] },
                { nn: "04", origin: ["ticket-02-q02.md"] },
                { nn: "05", blockedBy: ["ticket-02-q02.md"] },
            ]),
        );
        expect(out.continuing).toBe("ticket-04-q04.md");
        expect(out.options[0].file).toBe("ticket-04-q04.md");
    });

    it("offers the continuing ticket and the three least explored when more than four are claimable (1111:G22)", async () => {
        const { out } = await choice(
            store([
                { nn: "01", status: "resolved", resolvedAt: "2026-12-01T00:00:00Z" },
                { nn: "02", status: "resolved", resolvedAt: "2026-12-02T00:00:00Z", origin: ["ticket-01-q01.md"] },
                { nn: "03", origin: ["ticket-02-q02.md"] },
                { nn: "04", origin: ["ticket-01-q01.md"] },
                { nn: "05" },
                { nn: "06" },
                { nn: "07", origin: ["ticket-01-q01.md"] },
                { nn: "08" },
            ]),
        );
        expect(out.claimable).toHaveLength(6);
        expect(out.options.map((o) => o.number)).toEqual(["03", "05", "06", "08"]);
    });

    it("keeps the options well formed for any generated discovery (1111:G20, 1111:G21, 1111:G22)", async () => {
        const r = rng(1117);
        for (let round = 0; round < 40; round++) {
            const tickets: T[] = [];
            const n: number = 1 + Math.floor(r() * 10);
            for (let i = 1; i <= n; i++) {
                const earlier: string[] = tickets.map(file);
                tickets.push({
                    nn: String(i).padStart(2, "0"),
                    status: r() < 0.4 ? "resolved" : "open",
                    resolvedAt: `2026-11-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}T00:00:00Z`,
                    origin: earlier.filter(() => r() < 0.25),
                    blockedBy: earlier.filter(() => r() < 0.15),
                    claimedBy: r() < 0.1 ? "someone" : "",
                    claimedAt: r() < 0.5 ? "2026-12-03T11:00:00Z" : "2026-11-01T00:00:00Z",
                });
            }
            const folder: string = store(tickets);
            const before: string = snapshot(folder);
            const { out } = await choice(folder);
            const claimable: string[] = out.claimable.map((o) => o.file);
            expect(out.ask).toBe(claimable.length > 1);
            expect(out.options.length).toBe(Math.min(4, claimable.length));
            expect(new Set(out.options.map((o) => o.file)).size).toBe(out.options.length);
            for (const o of out.options) expect(claimable).toContain(o.file);
            if (out.continuing !== null) {
                expect(claimable).toContain(out.continuing);
                expect(out.options[0].file).toBe(out.continuing);
            }
            expect(snapshot(folder)).toBe(before);
        }
    });

    it("never offers or auto-picks a ticket whose number another ticket shares (1111:G20, 1111:G23)", async () => {
        const many = await choice(store([{ nn: "01" }, { nn: "02", slug: "a" }, { nn: "02", slug: "b" }, { nn: "03" }]));
        expect(many.out.options.map((o) => o.number)).toEqual(["01", "03"]);
        expect(many.out.claimable.map((o) => o.number)).toEqual(["01", "03"]);
        const one = await choice(store([{ nn: "01" }, { nn: "01", slug: "b" }, { nn: "02" }]));
        expect(one.out.ask).toBe(false);
        expect(one.out.options.map((o) => o.number)).toEqual(["02"]);
        const none = await choice(store([{ nn: "01", slug: "a" }, { nn: "01", slug: "b" }]));
        expect(none.out.ask).toBe(false);
        expect(none.out.options).toEqual([]);
    });

    it("offers no shared number in any generated discovery with duplicate numbers (1111:G20, 1111:G23)", async () => {
        const r = rng(2024);
        for (let round = 0; round < 30; round++) {
            const tickets: T[] = [];
            const n: number = 1 + Math.floor(r() * 8);
            for (let i = 1; i <= n; i++) tickets.push({ nn: String(1 + Math.floor(r() * 4)).padStart(2, "0"), slug: `s${i}` });
            const { out } = await choice(store(tickets));
            const counts = new Map<string, number>();
            for (const t of tickets) counts.set(t.nn, (counts.get(t.nn) ?? 0) + 1);
            for (const o of out.options) expect(counts.get(o.number)).toBe(1);
            expect(out.ask).toBe(out.claimable.length > 1);
        }
    });

    it("accepts a claimable ticket the lead names by number even when it is not offered (1111:G22)", async () => {
        const folder: string = store(["01", "02", "03", "04", "05", "06"].map((nn) => ({ nn })));
        const { code, out } = await choice(folder, ["--name", "06"]);
        expect(code).toBe(0);
        expect(out.named?.file).toBe("ticket-06-q06.md");
    });

    it.each([
        ["blocked", [{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }], "02", /blocked.*Question 01\?/],
        ["freshly claimed", [{ nn: "01" }, { nn: "02", claimedBy: "octo", claimedAt: "2026-12-03T11:00:00Z" }], "02", /claimed by octo/],
        ["sharing its number", [{ nn: "01" }, { nn: "02", slug: "a" }, { nn: "02", slug: "b" }], "02", /two tickets|renumber/],
        ["unknown", [{ nn: "01" }], "09", /no ticket/],
        ["resolved", [{ nn: "01", status: "resolved" as const }, { nn: "02" }], "01", /resolved/],
    ])("refuses a named ticket that is %s with the reason and claims nothing (1111:G23)", async (_n: string, tickets: T[], nn: string, reason: RegExp) => {
        const folder: string = store(tickets);
        const before: string = snapshot(folder);
        const { code, stderr } = await choice(folder, ["--name", nn]);
        expect(code).toBe(1);
        expect(stderr).toMatch(reason);
        expect(snapshot(folder)).toBe(before);
    });

    it("writes nothing to GitHub and runs no model (1111:G32)", () => {
        const src: string = fs.readFileSync(path.join(import.meta.dirname, "discovery-choice.ts"), "utf8");
        expect(src).not.toMatch(/child_process|node:https?|fetch\(|\bgh\b/);
    });
});

describe("/nxs.discover's resume choice", () => {
    const DISCOVER: string = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "..", "components", "commands", "nxs.discover.md"), "utf8");
    const R1: string = DISCOVER.slice(DISCOVER.indexOf("## Phase R1"), DISCOVER.indexOf("## Phase R2")).replace(/\s+/g, " ");

    it("asks the lead only with more than one claimable ticket, through the companion view (1111:G20)", () => {
        expect(R1).toContain("nexus discover choice");
        expect(R1).toMatch(/`ask` is `false`.*no question/);
        expect(R1).not.toMatch(/Prefer the one that unblocks the most others/);
    });

    it("refuses a named ticket through the same view, with its reason (1111:G23)", () => {
        expect(R1).toMatch(/--name <nn>/);
        expect(R1).toMatch(/refus/);
    });

    it("records the resolution moment so the next resume finds the last resolved ticket (1111:G21)", () => {
        expect(DISCOVER.slice(DISCOVER.indexOf("## Phase R3"))).toMatch(/resolved_at: <ISO-8601/);
    });
});
