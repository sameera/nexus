/**
 * The early-end ruling (epic #1111, story #1118): the lead rules a ticket beyond the destination, and
 * the tickets and fog only it leads to are ruled out with it, in one commit. Promotion carries no
 * ruled decision onto an issue.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { cutOffSet } from "./discovery-choice.js";
import { type Discovery, type Fog, type Ticket } from "./discovery-graph.js";
import { discover, makeDiscovery } from "./discovery-graph.fixtures.js";

function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

const REPO_ROOT: string = path.resolve(import.meta.dirname, "..", "..", "..");
const read = (...p: string[]): string => fs.readFileSync(path.join(REPO_ROOT, ...p), "utf8");
const DISCOVER: string = read("components", "commands", "nxs.discover.md");
const EPIC: string = read("components", "commands", "nxs.epic.md");
const flat = (s: string): string => s.replace(/\s+/g, " ");
const between = (doc: string, from: string, to: string): string => {
    const a: number = doc.indexOf(from);
    expect(a, from).toBeGreaterThan(-1);
    const b: number = doc.indexOf(to, a + from.length);
    return flat(doc.slice(a, b < 0 ? undefined : b));
};

function ticket(nn: string, over: Partial<Ticket> = {}): Ticket {
    return { file: `ticket-${nn}-q.md`, number: nn, title: `Q${nn}?`, status: "open", blockedBy: [], origin: [], claimedBy: "", claimedAt: "", resolvedAt: "", resolvedOn: "", ruled: false, inferred: false, ...over };
}
const f = (nn: string): string => `ticket-${nn}-q.md`;

/** Every node reachable from the destination, never entering a node in `skip`. */
function reachable(d: Discovery, skip: Set<string>, from: string = "destination"): Set<string> {
    const children = new Map<string, string[]>();
    const add = (from: string, to: string): void => void children.set(from, [...(children.get(from) ?? []), to]);
    for (const t of d.tickets) {
        const ps: string[] = [...new Set([...t.blockedBy, ...t.origin])];
        if (ps.length === 0) add("destination", t.file);
        for (const p of ps) add(p, t.file);
    }
    for (const g of d.fog) add(g.off ?? "destination", g.id);
    const seen = new Set<string>([from]);
    const stack: string[] = [from];
    while (stack.length > 0) for (const c of children.get(stack.pop()!) ?? []) if (!skip.has(c) && !seen.has(c)) (seen.add(c), stack.push(c));
    return seen;
}

