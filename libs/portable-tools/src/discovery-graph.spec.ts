/**
 * The discovery graph (epic #1111): one drawing of a whole discovery, built by a plain command from
 * the committed discovery store.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runDiscover } from "./discovery-graph-cli.js";

/** A small seeded generator, so the property tests repeat exactly and add no dependency. */
function rng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

interface TicketSpec {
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

function ticketText(t: TicketSpec): string {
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
    title?: string;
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
        `# Discovery: ${spec.title ?? "Thing"}`,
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

export async function draw(spec: StoreSpec, now?: string): Promise<{ svg: string; drawing: string; folder: string; root: string }> {
    const { root, folder } = makeDiscovery(spec);
    const run: Run = await discover(["graph", folder], root, now);
    expect(run.code, run.stderr).toBe(0);
    return { svg: fs.readFileSync(run.stdout.trim(), "utf8"), drawing: run.stdout.trim(), folder, root };
}

/** The x position of a ticket's node, read from the drawing. */
export function nodeX(svg: string, file: string): number {
    const m: RegExpMatchArray | null = svg.match(new RegExp(`<g class="node[^"]*" data-ticket="${file.replace(/\./g, "\\.")}"[^>]*transform="translate\\((\\d+(?:\\.\\d+)?),(\\d+(?:\\.\\d+)?)\\)"`));
    expect(m, `${file} is not drawn`).not.toBeNull();
    return Number(m![1]);
}

export function nodeY(svg: string, file: string): number {
    const m: RegExpMatchArray | null = svg.match(new RegExp(`data-ticket="${file.replace(/\./g, "\\.")}"[^>]*transform="translate\\((\\d+(?:\\.\\d+)?),(\\d+(?:\\.\\d+)?)\\)"`));
    expect(m, `${file} is not drawn`).not.toBeNull();
    return Number(m![2]);
}

function count(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1;
}

describe("nexus discover graph", () => {
    it("writes one drawing and prints its path and nothing else (1111:G2)", async () => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }] });
        const first: Run = await discover(["graph", folder], root);
        const second: Run = await discover(["graph", folder], root);
        expect(first.code).toBe(0);
        expect(first.stdout.split("\n")).toHaveLength(1);
        expect(first.stdout).toBe(second.stdout);
        expect(fs.existsSync(first.stdout)).toBe(true);
        expect(first.stderr).toBe("");
    });

    it("writes the drawing under the gitignored tmp tree, never in the discovery folder (1111:G4)", async () => {
        const { drawing, root, folder } = await draw({ tickets: [{ nn: "01" }] });
        expect(drawing.startsWith(path.join(root, ".nexus", "tmp") + path.sep)).toBe(true);
        expect(fs.readdirSync(folder).some((f: string) => f.endsWith(".svg"))).toBe(false);
        const ignore: string = fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "..", ".gitignore"), "utf8");
        expect(ignore.split("\n")).toContain(".nexus/tmp/");
    });

    it("draws a quoted title whole when it carries a '#' (1111:G1)", async () => {
        const titles: string[] = ["Do we support C#?", "Is #1 first?", "a # b", "Ends with #"];
        const { svg } = await draw({ tickets: titles.map((title: string, i: number) => ({ nn: `0${i + 1}`, title })) });
        for (const title of titles) expect(svg).toContain(title);
    });

    it("keeps every long label inside its box and names it whole on hover", async () => {
        const long: string = "Does the Raiden tab frame each team's web view itself instead of hosting the extension's own backend config";
        const { svg } = await draw({
            title: "Multiple backends in the extension, each one reached through its own connect flow",
            tickets: [{ nn: "01", title: long }],
            fog: ["What happens to a backend's sign-in session when the person disconnects it from the extension"],
        });
        const boxes: string[] = svg.split('class="legend"')[0].match(/<g class="(?:node|fog|destination)[\s\S]*?<\/g>/g)!;
        expect(boxes.length).toBe(3);
        for (const box of boxes) {
            const width: number = Number(box.match(/<rect width="(\d+)"/)![1]);
            const height: number = Number(box.match(/<rect width="\d+" height="(\d+)"/)![1]);
            const visible: string = box.replace(/<title>[\s\S]*?<\/title>/, "");
            for (const m of visible.matchAll(/<(?:text|tspan)[^>]*\sx="(\d+)"[^>]*\sy="(\d+)"[^>]*>([^<]*)</g)) {
                // 12px sans-serif: a generous 7px per character bounds the drawn width.
                expect(Number(m[1]) + m[3].length * 7, m[3]).toBeLessThanOrEqual(width);
                expect(Number(m[2])).toBeLessThanOrEqual(height);
            }
        }
        expect(svg).toContain(`<title>01 ${long} (claimable)</title>`);
    });

    it("draws the destination once at the far left and every ticket exactly once with its number and title (1111:G1)", async () => {
        const { svg } = await draw({
            tickets: [
                { nn: "01", title: "Who reads it?" },
                { nn: "02", title: "Where is it kept?", blockedBy: ["ticket-01-q01.md"] },
                { nn: "03", title: "How is it shared?" },
            ],
        });
        expect(count(svg, 'class="destination"')).toBe(1);
        for (const [file, label] of [["ticket-01-q01.md", "01 Who reads it?"], ["ticket-02-q02.md", "02 Where is it kept?"], ["ticket-03-q03.md", "03 How is it shared?"]]) {
            expect(count(svg, `data-ticket="${file}"`)).toBe(1);
            expect(svg).toContain(label);
        }
        const destX: number = Number(svg.match(/class="destination"[^>]*transform="translate\((\d+)/)![1]);
        for (const f of ["ticket-01-q01.md", "ticket-02-q02.md", "ticket-03-q03.md"]) expect(nodeX(svg, f)).toBeGreaterThan(destX);
    });

    it("draws every ticket exactly once for any generated discovery (1111:G1, 1111:G6, 1111:G7)", async () => {
        const r = rng(1111);
        for (let round = 0; round < 25; round++) {
            const n: number = 1 + Math.floor(r() * 9);
            const tickets: TicketSpec[] = [];
            for (let i = 1; i <= n; i++) {
                const nn: string = String(i).padStart(2, "0");
                const earlier: string[] = tickets.map(ticketFile);
                const blockedBy: string[] = earlier.filter(() => r() < 0.3);
                const origin: string[] = earlier.filter((f: string) => !blockedBy.includes(f) && r() < 0.2);
                tickets.push({ nn, blockedBy, origin, status: r() < 0.4 ? "resolved" : "open" });
            }
            const { svg } = await draw({ tickets });
            for (const t of tickets) {
                expect(count(svg, `data-ticket="${ticketFile(t)}"`)).toBe(1);
                for (const parent of [...(t.blockedBy ?? []), ...(t.origin ?? [])]) {
                    expect(nodeX(svg, ticketFile(t))).toBeGreaterThan(nodeX(svg, parent));
                }
            }
            // Adding a ticket keeps every existing ticket's column order (1111:G7).
            const extra: TicketSpec = { nn: String(n + 1).padStart(2, "0"), blockedBy: tickets.map(ticketFile).filter(() => r() < 0.3) };
            const after = await draw({ tickets: [...tickets, extra] });
            const columnOrder = (s: string): string[] =>
                tickets
                    .map(ticketFile)
                    .sort((a: string, b: string) => nodeX(s, a) - nodeX(s, b) || nodeY(s, a) - nodeY(s, b));
            expect(columnOrder(after.svg)).toEqual(columnOrder(svg));
            for (const t of tickets) expect(nodeX(after.svg, ticketFile(t))).toBe(nodeX(svg, ticketFile(t)));
        }
    });

    it("draws an edge from each ticket a ticket waits on and puts it right of the deeper one (1111:G6)", async () => {
        const { svg } = await draw({
            tickets: [
                { nn: "01" },
                { nn: "02", blockedBy: ["ticket-01-q01.md"] },
                { nn: "03" },
                { nn: "04", blockedBy: ["ticket-02-q02.md", "ticket-03-q03.md"] },
            ],
        });
        expect(svg).toMatch(/class="edge blocking" data-from="ticket-02-q02\.md" data-to="ticket-04-q04\.md"/);
        expect(svg).toMatch(/class="edge blocking" data-from="ticket-03-q03\.md" data-to="ticket-04-q04\.md"/);
        expect(nodeX(svg, "ticket-04-q04.md")).toBeGreaterThan(nodeX(svg, "ticket-02-q02.md"));
    });

    it("draws a discovery started before this change with its blocking edges only (1111:G35)", async () => {
        const { svg } = await draw({ tickets: [{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }] });
        expect(svg).toContain('class="edge blocking"');
        expect(svg).not.toContain('class="edge origin"');
    });

    it("draws two tickets sharing a number as two flagged nodes (1111:G1)", async () => {
        const { svg } = await draw({ tickets: [{ nn: "03", slug: "alpha" }, { nn: "03", slug: "beta" }] });
        expect(count(svg, 'data-ticket="ticket-03-alpha.md"')).toBe(1);
        expect(count(svg, 'data-ticket="ticket-03-beta.md"')).toBe(1);
        expect(count(svg, 'class="duplicate"')).toBe(2);
    });

    it.each([
        ["a missing folder", (folder: string) => fs.rmSync(folder, { recursive: true })],
        ["a ticket with no frontmatter", (folder: string) => fs.writeFileSync(path.join(folder, "ticket-09-bad.md"), "just text\n")],
        ["an edge naming a ticket that does not exist", (folder: string) => fs.writeFileSync(path.join(folder, "ticket-09-bad.md"), ticketText({ nn: "09", blockedBy: ["ticket-77-gone.md"] }))],
    ])("fails on %s with a diagnostic and leaves the previous drawing unchanged (1111:G3)", async (_name: string, damage: (folder: string) => void) => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }] });
        const good: Run = await discover(["graph", folder], root);
        const before: string = fs.readFileSync(good.stdout, "utf8");
        damage(folder);
        const bad: Run = await discover(["graph", folder], root);
        expect(bad.code).not.toBe(0);
        expect(bad.stderr).not.toBe("");
        expect(bad.stdout).toBe("");
        expect(fs.readFileSync(good.stdout, "utf8")).toBe(before);
        expect(fs.readdirSync(path.dirname(good.stdout))).toEqual([path.basename(good.stdout)]);
    });

    it("draws with no network, no model and no GitHub (1111:G5, 1111:G32)", () => {
        const sources: string = ["discovery-graph.ts", "discovery-graph-cli.ts"].map((f: string) => fs.readFileSync(path.join(import.meta.dirname, f), "utf8")).join("\n");
        expect(sources).not.toMatch(/child_process|node:https?|fetch\(|\bgh\b|anthropic|claude/i);
    });

    it("refuses a usage error with exit 2", async () => {
        const run: Run = await discover(["graph"], os.tmpdir());
        expect(run.code).toBe(2);
    });
});

