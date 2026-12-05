/**
 * The discovery graph (epic #1111, decision record #1119): one drawing of a whole discovery.
 *
 * A plain reader of the committed discovery store. It runs no model, needs no network and writes to
 * GitHub nothing. The drawing is derived, never decision content, so it lives under the gitignored
 * tmp tree and is rebuilt in full on every run (D1). Any input it cannot read stops it before the
 * drawing is touched (D2), because a picture that silently drops a ticket is worse than none.
 */
import * as fs from "node:fs";
import * as path from "node:path";

/** A failure the command reports as one diagnostic line and a non-zero exit. */
export class DiscoveryError extends Error {
    constructor(
        readonly problem: string,
        message: string,
    ) {
        super(message);
    }
}

export interface Ticket {
    /** The ticket's file name, which is unique where its number may not be (D6, D12). */
    file: string;
    /** The two-digit number from the file name. */
    number: string;
    title: string;
    status: "open" | "resolved";
    blockedBy: string[];
    /** The resolutions that made the question statable; empty when the ticket records none. */
    origin: string[];
    claimedBy: string;
    claimedAt: string;
    /** The ISO-8601 moment the ticket was resolved; empty on tickets resolved before it was recorded. */
    resolvedAt: string;
    /** The day on the resolution's "Resolved by" line, the fallback for older tickets. */
    resolvedOn: string;
    /** The resolution is an early-end ruling: the ticket lies beyond the destination (D9). */
    ruled: boolean;
    /** The question carries the `[inferred]` provenance label. */
    inferred: boolean;
}

/** A "Not yet specified" entry: a suspicion not yet statable, optionally hung off one ticket (D5). */
export interface Fog {
    /** `fog-<n>`, the entry's position in the section, 1-based. */
    id: string;
    text: string;
    /** The ticket file it hangs off, or undefined when it attaches to the destination. */
    off: string | undefined;
}

export interface Discovery {
    folder: string;
    title: string;
    tickets: Ticket[];
    fog: Fog[];
    outOfScope: string[];
}

/** The fog anchor: a trailing `{off: ticket-<nn>-<slug>.md}` tag, after the entry's label and text. */
export const FOG_ANCHOR: RegExp = /\s*\{off:\s*([^}\s]+)\s*\}\s*$/;

/** An entry's words as a reader sees them: no provenance label, no anchor tag. */
function plainEntry(line: string): string {
    return line
        .replace(/^\s*[-*]\s+/, "")
        .replace(FOG_ANCHOR, "")
        .replace(/`?\[(?:inferred|asked:\s*"[^"]*")\]`?/g, "")
        .trim();
}

function bulletsOf(lines: string[]): string[] {
    return lines.filter((l: string) => /^\s*[-*]\s+\S/.test(l) && !/^\s*[-*]\s+<.*>\s*$/.test(l));
}

const TICKET_FILE: RegExp = /^ticket-(\d{2,})-[^/]*\.md$/;

