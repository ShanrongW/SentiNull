# SentiNull

SentiNull shows CPU and per-core load, RAM and swap, GPU usage and video memory, storage, network traffic, and temperature sensors. When the dashboard runs in WSL, it collects Windows host metrics by default. Available readings depend on the operating system, drivers, and hardware.

## Run the dashboard

After cloning the repo, open Bash and run these commands from the repository root.

```sh
./scripts/init.sh
./scripts/run.sh
```

`scripts/init.sh` installs Rust with rustup if Cargo is missing. It installs Node.js 24 into the checkout if Node.js 22 or later is unavailable. Cargo downloads the locked dependencies and builds the collector. The backend and frontend have no npm dependencies.

The Rust build needs a system compiler and linker. On Ubuntu or WSL, install `build-essential` if needed. On macOS, install the Xcode Command Line Tools. For native Windows monitoring, use Git Bash in a checkout on a Windows drive with the Visual Studio C++ Build Tools installed.

If Rust 1.95 or later and Node.js are already installed, you can also build and start the app directly.

```sh
cargo build --release --locked --manifest-path sentinel/Cargo.toml --target-dir sentinel/target
node backend/src/index.mjs
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) for the hardware inventory. The overview loads processor and graphics models, installed memory, storage capacities, and operating system details once. Use the sidebar to open the live CPU, GPU, Memory, Storage, Network, or Sensors page.

On CPU, GPU, and Memory, choose a time range to inspect utilization history. **Pause** freezes the live page while the collector continues to run. Press Ctrl+C in the server terminal to stop the app.

### Monitor Windows from WSL

Run `./scripts/run.sh` in Ubuntu and check that **Host information** shows Windows. The backend uses Windows PowerShell through WSL interop for host CPU, RAM, pagefile, drives, and network. It uses the Windows NVIDIA driver for GPU utilization, memory, and temperature when `nvidia-smi.exe` is on the Windows PATH. Other graphics adapters can appear by name, with unavailable readings shown as dashes.

If Windows interop is disabled, run `SENTINULL_SOURCE=local ./scripts/run.sh` to monitor Ubuntu instead.

### Server settings

The server binds to the local machine. It keeps recent chart history in memory and clears it when you restart the server. Rebuild the Rust binary after changing the collector, then restart the server.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port on `127.0.0.1`. |
| `SENTINULL_HISTORY_SIZE` | `1800` | Maximum chart samples to retain, from 1 to 10,000. The default holds about an hour at a two-second interval. |
| `SENTINULL_SOURCE` | `auto` | Use the Windows host in WSL and the native Rust collector elsewhere. Set it to `local` to use the Rust collector in WSL. |
| `SENTINULL_COLLECTOR` | Selected by `SENTINULL_SOURCE` | Path to a custom collector executable. This takes precedence over source selection. Relative paths use the server's working directory. |

If the dashboard shows **Collector offline**, check the server terminal and verify that the collector binary exists. The backend stops the collector after ten seconds without a valid sample and retries five seconds after it exits. The dashboard keeps the last reading visible during interruptions and labels it as stale or disconnected. A hidden browser tab stops polling and catches up when you return.

For NVIDIA readings, install the vendor driver and make `nvidia-smi` available on `PATH`. The collector also checks the standard WSL NVIDIA path when it cannot find `nvidia-smi` on `PATH`. Linux can report GPU metrics from DRM and Wi-Fi interfaces from sysfs when those interfaces are available. The collector refreshes GPU readings about every ten seconds and gives each NVIDIA query one second to finish. Other readings update about every two seconds. Individual readings appear as dashes when the collector cannot obtain them.

## Run the Rust collector directly

Run the terminal monitor or output one machine-readable snapshot.

```sh
cargo run --locked --manifest-path sentinel/Cargo.toml
cargo run --locked --manifest-path sentinel/Cargo.toml -- --json --once
```

Without `--once`, `--json` emits one JSON object per line. Each snapshot includes a schema version, a UTC timestamp, host information, and the latest readings. Capacity is in bytes, network rates are in bytes per second, utilization is a percentage, and temperature is in degrees Celsius.

## Project layout

| Folder | Responsibility |
| --- | --- |
| `sentinel/src/collect/` | Sample the host and handle platform-specific GPU and network collection. |
| `sentinel/src/output/` | Render each snapshot as terminal text or newline-delimited JSON. |
| `backend/src/telemetry/` | Manage one collector process and retain a fixed number of chart samples. |
| `backend/src/http/` | Serve the JSON API and dashboard on the same origin. |
| `scripts/windows/` | Collect Windows host metrics for a dashboard running in WSL. |
| `frontend/src/` | Poll the API, render host readings, and draw utilization history. |
| `frontend/styles/` | Style the dashboard and its responsive layout. |

All dashboard clients share the same sampler. The backend stores one complete snapshot and compact chart points. The Node.js backend and browser frontend use their standard libraries and APIs and need no package installation or frontend build.

`GET /api/v1/overview?window=300` returns the collector status, the latest snapshot, and history within the requested number of seconds. `window` defaults to 300 and accepts integers from 30 through 3600. `GET /api/v1/health` returns HTTP 200 while samples are current and 503 while the collector is starting, stale, or offline.

For subsequent polls of the same window, pass the returned `cursor` as the `after` parameter. If `reset` is false, append the returned history and discard points with an `elapsed_ms` below `history_start`. A null snapshot on a poll with `reset: false` means the previous snapshot is current. If `reset` is true, replace chart history with the returned points. Request the full window after changing its duration.

## Run the tests

```sh
./scripts/test.sh
```
