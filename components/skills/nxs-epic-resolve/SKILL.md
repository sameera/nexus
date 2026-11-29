---
name: nxs-epic-resolve
description: Usage note for `nexus epic-resolve`, the command that rebuilds a planned epic from its GitHub issue number into a gitignored epic.md. Holds only the command's usage, output and exit codes. Run the command instead of loading this skill.
---

# nxs-epic-resolve

Run the command. Every stage that resolves an epic already does.

## Usage

```bash
nexus epic-resolve --epic <N> [--out <path>] [--root <startDir>] [--require-epic]
```

- `--epic <N>`: the epic issue number. Required.
- `--out <path>`: where to write the epic. Default: `<targetRoot>/.nexus/tmp/epic-<N>/epic.md`.
- `--root <startDir>`: the checkout to resolve the workspace from. Default: the current directory.
- `--require-epic`: fail `not-an-epic` for a story sub-issue and `epic-not-found` for a number that
  does not exist, writing nothing.

## Output

On success, one JSON object on stdout:

```json
{ "epic": 7, "targetRoot": "<root>", "outPath": "<path>", "issuesRepo": "<owner/repo>", "record": { "number": 9, "state": "closed" } }
```

Read the epic and its stories at `outPath`. The file is ignored by git: never commit it and never
link it from an issue. `issuesRepo` is `null` in a single-repo checkout. `record` is the
decision-record sub-issue, `closed` meaning approved, or `null` when the epic has none.

On a resolver failure, one line on stderr: `epic-resolve <problem>: <message>`. A usage error prints the
usage line, and a workspace that cannot be resolved prints its status. Report any of them verbatim.

## Exit codes

- `0`: resolved.
- `1`: a workspace that cannot be resolved, or a named diagnostic, such as `epic-not-planned`, `is-an-initiative`, `is-a-feature`,
  `not-an-epic`, `epic-not-found` or `multiple-record-subissues`.
- `2`: a usage error.