/** The frontmatter of a store file as flat key/value strings, or undefined when there is none. */
export function frontmatter(text: string): Map<string, string> | undefined {
    const lines: string[] = text.split(/\r?\n/);
    if (lines[0]?.trim() !== "---") return undefined;
    const end: number = lines.indexOf("---", 1);
    if (end < 0) return undefined;
    const fields = new Map<string, string>();
    for (const line of lines.slice(1, end)) {
        const m: RegExpMatchArray | null = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
        if (m === null) continue;
        const quoted: RegExpMatchArray | null = m[2].match(/^("[^"]*"|'[^']*')(?:\s+#.*)?\s*$/);
        const value: string = quoted !== null ? quoted[1] : m[2].replace(/(?:^|\s+)#.*$/, "").trim();
        fields.set(m[1], unquote(value));
    }
    return fields;
}

function unquote(value: string): string {
    const m: RegExpMatchArray | null = value.match(/^"(.*)"$|^'(.*)'$/);
    return m === null ? value : (m[1] ?? m[2]);
}

/** A `[a, b]` or `none` list of ticket file names, the form `blocked_by` already uses. */
export function fileList(value: string | undefined): string[] {
    if (value === undefined) return [];
    const v: string = value.trim();
    if (v === "" || v === "none" || v === "[]") return [];
    return v
        .replace(/^\[|\]$/g, "")
        .split(",")
        .map((s: string) => unquote(s.trim()))
        .filter((s: string) => s !== "" && s !== "none");
}

/** The lines of one `## <heading>` section of a markdown document. */
export function sectionLines(text: string, heading: string): string[] {
    const lines: string[] = text.split(/\r?\n/);
    const start: number = lines.findIndex((l: string) => l.trim() === `## ${heading}`);
    if (start < 0) return [];
    const out: string[] = [];
    for (const line of lines.slice(start + 1)) {
        if (/^## /.test(line)) break;
        out.push(line);
    }
    return out;
}

export function readTicket(folder: string, file: string): Ticket {
    let text: string;
    try {
        text = fs.readFileSync(path.join(folder, file), "utf8");
    } catch {
        throw new DiscoveryError("unreadable-ticket", `${file} cannot be read`);
    }
    const fields: Map<string, string> | undefined = frontmatter(text);
    if (fields === undefined) throw new DiscoveryError("unreadable-ticket", `${file} has no frontmatter`);
    const title: string | undefined = fields.get("title");
    const status: string | undefined = fields.get("status");
    if (title === undefined || title === "") throw new DiscoveryError("unreadable-ticket", `${file} has no title`);
    if (status !== "open" && status !== "resolved") throw new DiscoveryError("unreadable-ticket", `${file} has status '${status ?? ""}', expected open or resolved`);
    return {
        file,
        number: file.match(TICKET_FILE)![1],
        title,
        status,
        blockedBy: fileList(fields.get("blocked_by")),
        origin: fileList(fields.get("origin")),
        claimedBy: fields.get("claimed_by") ?? "",
        claimedAt: fields.get("claimed_at") ?? "",
        resolvedAt: fields.get("resolved_at") ?? "",
        resolvedOn: text.match(/\*\*Resolved by:\*\*.*?\bon (\d{4}-\d{2}-\d{2})/)?.[1] ?? "",
        ruled: fields.get("ruled") === "true",
        inferred: sectionLines(text, "Question").some((l: string) => /\[inferred\]/.test(l)),
    };
}

/** Read a discovery folder whole, or throw: a missing folder, an unreadable ticket or a dangling edge. */
export function readDiscovery(folder: string): Discovery {
    const docPath: string = path.join(folder, "discovery.md");
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) throw new DiscoveryError("missing-folder", `${folder} is not a directory`);
    let doc: string;
    try {
        doc = fs.readFileSync(docPath, "utf8");
    } catch {
        throw new DiscoveryError("missing-discovery-doc", `${docPath} cannot be read`);
    }
    if (frontmatter(doc) === undefined) throw new DiscoveryError("missing-discovery-doc", `${docPath} has no frontmatter`);
    const title: string = doc.match(/^# Discovery:\s*(.+)$/m)?.[1].trim() ?? path.basename(folder);
    const tickets: Ticket[] = fs
        .readdirSync(folder)
        .filter((f: string) => TICKET_FILE.test(f))
        .sort()
        .map((f: string) => readTicket(folder, f));
    const files = new Set<string>(tickets.map((t: Ticket) => t.file));
    for (const t of tickets) {
        for (const ref of [...t.blockedBy, ...t.origin]) {
            if (!files.has(ref)) throw new DiscoveryError("dangling-edge", `${t.file} names ${ref}, which is not a ticket in this discovery`);
        }
    }
    const fog: Fog[] = bulletsOf(sectionLines(doc, "Not yet specified")).map((line: string, i: number) => {
        const off: string | undefined = line.match(FOG_ANCHOR)?.[1];
        if (off !== undefined && !files.has(off)) throw new DiscoveryError("dangling-edge", `a "Not yet specified" entry names ${off}, which is not a ticket in this discovery`);
        return { id: `fog-${i + 1}`, text: plainEntry(line), off };
    });
    const outOfScope: string[] = bulletsOf(sectionLines(doc, "Out of scope")).map(plainEntry);
    return { folder, title, tickets, fog, outOfScope };
}

/** The tickets a ticket waits on or came from: every edge that places it in a later column. */
export function parents(t: Ticket): string[] {
    return [...new Set<string>([...t.blockedBy, ...t.origin])];
}

/**
 * Longest-path layering (D3). The destination is layer 0; a ticket sits one layer past the deepest
 * ticket it names. A cycle cannot be drawn left to right, so it is reported, not guessed around.
 */
export function layers(d: Discovery): Map<string, number> {
    const byFile = new Map<string, Ticket>(d.tickets.map((t: Ticket) => [t.file, t]));
    const layer = new Map<string, number>();
    const visiting = new Set<string>();
    const visit = (file: string): number => {
        const known: number | undefined = layer.get(file);
        if (known !== undefined) return known;
        if (visiting.has(file)) throw new DiscoveryError("cycle", `${file} waits on itself through its edges`);
        visiting.add(file);
        const deepest: number = Math.max(0, ...parents(byFile.get(file)!).map(visit));
        visiting.delete(file);
        layer.set(file, deepest + 1);
        return deepest + 1;
    };
    for (const t of d.tickets) visit(t.file);
    return layer;
}

/** Number order within a column, file name breaking a tie, so a new ticket never reorders a column (D3). */
export function byNumber(a: Ticket, b: Ticket): number {
    return Number(a.number) - Number(b.number) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0);
}

export function duplicateNumbers(d: Discovery): Set<string> {
    const seen = new Map<string, number>();
    for (const t of d.tickets) seen.set(t.number, (seen.get(t.number) ?? 0) + 1);
    return new Set<string>([...seen].filter(([, n]: [string, number]) => n > 1).map(([nn]: [string, number]) => nn));
}

/** A claim older than this is stale, and its ticket can be taken over. */
export const STALE_CLAIM_MS: number = 24 * 60 * 60 * 1000;

export type TicketState = "resolved" | "ruled" | "claimed" | "blocked" | "claimable";

function claimIsFresh(t: Ticket, now: Date): boolean {
    if (t.claimedBy === "") return false;
    const at: number = Date.parse(t.claimedAt);
    return Number.isNaN(at) || now.getTime() - at < STALE_CLAIM_MS;
}

/** A ticket's state as the resume claim rules read it: open, every blocker resolved, unclaimed or stale. */
export function ticketState(d: Discovery, t: Ticket, now: Date): TicketState {
    if (t.status === "resolved") return t.ruled ? "ruled" : "resolved";
    const byFile = new Map<string, Ticket>(d.tickets.map((x: Ticket) => [x.file, x]));
    if (t.blockedBy.some((b: string) => byFile.get(b)?.status !== "resolved")) return "blocked";
    if (claimIsFresh(t, now)) return "claimed";
    return "claimable";
}

/**
 * The ticket with the newest resolution: by its recorded moment, then for older tickets by the day on
 * its Resolved-by line, then by the highest number.
 */
export function lastResolved(d: Discovery): Ticket | undefined {
    const resolved: Ticket[] = d.tickets.filter((t: Ticket) => t.status === "resolved");
    const key = (t: Ticket): [number, string, number, string] => [Date.parse(t.resolvedAt) || 0, t.resolvedOn, Number(t.number), t.file];
    return resolved.sort((a: Ticket, b: Ticket) => {
        const [ka, kb] = [key(a), key(b)];
        for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? 1 : -1;
        return 0;
    })[0];
}

/** Where the drawing of a discovery folder lives: the gitignored tmp tree beside its `.nexus` store. */
export function drawingPath(folder: string): string {
    const abs: string = path.resolve(folder);
    let dir: string = path.dirname(abs);
    while (path.basename(dir) !== ".nexus") {
        const up: string = path.dirname(dir);
        if (up === dir) throw new DiscoveryError("not-a-discovery-folder", `${folder} is not inside a .nexus store`);
        dir = up;
    }
    return path.join(dir, "tmp", "discovery-graph", `${path.basename(abs)}.svg`);
}

/** Write the drawing whole by rename, so a failure never leaves a half-written picture (D1, D2). */
export function writeDrawing(target: string, svg: string): void {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temp: string = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(temp, svg);
    fs.renameSync(temp, target);
}

// --- rendering --------------------------------------------------------------------------------

export const COLUMN: number = 280;
export const ROW: number = 76;
const NODE_W: number = 230;
const NODE_H: number = 56;
const MARGIN: number = 24;
/** A safe upper bound on one character's width at the drawing's 12px sans-serif. */
const CHAR_W: number = 7;
const LINE_H: number = 15;

/** Break a label into at most `maxLines` lines that fit `width` pixels, ending the last in an ellipsis when cut. */
function wrapLabel(text: string, width: number, maxLines: number): string[] {
    const max: number = Math.max(1, Math.floor(width / CHAR_W));
    const lines: string[] = [];
    let line: string = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
        let rest: string = word;
        while (rest.length > 0) {
            const joined: string = line === "" ? rest : `${line} ${rest}`;
            if (joined.length <= max) {
                line = joined;
                rest = "";
            } else if (line !== "") {
                lines.push(line);
                line = "";
            } else {
                lines.push(rest.slice(0, max));
                rest = rest.slice(max);
            }
        }
    }
    if (line !== "") lines.push(line);
    if (lines.length <= maxLines) return lines;
    const kept: string[] = lines.slice(0, maxLines);
    const last: string = kept[maxLines - 1];
    kept[maxLines - 1] = `${last.length < max ? last : last.slice(0, max - 1).trimEnd()}\u2026`;
    return kept;
}

/** A label drawn as wrapped lines inside a box, its first baseline at `y`. */
function labelText(text: string, x: number, y: number, maxLines: number): string {
    const lines: string[] = wrapLabel(text, NODE_W - x * 2, maxLines);
    const top: number = maxLines > 1 && lines.length === 1 ? y + Math.round(LINE_H / 2) : y;
    return lines.map((l: string, i: number) => `<text x="${x}" y="${top + i * LINE_H}">${escapeXml(l)}</text>`).join("");
}

export function escapeXml(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface Placed {
    x: number;
    y: number;
}

export interface RenderInput {
    discovery: Discovery;
    now: Date;
}

export function renderSvg(input: RenderInput): string {
    const d: Discovery = input.discovery;
    const layer: Map<string, number> = layers(d);
    const dupes: Set<string> = duplicateNumbers(d);
    const last: Ticket | undefined = lastResolved(d);
    const columns = new Map<number, Ticket[]>();
    for (const t of d.tickets) {
        const l: number = layer.get(t.file)!;
        columns.set(l, [...(columns.get(l) ?? []), t]);
    }
    const place = new Map<string, Placed>();
    let rows: number = 1;
    for (const [l, ts] of columns) {
        ts.sort(byNumber).forEach((t: Ticket, i: number) => place.set(t.file, { x: MARGIN + l * COLUMN, y: MARGIN + i * ROW }));
        rows = Math.max(rows, ts.length);
    }
    const fogAt = new Map<string, Placed>();
    for (const f of d.fog) {
        const l: number = f.off === undefined ? 1 : layer.get(f.off)! + 1;
        const used: number = (columns.get(l)?.length ?? 0) + [...fogAt.values()].filter((p: Placed) => p.x === MARGIN + l * COLUMN).length;
        fogAt.set(f.id, { x: MARGIN + l * COLUMN, y: MARGIN + used * ROW });
        layer.set(f.id, l);
        rows = Math.max(rows, used + 1);
    }
    const dest: Placed = { x: MARGIN, y: MARGIN };
    const width: number = Math.max(MARGIN * 2 + (Math.max(0, ...layer.values()) + 1) * COLUMN, LEGEND.length * 120 + MARGIN * 2);
    const scopeH: number = d.outOfScope.length === 0 ? 0 : 30 + d.outOfScope.length * 16;
    const scopeY: number = MARGIN + rows * ROW + 10;
    const legendY: number = scopeY + scopeH + (scopeH === 0 ? 0 : 10);
    const height: number = legendY + ROW + MARGIN;

    const edge = (cls: string, from: string, fromAt: Placed, to: string, toAt: Placed): string =>
        `<path class="edge ${cls}" data-from="${escapeXml(from)}" data-to="${escapeXml(to)}" d="M${fromAt.x + NODE_W},${fromAt.y + NODE_H / 2} C${fromAt.x + NODE_W + 30},${fromAt.y + NODE_H / 2} ${toAt.x - 30},${toAt.y + NODE_H / 2} ${toAt.x},${toAt.y + NODE_H / 2}"/>`;

    const edges: string[] = [];
    for (const t of d.tickets) {
        const at: Placed = place.get(t.file)!;
        if (parents(t).length === 0) edges.push(edge("root", "destination", dest, t.file, at));
        for (const o of t.origin) edges.push(edge("origin", o, place.get(o)!, t.file, at));
        for (const b of t.blockedBy) if (!t.origin.includes(b)) edges.push(edge("blocking", b, place.get(b)!, t.file, at));
    }

    for (const f of d.fog) edges.push(edge("fog-edge", f.off ?? "destination", f.off === undefined ? dest : place.get(f.off)!, f.id, fogAt.get(f.id)!));
    const fogNodes: string[] = d.fog.map((f: Fog) => {
        const at: Placed = fogAt.get(f.id)!;
        return `<g class="fog" data-fog="${f.id}"${f.off === undefined ? "" : ` data-off="${escapeXml(f.off)}"`} transform="translate(${at.x},${at.y})"><rect width="${NODE_W}" height="${NODE_H}" rx="16"/>${labelText(f.text, 12, 24, 2)}<title>Not yet specified: ${escapeXml(f.text)}</title></g>`;
    });
    const scopeBox: string =
        d.outOfScope.length === 0
            ? ""
            : `<g class="out-of-scope" transform="translate(${MARGIN},${scopeY})"><rect width="${width - MARGIN * 2}" height="${scopeH}" rx="4"/><text x="10" y="18" font-weight="bold">Out of scope</text>${d.outOfScope
                  .map((o: string, i: number) => `<text x="16" y="${36 + i * 16}">\u2022 ${escapeXml(o)}</text>`)
                  .join("")}</g>`;
    const nodes: string[] = d.tickets.map((t: Ticket) => {
        const at: Placed = place.get(t.file)!;
        const label: string = escapeXml(`${t.number} ${t.title}`);
        const flag: string = dupes.has(t.number) ? `<text class="duplicate" x="${NODE_W - 6}" y="14" text-anchor="end">duplicate number</text>` : "";
        const state: TicketState = ticketState(d, t, input.now);
        const marks: string[] = [];
        if (state === "ruled") marks.push(`<line class="strike" x1="6" y1="${NODE_H / 2}" x2="${NODE_W - 6}" y2="${NODE_H / 2}"/>`);
        if (state === "claimed") marks.push(`<text class="owner" x="10" y="${NODE_H - 6}">claimed by ${escapeXml(t.claimedBy)}</text>`);
        if (t.inferred) marks.push(`<text class="inferred" x="${NODE_W - 8}" y="${NODE_H - 6}" text-anchor="end">? inferred</text>`);
        if (last?.file === t.file) marks.push(`<text class="last-resolved" x="-4" y="-4">\u2605 last resolved</text>`);
        return `<g class="node ${state}" data-ticket="${escapeXml(t.file)}" transform="translate(${at.x},${at.y})"><rect width="${NODE_W}" height="${NODE_H}" rx="6"/>${labelText(`${t.number} ${t.title}`, 10, state === "claimed" || t.inferred ? 18 : 24, 2)}${marks.join("")}${flag}<title>${label} (${state})</title></g>`;
    });

    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif" font-size="12">`,
        `<title>Discovery: ${escapeXml(d.title)}</title>`,
        `<style>${STYLE}</style>`,
        `<rect class="canvas" width="100%" height="100%"/>`,
        ...edges,
        `<g class="destination" transform="translate(${dest.x},${dest.y})"><rect width="${NODE_W}" height="${NODE_H}" rx="22"/>${labelText(`Destination: ${d.title}`, 14, 24, 2)}<title>Destination: ${escapeXml(d.title)}</title></g>`,
        ...nodes,
        ...fogNodes,
        scopeBox,
        legend(legendY),
        `</svg>`,
        "",
    ].join("\n");
}

/** The legend: one sample per state and mark, drawn with the same classes the nodes use. */
const LEGEND: readonly [string, string][] = [
    ["resolved", "resolved"],
    ["claimable", "open, claimable"],
    ["blocked", "open, blocked"],
    ["claimed", "claimed"],
    ["ruled", "ruled beyond destination"],
    ["inferred", "? inferred question"],
    ["last-resolved", "\u2605 last resolved"],
];

function legend(y: number): string {
    const items: string[] = LEGEND.map(([cls, text]: [string, string], i: number) => {
        const x: number = MARGIN + i * 120;
        if (cls === "inferred" || cls === "last-resolved") return `<text class="${cls}" x="${x}" y="${y + 16}">${text}</text>`;
        const strike: string = cls === "ruled" ? `<line class="strike" x1="2" y1="9" x2="22" y2="9"/>` : "";
        return `<g class="node ${cls}" transform="translate(${x},${y})"><rect width="24" height="18" rx="3"/>${strike}<text x="30" y="13">${text}</text></g>`;
    });
    return `<g class="legend">${items.join("")}</g>`;
}

const STYLE: string = [
    ":root{--bg:#ffffff;--fg:#1f2328;--edge:#57606a;--node:#f6f8fa;--warn:#bc4c00;--resolved:#1a7f37;--claimable:#0969da;--blocked:#6e7781;--claimed:#8250df;--ruled:#9a6700}",
    "@media (prefers-color-scheme: dark){:root{--bg:#0d1117;--fg:#e6edf3;--edge:#8b949e;--node:#161b22;--warn:#f0883e;--resolved:#3fb950;--claimable:#58a6ff;--blocked:#8b949e;--claimed:#bc8cff;--ruled:#d29922}}",
    ".canvas{fill:var(--bg)}",
    "text{fill:var(--fg)}",
    ".edge{fill:none;stroke:var(--edge);stroke-width:1.5}",
    ".node rect,.destination rect{fill:var(--node);stroke:var(--fg);stroke-width:1.5}",
    ".duplicate{fill:var(--warn);font-weight:bold;font-size:10px}",
    ".node.resolved rect{fill:var(--resolved);stroke:var(--resolved);fill-opacity:0.35;stroke-width:1.5}",
    ".node.claimable rect{fill:var(--bg);stroke:var(--claimable);stroke-width:3}",
    ".node.blocked rect{fill:var(--bg);stroke:var(--blocked);stroke-width:1.5;stroke-dasharray:6 4}",
    ".node.claimed rect{fill:var(--bg);stroke:var(--claimed);stroke-width:2;stroke-dasharray:2 2}",
    ".node.ruled rect{fill:var(--ruled);stroke:var(--ruled);fill-opacity:0.2;stroke-width:1}",
    ".node.ruled .strike{stroke:var(--fg);stroke-width:1.5}",
    ".fog rect{fill:none;stroke:var(--edge);stroke-width:1.5;stroke-dasharray:4 3}",
    ".edge.blocking{stroke-dasharray:6 4}",
    ".edge.fog-edge{stroke-dasharray:1 3}",
    ".out-of-scope rect{fill:var(--node);stroke:var(--edge);stroke-width:1}",
    ".owner{font-size:10px;font-style:italic}",
    ".inferred{font-size:10px;font-weight:bold}",
    ".last-resolved{font-size:11px;font-weight:bold;fill:var(--warn)}",
].join("");

/** Read the folder, draw it, write it by rename and return the drawing's path. */
export function drawDiscovery(folder: string, now: Date = new Date()): string {
    const target: string = drawingPath(folder);
    const svg: string = renderSvg({ discovery: readDiscovery(folder), now });
    writeDrawing(target, svg);
    return target;
}
