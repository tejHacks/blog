---
title: "25 terminal commands I actually use every day as a mobile developer"
description: "Not a cheat sheet of everything: the commands that save me time building React Native apps, Laravel APIs and debugging on real devices."
date: 2026-11-30
tags: [commands, linux, productivity, mobile]
---

# 25 terminal commands I actually use every day as a mobile developer

*Not a cheat sheet of everything: the commands that save me time building React Native apps, Laravel APIs and debugging on real devices.*

---

Lists of "100 Linux commands" are everywhere. This one is shorter and more honest: these are the commands in my shell history this month, grouped by the problem they solve. They work on macOS and Linux unless noted.

## Finding things

**1. Search code for text**
```bash
grep -rn "signInLive" src/          # recursive, with line numbers
grep -rniE "api_key|secret" . --exclude-dir=node_modules
```
If you have it, `rg` (ripgrep) does the same and skips `.gitignore`d files automatically.

**2. Find files by name or age**
```bash
find . -name "*.keystore" -not -path "./node_modules/*"
find . -name "*.log" -mtime -1      # changed in the last day
```

**3. Which program will run?**
```bash
which node && node -v
```
Half of "it works on my machine" bugs are two versions of the same tool.

## Ports and processes

**4. What's using this port?**
```bash
lsof -i :8081
```
The Metro bundler already running in another terminal is the usual answer.

**5. Stop it**
```bash
kill <PID>          # polite
kill -9 <PID>       # when polite doesn't work
```

**6. Find a process by name**
```bash
ps aux | grep -i gradle
pkill -f "php artisan serve"
```

**7. Watch the machine**
```bash
top            # or htop if installed
```

## Disk space (mobile builds eat it)

**8. How full is the disk?**
```bash
df -h
```

**9. What's taking the space?**
```bash
du -sh * | sort -h
du -sh ~/Library/Developer/Xcode/DerivedData ~/.gradle/caches
```
Xcode's DerivedData and Gradle caches regularly hit tens of gigabytes and are safe to delete.

## Android devices and emulators

**10. List connected devices**
```bash
adb devices
```

**11. Install an APK**
```bash
adb install -r app-release.apk     # -r replaces the existing install
```

**12. Read the device log, filtered**
```bash
adb logcat *:E                     # errors only
adb logcat | grep -i ReactNativeJS
```

**13. Reach your laptop's server from a real phone over USB**
```bash
adb reverse tcp:8000 tcp:8000
```
Now `localhost:8000` on the phone is your laptop. (On the emulator, `10.0.2.2` already is.)

**14. Screenshot and screen recording**
```bash
adb exec-out screencap -p > screen.png
adb shell screenrecord /sdcard/demo.mp4   # Ctrl+C to stop, then adb pull it
```

## Talking to APIs

**15. See only the headers**
```bash
curl -I https://example.com
```

**16. Call a JSON API**
```bash
curl -s -X POST http://127.0.0.1:8001/api/login \
  -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"email":"me@example.test","password":"secret"}' | jq
```

**17. Pick fields out of JSON**
```bash
cat package.json | jq '.dependencies | keys'
```

## Files and text

**18. Follow a log as it grows**
```bash
tail -f storage/logs/laravel.log
```

**19. Replace text in many files**
```bash
sed -i '' 's/oldName/newName/g' src/*.ts     # macOS
sed -i    's/oldName/newName/g' src/*.ts     # Linux
```
Note the difference: macOS `sed -i` needs an argument (`''`), GNU `sed` doesn't.

**20. Run a command on every result**
```bash
find . -name "*.png" -size +1M | xargs ls -lh
```

**21. Archive and extract**
```bash
tar -czf backup.tar.gz project/    # create
tar -xzf backup.tar.gz             # extract
```

## Git beyond add/commit/push

**22. What changed, briefly**
```bash
git status --short
git log --oneline -10
git diff --stat
```

**23. Find who changed a line and why**
```bash
git blame -L 40,60 src/lib/api.ts
git log -S "allowBackup" --oneline     # commits that added or removed this text
```

## Remote servers

**24. Connect, and copy files**
```bash
ssh deploy@my-server
scp build.apk deploy@my-server:/var/www/downloads/
```

## The meta-command

**25. Search your own history**
```bash
history | grep adb
```
Or press **Ctrl+R** and start typing. The best command reference is the one you've already built.

## Two habits that matter more than any command

- **Read before you paste.** A command from a blog post (including this one) runs with your permissions. Look up any flag you don't recognise, especially with `sudo`, `rm -rf`, or `curl ... | bash`.
- **Make aliases for what you repeat.** In `~/.zshrc`: `alias gs="git status --short"`, `alias emu="emulator -avd Pixel_API_35"`. Small savings, every day.