describe("the cut-off set", () => {
    it("takes open tickets and fog reachable only through the ruled ticket and leaves a ticket another line leads to (1111:G26)", () => {
        const d: Discovery = {
            folder: "x",
            title: "X",
            tickets: [ticket("01"), ticket("02", { origin: [f("01")] }), ticket("03"), ticket("04", { blockedBy: [f("01"), f("03")] }), ticket("05", { origin: [f("02")] })],
            fog: [{ id: "fog-1", text: "a", off: f("02") }, { id: "fog-2", text: "b", off: f("03") }, { id: "fog-3", text: "c", off: undefined }],
            outOfScope: [],
        };
        const cut = cutOffSet(d, f("01"));
        expect(cut.tickets.sort()).toEqual([f("02"), f("05")]);
        expect(cut.fog).toEqual(["fog-1"]);
    });

    it("holds for any generated discovery: cut items lose every path, others keep one (1111:G26)", () => {
        const r = rng(1118);
        for (let round = 0; round < 300; round++) {
            const tickets: Ticket[] = [];
            const n: number = 2 + Math.floor(r() * 10);
            for (let i = 1; i <= n; i++) {
                const earlier: string[] = tickets.map((t) => t.file);
                const nn: string = String(i).padStart(2, "0");
                const status = r() < 0.3 ? "resolved" : "open";
                tickets.push(ticket(nn, { status, ruled: status === "resolved" && r() < 0.3, origin: earlier.filter(() => r() < 0.25), blockedBy: earlier.filter(() => r() < 0.15) }));
            }
            const fog: Fog[] = Array.from({ length: Math.floor(r() * 4) }, (_v, i) => ({ id: `fog-${i + 1}`, text: "x", off: r() < 0.7 ? tickets[Math.floor(r() * n)].file : undefined }));
            const d: Discovery = { folder: "x", title: "X", tickets, fog, outOfScope: [] };
            const open: Ticket[] = tickets.filter((t) => t.status === "open");
            if (open.length === 0) continue;
            const ruled: string = open[Math.floor(r() * open.length)].file;
            const others = new Set<string>(tickets.filter((t) => t.ruled).map((t) => t.file));
            const cut = cutOffSet(d, ruled);
            const without: Set<string> = reachable(d, new Set([...others, ruled]));
            const withR: Set<string> = reachable(d, others);
            const downstream: Set<string> = reachable(d, others, ruled);
            const byFile = new Map(tickets.map((t) => [t.file, t]));
            for (const c of [...cut.tickets, ...cut.fog]) {
                expect(without.has(c)).toBe(false);
                expect(downstream.has(c)).toBe(true);
            }
            for (const c of cut.tickets) expect(byFile.get(c)!.status).toBe("open");
            expect(cut.tickets).not.toContain(ruled);
            for (const t of open) if (t.file !== ruled && !cut.tickets.includes(t.file) && withR.has(t.file)) expect(without.has(t.file)).toBe(true);
        }
    });
});

describe("nexus discover choice --rule", () => {
    it("prints the cut-off set by number and title for a claimable ticket (1111:G24, 1111:G26)", async () => {
        const { root, folder } = makeDiscovery({
            tickets: [{ nn: "01" }, { nn: "02", origin: ["ticket-01-q01.md"] }, { nn: "03" }],
            fog: ["[inferred] Detail {off: ticket-02-q02.md}"],
        });
        const run = await discover(["choice", folder, "--rule", "01"], root);
        expect(run.code).toBe(0);
        const out = JSON.parse(run.stdout) as { ruling: { ticket: { number: string }; tickets: { number: string; title: string }[]; fog: string[] } };
        expect(out.ruling.ticket.number).toBe("01");
        expect(out.ruling.tickets.map((t) => `${t.number} ${t.title}`)).toEqual(["02 Question 02?"]);
        expect(out.ruling.fog).toEqual(["Detail"]);
    });

    it("refuses to rule a ticket that is not claimable, writing nothing (1111:G24)", async () => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }] });
        const before: string = fs.readFileSync(path.join(folder, "ticket-02-q02.md"), "utf8");
        const run = await discover(["choice", folder, "--rule", "02"], root);
        expect(run.code).toBe(1);
        expect(run.stderr).toMatch(/blocked/);
        expect(fs.readFileSync(path.join(folder, "ticket-02-q02.md"), "utf8")).toBe(before);
    });

    it("computes a cut-off set over a discovery with no origin data (1111:G35)", async () => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }] });
        const run = await discover(["choice", folder, "--rule", "01"], root);
        expect(run.code).toBe(0);
        expect(JSON.parse(run.stdout).ruling.tickets.map((t: { number: string }) => t.number)).toEqual(["02"]);
    });
});