/** The declarations a CSS rule for one selector carries, read from the drawing's style block. */
function rule(svg: string, selector: string): Map<string, string> {
    const style: string = svg.match(/<style>([\s\S]*?)<\/style>/)![1].replace(/@media[^{]*\{([\s\S]*?\})\}/g, "");
    const m: RegExpMatchArray | null = style.match(new RegExp(`(?:^|\\})${selector.replace(/\./g, "\\.")}\\{([^}]*)\\}`));
    expect(m, `no rule for ${selector}`).not.toBeNull();
    return new Map<string, string>(m![1].split(";").filter(Boolean).map((d: string) => d.split(":") as [string, string]));
}

const COLOUR_PROPS: ReadonlySet<string> = new Set<string>(["stroke", "fill", "color"]);

function nodeClass(svg: string, file: string): string {
    return svg.match(new RegExp(`<g class="node ([^"]*)" data-ticket="${file.replace(/\./g, "\\.")}"`))![1];
}

describe("each ticket's state on the graph", () => {
    const NOW = "2026-12-03T12:00:00Z";
    const states: StoreSpec = {
        tickets: [
            { nn: "01", status: "resolved", resolvedAt: "2026-12-01T10:00:00Z" },
            { nn: "02" },
            { nn: "03", blockedBy: ["ticket-04-q04.md"] },
            { nn: "04", claimedBy: "octo-lead", claimedAt: "2026-12-03T09:00:00Z" },
            { nn: "05", status: "resolved", ruled: true, resolvedAt: "2026-11-30T10:00:00Z" },
        ],
    };

    it("draws resolved, claimable, blocked, claimed and ruled tickets each in their own state (1111:G8)", async () => {
        const { svg } = await draw(states, NOW);
        expect(nodeClass(svg, "ticket-01-q01.md")).toContain("resolved");
        expect(nodeClass(svg, "ticket-02-q02.md")).toContain("claimable");
        expect(nodeClass(svg, "ticket-03-q03.md")).toContain("blocked");
        expect(nodeClass(svg, "ticket-04-q04.md")).toContain("claimed");
        expect(nodeClass(svg, "ticket-05-q05.md")).toContain("ruled");
        expect(svg).toMatch(/data-ticket="ticket-04-q04\.md"[\s\S]*?octo-lead[\s\S]*?<\/g>/);
    });

    it("tells every state apart without colour, by fill, outline, dash or strike (1111:G8)", async () => {
        const { svg } = await draw(states, NOW);
        const shapes: string[] = ["resolved", "claimable", "blocked", "claimed", "ruled"].map((s: string) => {
            const decl: Map<string, string> = rule(svg, `.node.${s} rect`);
            const shape: string[] = [...decl].filter(([k]: [string, string]) => !COLOUR_PROPS.has(k)).map(([k, v]: [string, string]) => `${k}:${v}`);
            if (svg.includes(`.node.${s} .strike{`)) shape.push("strike");
            return shape.sort().join(";");
        });
        expect(new Set<string>(shapes).size).toBe(shapes.length);
        expect(svg).toMatch(/data-ticket="ticket-05-q05\.md"[\s\S]*?class="strike"/);
    });

    it("treats a claim older than 24 hours as claimable again", async () => {
        const { svg } = await draw({ tickets: [{ nn: "01", claimedBy: "someone", claimedAt: "2026-12-01T00:00:00Z" }] }, NOW);
        expect(nodeClass(svg, "ticket-01-q01.md")).toContain("claimable");
    });

    it("marks an inferred question and the last resolved ticket (1111:G9)", async () => {
        const { svg } = await draw(
            {
                tickets: [
                    { nn: "01", status: "resolved", resolvedAt: "2026-12-02T10:00:00Z" },
                    { nn: "02", status: "resolved", resolvedAt: "2026-12-01T10:00:00Z" },
                    { nn: "03", inferred: true },
                    { nn: "04" },
                ],
            },
            NOW,
        );
        expect(svg).toMatch(/data-ticket="ticket-03-q03\.md"[\s\S]*?class="inferred"[\s\S]*?<\/g>/);
        expect(svg.match(/data-ticket="ticket-04-q04\.md"[\s\S]*?<\/g>/)![0]).not.toContain('class="inferred"');
        expect(svg.split('class="legend"')[0].match(/class="last-resolved"/g)).toHaveLength(1);
        expect(svg).toMatch(/data-ticket="ticket-01-q01\.md"[^>]*>(?:(?!<\/g>)[\s\S])*class="last-resolved"/);
    });

    it("finds the last resolved ticket in an older discovery by its date, then its number (1111:G9, 1111:G35)", async () => {
        const { svg } = await draw({
            tickets: [
                { nn: "01", status: "resolved", resolvedOn: "2026-11-20" },
                { nn: "02", status: "resolved", resolvedOn: "2026-11-21" },
                { nn: "03", status: "resolved", resolvedOn: "2026-11-21" },
                { nn: "04", status: "resolved", resolvedOn: "2026-11-19" },
            ],
        });
        expect(svg).toMatch(/data-ticket="ticket-03-q03\.md"[^>]*>(?:(?!<\/g>)[\s\S])*class="last-resolved"/);
    });

    it("carries a light and a dark palette for every state (1111:G10)", async () => {
        const { svg } = await draw(states, NOW);
        const style: string = svg.match(/<style>([\s\S]*?)<\/style>/)![1];
        const dark: string = style.match(/@media \(prefers-color-scheme: dark\)\{:root\{([^}]*)\}\}/)![1];
        const light: string = style.match(/^:root\{([^}]*)\}/)![1];
        const names = (block: string): string[] => block.split(";").filter(Boolean).map((d: string) => d.split(":")[0]).sort();
        expect(names(dark)).toEqual(names(light));
        for (const s of ["resolved", "claimable", "blocked", "claimed", "ruled"]) expect(light).toContain(`--${s}:`);
    });

    it("draws a legend naming every state", async () => {
        const { svg } = await draw(states, NOW);
        for (const s of ["resolved", "claimable", "blocked", "claimed", "ruled", "inferred", "last resolved"]) expect(svg.toLowerCase()).toMatch(new RegExp(`class="legend"[\\s\\S]*${s}`));
    });
});

