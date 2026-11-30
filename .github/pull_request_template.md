## What and why

<!-- A sentence or two. Link the issue if there is one. -->

## What changes in generated projects

<!-- Which projects (all, a CMS, a tooling, an add-on) and what they get.
     Do projects people already made get it through `kickoff migrate`?
     Write "Nothing" if this only changes kickoff itself. -->

## How you checked it

<!-- The commands you ran, the fixture or answers you generated with,
     and anything you looked at by hand. -->

## Checklist

- [ ] Templates and the generated handbook change together ([`AGENTS.md`](https://github.com/wadehammes/kickoff/blob/main/AGENTS.md))
- [ ] A step in `src/migrate/migrations.ts`, if existing projects should get this
- [ ] Tests cover it, plus a generation matrix check for a new class of bug
- [ ] The README or `docs/` changed if what people see changed
- [ ] `pnpm lint` and `pnpm test` pass
