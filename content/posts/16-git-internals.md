---
title: "What actually happens when you git commit: blobs, trees and commits"
description: "Git's data model in plain words, so reset, rebase and 'detached HEAD' stop being scary."
date: 2026-12-03
tags: [git, commands, computing]
---

# What actually happens when you git commit: blobs, trees and commits

*Git's data model in plain words, so reset, rebase and "detached HEAD" stop being scary.*

---

Most developers learn Git as a set of incantations: `add`, `commit`, `push`, and when something goes wrong, search the error and paste a fix. That works until it doesn't. Git becomes far less scary once you know one thing: **underneath, Git is a small database of four kinds of objects, plus some labels that point at them.**

## Everything is stored by its hash

Git stores content in `.git/objects`, and every object's name is the hash of its contents (SHA-1 by default; newer repositories can use SHA-256). Same content, same name. Change one byte, completely different name.

```bash
echo "hello" | git hash-object --stdin
# ce013625030ba8dba906f756967f9e9ca394464a
```

Run that on any machine and you get the same id. This is called **content-addressed storage**, and it gives Git two superpowers: identical files are stored once, and any corruption or tampering changes the hash and is detected.

## Object 1: the blob (a file's contents)

A **blob** is the contents of a file. Just the bytes: no filename, no permissions.

```bash
git cat-file -p ce01362
# hello
```

## Object 2: the tree (a folder)

A **tree** is a directory listing: names, modes and the ids of the blobs and sub-trees inside.

```bash
git cat-file -p 'HEAD^{tree}'
# 100644 blob a1b2c3...  README.md
# 100644 blob d4e5f6...  package.json
# 040000 tree 7890ab...  src
```

This is where filenames live. Rename a file and the blob doesn't change at all; only the tree does.

## Object 3: the commit (a snapshot plus history)

A **commit** points to one tree (the whole project at that moment), to its parent commit(s), and records who, when and why:

```bash
git cat-file -p HEAD
# tree 4b825dc642cb6eb9a060e54bf8d69288fbee4904
# parent 7b31e72...
# author Olateju <...> 1764460800 +0100
# committer Olateju <...> 1764460800 +0100
#
# Keep health data out of device backups
```

Two important facts:

1. **A commit is a full snapshot, not a diff.** Git computes diffs when you ask for them. (Internally it compresses similar objects into packfiles, but that's storage, not the model.)
2. **A commit's id includes its parent's id.** Change anything in history and every later commit gets a new id. That's why rewriting pushed history causes so much pain.

(The fourth object type, the **annotated tag**, is a named, signed-or-not pointer to a commit with its own message.)

## Branches are just labels

Here's the part that surprises people. A branch is a file containing a commit id:

```bash
cat .git/refs/heads/main
# 7b31e72d3c...
```

That's it. Creating a branch writes a 41-byte file, which is why it's instant. When you commit on `main`, Git creates the new commit and moves the `main` label to it.

**HEAD** is a label for "where you are now". Normally it points at a branch:

```bash
cat .git/HEAD
# ref: refs/heads/main
```

## So what is "detached HEAD"?

If you check out a commit id or a tag directly, HEAD points at a **commit** instead of a branch. You can look around and even commit, but no branch label moves with you. Switch away and those new commits have no label pointing at them.

The fix is just to give them a label before you leave:

```bash
git switch -c my-experiment
```

## What each command really does

With the model in mind, the common commands become simple:

| Command | What it actually does |
|---|---|
| `git add file` | Stores the file as a blob and records it in the **index** (the staging area: the tree you're preparing) |
| `git commit` | Writes trees from the index, writes a commit pointing at them and the current commit, moves the branch label |
| `git branch x` | Creates a label pointing at the current commit |
| `git switch x` | Points HEAD at label `x` and updates your files to that commit's tree |
| `git merge x` | Creates a commit with **two** parents (or just moves the label forward if possible: a "fast-forward") |
| `git rebase main` | Replays your commits on top of `main` as **new** commits with new ids, then moves your label |
| `git reset --soft HEAD~1` | Moves the branch label back one commit; your changes stay staged |
| `git reset --hard HEAD~1` | Moves the label back **and** overwrites your files. The only common command that destroys uncommitted work |
| `git push` | Sends the objects the remote doesn't have and asks it to move its label |

## Nothing committed is really lost: the reflog

Because "deleting" a commit usually just means no label points at it, the commit is still in the database for a while. Git keeps a log of every position HEAD has been in:

```bash
git reflog
# 7b31e72 HEAD@{0}: reset: moving to HEAD~1
# 9c4e2aa HEAD@{1}: commit: The commit I just "lost"

git switch -c rescued 9c4e2aa
```

Unreferenced commits are only cleaned up by garbage collection after a grace period (typically weeks). If it was committed, you can almost always get it back. If it was never committed, Git never saw it.

## Security notes

- **Deleting a secret in a new commit doesn't remove it.** The old blob is still in history, and in every clone. Rotate the secret first, then rewrite history with `git filter-repo` if you must.
- **Hashes give integrity, not identity.** Anyone can set any author name. Signed commits (GPG or SSH signing) prove who made them.
- **`.gitignore` only affects untracked files.** If `.env` was already committed, ignoring it later does nothing; `git rm --cached .env`, then rotate what was in it.

## Try it yourself

```bash
mkdir git-lab && cd git-lab && git init -q
echo "hello" > a.txt && git add a.txt && git commit -qm "first"
find .git/objects -type f          # three objects: blob, tree, commit
git cat-file -p HEAD               # read the commit
git cat-file -p 'HEAD^{tree}'      # read the tree
```

Ten minutes poking around `.git` teaches more than a hundred Stack Overflow answers.

## The takeaway

Git is a content-addressed database of blobs, trees and commits, and branches are movable labels pointing into it. Commit often, because committed work is very hard to lose. And when a command scares you, ask what it does to the labels.