describe("fog and out-of-scope entries on the graph", () => {
    it("attaches a fog entry naming a ticket to that ticket as a dashed node (1111:G11)", async () => {
        const { svg } = await draw({
            tickets: [{ nn: "01" }, { nn: "02", blockedBy: ["ticket-01-q01.md"] }],
            fog: ['[inferred] Whether teams share it {off: ticket-02-q02.md}'],
        });
        expect(svg).toMatch(/<g class="fog"[^>]*data-off="ticket-02-q02\.md"/);
        expect(svg).toMatch(/class="edge fog-edge" data-from="ticket-02-q02\.md" data-to="fog-1"/);
        expect(svg).toContain("Whether teams share it");
        expect(svg).not.toContain("{off:");
        expect(rule(svg, ".fog rect").get("stroke-dasharray")).toBeDefined();
        const fogX: number = Number(svg.match(/<g class="fog"[^>]*transform="translate\((\d+)/)![1]);
        expect(fogX).toBeGreaterThan(nodeX(svg, "ticket-02-q02.md"));
    });

    it("attaches a fog entry naming no ticket to the destination (1111:G12, 1111:G35)", async () => {
        const { svg } = await draw({ tickets: [{ nn: "01" }], fog: ['[asked: "a b c d"] Who pays for it'] });
        expect(svg).toMatch(/class="edge fog-edge" data-from="destination" data-to="fog-1"/);
        expect(svg).toContain("Who pays for it");
    });

    it("lists out-of-scope entries in a box outside the graph with no edges (1111:G13)", async () => {
        const { svg } = await draw({ tickets: [{ nn: "01" }], outOfScope: ["[inferred] Billing", "[inferred] Mobile app"] });
        const box: string = svg.match(/<g class="out-of-scope"[\s\S]*?<\/g>/)![0];
        expect(box).toContain("Billing");
        expect(box).toContain("Mobile app");
        expect(svg).not.toMatch(/data-(?:from|to)="out-of-scope/);
    });

    it("fails closed on a fog entry naming a ticket that does not exist (1111:G3)", async () => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }], fog: ["[inferred] Loose {off: ticket-09-gone.md}"] });
        const run: Run = await discover(["graph", folder], root);
        expect(run.code).toBe(1);
        expect(run.stderr).toMatch(/ticket-09-gone\.md/);
    });
});

