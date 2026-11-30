---
title: "Linux file permissions explained: rwx, chmod, and why 777 is never the answer"
description: "Owners, groups, the three permission bits, octal numbers, and the special bits you'll meet on real servers."
date: 2026-11-30
tags: [linux, security, devops]
---

# Linux file permissions explained: rwx, chmod, and why 777 is never the answer

*Owners, groups, the three permission bits, octal numbers, and the special bits you'll meet on real servers.*

---

Sooner or later every developer deploys something to a Linux server and gets `Permission denied`. The tempting fix is `chmod -R 777`. It works, and it's how servers get compromised. Here's how permissions actually work, so you can grant exactly what's needed. (Everything here applies to macOS too.)

## Reading `ls -l`

```bash
$ ls -l
-rw-r--r--  1 tej  staff   1204 Nov 30 09:12 README.md
drwxr-xr-x  5 tej  staff    160 Nov 30 09:12 src
-rwxr-xr-x  1 tej  staff    880 Nov 30 09:12 deploy.sh
```

Take `-rwxr-xr-x` apart:

```
-    rwx    r-x    r-x
│    │      │      └ others (everyone else)
│    │      └ group  (members of "staff")
│    └ user   (the owner, "tej")
└ type: - file, d directory, l symlink
```

Each set has three bits:

| Bit | On a file | On a directory |
|---|---|---|
| **r** read | Read the contents | List the names inside |
| **w** write | Change the contents | Create, delete or rename entries inside |
| **x** execute | Run it as a program | Enter it (`cd`) and reach files inside |

Two directory rules surprise people:

- **Deleting a file needs write permission on the *directory*,** not on the file.
- **Without `x` on a directory you can't reach anything inside,** even files you're allowed to read. Every directory in the path needs `x`.

## Octal numbers

Each bit has a value: **r = 4, w = 2, x = 1**. Add them up for each of user, group and others:

```
rwx = 4+2+1 = 7
r-x = 4+0+1 = 5
r-- = 4+0+0 = 4
rw- = 4+2+0 = 6
```

So `rwxr-xr-x` is **755** and `rw-r--r--` is **644**.

| Mode | Meaning | Typical use |
|---|---|---|
| **644** | Owner writes, everyone reads | Normal files, web assets |
| **755** | Owner writes, everyone reads and runs/enters | Directories, scripts |
| **600** | Only the owner reads and writes | Private keys, `.env` files |
| **700** | Only the owner, including entering/running | `~/.ssh` directory |
| **640** | Owner writes, group reads, others nothing | Config readable by a service's group |
| **777** | Everyone can do everything | Almost never correct |

## chmod and chown

```bash
chmod 600 ~/.ssh/id_ed25519      # numeric
chmod u+x deploy.sh               # symbolic: give the user execute
chmod go-w config.php             # remove write from group and others
chmod -R u=rwX,go=rX public/      # capital X: execute only on directories
                                  # (and files already executable)

sudo chown www-data:www-data storage/       # change owner and group
sudo chown -R deploy:www-data /var/www/app  # recursively
```

That capital `X` is the trick for fixing a whole tree without making every file executable.

## Why 777 is dangerous

`777` means *any* user or process on the machine can change that file. On a shared server, any other account can. On your own server, any compromised process can, like a vulnerable plugin running as the web user. If a directory your web server serves is world-writable, an attacker who gets any foothold can drop a script there and run it through a browser.

The real fix for "my app can't write to `storage/`" is to make the *web server's user* the owner or group, and give only the access needed:

```bash
# Laravel on Ubuntu/Nginx, the usual setup
sudo chown -R deploy:www-data /var/www/app
sudo find /var/www/app -type f -exec chmod 644 {} \;
sudo find /var/www/app -type d -exec chmod 755 {} \;
sudo chmod -R ug+rwX /var/www/app/storage /var/www/app/bootstrap/cache
```

## SSH is strict about this, on purpose

```
WARNING: UNPROTECTED PRIVATE KEY FILE!
Permissions 0644 for 'id_ed25519' are too open.
```

SSH refuses to use a private key other users could read. Fix:

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/id_ed25519 ~/.ssh/authorized_keys
chmod 644 ~/.ssh/id_ed25519.pub
```

## umask: the default for new files

New files don't start at 777. The **umask** subtracts bits. With the common umask `022`, new files get 644 and new directories get 755. Check yours with `umask`. A stricter `077` gives 600/700, which suits servers that hold secrets.

## The special bits

You'll see a fourth digit in front sometimes:

- **setuid (4xxx)** on an executable: it runs as the file's *owner*, not as whoever started it. `passwd` uses this to edit a root-owned file. A setuid-root program with a bug is a classic privilege-escalation route; `find / -perm -4000 2>/dev/null` lists them, and it's one of the first commands people run in a security assessment.
- **setgid (2xxx)** on a directory: new files inherit the directory's group. Handy for shared project folders.
- **sticky bit (1xxx)** on a directory: users can only delete *their own* files inside. That's why `/tmp` is `drwxrwxrwt`: everyone can write, nobody can delete anyone else's files.

## The takeaway

Ask two questions every time: **which user is trying to do this,** and **what's the least access it needs?** Then set the owner with `chown` and the bits with `chmod`. If you find yourself typing 777, stop and find out which user actually needs access.
