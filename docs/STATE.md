# iAdult – State

**Current:** document 00 (Start Here) complete. Milestone M0 Setup.
**Last updated:** 2026-12-11

## Done
- Laptop checked: Windows 11 Pro, Git for Windows 2.56, Node.js 26, Tailscale 1.106 (signed in, laptop "tiptap").
- Scaffolding created (CLAUDE.md, docs/, tasks/, .claude/agents/).
- Doc 00 saved as docs/spec/00-start-here.md.
- Local Git repo on main; backup remote is github.com/davidtiptaps/iAdult.

## Setup facts
- Project folder: C:\Users\david\webapps\iAdult2 (laptop is the source of truth).
- Phone: iPhone 13, iOS 18.7.8, Tailscale already installed.
- Pause for a progress check every 3 to 4 tasks. Show progress in the Browser preview pane.

## Next 5 tasks
1. Receive 01 – Master Build Spec, save as docs/spec/01-master-build-spec.md.
2. Plan doc 01 and ask its questions.
3. (Filled in from doc 01.)

## Open questions
- None.

## Known issues
- pnpm 12.29 installed with npm (Node 26 has no corepack). Works.
- Subagents work (smoke test ran on Sonnet 5.5). The named agents builder/tester/reviewer
  load only in sessions started after they were created; in the first session use a
  general-purpose subagent on model sonnet with the same instructions.