describe("/nxs.discover records a ruling", () => {
    const ruling: string = between(DISCOVER, "### Ending a line early", "## Phase R2");

    it("takes a ruling from the choice's answer, or from the resume arguments when no choice is shown (1111:G24, 1111:G30)", () => {
        expect(ruling).toMatch(/rule <nn> out: <reason>/);
        expect(ruling).toMatch(/--resume <folder> <nn> rule: <reason>/);
        expect(ruling).toMatch(/only a claimable ticket/i);
    });

    it("records the ruling as the ticket's resolution with the lead's reason and the ruled mark (1111:G24)", () => {
        expect(ruling).toMatch(/`ruled: true`/);
        expect(ruling).toMatch(/`status: resolved`/);
        expect(ruling).toMatch(/\*\*Why:\*\* <the lead's reason>/);
        expect(ruling).toMatch(/beyond the destination/);
    });

    it("shows the cut-off tickets by number and title before committing (1111:G26)", () => {
        expect(ruling).toMatch(/nexus discover choice <folder> --rule <nn>/);
        expect(ruling).toMatch(/by number and title before/);
    });

    it("rules the cut-off tickets, adds one index line each and moves cut-off fog, all in one commit (1111:G25, 1111:G27)", () => {
        expect(ruling).toMatch(/exactly one line .* per ruled ticket/);
        expect(ruling).toMatch(/Ruled out:/);
        expect(ruling).toMatch(/moves? to `## Out of scope`/);
        expect(ruling).toMatch(/one commit/);
        expect(ruling).toMatch(/no other ticket is resolved/i);
        expect(ruling).toMatch(/reconstructible from the ticket files/);
    });

    it("is made only by the lead, in a session, never by an agent's output (1111:G29)", () => {
        expect(ruling).toMatch(/only the lead/i);
        expect(ruling).toMatch(/never .*agent/i);
    });

    it("never edits the destination (1111:G33)", () => {
        expect(ruling).toMatch(/never edits? .*`## Destination`/);
        expect(flat(DISCOVER)).toMatch(/The destination is immutable/);
    });

    it("keeps the surface sketch drawn inside a ticket as it was (1111:G34)", () => {
        const r2: string = between(DISCOVER, "### Sketch a surface ticket before ruling on it", "## Phase R3");
        expect(r2).toMatch(/two or three ASCII wireframes/);
        expect(r2).toMatch(/Plain ASCII, at most 72 columns/);
        expect(r2).toMatch(/Never write the sketch to a file of its own/);
    });

    it("counts a ruled ticket as resolved at close (1111:G28)", () => {
        expect(between(DISCOVER, "## Phase C0", "## Phase C1")).toMatch(/ruled ticket .*counts as resolved/i);
    });

    it("writes nothing to GitHub, rulings included (1111:G32)", () => {
        expect(flat(DISCOVER)).toMatch(/No GitHub write, ever/);
        expect(ruling).not.toMatch(/gh issue|gh api .*-X/);
    });
});

describe("/nxs.epic --discovery skips ruled tickets", () => {
    it("treats a ruled ticket as resolved in its finished check (1111:G28)", () => {
        expect(flat(EPIC)).toMatch(/A ticket carrying `ruled: true` is resolved for this check/);
    });

    it("copies no ruled decision onto a stub body, a stub gist comment or an epic gist comment (1111:G31)", () => {
        const e: string = flat(EPIC);
        expect(e).toMatch(/never copied into a stub body, a stub gist comment or the epic gist comment/);
        expect(e).toMatch(/all ruled.*\/nxs\.discover --close/);
    });

    it("promotes a discovery started before this change unchanged (1111:G35)", () => {
        expect(flat(EPIC)).toMatch(/A discovery with no `ruled` key on any ticket promotes as before/);
    });
});

describe("the release (1111:G36)", () => {
    it("ships with a version bump and a changelog entry naming /nxs.discover and /nxs.epic", () => {
        const version: string = (JSON.parse(read("package.json")) as { version: string }).version;
        const log: string = read("CHANGELOG.md");
        // The release that shipped the ruling; later entries describe other changes.
        const entry: string = log.slice(log.indexOf("## 1.26.0\n"), log.indexOf("\n## ", log.indexOf("## 1.26.0\n") + 3));
        expect(log.indexOf(`## ${version}\n`)).toBeGreaterThan(-1);
        expect(version).not.toBe("1.25.0");
        expect(entry).toContain("/nxs.discover");
        expect(entry).toContain("/nxs.epic");
    });
});
