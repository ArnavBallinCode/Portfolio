---
title: "Django Migrations Gone Wrong: What CI Catches, What It Doesn't, and Copy-Paste Fixes (Docker + Local)"
date: 2026-12-01
series: "Engineering Notes"
phase: "Developer experience"
goal: "Give contributors a copy-paste playbook for broken, missing, duplicate, and phantom Django migrations when switching between PR branches."
summary: "Which migration errors CI actually catches, which slip through, and the exact Docker and local commands to fix every scenario you hit when checking out PRs."
prs: []
---

## Index

**Background**

- [What CI Catches (and What It Doesn't)](#ci)
- [Two Traps Before You Start](#traps)
- [Setup: Shortcuts for the Commands Below](#setup)
- [Step 0: Triage](#triage)

**Scenarios** (find your error message, jump to the fix)

- [Scenario 1: You Pulled a PR That Adds Migrations](#s1)
- [Scenario 2: Your Migration and Theirs Both Exist (Two Leaves)](#s2)
- [Scenario 3: Applied Migration Whose File Is Gone (The PR-Checkout Classic)](#s3)
- [Scenario 4: A Migration Was Rewritten, Renamed, or Squashed After You Applied It](#s4)
- [Scenario 5: The PR Author Forgot Their Migration](#s5)
- [Scenario 6: Duplicate Migration Name or Prefix](#s6)
- [Scenario 7: Plugin Migrations](#s7)

**Cheat sheets**

- [Last Resort: Reset the Dev Database](#reset)
- [Pre-Push Habit](#prepush)
- [Quick Reference](#ref)

> **In a hurry?** Match your error to a scenario:
>
> | You see | Go to |
> | --- | --- |
> | `Conflicting migrations detected; multiple leaf nodes` | [Scenario 2](#s2) |
> | `NodeNotFoundError` / `InconsistentMigrationHistory` | [Scenario 3](#s3) |
> | `column ... does not exist` / `relation already exists` | [Scenario 4](#s4) |
> | Tests pass but a model has no migration | [Scenario 5](#s5) |
> | Same migration number twice | [Scenario 6](#s6) |

<a id="problem"></a>

## The Problem

You check out a teammate's PR. It adds a migration. You run the app, switch back to `dev`, and suddenly Django explodes with `NodeNotFoundError` or `InconsistentMigrationHistory`.

Sound familiar? This post is a playbook: what CI catches, what it quietly lets through, and the exact commands to get unstuck. Everything is copy-paste ready, with **Docker** and **local** variants.

The examples come from the [Eventyay](https://github.com/fossasia/eventyay) codebase (`app/` directory, `base` app label), but the ideas apply to any Django project. Replace app labels and service names with yours.

<a id="ci"></a>

## What CI Catches (and What It Doesn't)

| Problem | Caught in CI? | Why |
| --- | --- | --- |
| Duplicate migration names | Yes | `migrate` fails |
| Multiple leaf nodes (conflicting migrations) | Yes | `migrate` fails |
| Missing dependency (`NodeNotFoundError`) | Yes | `migrate` fails |
| Invalid operations / bad SQL | Yes | `migrate` fails on Postgres |
| **Model change with no migration file** | **No** | `migrate` has nothing to apply, so it passes |

The CI jobs run `manage.py migrate` against a fresh database, and the test-DB cache key hashes every `migrations/*.py` file, so a changed migration always re-runs the chain. You can't get a false green from a stale dump.

The gap is **forgotten migrations**. `manage.py check` doesn't compare models to migration state, `migrate` happily reports success, and pytest only builds the DB. The only real guard is:

```bash
python manage.py makemigrations --check --dry-run
```

If that check lives in a test directory CI doesn't execute, it protects nobody. Move it into a suite that runs. It doesn't need a database connection, so it is cheap.

<a id="traps"></a>

## Two Traps Before You Start

**Trap 1: container startup runs `migrate` automatically.** Every branch switch plus `docker compose up` silently applies whatever migration files exist at that moment. Switch back to `dev` and those files are gone, but the database still remembers them.

**Trap 2: don't use `docker compose run web ...` for repairs.** `run` re-executes the entrypoint, so `migrate` fires *before* your command. Use `exec` on a running container, or bypass the entrypoint:

```bash
docker compose run --rm --entrypoint python web manage.py <command>
```

Also note: some projects (this one included) suppress Django's "models have changes not reflected in a migration" warning, so a successful `migrate` never proves your migrations are complete.

<a id="setup"></a>

## Setup: Shortcuts for the Commands Below

All commands run from `app/` locally. For Docker, prefix with `docker compose exec web`. To save typing:

```bash
# Local
alias dj="python manage.py"

# Docker
alias dj="docker compose exec web python manage.py"
```

Now `dj showmigrations base` works either way. The rest of the post writes both forms in full so you can copy without the alias.

<a id="triage"></a>

## Step 0: Triage

Run these before switching branches, and again whenever something looks off.

**Local**

```bash
cd app
python manage.py showmigrations --plan | tail -20
python manage.py showmigrations base
python manage.py migrate --check
python manage.py makemigrations --check --dry-run
```

**Docker**

```bash
docker compose exec web python manage.py showmigrations --plan | tail -20
docker compose exec web python manage.py showmigrations base
docker compose exec web python manage.py migrate --check
docker compose exec web python manage.py makemigrations --check --dry-run
docker compose exec web python manage.py migrate --plan
```

How to read the output:

- `[X]` means applied, `[ ]` means pending.
- `migrate --check` exits 1 if anything is unapplied.
- `makemigrations --check --dry-run` exits 1 if models drift from migrations.

Inspect what the database actually recorded:

```bash
docker compose exec db psql -U eventyay_dev_user -d eventyay_dev \
  -c "SELECT id, app, name, applied FROM django_migrations ORDER BY id DESC LIMIT 15;"
```

<a id="s1"></a>

## Scenario 1: You Pulled a PR That Adds Migrations

**Example:** You're on `dev`. You check out a PR that adds `0102_add_badge`. The code needs a new column your database doesn't have yet.

**Cause:** Your DB is simply behind the code.

**Fix:** Apply the new migrations.

Nothing special. Apply them.

**Local**

```bash
python manage.py migrate
```

**Docker**

```bash
docker compose exec web python manage.py migrate
```

(Or just restart the stack, since the entrypoint does this for you.)

The trap is the *next* branch switch. Note the app label that got applied (`base`, a plugin label, etc.) so you know what to unapply on the way back.

<a id="s2"></a>

## Scenario 2: Your Migration and Theirs Both Exist (Two Leaves)

**Example:** You wrote `0102_add_nickname`. A teammate merged `0102_add_badge` into `dev` first. Both point to `0101` as their parent, so the graph forks:

```text
0101 ──┬── 0102_add_nickname   (yours)
       └── 0102_add_badge      (theirs)
```

**Cause:** Django needs a single line of history, and now it has two tips.

**Fix:** Either rebuild yours on top of theirs, or add a merge migration that joins the two tips.

Error:

```text
Conflicting migrations detected; multiple leaf nodes in the migration graph
```

**Preferred fix: regenerate yours on top of theirs** (only if nothing has shipped):

```bash
git checkout dev && git pull
git checkout your-branch
git rebase dev
rm app/eventyay/base/migrations/0102_yours.py
python manage.py makemigrations base
```

If your migration is **already applied** locally, deleting the file leaves a phantom record. Fix the database first (Scenario 3).

**If you can't regenerate, create a merge migration:**

```bash
# Local
python manage.py makemigrations --merge base
python manage.py migrate

# Docker
docker compose exec web python manage.py makemigrations --merge base
docker compose exec web python manage.py migrate
```

A merge migration is empty by design. If both branches touched the same table, you may need a follow-up schema or data migration. Review the generated file before committing.

<a id="s3"></a>

## Scenario 3: Applied Migration Whose File Is Gone (The PR-Checkout Classic)

**Example:** You test PR #123 and the container applies its `0102_add_badge`. You switch back to `dev`, where that file doesn't exist. Your database says "I've applied 0102", but the code has never heard of it:

```text
DB remembers:   0100 → 0101 → 0102_add_badge
Branch has:     0100 → 0101
```

**Cause:** The database remembers migrations from a branch you've left.

**Fix:** Roll the database back to the last migration that exists on your current branch, then migrate forward.

Symptoms:

- `NodeNotFoundError: Migration base.0102_x dependencies reference nonexistent parent node`
- `InconsistentMigrationHistory: Migration base.0102_x is applied before its dependency base.0100_z`
- `showmigrations` lists `[X] 0102_x` for a file you can't find

**Fix, least destructive first.**

Find the last migration that exists on the branch you're on now:

```bash
# Local
python manage.py showmigrations base | grep '\[X\]' | tail -5

# Docker
docker compose exec web python manage.py showmigrations base | grep '\[X\]' | tail -5
```

Unapply the phantom (and everything after it), then re-apply what really exists:

```bash
# Local
python manage.py migrate base 0101_y
python manage.py migrate

# Docker
docker compose exec web python manage.py migrate base 0101_y
docker compose exec web python manage.py migrate
```

**If reverse SQL fails** (dropped column, data-dependent migration), fix only the bookkeeping, then migrate forward:

```bash
# Local
python manage.py migrate base --fake 0101_y
python manage.py migrate

# Docker
docker compose exec web python manage.py migrate base --fake 0101_y
docker compose exec web python manage.py migrate
```

**If the app is badly tangled**, unapply the whole app. This drops that app's tables, which is fine on a dev database:

```bash
# Local
python manage.py migrate base zero
python manage.py migrate base

# Docker
docker compose exec web python manage.py migrate base zero
docker compose exec web python manage.py migrate base
```

> Avoid editing `django_migrations` by hand (`DELETE FROM django_migrations ...`). It leaves the real schema behind. Only do it when you know the migration was a no-op locally.

<a id="s4"></a>

## Scenario 4: A Migration Was Rewritten, Renamed, or Squashed After You Applied It

**Example:** You applied `0102_add_badge` last week. The PR author later edited that same file to add a second column. You pull the update, but Django sees `0102_add_badge` as already applied and skips it, so the new column never appears.

**Cause:** Django compares migration *names*, not contents.

**Fix:** Unapply that migration and apply it again so the new SQL runs.

This is the nastiest one, because **Django tracks migration names only**. Same filename with different contents is already `[X]`, so it's skipped, and your schema quietly differs from what the migration says. Symptoms show up later, in a *different* migration: `column ... does not exist` or `relation already exists`.

Detect it:

```bash
git log --oneline -- app/eventyay/base/migrations | head
git diff dev -- app/eventyay/base/migrations | head -40
```

Fix by unapplying back to the migration *before* the changed one, then re-applying:

```bash
# Local
python manage.py migrate base <migration_before_it>
python manage.py migrate

# Docker
docker compose exec web python manage.py migrate base <migration_before_it>
docker compose exec web python manage.py migrate
```

For a pure rename, `--fake` the new name at the old position is enough. Locally, recreating the database is often faster than reasoning about it (see the reset section below).

<a id="s5"></a>

## Scenario 5: The PR Author Forgot Their Migration

**Example:** A PR adds `nickname = models.CharField(...)` to a model but contains no migration file. CI is green. Your local app then crashes with `column nickname does not exist`.

**Cause:** `migrate` only runs migration files that exist. It never notices that your models have drifted from them.

**Fix:** Detect it with `makemigrations --check`, then ask the author to add the migration.

You see a model change with no migration file. Nothing else will catch this for you:

```bash
# Local
python manage.py makemigrations --check --dry-run

# Docker
docker compose exec web python manage.py makemigrations --check --dry-run
```

Don't silently commit the generated file onto their branch. They decide the name, whether the column is nullable, and how to backfill, and `makemigrations` will happily pick a bad default. Leave a review comment instead. If you generated a file to test, delete it before pushing anything.

<a id="s6"></a>

## Scenario 6: Duplicate Migration Name or Prefix

**Example:** A bad merge leaves both `0042_add_badge.py` and `0042_add_nickname.py` in the folder, both depending on `0041`.

**Cause:** Two branches each created "the next" migration number.

**Fix:** Keep the right file or files, and make sure the chain is a single line again.

Two files with the same name (a bad merge), or `0042_a.py` plus `0042_b.py`:

```bash
python manage.py showmigrations base | grep 0042
python manage.py makemigrations --check --dry-run
```

Fix: keep the correct file, delete the duplicate, and repoint `dependencies` in the next migration. Renaming one to a fresh number is safe **only if it was never applied**. If it was, unapply first (Scenario 3).

<a id="s7"></a>

## Scenario 7: Plugin Migrations

**Example:** You bump the Stripe plugin. Its new version ships a migration, but `showmigrations base` shows nothing pending.

**Cause:** Plugins are separate Django apps with their own migration history.

**Fix:** Use the plugin's app label in the same commands.

Plugins ship their own migration apps. Same commands, different label:

```bash
# Local
python manage.py showmigrations eventyay_stripe
python manage.py migrate eventyay_stripe

# Docker
docker compose exec web python manage.py showmigrations eventyay_stripe
docker compose exec web python manage.py migrate eventyay_stripe
```

CI rebuilds its test database when plugin versions change. Locally, nothing does that for you, so re-check after bumping a plugin.

<a id="reset"></a>

## Last Resort: Reset the Dev Database

**Drop only the database** (stop the app first so nothing holds a connection):

```bash
docker compose stop web worker beat
docker compose exec db psql -U eventyay_dev_user -d postgres -c 'DROP DATABASE eventyay_dev;'
docker compose exec db createdb -U eventyay_dev_user eventyay_dev
docker compose up -d
docker compose logs -f web | grep -i migrat
```

**Or nuke the volume** (everything goes, including your local events):

```bash
docker compose down -v
docker compose up -d
docker compose logs -f web | grep -i migrat
```

<a id="prepush"></a>

## Pre-Push Habit

Run this **before** you `git checkout` to another PR, not after:

```bash
# Local
cd app
python manage.py makemigrations --check --dry-run || echo "MISSING MIGRATION"
python manage.py migrate --check || echo "UNAPPLIED MIGRATION"

# Docker
docker compose exec web python manage.py makemigrations --check --dry-run || echo "MISSING MIGRATION"
docker compose exec web python manage.py migrate --check || echo "UNAPPLIED MIGRATION"
```

And before switching branches, run `showmigrations <app>`. If your branch's own migration is `[X]` and that file won't exist on the target branch, you already know you'll need `migrate <app> <previous>` first.

<a id="ref"></a>

## Quick Reference

| Situation | Command |
| --- | --- |
| What's applied? | `showmigrations <app>` |
| Anything unapplied? | `migrate --check` |
| Any missing migration? | `makemigrations --check --dry-run` |
| Two leaves | `makemigrations --merge <app>` |
| Phantom applied migration | `migrate <app> <last_good>` then `migrate` |
| Reverse SQL fails | `migrate <app> --fake <last_good>` then `migrate` |
| App tangled | `migrate <app> zero` then `migrate <app>` |
| Everything is on fire | `docker compose down -v && docker compose up -d` |

Prefix every command with `python manage.py` locally, or `docker compose exec web python manage.py` in Docker. Crash-looping container? Use the one-off form: `docker compose run --rm --entrypoint python web manage.py <command>`.
