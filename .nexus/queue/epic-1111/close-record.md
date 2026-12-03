---
title: "Close Record: The lead sees a discovery as one graph and picks the next decision"
epic: "#1111"
feature: "Pre-Epic Discovery"
date: 2026-12-03
nexus_version: 1.26.0
analyze: ran 2026-12-03 @ 45797957daf328c6bcca8f217492ac224e0938b0
record: "#1119"
record_hash: 3fe27d63ff94e19f393cd12038aa4ea3090bbbaf1caa72a18457fa53da7f0cbd
range:
  - repo: sameera/nexus
    pr: 1120
    base: 87a9dd6b8764c625481aeb0b7a6987110a412457
    head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1
story_ranges:
  - story: "#1112"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1113"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1114"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1115"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1116"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1117"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
  - story: "#1118"
    ranges:
      - { repo: sameera/nexus, pr: 1120, base: 87a9dd6b8764c625481aeb0b7a6987110a412457, head: 4d8a69fbede467c885bf84a24db83a0b2833d3a1 }
landed_check:
  - story: "#1112"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1113"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1114"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1115"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1116"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1117"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
  - story: "#1118"
    result: unchanged
    prs:
      - { repo: sameera/nexus, pr: 1120, result: unchanged }
---

# Close Record: The lead sees a discovery as one graph and picks the next decision

## Key Decisions