describe("origin and blocking edges", () => {
    it("draws an origin edge solid and a blocking edge dashed (1111:G16)", async () => {
        const { svg } = await draw({
            tickets: [{ nn: "01", status: "resolved" }, { nn: "02" }, { nn: "03", origin: ["ticket-01-q01.md"], blockedBy: ["ticket-02-q02.md"] }],
        });
        expect(svg).toMatch(/class="edge origin" data-from="ticket-01-q01\.md" data-to="ticket-03-q03\.md"/);
        expect(svg).toMatch(/class="edge blocking" data-from="ticket-02-q02\.md" data-to="ticket-03-q03\.md"/);
        expect(rule(svg, ".edge.blocking").get("stroke-dasharray")).toBeDefined();
        expect(svg).not.toMatch(/\.edge\.origin\{[^}]*dasharray/);
    });
});

describe("redrawing a discovery", () => {
    it("picks up a ticket pulled from another clone on the next draw (1111:G19)", async () => {
        const { root, folder } = makeDiscovery({ tickets: [{ nn: "01" }] });
        const first: Run = await discover(["graph", folder], root);
        fs.writeFileSync(path.join(folder, "ticket-02-pulled.md"), fs.readFileSync(path.join(folder, "ticket-01-q01.md"), "utf8").replace("Question 01?", "Pulled question?"));
        const second: Run = await discover(["graph", folder], root);
        expect(second.stdout).toBe(first.stdout);
        expect(fs.readFileSync(second.stdout, "utf8")).toContain("02 Pulled question?");
    });
});
