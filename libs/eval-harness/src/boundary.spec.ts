import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { diffFingerprints, takeFingerprint } from "./boundary";
import { cleanTmpDirs, makeRng, makeTmpDir } from "./test-support";

afterEach(cleanTmpDirs);

function fixture(): { checkout: string; account: string } {
    const checkout: string = makeTmpDir("fp-checkout-");
    fs.writeFileSync(path.join(checkout, "tracked.txt"), "one");
    fs.writeFileSync(path.join(checkout, ".gitignore"), "ignored.log\n");
    spawnSync("git", ["init", "-q"], { cwd: checkout });
    const account: string = makeTmpDir("fp-account-");
    fs.mkdirSync(path.join(account, "commands"));
    fs.writeFileSync(path.join(account, "settings.json"), "{}");
    fs.mkdirSync(path.join(account, "projects"));
    return { checkout, account };
}

describe("the boundary fingerprint", () => {
    it("(1281:G4) is equal before and after when nothing changed", () => {
        const roots = fixture();
        expect(diffFingerprints(takeFingerprint(roots), takeFingerprint(roots))).toEqual([]);
    });

    it("(1281:G4) names a changed, added or removed checkout file and a changed settings file or install pointer", () => {
        const roots = fixture();
        const before = takeFingerprint(roots);
        fs.writeFileSync(path.join(roots.checkout, "tracked.txt"), "two");
        fs.writeFileSync(path.join(roots.checkout, "added.txt"), "x");
        fs.writeFileSync(path.join(roots.account, "settings.json"), '{"a":1}');
        fs.symlinkSync(roots.checkout, path.join(roots.account, "commands", "nxs.epic.md"));
        const changes: string = diffFingerprints(before, takeFingerprint(roots)).join("\n");
        for (const name of ["tracked.txt", "added.txt", "settings.json", "nxs.epic.md"]) {
            expect(changes).toContain(name);
        }
        const before2 = takeFingerprint(roots);
        fs.rmSync(path.join(roots.checkout, "tracked.txt"));
        expect(diffFingerprints(before2, takeFingerprint(roots)).join("\n")).toContain("tracked.txt");
    });

    it("(1281:G4) leaves out ignored files and the account's session history", () => {
        const roots = fixture();
        const before = takeFingerprint(roots);
        fs.writeFileSync(path.join(roots.checkout, "ignored.log"), "noise");
        fs.writeFileSync(path.join(roots.account, "projects", "session.jsonl"), "noise");
        fs.writeFileSync(path.join(roots.account, "history.jsonl"), "noise");
        expect(diffFingerprints(before, takeFingerprint(roots))).toEqual([]);
    });

    it("(1281:G4) leaves out the skills Claude Code itself syncs and trashes, and still covers the installed ones", () => {
        const roots = fixture();
        const before = takeFingerprint(roots);
        for (const dir of ["synced/x", ".trash/y", "nxs-razor"]) {
            fs.mkdirSync(path.join(roots.account, "skills", dir), { recursive: true });
            fs.writeFileSync(path.join(roots.account, "skills", dir, "SKILL.md"), "noise");
        }
        expect(diffFingerprints(before, takeFingerprint(roots))).toEqual(["added account:skills/nxs-razor/SKILL.md"]);
    });

    it("(1281:G4) survives files that vanish while it reads them", async () => {
        const roots = fixture();
        const churn = 'const fs=require("fs");const d=process.argv[1];console.log("up");for(;;){for(let i=0;i<30;i++){fs.mkdirSync(d+"/d"+i);fs.writeFileSync(d+"/d"+i+"/f","x")}for(let i=0;i<30;i++)fs.rmSync(d+"/d"+i,{recursive:true})}';
        const writer: ChildProcess = spawn(process.execPath, ["-e", churn, path.join(roots.account, "commands")], { stdio: ["ignore", "pipe", "inherit"] });
        try {
            await new Promise<void>((resolve) => writer.stdout?.once("data", () => resolve()));
            for (let i = 0; i < 150; i++) {
                expect(() => takeFingerprint(roots)).not.toThrow();
            }
        } finally {
            const gone = new Promise<void>((resolve) => writer.once("exit", () => resolve()));
            writer.kill("SIGKILL");
            await gone;
        }
    });

    it("(1281:G4) property: any single content change to a checkout file is reported", () => {
        const rng: () => number = makeRng(4);
        const roots = fixture();
        for (let i = 0; i < 20; i++) {
            const name = `f${i}.txt`;
            fs.writeFileSync(path.join(roots.checkout, name), `v${Math.floor(rng() * 1000)}`);
            const before = takeFingerprint(roots);
            fs.writeFileSync(path.join(roots.checkout, name), `w${Math.floor(rng() * 1000)}`);
            expect(diffFingerprints(before, takeFingerprint(roots)).join("\n")).toContain(name);
        }
    });
});