- **D1 — One self-contained picture file outside version control (#1119).** The drawing is a single self-contained SVG under the gitignored tmp tree, at a fixed path per discovery folder, rebuilt in full every run and written by rename. **Why:** A layered graph with converging edges needs real placement, which text cannot route. An SVG opens in any browser, refreshes in place, and carries both palettes through a colour-scheme query. The gitignored location makes "never committed" true by where the file lives. **Refuted alternative:** a Mermaid block in the discovery document, which GitHub renders with no new tooling. It lost because it is a second copy of the ticket set inside a committed file, which the store forbids, and every resolution would conflict on it.
- **D2 — The graph command fails closed (#1119).** A missing folder, an unreadable ticket or a dangling edge is a diagnostic with a non-zero exit, and the previous drawing is left untouched. **Why:** A drawing that silently drops a node would break "every ticket exactly once" without anyone noticing. **Refuted alternative:** draw what parses and mark the bad ticket, which is friendlier during a half-broken merge. It lost because a partial picture misleads exactly when the store is damaged.
- **D3 — Hand-written layering, no layout library (#1119).** Longest-path layering with nodes ordered by ticket number within each layer. **Why:** Number order gives stable placement by construction. A crossing-minimising engine reorders nodes, so a new ticket can move every node in a layer. The command line tool has one runtime dependency, and recent work removed another. **Refuted alternative:** a graph layout library such as dagre, which draws fewer crossings on dense graphs. It lost on placement stability and on the cost of a new dependency.
- **D4 — Two visual channels per state (#1119).** Resolved is filled, open-claimable is hollow with a strong outline, open-blocked is hollow and dashed, claimed shows the owner's login, ruled is struck through, an inferred question carries a glyph, and the last resolved ticket carries a marker. **Why:** Colour plus shape, outline or dash covers readers who cannot tell colours apart. The inferred glyph reuses labels every question already carries. **Refuted alternative:** none
- **D5 — Fog anchor tag and an unconnected out-of-scope box (#1119).** A fog entry may carry a tag naming its ticket by file name. With no tag it attaches to the destination. Out-of-scope entries sit in a box with no edges. **Why:** A tag is the smallest addition that places an entry. Out-of-scope entries never become tickets, so an edge would claim a relationship the store does not record. **Refuted alternative:** place fog by text similarity, which needs no store change. It lost because the command runs no model, and a guessed position is a claim nobody made.
- **D6 — Origin edge as a list of ticket file names (#1119).** Each ticket gains an origin field in the same file-name list form as its blocking edges. Start writes none. A ticket graduated from fog names the sharpening ticket and any other resolution it needed. **Why:** It mirrors an existing field, so the parser and reviewers face one form, and file names stay unique where numbers may not. **Refuted alternative:** derive origin from git history, which needs no new field. It lost because the command would need git, squash merges and rebases break it, and the store stops describing itself.
- **D7 — Redraw at three points without asking (#1119).** The stage runs the graph command after the start commit, before the resume choice and after the resume commit. The start and resume reports drop their ticket counts and open or blocked listings. **Why:** The redraw is model-free and fast, so a prompt is pure reading load. Redrawing before the choice picks up pulled tickets. **Refuted alternative:** redraw only on demand, which keeps sessions minimal. It lost because the file would be stale exactly when the lead looks.
- **D8 — Tested companion view computes the resume choice (#1119).** The choice replaces the automatic pick and is asked only with more than one claimable ticket. The companion view orders the continuing ticket first, then the least explored, up to four options. Any other ticket can be named by number and passes the existing claim rules. The stage records a resolution timestamp to find the last resolved ticket. **Why:** The ranking is arithmetic over the store, so tested code makes it the same every run. Resolution dates have day granularity and the index has no order, so a timestamp is needed. This reverses the page's statement that a session claims a ticket itself. **Refuted alternative:** let the session compute the options from the frontmatter, which adds no command. It lost because the least-explored ranking would vary between runs and could not be tested.
- **D9 — A ruling is an ordinary resolution with a mark (#1119).** The status stays resolved and the ruled mark is added. The lead's reason is the Why, and the Decided clause says the ticket is beyond the destination. Each ticket in the cut-off set gets the mark in the same commit, names the ruling ticket as its reason, and adds one index line prefixed as ruled. Cut-off fog entries move to out of scope. Only a claimable ticket can be ruled. **Why:** Every existing reader keys on resolved or open, so a mark keeps them correct unchanged. Promotion tells ruled tickets apart by the mark, which meets the epic's own condition for not adding a status. **Refuted alternative:** a third status, which promotion could never mistake for a decision. It lost because it touches the claimable, close and promotion rules and every older reader, to say what one field already says.
- **D10 — The ruling and its cascade are the one decision (#1119).** The cascaded tickets are the ruling's computed consequence and commit with it as the session's one decision. **Why:** The lead makes one ruling, and committing the cascade separately would leave the store inconsistent between commits. **Refuted alternative:** rule only the chosen ticket and let later sessions rule the rest one by one, which keeps the invariant literal. It lost because ending a line in one session is the story's purpose and a success metric.
- **D11 — Promotion skips ruled tickets (#1119).** No ruled decision is copied into a stub body, a stub gist comment or an epic gist comment. Ruled tickets appear only as deferred text at the promotion gate. A discovery whose tickets are all ruled has nothing to promote and is sent to close. **Why:** A ruling that something is beyond the destination is not a decision any goal hangs on. **Refuted alternative:** none
- **D12 — Duplicate numbers are drawn and refused, not merged or failed (#1119).** Two tickets with the same number from two clones are drawn as two flagged nodes, and the resume choice refuses that number until one file is renumbered. **Why:** Both files are valid tickets. Failing the drawing blocks the lead on a merge artifact, and merging hides a ticket. **Refuted alternative:** fail the graph command on a duplicate, consistent with D2. It lost because showing both serves "every ticket exactly once" better.
- **D13 — Where the lead enters a ruling (#1119).** When the resume choice is shown, the lead rules through its free-text answer, for example "rule 07 out: reason". When exactly one ticket is claimable and no choice is shown, the lead names the ticket and the ruling in the resume arguments, extending the existing path for a named ticket. **Why:** Both ways add no question, which keeps the epic's no-added-reading-load promise. A second question after every pick would add one to every resume. **Refuted alternative:** a second question after every pick, offering to work the ticket or rule it, which is easier to discover. It lost because it adds a question to every resume.
- **Fog anchor tag {off: ticket-<nn>-<slug>.md} trails the entry's label and text** (a decision stub the verdict on sameera/nexus#1120 confirmed). **Why:** the draft checker reads the label at the start, so a trailing tag leaves it untouched (R1) **Refuted alternative:** a tag before the label
- **Drawing path <.nexus>/tmp/discovery-graph/<folder-name>.svg** (a decision stub the verdict on sameera/nexus#1120 confirmed). **Why:** .nexus/tmp/ is already gitignored, so never committed holds by location **Refuted alternative:** the OS temp dir

## Deviation Rationale

none

## Guarantee Evidence

- G1 — judged
- G2 — judged
- G3 — judged
- G4 — judged
- G5 — judged
- G6 — judged
- G7 — judged
- G8 — judged
- G9 — judged
- G10 — judged
- G11 — judged
- G12 — judged
- G13 — judged
- G14 — judged
- G15 — judged
- G16 — judged
- G17 — judged
- G18 — judged
- G19 — judged
- G20 — judged
- G21 — judged
- G22 — judged
- G23 — judged
- G24 — judged
- G25 — judged
- G26 — judged
- G27 — judged
- G28 — judged
- G29 — judged
- G30 — judged
- G31 — judged
- G32 — judged
- G33 — judged
- G34 — judged
- G35 — judged
- G36 — judged

## Waived Stories

none

## Deferred Scope

none
