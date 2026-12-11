# DEVSPACE Baseline Build Record

Date: 2026-12-09

## Environment

| Tool | Version/state |
| --- | --- |
| Windows | Windows 11 Home Single Language, 64-bit, build 10.0.26300 |
| Node | 22.14.0 |
| npm | 10.9.2 |
| Python | 3.12.4 (repository pins 3.11) |
| Git | 2.46.0.windows.1 |
| Rust | 1.95.0 pinned/installed; host rustup also has 1.100.1 |
| Visual Studio | Community + Build Tools 2022, MSVC 14.44.35207, ATL/MFC added |
| Windows SDK | 10.0.26100.7705 installed; 10.0.22621.0 also present |
| MozillaBuild | 4.2.1 |
| 7-Zip | 26.06 |
| LLVM/Clang | 23.1.7 installed locally |
| NASM | 3.02 (local extracted copy) |
| GNU make | ezwinports make 4.4.1 |
| Windows App SDK | 2.5.1 redistributable, extracted DLL folder |
| Windows Rust crate | `windows-0.62.2` downloaded with `cargo-download` |
| cbindgen | 0.29.4 |
| Free disk at start | ~64.9 GB |

Visual Studio's Desktop C++ workload and Windows SDK are present. MozillaBuild,
7-Zip, LLVM, NASM, GNU make, ATL/MFC, the Windows App SDK redistributable, and
cbindgen were installed/configured for this audit. A post-install patch adapts
Surfer's Windows `where.exe` invocation for the security-fixed cross-spawn
release.

## Upstream baseline commit

`ecfa19fae0aeb3ff1028c1f69f79d73367d94026` (`dev`, 2026-12-09).

## Commands and results

```text
npm ci
  Passed (316 packages initially; audit later reduced to 1 low advisory)

npm run typecheck
  Passed

npm run test:devspace
  10/10 passed

npm run tokens -- --check
  Passed

npm run download
  Passed after ~1 hour extraction (Firefox 162.0 source, ~4.2 GB tree).

npm run import
  Passed: 287 git patches, 1,931 folder files, release/twilight branding, and
  refreshed en-US locale packs.

surfer config brand release
  Passed.

surfer build --skip-patch-check (mozconfig-only)
  Passed; generated engine/mozconfig and release branding paths.

mach configure
  Passed after installing missing local toolchain components.

mach build -j8 (first attempt)
  Started; output in engine/obj-x86_64-pc-windows-msvc. The sandbox target hit
  the SDK 26100 requirement below at 13:36 elapsed; the build was subsequently
  stopped by the harness timeout before completion.

mach configure (after Windows SDK 10.0.26100 install)
  Passed; generated flags use -winsdkversion 10.0.26100.0.

mach build -j4 (local verification build)
  Completed successfully. Produced dist/bin/devspace.exe (986,624 bytes) and
  dist/bin/xul.dll (186,833,920 bytes). The generated gkrust Cargo spec was
  locally set to non-LTO for this build because the release-LTO link exceeded
  the harness restart window on this 16 GB machine; product sources and
  configure files are unchanged. See DEVSPACE_BUILD_VERIFICATION.md.

mach mochitest --headless zen/tests/devspace
  Passed: 17 subtests, 0 failures, 18 checks expected.
```

## Local environment workarounds

- The normal Firefox source tarball Git initialization was interrupted by the
  harness timeout while indexing a 100k-file tree. The extracted source and
  import/build are usable; a minimal engine Git commit exists for mozboot's
  timestamp check, but the engine working tree is not a complete Git history.
  This does not affect the product repository or the DEVSPACE source commit.
- `mozconfig` at the repository root is a Git-ignored **local** override:
  `--without-wasm-sandboxed-libraries`, because this machine has no WASI sysroot.
  Production builds must remove it and install the WASI SDK.
- WebGPU is disabled locally because `dxcompiler.dll` is absent.
- `makensisu`, `dump_syms`, `pdbstr`, and `winchecksec` are not configured; these
  affect packaging/symbols, not the browser compile.
- PyYAML 6.0.4 is installed in mach's virtualenv while Firefox's pinned
  requirements request 6.0.3; mach warns and continues with native loading
  disabled.
- `config/milestone.txt` was committed to the engine's minimal local Git
  metadata because `create_rc.py` requires its timestamp.
- NASM 3.02 and the Windows App SDK 2.5.1 DLLs were restored after temp-directory
  cleanup; the configured paths now resolve.
- The generated gkrust Cargo spec was locally set to non-LTO for the verification
  build. Production packaging must use the default LTO configuration.
- The en-US locale pack must be refreshed after source localization changes.
  `npm run import` now runs `npm run l10n:packs`; a stale pack was why the URL
  bar placeholder and several Zen strings were missing in the first preview.

## Failures observed before a successful configure

1. Missing ATL/MFC headers — installed via Visual Studio Installer.
2. Missing cbindgen — installed with Cargo.
3. Missing NASM — installed and added to PATH.
4. Missing Windows App SDK — redistributable downloaded and DLLs extracted.
5. Missing Windows Rust crate — `cargo-download` fetched `windows-0.62.2`.
6. Missing gmake — installed ezwinports make.
7. WASI sysroot missing — local override disabled wasm sandboxed libraries.
8. First build invoked after configure failed because `devspace.css` was marked
   for preprocessing by the jar manifest. The jar entry was corrected to copy
   the CSS without the preprocessor.
9. `security/sandbox/chromium/base/win/windows_version.cc` requires the
   Windows 11 24H2 SDK (`NTDDI_WIN11_GE`, 10.0.26100). The machine initially had
   only 10.0.22621.0, so that target failed. Windows SDK 10.0.26100.7705 was
   installed with winget and `NTDDI_WIN11_GE` is present in
   `Include/10.0.26100.0/shared/sdkddkver.h`; the build must be reconfigured
   against it. A production build must not lower this requirement.

A local build, launch, browser mochitest, and persistence check are now recorded
here and in `DEVSPACE_BUILD_VERIFICATION.md`. No signed installer, Authenticode
signature, MAR/update path, or deployment result is claimed.
