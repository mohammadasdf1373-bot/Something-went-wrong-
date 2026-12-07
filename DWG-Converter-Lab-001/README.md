# Surveying Pro – DWG opening laboratory

This is an experimental offline drawing-opening module. The interface does not expose internal file-preparation steps.

## Important memory investigation

The project previously pinned `@mlightcad/libredwg-web@0.7.9` and copied its prebuilt WebAssembly files directly into the app. The app's build did not compile WebAssembly with project-specific memory or stack settings.

The maintained upstream WebAssembly linker now explicitly configures:
- `ALLOW_MEMORY_GROWTH=1`
- `INITIAL_MEMORY=1GB`
- `MAXIMUM_MEMORY=4GB`
- `MALLOC=mimalloc`
- `STACK_SIZE=5MB`

The upstream build script also documents that Emscripten's default 64 KB stack is too small for some DWG decoders (including `dwg_decode_TABLE_private`); stack overflow can corrupt static data and cause a later low-level crash. This makes the old prebuilt runtime's memory/stack configuration the leading root-cause candidate for intermittent `memory access out of bounds` failures, rather than one specific drawing file.

The dependency has been upgraded to the upstream `0.9.10` runtime, whose build is based on those newer settings. This is a corrective change to the engine version, not a guarantee that every malformed or unsupported DWG can be opened.

## What is still required before calling the issue resolved

1. Build the Android APK against the upgraded runtime.
2. Test a broad DWG corpus, not just one reported file: several DWG versions, large drawings, many TABLE records, HATCH-heavy files, blocks/inserts, proxy entities, and deliberately damaged files.
3. Record the input size, DWG version, engine error code, and whether the failure occurs during read, write, or output validation.
4. Compare the produced DXF against the source drawing and reopen it in an independent CAD reader.

## Memory behavior

The worker transfers the output buffer instead of creating an additional full-size copy. This reduces peak memory use after conversion. It cannot repair an internal WebAssembly trap by itself.

## Licensing

`@mlightcad/libredwg-web` is GPL-3.0. Review license obligations before distributing it as part of a proprietary application.
