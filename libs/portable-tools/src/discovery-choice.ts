/**
 * The resume choice's companion view (epic #1111, D8, D12). Read-only arithmetic over the store:
 * which tickets are claimable, which one continues the last resolved line, and which sit in the
 * least-explored regions. The session asks the question; this module only computes it, so the
 * options are the same on every run.
 */
import { DiscoveryError, lastResolved, parents, ticketState, type Discovery, type Ticket } from "./discovery-graph.js";

export interface ChoiceOption {
    number: string;
    title: string;
    file: string;
}

export interface Choice {
    /** True when more than one ticket is claimable and the lead picks. */
    ask: boolean;
    claimable: ChoiceOption[];
    /** The claimable ticket naming the last resolved ticket by an origin or blocking edge. */
    continuing: string | null;
    /** At most four: the continuing ticket first, then the least explored. */
    options: ChoiceOption[];
}

export const MAX_OPTIONS: number = 4;

const option = (t: Ticket): ChoiceOption => ({ number: t.number, title: t.title, file: t.file });

function byNum(a: Ticket, b: Ticket): number {
    return Number(a.number) - Number(b.number) || (a.file < b.file ? -1 : 1);
}

/** The number of resolved tickets upstream of a ticket, through origin and blocking edges. */
export function explorationDepth(d: Discovery, t: Ticket): number {
    const byFile = new Map<string, Ticket>(d.tickets.map((x: Ticket) => [x.file, x]));
    const seen = new Set<string>();
    const stack: string[] = parents(t);
    while (stack.length > 0) {
        const f: string = stack.pop()!;
        if (seen.has(f)) continue;
        seen.add(f);
        stack.push(...parents(byFile.get(f)!));
    }
    return [...seen].filter((f: string) => byFile.get(f)!.status === "resolved").length;
}

export function claimableTickets(d: Discovery, now: Date): Ticket[] {
    return d.tickets.filter((t: Ticket) => ticketState(d, t, now) === "claimable").sort(byNum);
}

export function computeChoice(d: Discovery, now: Date): Choice {
    // A ticket whose number another ticket shares cannot be chosen (D12), so it is never offered.
    const shared = (t: Ticket): boolean => d.tickets.some((x: Ticket) => x !== t && Number(x.number) === Number(t.number));
    const claimable: Ticket[] = claimableTickets(d, now).filter((t: Ticket) => !shared(t));
    const last: Ticket | undefined = lastResolved(d);
    const continuing: Ticket | undefined = last === undefined ? undefined : claimable.find((t: Ticket) => parents(t).includes(last.file));
    const depth = new Map<string, number>(claimable.map((t: Ticket) => [t.file, explorationDepth(d, t)]));
    const rest: Ticket[] = claimable.filter((t: Ticket) => t !== continuing).sort((a: Ticket, b: Ticket) => depth.get(a.file)! - depth.get(b.file)! || byNum(a, b));
    const ordered: Ticket[] = continuing === undefined ? rest : [continuing, ...rest];
    return {
        ask: claimable.length > 1,
        claimable: claimable.map(option),
        continuing: continuing?.file ?? null,
        options: ordered.slice(0, MAX_OPTIONS).map(option),
    };
}

/** A ticket the lead names by number or file name, or a refusal naming why it cannot be worked. */
export function namedTicket(d: Discovery, name: string, now: Date): Ticket {
    const key: string = name.replace(/^#/, "").trim();
    const matches: Ticket[] = d.tickets.filter((t: Ticket) => t.file === key || t.number === key || Number(t.number) === Number(key));
    if (matches.length === 0) throw new DiscoveryError("refused", `there is no ticket ${key} in this discovery`);
    if (matches.length > 1) throw new DiscoveryError("refused", `two tickets share the number ${key} (${matches.map((t: Ticket) => t.title).join(" / ")}); renumber one before choosing it`);
    const t: Ticket = matches[0];
    const state = ticketState(d, t, now);
    if (state === "resolved" || state === "ruled") throw new DiscoveryError("refused", `${t.number} ${t.title} is already resolved`);
    if (state === "blocked") {
        const byFile = new Map<string, Ticket>(d.tickets.map((x: Ticket) => [x.file, x]));
        const open: string[] = t.blockedBy.filter((b: string) => byFile.get(b)!.status !== "resolved").map((b: string) => `${byFile.get(b)!.number} ${byFile.get(b)!.title}`);
        throw new DiscoveryError("refused", `${t.number} ${t.title} is blocked by ${open.join(", ")}`);
    }
    if (state === "claimed") throw new DiscoveryError("refused", `${t.number} ${t.title} is claimed by ${t.claimedBy} since ${t.claimedAt}`);
    return t;
}

export interface CutOff {
    /** Open tickets every path from the destination reaches only through the ruled ticket. */
    tickets: string[];
    /** Fog entry ids reached the same way. */
    fog: string[];
}

/**
 * The cut-off set of a ruling (D9): the open tickets and fog entries that every path from the
 * destination reaches only through the ruled ticket, counting origin edges, blocking edges and fog
 * anchors, and ignoring tickets already ruled.
 */
export function cutOffSet(d: Discovery, ruledFile: string): CutOff {
    const children = new Map<string, string[]>();
    const add = (from: string, to: string): void => void children.set(from, [...(children.get(from) ?? []), to]);
    for (const t of d.tickets) {
        const ps: string[] = parents(t);
        if (ps.length === 0) add("destination", t.file);
        for (const p of ps) add(p, t.file);
    }
    for (const g of d.fog) add(g.off ?? "destination", g.id);
    const ruled = new Set<string>(d.tickets.filter((t: Ticket) => t.ruled && t.file !== ruledFile).map((t: Ticket) => t.file));
    const walk = (from: string, skip: Set<string>): Set<string> => {
        const seen = new Set<string>([from]);
        const stack: string[] = [from];
        while (stack.length > 0) {
            for (const c of children.get(stack.pop()!) ?? []) {
                if (skip.has(c) || seen.has(c)) continue;
                seen.add(c);
                stack.push(c);
            }
        }
        return seen;
    };
    const without: Set<string> = walk("destination", new Set<string>([...ruled, ruledFile]));
    const through: Set<string> = walk(ruledFile, ruled);
    const open = new Set<string>(d.tickets.filter((t: Ticket) => t.status === "open").map((t: Ticket) => t.file));
    const cut: string[] = [...through].filter((n: string) => n !== ruledFile && !without.has(n));
    return {
        tickets: cut.filter((n: string) => open.has(n)).sort(),
        fog: d.fog.map((g) => g.id).filter((id: string) => cut.includes(id)),
    };
}
