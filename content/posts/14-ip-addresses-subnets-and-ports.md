---
title: "IP addresses, subnets, NAT and ports: the networking every developer keeps tripping over"
description: "Why localhost on your phone isn't your laptop, what /24 means, and how your home router lets ten devices share one address."
date: 2026-12-01
tags: [networking, mobile, fundamentals]
---

# IP addresses, subnets, NAT and ports: the networking every developer keeps tripping over

*Why localhost on your phone isn't your laptop, what /24 means, and how your home router lets ten devices share one address.*

---

The most common "my app can't reach my API" bug I see has nothing to do with code. The app on a phone calls `http://localhost:8000`, and nothing answers. To the phone, `localhost` is the phone. Fixing that properly takes about fifteen minutes of networking basics. Here they are.

## An IP address is a device's address on a network

An IPv4 address is 32 bits, written as four numbers from 0 to 255:

```
192.168.1.24
```

Every device on a network has one per network interface: Wi-Fi, Ethernet, mobile data, even a virtual one for an emulator. Your laptop probably has several right now:

```bash
ifconfig | grep "inet "        # macOS / Linux
ipconfig                       # Windows
```

There are only about 4.3 billion IPv4 addresses, far fewer than the devices that exist. Two ideas keep the internet working anyway: private address ranges and NAT. (IPv6, with 128-bit addresses, is the long-term fix; more on that at the end.)

## Special addresses worth memorising

| Address | Meaning |
|---|---|
| `127.0.0.1` (`localhost`) | **This device**, whichever device you're on |
| `0.0.0.0` | On a server: "listen on every interface" |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | **Private** ranges: usable inside any home or office, never routed on the internet |
| `10.0.2.2` | Inside the **Android emulator**: your computer's localhost |
| `169.254.x.x` | Self-assigned: the device didn't get an address from DHCP. Usually means "Wi-Fi isn't really working" |

That table explains the bug from the intro:

- On the **Android emulator**, use `10.0.2.2` to reach your laptop.
- On the **iOS simulator**, `localhost` works, because the simulator shares the Mac's network.
- On a **real phone**, use your laptop's Wi-Fi address (like `192.168.1.24`), and start the server listening on all interfaces, not just localhost:

```bash
php artisan serve --host 0.0.0.0 --port 8000
python -m http.server 8000 --bind 0.0.0.0
```

Or connect over USB and run `adb reverse tcp:8000 tcp:8000`, which makes the phone's localhost:8000 forward to the laptop's.

## Subnets and CIDR: what `/24` means

An address has two parts: the **network** part and the **host** part. The number after the slash says how many bits belong to the network.

```
192.168.1.0/24
└──── 24 bits ───┘ └ 8 bits for hosts
```

- `/24` leaves 8 bits for hosts: 256 addresses (`192.168.1.0` to `192.168.1.255`). The first is the network address and the last is broadcast, so 254 usable devices. Most home networks are a /24.
- `/16` leaves 16 bits: 65,536 addresses.
- `/32` is exactly one address. You'll see it in firewall rules: "allow only this IP".

The older way of writing the same thing is a **subnet mask**: `/24` = `255.255.255.0`.

Why it matters: devices in the same subnet talk **directly**. To reach anything outside it, a device sends the traffic to its **default gateway**, usually your router at `.1`. When a phone and laptop are on "the same Wi-Fi" but can't reach each other, check that they're really in the same subnet. Guest networks and some office Wi-Fi put each device in isolation on purpose.

## DHCP: where addresses come from

When your phone joins Wi-Fi, it asks "can I have an address?" and a **DHCP** server (your router) hands one out, along with the subnet, gateway and DNS server. That's why your laptop's address can change from day to day, and why the `192.168.1.24` in your app config stops working tomorrow. For development, give your laptop a reserved address in the router settings, or use the machine's local hostname (`my-mac.local`).

## NAT: many devices, one public address

Your home has one **public** IP address from your internet provider. Behind the router, every device has a **private** one. **Network Address Translation (NAT)** rewrites traffic as it passes through:

```
Phone 192.168.1.30:51000  →  router  →  public 102.89.x.x:40001  →  api.example.com:443
                                     (remembers: 40001 belongs to the phone's 51000)
```

When the reply comes back to port 40001, the router looks up its table and forwards it to the phone.

Consequences you'll meet as a developer:

- **Your laptop isn't reachable from the internet** by default. Outgoing connections work; incoming ones have no table entry. That's why you need a tunnel (ngrok, Cloudflare Tunnel) to test a webhook against your laptop.
- **Mobile carriers often use carrier-grade NAT,** sharing one public address across many customers. Rate-limiting by IP alone can block a whole neighbourhood, so limit by user or token too.
- **Peer-to-peer** (video calls, multiplayer) needs extra tricks (STUN, TURN) to get through NAT on both sides.

## Ports: which program gets the traffic

An IP address gets traffic to a device. A **port** (0–65535) gets it to the right program on that device.

| Port | Usually |
|---|---|
| 22 | SSH |
| 53 | DNS |
| 80 / 443 | HTTP / HTTPS |
| 3306 / 5432 | MySQL / PostgreSQL |
| 8081 | React Native's Metro bundler |
| 3000, 8000, 8080 | Development servers |

A connection is identified by four things: source IP, source port, destination IP, destination port. That's how one laptop holds hundreds of connections to the same server at once.

"Address already in use" means another program is listening on that port:

```bash
lsof -i :8081          # who's using it?
```

## TCP vs UDP, in one paragraph

**TCP** gives you a reliable, ordered stream: lost packets are re-sent, so HTTP, databases and SSH use it. **UDP** just sends packets with no delivery guarantee, but with less delay, so DNS lookups, voice and video calls, and games use it. HTTP/3 runs on **QUIC**, which builds reliability on top of UDP so it can avoid some of TCP's delays and survive switching from Wi-Fi to mobile data.

## Security habits that come from this

- **Bind development servers to `0.0.0.0` only on networks you trust.** On café Wi-Fi, anyone in the subnet can reach them.
- **Databases should listen on `127.0.0.1`** or a private network, never on a public interface.
- **Close what you don't use.** `sudo lsof -i -P | grep LISTEN` shows every listening port on your machine.
- **A private IP is not a password.** "It's only on the internal network" stops being true the moment one device on that network is compromised.

## A word on IPv6

IPv6 addresses are 128 bits (`2001:db8::1`), so there are enough for every device to have a public address and NAT isn't needed. Many Nigerian mobile networks and most modern ones worldwide already use IPv6, and Apple requires iOS apps to work on IPv6-only networks. In practice: use hostnames, not hard-coded IPv4 addresses, and let the operating system choose.

## The takeaway

An IP gets you to a device, a subnet decides who you can reach directly, NAT lets many devices share one public address, and a port picks the program. Next time an app can't reach a server, ask in order: which device is "localhost" here, are we in the same network, is the server listening on the right interface, and is that port open?
