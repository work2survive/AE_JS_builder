// Co-authored & architected with Google DeepMind Antigravity.
// =============================================================================
// ADOBE AFTER EFFECTS EXTENDSCRIPT & SCRIPTUI PANEL: AE COMIC TEXT BUBBLE v2.1.0
// =============================================================================
//
// PURPOSE:
//   Ground-up parametric Comic Balloon generator for Adobe After Effects.
//   Transforms any existing Point Text or Paragraph (Box) Text layer into a
//   stylized comic speech, thought, whisper, or shout balloon with optional
//   parametric In / Out animations and expression-ready timing telemetry.
//
// CORE ARCHITECTURE & COMBINED ENGINES:
//   1. AE Text Precomp (https://github.com/work2survive/AE-text-precomp):
//      - Optional 1-click Zero-Shift Precomposition (Default: ON), named
//        "comic balloon <HEX>" with symmetric non-clipping exterior canvas bounds.
//   2. AE Align Anchor Point (https://github.com/work2survive/AE-Align-AnchorPoint):
//      - Automatically centers both the Text Box and Balloon Anchor Points
//        horizontally and vertically with scale/rotation-safe Zero-Shift compensation.
//      - Links the Balloon as a direct child layer of the Text Layer.
//   3. Full Ecosystem Interoperability:
//      - 100% compatible with text layers styled or processed by:
//        * AE-replace-color-emojis (https://github.com/work2survive/AE-replace-color-emojis)
//        * AE-advanced-text-wrap   (https://github.com/work2survive/AE-advanced-text-wrap)
//        * AE-Text-Highlight       (https://github.com/work2survive/AE-Text-Highlight)
//   4. Preset Management System:
//      - Store, Rename, Delete, Open (.json), and Download (.json) presets.
//   5. Arc-Length Geometry & Trim-Paths Tail Perimeter Targeting:
//      - Constant-width or width-randomized Cloud Puffs & Explosion Spikes
//        with depth relative (%) to each individual puff/spike width.
//      - Perimeter Position (%), Tail Start Width (0.1 - 4.0), and Offset (deg).
//   6. In / Out Animation Engine & Custom Expression Telemetry:
//      - Styles: Clementine (Trim from Tail), Bloat (Horizontal Expand Mask),
//        Sparse Dotted to Solid, and Rovi (Inner-Glow Stroke Expanding Fill) —
//        all paired with AE Opacity Typewriter.
//      - Auto Read-Time linked to character count (seconds per 25 characters).
//      - Exposes "Bubble Status" (0=waiting, 1=start, 2=in, 3=reading, 4=out, 5=end)
//        and In / Reading / Out timing controls in Effects for custom expressions.
//   7. Non-Destructive Effect State Backup & Full Reversal:
//      - Stores original text box, content, and transform properties in Effects.
//      - Idempotent Build / Update & 1-click Remove Balloon (full reversal).
//
// REPOSITORY:
//   https://github.com/work2survive/AE-comic-text-bubble
//
// LIVE DEMO:
//   https://work2survive.github.io/AE_JS_builder/?jsx=AE_Comic_Text_Bubble.jsx&autobuild=true
// =============================================================================

(function (thisObj) {
    "use strict";

    var SCRIPT_NAME    = "AE Comic Text Bubble";
    var SCRIPT_VERSION = "v2.1.0";
    var REPO_URL       = "https://github.com/work2survive/AE-comic-text-bubble";
    var ISSUES_URL     = "https://github.com/work2survive/AE-comic-text-bubble/issues";
    var LIVE_DEMO_URL  = "https://work2survive.github.io/AE_JS_builder/?jsx=AE_Comic_Text_Bubble.jsx&autobuild=true";

    var COMPANION_EMOJIS_URL    = "https://github.com/work2survive/AE-replace-color-emojis";
    var COMPANION_HIGHLIGHT_URL = "https://github.com/work2survive/AE-Text-Highlight";
    var COMPANION_WRAP_URL      = "https://github.com/work2survive/AE-advanced-text-wrap";

    var BALLOON_LAYER_TAG    = "AE_COMIC_BALLOON_SHAPE";
    var BALLOON_LAYER_NAME   = "Comic Balloon";
    var ROVI_FILL_LAYER_TAG  = "AE_COMIC_ROVI_FILL_SHAPE";
    var ROVI_FILL_LAYER_NAME = "Comic Balloon Rovi Fill";
    var TARGET_GUIDE_TAG     = "AE_COMIC_TARGET_GUIDE_SHAPE";
    var TARGET_GUIDE_PREFIX  = "Tail Target ";
    var STATE_EFFECT_NAME    = "Comic Balloon State";
    var PRESETS_STORAGE_KEY  = "AE_COMIC_BALLOON_PRESETS_V2";
    var PRESETS_FOLDER_NAME  = "comic_balloon_presets";
    var PRESETS_FILE_NAME    = "presets.json";

    var TYPEWRITER_ANIMATOR_NAME = "Comic Typewriter Animator";
    var BLOAT_MASK_NAME          = "Comic Bloat Mask";
    var TIMING_EFFECT_NAMES = [
        "Bubble Start Delay (s)",
        "Bubble Enable In",
        "Bubble In Time (s)",
        "Bubble Link Read Time",
        "Bubble Sec Per 25 Chars",
        "Bubble Read Time (s)",
        "Bubble Enable Out",
        "Bubble Out Time (s)",
        "Bubble Status",
        "Bubble In Timing",
        "Bubble Reading Timing",
        "Bubble Out Timing",
        "Bubble Envelope"
    ];

    // -------------------------------------------------------------------------
    // 1. Safe Environment, Polyfills & ES3 JSON Helpers
    // -------------------------------------------------------------------------
    var globalObj = (typeof $ !== "undefined" && typeof $.global !== "undefined")
        ? $.global
        : (typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this));

    if (typeof $ === "undefined") {
        globalObj.$ = {
            global: globalObj,
            writeln: function (msg) {
                if (typeof console !== "undefined" && console.log) console.log(msg);
            }
        };
    } else if (typeof $.global === "undefined") {
        $.global = globalObj;
    }

    var ShapeClass = (typeof Shape !== "undefined")
        ? Shape
        : (globalObj.Shape || ((typeof window !== "undefined") ? window.Shape : null) || function () {
            this.vertices = [];
            this.inTangents = [];
            this.outTangents = [];
            this.closed = true;
        });

    function trimStr(s) {
        if (s === null || s === undefined) return "";
        return String(s).replace(/^\s+|\s+$/g, "");
    }

    function clampNum(v, lo, hi, fallback) {
        var n = parseFloat(v);
        if (isNaN(n)) return (fallback !== undefined ? fallback : lo);
        if (n < lo) return lo;
        if (n > hi) return hi;
        return n;
    }

    function escapeJsonStr(str) {
        return String(str)
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n")
            .replace(/\t/g, "\\t");
    }

    function es3Stringify(val, indent, depth) {
        var d = depth || 0;
        var pad = "";
        var innerPad = "";
        var i;
        if (indent) {
            for (i = 0; i < d; i++) pad += indent;
            for (i = 0; i <= d; i++) innerPad += indent;
        }
        if (val === null || val === undefined) return "null";
        var t = typeof val;
        if (t === "boolean") return val ? "true" : "false";
        if (t === "number") return isFinite(val) ? String(val) : "null";
        if (t === "string") return '"' + escapeJsonStr(val) + '"';
        if (val instanceof Array || Object.prototype.toString.call(val) === "[object Array]") {
            if (val.length === 0) return "[]";
            var aParts = [];
            for (i = 0; i < val.length; i++) {
                aParts.push(es3Stringify(val[i], indent, d + 1));
            }
            if (indent) {
                return "[\n" + innerPad + aParts.join(",\n" + innerPad) + "\n" + pad + "]";
            }
            return "[" + aParts.join(",") + "]";
        }
        if (t === "object") {
            var oParts = [];
            for (var k in val) {
                if (val.hasOwnProperty(k) && typeof val[k] !== "function" && val[k] !== undefined) {
                    var sep = indent ? ": " : ":";
                    oParts.push('"' + escapeJsonStr(k) + '"' + sep + es3Stringify(val[k], indent, d + 1));
                }
            }
            if (oParts.length === 0) return "{}";
            if (indent) {
                return "{\n" + innerPad + oParts.join(",\n" + innerPad) + "\n" + pad + "}";
            }
            return "{" + oParts.join(",") + "}";
        }
        return "null";
    }

    var JSONSafe = {
        stringify: function (obj, pretty) {
            if (typeof JSON !== "undefined" && JSON && typeof JSON.stringify === "function") {
                try { return JSON.stringify(obj, null, pretty ? 2 : 0); } catch (e) {}
            }
            return es3Stringify(obj, pretty ? "  " : "", 0);
        },
        parse: function (str) {
            if (!str || typeof str !== "string") return null;
            if (typeof JSON !== "undefined" && JSON && typeof JSON.parse === "function") {
                return JSON.parse(str);
            }
            return eval("(" + str + ")");
        }
    };

    function cloneObject(obj) {
        return JSONSafe.parse(JSONSafe.stringify(obj, false));
    }

    function generateHexId(len) {
        var chars = "0123456789ABCDEF";
        var n = len || 4;
        var out = "";
        for (var i = 0; i < n; i++) {
            out += chars.charAt(Math.floor(Math.random() * 16));
        }
        return out;
    }

    function generateUniquePrecompName(existingHex) {
        var hex = existingHex || generateHexId(4);
        var candidate = "comic balloon " + hex;
        if (existingHex) return candidate;
        try {
            if (typeof app !== "undefined" && app.project && app.project.items) {
                var guard = 0;
                while (guard < 20) {
                    var conflict = false;
                    var count = app.project.items.length;
                    for (var i = 1; i <= count; i++) {
                        var it = app.project.items[i] || app.project.items[i - 1];
                        if (it && it.name === candidate) {
                            conflict = true;
                            break;
                        }
                    }
                    if (!conflict) break;
                    hex = generateHexId(4);
                    candidate = "comic balloon " + hex;
                    guard++;
                }
            }
        } catch (e) {}
        return candidate;
    }

    function hexToRgb(hex) {
        if (!hex) return [1.0, 1.0, 1.0];
        var clean = String(hex).replace("#", "");
        if (clean.length === 3) {
            clean = clean.charAt(0) + clean.charAt(0) +
                    clean.charAt(1) + clean.charAt(1) +
                    clean.charAt(2) + clean.charAt(2);
        }
        var num = parseInt(clean, 16);
        if (isNaN(num)) return [1.0, 1.0, 1.0];
        return [
            ((num >> 16) & 255) / 255,
            ((num >> 8) & 255) / 255,
            (num & 255) / 255
        ];
    }

    function rgbToHex(rgb) {
        if (!rgb || rgb.length < 3) return "#FFFFFF";
        var r = Math.max(0, Math.min(255, Math.round(rgb[0] * 255)));
        var g = Math.max(0, Math.min(255, Math.round(rgb[1] * 255)));
        var b = Math.max(0, Math.min(255, Math.round(rgb[2] * 255)));
        var rh = r.toString(16); if (rh.length < 2) rh = "0" + rh;
        var gh = g.toString(16); if (gh.length < 2) gh = "0" + gh;
        var bh = b.toString(16); if (bh.length < 2) bh = "0" + bh;
        return ("#" + rh + gh + bh).toUpperCase();
    }

    function openExternalUrl(url) {
        try {
            if (typeof window !== "undefined" && typeof window.open === "function") {
                window.open(url, "_blank");
                return;
            }
            if (typeof system !== "undefined" && system.callSystem) {
                if ($.os && $.os.indexOf("Windows") !== -1) {
                    system.callSystem('cmd.exe /c start "" "' + url + '"');
                } else {
                    system.callSystem('open "' + url + '"');
                }
            }
        } catch (e) {}
    }

    var DEFAULT_RANDOM_SEED   = 104729;
    var internalSeedClipboard = "";

    function imul32(a, b) {
        var ah = (a >>> 16) & 0xffff;
        var al = a & 0xffff;
        var bh = (b >>> 16) & 0xffff;
        var bl = b & 0xffff;
        return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
    }

    function sanitizeSeedNumber(val, fallback) {
        var fb = (typeof fallback === "number" && isFinite(fallback)) ? Math.round(Math.abs(fallback)) : DEFAULT_RANDOM_SEED;
        if (val === undefined || val === null) return fb;
        if (typeof val === "number" && isFinite(val)) {
            return Math.abs(Math.round(val)) % 1000000000;
        }
        var s = trimStr(String(val));
        if (!s.length) return fb;
        var digitsOnly = s.replace(/[^0-9]/g, "");
        if (digitsOnly.length > 0) {
            var parsed = parseInt(digitsOnly.substring(0, 9), 10);
            if (!isNaN(parsed) && isFinite(parsed)) {
                return Math.abs(parsed) % 1000000000;
            }
        }
        // Deterministic FNV-1a 32-bit fallback if user pastes non-numeric text
        var h = 2166136261 | 0;
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = imul32(h, 16777619);
        }
        return (h >>> 0) % 1000000000;
    }

    function generateRandomSeedNumber(excludeSeed) {
        var cur = sanitizeSeedNumber(excludeSeed, DEFAULT_RANDOM_SEED);
        var next = cur;
        var guard = 0;
        while (next === cur && guard < 16) {
            next = 100000 + Math.floor(Math.random() * 900000);
            guard++;
        }
        if (next === cur) next = (cur + 137951) % 900000 + 100000;
        return next;
    }

    function seededRandomUnit(seedNum, channelId, indexA, indexB) {
        var s = sanitizeSeedNumber(seedNum, DEFAULT_RANDOM_SEED) | 0;
        var h = (s ^ imul32(((channelId | 0) + 1), 0x9E3779B1)) | 0;
        h = imul32(h ^ (((indexA | 0) + 1) + 0x85EBCA6B), 0xC2B2AE35);
        h = imul32(h ^ (((indexB | 0) + 1) + 0x27D4EB2F), 0x165667B1);
        h = (h ^ (h >>> 15)) | 0;
        h = imul32(h, 0x2C1B3C6D);
        h = (h ^ (h >>> 12)) | 0;
        h = imul32(h, 0x297A2D39);
        var u = (h ^ (h >>> 15)) >>> 0;
        return u / 4294967296.0;
    }

    function seededRandomSigned(seedNum, channelId, indexA, indexB) {
        return seededRandomUnit(seedNum, channelId, indexA, indexB) * 2.0 - 1.0;
    }

    function copySeedToClipboard(seedVal) {
        var cleanStr = String(sanitizeSeedNumber(seedVal, DEFAULT_RANDOM_SEED));
        internalSeedClipboard = cleanStr;
        try {
            if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                navigator.clipboard.writeText(cleanStr);
                return cleanStr;
            }
        } catch (eNav) {}
        try {
            if (typeof document !== "undefined" && typeof document.execCommand === "function" && document.body && document.body.appendChild) {
                var ta = document.createElement("textarea");
                ta.value = cleanStr;
                document.body.appendChild(ta);
                if (typeof ta.select === "function") ta.select();
                document.execCommand("copy");
                document.body.removeChild(ta);
                return cleanStr;
            }
        } catch (eDom) {}
        try {
            if (typeof system !== "undefined" && system.callSystem) {
                if ($.os && $.os.indexOf("Windows") !== -1) {
                    system.callSystem('cmd.exe /c echo|set /p="' + cleanStr + '"|clip');
                } else {
                    system.callSystem('printf "%s" "' + cleanStr + '" | pbcopy');
                }
            }
        } catch (eSys) {}
        return cleanStr;
    }

    function readSeedFromClipboard(onResult) {
        try {
            if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.readText === "function") {
                var p = navigator.clipboard.readText();
                if (p && typeof p.then === "function") {
                    p.then(function (txt) {
                        var candidate = (txt && trimStr(txt).length > 0) ? trimStr(txt) : internalSeedClipboard;
                        onResult(candidate);
                    }, function () {
                        onResult(internalSeedClipboard);
                    });
                    return;
                }
            }
        } catch (eNavR) {}
        try {
            if (typeof system !== "undefined" && system.callSystem) {
                var out = "";
                if ($.os && $.os.indexOf("Windows") !== -1) {
                    out = system.callSystem('powershell -NoProfile -Command "Get-Clipboard"');
                } else {
                    out = system.callSystem("pbpaste");
                }
                if (out && trimStr(out).length > 0) {
                    onResult(trimStr(out));
                    return;
                }
            }
        } catch (eSysR) {}
        onResult(internalSeedClipboard);
    }

    // -------------------------------------------------------------------------
    // 2. Preset System (Built-in Defaults + Store, Rename, Delete, Open, Download)
    // -------------------------------------------------------------------------
    var GEOMETRY_KEYS   = ["square", "rounded", "electric", "cloud", "explosion", "wobbly", "bubble_lines", "blocky"];
    var GEOMETRY_LABELS = ["Square", "Rounded Corners", "Electric", "Cloud Shape (Thoughts)", "Explosion / Shout", "Wobbly", "Bubble Lines", "Blocky"];

    var TAIL_KEYS       = ["none", "line", "triangle", "curved_triangle", "lightning", "clouds"];
    var TAIL_LABELS     = ["None", "Line", "Triangle Sharp", "Curved Triangle", "Lightning Shaped", "Thinking Clouds"];

    var TAIL_PLACEMENT_KEYS   = ["perimeter", "target"];
    var TAIL_PLACEMENT_LABELS = [
        "1. Trim Paths Perimeter (%)",
        "2. Null Object Target (Closest Pt)"
    ];

    var STROKE_KEYS     = ["none", "solid", "variable", "dotted"];
    var STROKE_LABELS   = ["None", "Solid (Thickness)", "Variable Thickness (Min & Max)", "Dotted (Whisper)"];

    var ANIM_KEYS       = ["none", "clementine", "bloat", "sparse_dots", "rovi"];
    var ANIM_LABELS     = [
        "None (Static)",
        "1. Clementine (Trim from Tail)",
        "2. Bloat (Horizontal Expand Mask)",
        "3. Sparse Dotted to Solid",
        "4. Rovi (Inner Glow Stroke Fill)"
    ];

    function getDefaultPresets() {
        return {
            "Classic Speech": {
                geometry: "rounded",
                padX: 36,
                padY: 26,
                cornerRadius: 28,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "triangle",
                tailPlacementMode: "perimeter",
                tailTargetSnapTip: true,
                tailPosition: 56,
                tailStartWidth: 2.5,
                tailStart: 54.75,
                tailEnd: 57.25,
                tailOffset: 0,
                tailLength: 85,
                tailAngle: 12,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Comic Ink Box": {
                geometry: "square",
                padX: 34,
                padY: 24,
                cornerRadius: 0,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "triangle",
                tailPosition: 49,
                tailStartWidth: 2.4,
                tailStart: 47.8,
                tailEnd: 50.2,
                tailOffset: 0,
                tailLength: 80,
                tailAngle: -10,
                fillEnabled: true,
                fillColor: "#FFFDF5",
                fillOpacity: 100,
                strokeStyle: "variable",
                strokeColor: "#0F172A",
                strokeWidth: 6,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Electric Speech": {
                geometry: "electric",
                padX: 36,
                padY: 26,
                cornerRadius: 0,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "curved_triangle",
                tailPosition: 52,
                tailStartWidth: 2.4,
                tailStart: 50.8,
                tailEnd: 53.2,
                tailOffset: 0,
                tailLength: 75,
                tailAngle: -10,
                tailCurve: 50,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Thought Cloud": {
                geometry: "cloud",
                padX: 40,
                padY: 30,
                cornerRadius: 28,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 44,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "clouds",
                tailPosition: 57,
                tailStartWidth: 2.0,
                tailStart: 56.0,
                tailEnd: 58.0,
                tailOffset: 0,
                tailLength: 95,
                tailAngle: 15,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#1E293B",
                strokeWidth: 4,
                strokeMinWidth: 2,
                strokeMaxWidth: 8,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Explosion Shout!": {
                geometry: "explosion",
                padX: 42,
                padY: 32,
                cornerRadius: 0,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 90,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "lightning",
                tailPosition: 56,
                tailStartWidth: 3.2,
                tailStart: 54.4,
                tailEnd: 57.6,
                tailOffset: 0,
                tailLength: 100,
                tailAngle: 10,
                fillEnabled: true,
                fillColor: "#FFE600",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 6,
                strokeMinWidth: 2,
                strokeMaxWidth: 10,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.5,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.1,
                outTime: 0.4,
                makePrecomp: true
            },
            "Wobbly": {
                geometry: "wobbly",
                padX: 38,
                padY: 28,
                cornerRadius: 28,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 14,
                wobblyDepth: 10,
                wobblyWidthRand: 65,
                tailStyle: "triangle",
                tailPosition: 43,
                tailStartWidth: 2.5,
                tailStart: 41.75,
                tailEnd: 44.25,
                tailOffset: 0,
                tailLength: 85,
                tailAngle: -18,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Bubble Lines": {
                geometry: "bubble_lines",
                padX: 24,
                padY: 16,
                cornerRadius: 18,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "triangle",
                tailPosition: 54,
                tailStartWidth: 2.5,
                tailStart: 52.75,
                tailEnd: 55.25,
                tailOffset: 0,
                tailLength: 80,
                tailAngle: 12,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Blocky": {
                geometry: "blocky",
                padX: 24,
                padY: 16,
                cornerRadius: 14,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "triangle",
                tailPosition: 54,
                tailStartWidth: 2.5,
                tailStart: 52.75,
                tailEnd: 55.25,
                tailOffset: 0,
                tailLength: 80,
                tailAngle: 12,
                fillEnabled: true,
                fillColor: "#FFFFFF",
                fillOpacity: 100,
                strokeStyle: "solid",
                strokeColor: "#111111",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 9,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            },
            "Whisper Dotted": {
                geometry: "rounded",
                padX: 36,
                padY: 26,
                cornerRadius: 36,
                electricPoint: 58,
                electricSkew: -22,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "line",
                tailPosition: 55,
                tailStartWidth: 1.5,
                tailStart: 54.25,
                tailEnd: 55.75,
                tailOffset: 0,
                tailLength: 75,
                tailAngle: 15,
                fillEnabled: true,
                fillColor: "#F8FAFC",
                fillOpacity: 100,
                strokeStyle: "dotted",
                strokeColor: "#334155",
                strokeWidth: 4,
                strokeMinWidth: 2,
                strokeMaxWidth: 8,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.7,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.3,
                outTime: 0.6,
                makePrecomp: true
            },
            "Electric Radio": {
                geometry: "electric",
                padX: 34,
                padY: 24,
                cornerRadius: 0,
                electricPoint: 62,
                electricSkew: 24,
                cloudPuffs: 12,
                cloudDepth: 42,
                cloudWidthRand: 0,
                spikeCount: 18,
                spikeDepth: 85,
                spikeWidthRand: 0,
                wobblyWaves: 0,
                wobblyDepth: 0,
                wobblyWidthRand: 65,
                tailStyle: "lightning",
                tailPosition: 54,
                tailStartWidth: 2.8,
                tailStart: 52.6,
                tailEnd: 55.4,
                tailOffset: 0,
                tailLength: 95,
                tailAngle: -15,
                fillEnabled: true,
                fillColor: "#E0F7FA",
                fillOpacity: 100,
                strokeStyle: "variable",
                strokeColor: "#0A2540",
                strokeWidth: 5,
                strokeMinWidth: 2,
                strokeMaxWidth: 8,
                dotGap: 12,
                animStyle: "none",
                startDelay: 0,
                inTime: 0.6,
                readTime: 2.0,
                linkReadTime: true,
                secPer25: 1.2,
                outTime: 0.5,
                makePrecomp: true
            }
        };
    }

    function normalizePresetData(raw) {
        var def = getDefaultPresets()["Classic Speech"];
        if (!raw || typeof raw !== "object") return cloneObject(def);

        var tPos = def.tailPosition;
        var tWidth = def.tailStartWidth;

        if (raw.tailPosition !== undefined && raw.tailPosition !== null) {
            tPos = clampNum(raw.tailPosition, 0, 100, def.tailPosition);
        } else if (raw.tailStart !== undefined && raw.tailEnd !== undefined) {
            var s0 = ((parseFloat(raw.tailStart) || 0) % 100 + 100) % 100;
            var e0 = ((parseFloat(raw.tailEnd) || 0) % 100 + 100) % 100;
            var sp0 = ((e0 - s0) % 100 + 100) % 100;
            if (sp0 > 50) {
                var tmp0 = s0; s0 = e0; e0 = tmp0;
                sp0 = 100 - sp0;
            }
            tPos = (s0 + sp0 * 0.5) % 100;
            if (raw.tailStartWidth === undefined) {
                tWidth = sp0;
            }
        }

        if (raw.tailStartWidth !== undefined && raw.tailStartWidth !== null) {
            tWidth = raw.tailStartWidth;
        }

        tPos   = Math.round(clampNum(tPos, 0, 100, def.tailPosition) * 10) / 10;
        tWidth = Math.round(clampNum(tWidth, 0.1, 4.0, def.tailStartWidth) * 10) / 10;

        var halfW = tWidth * 0.5;
        var computedStart = ((tPos - halfW) % 100 + 100) % 100;
        var computedEnd   = ((tPos + halfW) % 100 + 100) % 100;

        var rawCloudD = raw.cloudDepth;
        var rawSpikeD = raw.spikeDepth;
        // Seamless upgrade from v2.0 pixel depths when width randomizer fields were absent
        if (raw.cloudWidthRand === undefined && typeof rawCloudD === "number" && rawCloudD <= 25) {
            rawCloudD = Math.round(rawCloudD * 2.3);
        }
        if (raw.spikeWidthRand === undefined && typeof rawSpikeD === "number" && rawSpikeD <= 40) {
            rawSpikeD = Math.round(rawSpikeD * 3.0);
        }

        var aStyle = def.animStyle;
        if (raw.animStyle === "none" || raw.animStyle === "clementine" || raw.animStyle === "bloat" || raw.animStyle === "sparse_dots" || raw.animStyle === "rovi") {
            aStyle = raw.animStyle;
        }

        var gKey = def.geometry;
        if (raw.geometry === "square" || raw.geometry === "rounded" || raw.geometry === "electric" || raw.geometry === "cloud" || raw.geometry === "explosion" || raw.geometry === "wobbly" || raw.geometry === "bubble_lines" || raw.geometry === "blocky") {
            gKey = raw.geometry;
        } else if (raw.geometry === "dyamond" || raw.geometry === "diamond") {
            gKey = "wobbly";
        } else if (raw.geometry === "bubble lines") {
            gKey = "bubble_lines";
        }

        var defaultWWaves = (gKey === "wobbly") ? 14 : 0;
        var defaultWDepth = (gKey === "wobbly") ? 10 : 0;
        var rawWWaves = (raw.wobblyWaves !== undefined) ? raw.wobblyWaves : raw.dyamondWaves;
        var rawWDepth = (raw.wobblyDepth !== undefined) ? raw.wobblyDepth : raw.dyamondDepth;
        var rawWRand  = (raw.wobblyWidthRand !== undefined) ? raw.wobblyWidthRand : raw.dyamondWidthRand;

        return {
            geometry: gKey,
            padX: clampNum(raw.padX, 0, 200, def.padX),
            padY: clampNum(raw.padY, 0, 200, def.padY),
            cornerRadius: clampNum(raw.cornerRadius, 0, 200, def.cornerRadius),
            electricPoint: Math.round(clampNum(raw.electricPoint, 10, 150, 58)),
            electricSkew: Math.round(clampNum(raw.electricSkew, -75, 75, -22)),
            cloudPuffs: Math.round(clampNum(raw.cloudPuffs, 6, 30, def.cloudPuffs)),
            cloudDepth: Math.round(clampNum(rawCloudD, 10, 120, def.cloudDepth)),
            cloudWidthRand: Math.round(clampNum(raw.cloudWidthRand, 0, 100, 0)),
            spikeCount: Math.round(clampNum(raw.spikeCount, 6, 40, def.spikeCount)),
            spikeDepth: Math.round(clampNum(rawSpikeD, 15, 220, def.spikeDepth)),
            spikeWidthRand: Math.round(clampNum(raw.spikeWidthRand, 0, 100, 0)),
            wobblyWaves: Math.round(clampNum(rawWWaves, 0, 36, defaultWWaves)),
            wobblyDepth: Math.round(clampNum(rawWDepth, 0, 50, defaultWDepth)),
            wobblyWidthRand: Math.round(clampNum(rawWRand !== undefined ? rawWRand : 65, 0, 100, 65)),
            randomSeed: sanitizeSeedNumber(raw.randomSeed, DEFAULT_RANDOM_SEED),
            tailStyle: (raw.tailStyle === "none" || raw.tailStyle === "line" || raw.tailStyle === "triangle" || raw.tailStyle === "curved_triangle" || raw.tailStyle === "lightning" || raw.tailStyle === "clouds") ? raw.tailStyle : def.tailStyle,
            tailPlacementMode: (raw.tailPlacementMode === "target") ? "target" : "perimeter",
            tailTargetSnapTip: (raw.tailTargetSnapTip !== undefined) ? Boolean(raw.tailTargetSnapTip) : true,
            tailPosition: tPos,
            tailStartWidth: tWidth,
            tailStart: computedStart,
            tailEnd: computedEnd,
            tailOffset: clampNum(raw.tailOffset, -360, 360, def.tailOffset),
            tailLength: clampNum(raw.tailLength, 15, 450, def.tailLength),
            tailAngle: clampNum(raw.tailAngle, -75, 75, def.tailAngle),
            tailCurve: Math.round(clampNum(raw.tailCurve, -100, 100, 45)),
            fillEnabled: (raw.fillEnabled !== undefined) ? Boolean(raw.fillEnabled) : true,
            fillColor: (typeof raw.fillColor === "string" && raw.fillColor.length >= 4) ? raw.fillColor.toUpperCase() : def.fillColor,
            fillOpacity: clampNum(raw.fillOpacity, 0, 100, def.fillOpacity),
            strokeStyle: (raw.strokeStyle === "none" || raw.strokeStyle === "solid" || raw.strokeStyle === "variable" || raw.strokeStyle === "dotted") ? raw.strokeStyle : def.strokeStyle,
            strokeColor: (typeof raw.strokeColor === "string" && raw.strokeColor.length >= 4) ? raw.strokeColor.toUpperCase() : def.strokeColor,
            strokeWidth: clampNum(raw.strokeWidth, 0.5, 60, def.strokeWidth),
            strokeMinWidth: clampNum(raw.strokeMinWidth, 0.5, 60, def.strokeMinWidth),
            strokeMaxWidth: clampNum(raw.strokeMaxWidth, 0.5, 60, def.strokeMaxWidth),
            dotGap: clampNum(raw.dotGap, 2, 80, def.dotGap),
            animStyle: aStyle,
            startDelay: Math.round(clampNum(raw.startDelay, 0, 30, def.startDelay) * 10) / 10,
            enableIn: (raw.enableIn !== undefined) ? Boolean(raw.enableIn) : true,
            inTime: Math.round(clampNum(raw.inTime, 0.1, 10, def.inTime) * 10) / 10,
            readTime: Math.round(clampNum(raw.readTime, 0.2, 60, def.readTime) * 10) / 10,
            linkReadTime: (raw.linkReadTime !== undefined) ? Boolean(raw.linkReadTime) : true,
            secPer25: Math.round(clampNum(raw.secPer25, 0.2, 10, def.secPer25) * 10) / 10,
            enableOut: (raw.enableOut !== undefined) ? Boolean(raw.enableOut) : true,
            outTime: Math.round(clampNum(raw.outTime, 0.1, 10, def.outTime) * 10) / 10,
            makePrecomp: (raw.makePrecomp !== undefined) ? Boolean(raw.makePrecomp) : true
        };
    }

    var PRESETS = getDefaultPresets();

    function getPresetsFileObj() {
        try {
            if (typeof Folder === "undefined" || typeof File === "undefined") return null;
            var baseFolder = null;
            try {
                if (typeof $.fileName === "string" && $.fileName.length > 0) {
                    var sf = new File($.fileName);
                    if (sf.parent && sf.parent.exists) baseFolder = sf.parent;
                }
            } catch (e1) {}
            if (!baseFolder && Folder.userData) {
                baseFolder = Folder.userData;
            }
            if (!baseFolder) return null;
            var pFolder = new Folder(baseFolder.fsName + "/" + PRESETS_FOLDER_NAME);
            if (!pFolder.exists) {
                try { pFolder.create(); } catch (eCr) {}
            }
            if (pFolder.exists) {
                return new File(pFolder.fsName + "/" + PRESETS_FILE_NAME);
            }
        } catch (e) {}
        return null;
    }

    function loadStoredPresets() {
        var loadedMap = null;

        // 1. Browser localStorage (AE_JS_builder live demo)
        try {
            if (typeof window !== "undefined" && window.localStorage) {
                var lsRaw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
                if (lsRaw) {
                    var lsParsed = JSONSafe.parse(lsRaw);
                    if (lsParsed && typeof lsParsed === "object") {
                        loadedMap = lsParsed.presets || lsParsed;
                    }
                }
            }
        } catch (eLS) {}

        // 2. Native AE app.settings
        if (!loadedMap) {
            try {
                if (typeof app !== "undefined" && app.settings && app.settings.haveSetting("AE_Comic_Balloon", PRESETS_STORAGE_KEY)) {
                    var setRaw = app.settings.getSetting("AE_Comic_Balloon", PRESETS_STORAGE_KEY);
                    if (setRaw) {
                        var setParsed = JSONSafe.parse(setRaw);
                        if (setParsed && typeof setParsed === "object") {
                            loadedMap = setParsed.presets || setParsed;
                        }
                    }
                }
            } catch (eSet) {}
        }

        // 3. External JSON file on disk
        if (!loadedMap) {
            try {
                var pf = getPresetsFileObj();
                if (pf && pf.exists) {
                    pf.encoding = "UTF-8";
                    if (pf.open("r")) {
                        var fTxt = pf.read();
                        pf.close();
                        var fParsed = JSONSafe.parse(fTxt);
                        if (fParsed && typeof fParsed === "object") {
                            loadedMap = fParsed.presets || fParsed;
                        }
                    }
                }
            } catch (eFile) {}
        }

        if (loadedMap && typeof loadedMap === "object") {
            var nextMap = {};
            var count = 0;
            for (var k in loadedMap) {
                if (loadedMap.hasOwnProperty(k) && loadedMap[k] && typeof loadedMap[k] === "object") {
                    nextMap[k] = normalizePresetData(loadedMap[k]);
                    count++;
                }
            }
            if (count > 0) {
                PRESETS = nextMap;
            }
        }
    }

    function persistPresets() {
        var payloadObj = {
            name: "AE Comic Text Bubble Presets",
            version: "2.0",
            presets: PRESETS
        };
        var jsonStr = JSONSafe.stringify(payloadObj, true);

        try {
            if (typeof window !== "undefined" && window.localStorage) {
                window.localStorage.setItem(PRESETS_STORAGE_KEY, jsonStr);
            }
        } catch (eLS) {}

        try {
            if (typeof app !== "undefined" && app.settings && typeof app.settings.saveSetting === "function") {
                app.settings.saveSetting("AE_Comic_Balloon", PRESETS_STORAGE_KEY, jsonStr);
            }
        } catch (eSet) {}

        try {
            var pf = getPresetsFileObj();
            if (pf) {
                pf.encoding = "UTF-8";
                if (pf.open("w")) {
                    pf.write(jsonStr);
                    pf.close();
                }
            }
        } catch (eFile) {}
    }

    loadStoredPresets();

    // -------------------------------------------------------------------------
    // 3. Composition, Text Layer & Ecosystem Sibling Helpers
    // -------------------------------------------------------------------------
    function getActiveComp() {
        if (typeof app === "undefined" || !app.project) return null;
        var active = app.project.activeItem;
        if (active && (active instanceof CompItem || active.layers)) {
            return active;
        }
        if (app.project.items) {
            var len = app.project.items.length;
            for (var i = 1; i <= len; i++) {
                var it = app.project.items[i] || app.project.items[i - 1];
                if (it && (it instanceof CompItem || it.layers)) {
                    if (it.selectedLayers && it.selectedLayers.length > 0) return it;
                }
            }
            for (var j = 1; j <= len; j++) {
                var it2 = app.project.items[j] || app.project.items[j - 1];
                if (it2 && (it2 instanceof CompItem || it2.layers)) return it2;
            }
        }
        return null;
    }

    function getCompLayerCount(comp) {
        if (!comp || !comp.layers) return 0;
        return (typeof comp.numLayers === "number") ? comp.numLayers : (comp.layers.length || 0);
    }

    function getCompLayerAt(comp, oneBasedIdx) {
        if (!comp || !comp.layers) return null;
        if (typeof comp.layer === "function") {
            try {
                var l = comp.layer(oneBasedIdx);
                if (l) return l;
            } catch (e) {}
        }
        return comp.layers[oneBasedIdx] || comp.layers[oneBasedIdx - 1] || null;
    }

    function isTextLayer(layer) {
        if (!layer) return false;
        try {
            if (typeof TextLayer !== "undefined" && layer instanceof TextLayer) return true;
            if (layer.matchName === "ADBE Text Layer") return true;
            return Boolean(
                layer.property("ADBE Text Properties") ||
                layer.property("Text") ||
                layer.property("Source Text")
            );
        } catch (e) {
            return false;
        }
    }

    function isComicBalloonShapeLayer(layer) {
        if (!layer) return false;
        try {
            if (layer.comment && String(layer.comment).indexOf(BALLOON_LAYER_TAG) !== -1) return true;
            if (layer.name === BALLOON_LAYER_NAME) return true;
        } catch (e) {}
        return false;
    }

    function isRoviFillLayer(layer) {
        if (!layer) return false;
        try {
            if (layer.comment && String(layer.comment).indexOf(ROVI_FILL_LAYER_TAG) !== -1) return true;
            if (layer.name === ROVI_FILL_LAYER_NAME) return true;
        } catch (e) {}
        return false;
    }

    function isTargetGuideLayer(layer) {
        if (!layer) return false;
        try {
            if (layer.comment && String(layer.comment).indexOf(TARGET_GUIDE_TAG) !== -1) return true;
            if (layer.name && String(layer.name).indexOf(TARGET_GUIDE_PREFIX) === 0) return true;
        } catch (e) {}
        return false;
    }

    function extractTargetGuideHex(layer) {
        if (!layer) return "";
        try {
            var cmt = layer.comment ? String(layer.comment) : "";
            var tagPrefix = TARGET_GUIDE_TAG + ":";
            var idx = cmt.indexOf(tagPrefix);
            if (idx !== -1) {
                return trimStr(cmt.substring(idx + tagPrefix.length));
            }
            var nm = layer.name ? String(layer.name) : "";
            if (nm.indexOf(TARGET_GUIDE_PREFIX) === 0) {
                return trimStr(nm.substring(TARGET_GUIDE_PREFIX.length));
            }
        } catch (e) {}
        return "";
    }

    function findTargetGuideLayer(comp, hexCode) {
        if (!comp) return null;
        var count = getCompLayerCount(comp);
        var wantedName = hexCode ? (TARGET_GUIDE_PREFIX + hexCode) : "";
        var wantedTag  = hexCode ? (TARGET_GUIDE_TAG + ":" + hexCode) : TARGET_GUIDE_TAG;
        var fallbackGuide = null;
        for (var i = 1; i <= count; i++) {
            var lyr = getCompLayerAt(comp, i);
            if (!lyr || !isTargetGuideLayer(lyr)) continue;
            if (!fallbackGuide) fallbackGuide = lyr;
            if (hexCode) {
                var c = lyr.comment ? String(lyr.comment) : "";
                if (c.indexOf(wantedTag) !== -1 || lyr.name === wantedName) {
                    return lyr;
                }
            } else {
                return lyr;
            }
        }
        return hexCode ? null : fallbackGuide;
    }

    function removeTargetGuideLayer(comp, hexCode) {
        if (!comp) return;
        var count = getCompLayerCount(comp);
        for (var i = count; i >= 1; i--) {
            var lyr = getCompLayerAt(comp, i);
            if (!lyr || !isTargetGuideLayer(lyr)) continue;
            if (!hexCode || extractTargetGuideHex(lyr) === hexCode) {
                try { lyr.remove(); } catch (eRMG) {}
            }
        }
    }

    /**
     * Creates or reuses the draggable AE Null Object ("Tail Target <HEX>") in `comp`.
     * Preserves any existing Position when updating so user placement is never lost.
     */
    function ensureTargetGuideLayer(comp, hexCode, defaultWorldPos, refLayerAbove) {
        if (!comp) return null;
        var code = hexCode || generateHexId(4);
        var guideName = TARGET_GUIDE_PREFIX + code;
        var guideTag  = TARGET_GUIDE_TAG + ":" + code;
        var spawnPos  = [
            Math.round(((defaultWorldPos && defaultWorldPos[0]) || 0) * 10) / 10,
            Math.round(((defaultWorldPos && defaultWorldPos[1]) || 0) * 10) / 10
        ];

        var existing = findTargetGuideLayer(comp, code);
        if (existing) {
            if (existing.nullLayer || typeof comp.layers.addNull !== "function") {
                try { existing.name = guideName; } catch (eGN) {}
                try { existing.comment = guideTag; } catch (eGC) {}
                try { existing.guideLayer = true; } catch (eG1) {}
                try { existing.enabled = true; } catch (eGE) {}
                try {
                    var exW = (existing.width && existing.width > 0 && existing.width <= 250) ? existing.width : 0;
                    var exH = (existing.height && existing.height > 0 && existing.height <= 250) ? existing.height : 0;
                    setLayerAnchorSafe(existing, exW * 0.5, exH * 0.5, 0);
                } catch (eExAp) {}
                return existing;
            }
            // Migrate legacy shape guide layer to real Null Object at the exact same Position
            try {
                var oldP = getLayerPositionValue(existing);
                if (oldP && oldP.length >= 2) {
                    spawnPos = [oldP[0], oldP[1]];
                }
            } catch (eOldP) {}
            try { existing.remove(); } catch (eRmOld) {}
        }

        var gLayer = (typeof comp.layers.addNull === "function")
            ? comp.layers.addNull()
            : comp.layers.addShape();
        gLayer.name = guideName;
        try { gLayer.comment = guideTag; } catch (eGC2) {}
        try { gLayer.guideLayer = true; } catch (eG2) {}
        try { gLayer.label = 1; } catch (eGLb) {}
        try { gLayer.threeDLayer = false; } catch (eG3D) {}
        try { gLayer.enabled = true; } catch (eGE2) {}

        var apX = 0, apY = 0;
        var scVal = 100;
        try {
            if (gLayer.width && gLayer.height && gLayer.width > 0 && gLayer.width <= 250 && gLayer.height > 0 && gLayer.height <= 250) {
                apX = gLayer.width * 0.5;
                apY = gLayer.height * 0.5;
                if (gLayer.width > 60) scVal = 38;
            }
        } catch (eNDim) {}
        setLayerAnchorSafe(gLayer, apX, apY, 0);
        setLayerPositionSafe(gLayer, spawnPos[0], spawnPos[1], 0);
        setLayerScaleSafe(gLayer, scVal, scVal, 100);

        if (refLayerAbove) {
            try { gLayer.moveBefore(refLayerAbove); } catch (eGMv) {}
            gLayer = findTargetGuideLayer(comp, code) || gLayer;
        }
        return gLayer;
    }

    function isComicBalloonPrecompLayer(layer) {
        if (!layer) return false;
        try {
            if (readLayerStateEffect(layer)) {
                if (layer.source && layer.source.layers) return true;
            }
            if (layer.source && layer.source.layers && /^comic balloon [0-9A-Fa-f]{4,8}$/.test(layer.name || "")) {
                return true;
            }
        } catch (e) {}
        return false;
    }

    function findChildBalloonForText(comp, textLayer) {
        var count = getCompLayerCount(comp);
        for (var i = 1; i <= count; i++) {
            var lyr = getCompLayerAt(comp, i);
            if (lyr && isComicBalloonShapeLayer(lyr) && lyr.parent === textLayer) {
                return lyr;
            }
        }
        return null;
    }

    /**
     * Finds sibling helper child layers parented to textLayer from ecosystem tools:
     *   - AE-replace-color-emojis (comment "AE_COLOR_EMOJI_CHILD" or " - Color Emojis")
     *   - AE-Text-Highlight       (comment "AE_TEXT_HIGHLIGHT" or " - Highlights")
     *   - Any other non-balloon child layer parented to textLayer
     */
    function collectSiblingChildren(comp, textLayer) {
        var above = [];
        var below = [];
        var all = [];
        if (!comp || !textLayer) return { all: all, above: above, below: below };
        var count = getCompLayerCount(comp);
        for (var i = 1; i <= count; i++) {
            var lyr = getCompLayerAt(comp, i);
            if (!lyr || lyr === textLayer || isComicBalloonShapeLayer(lyr) || isRoviFillLayer(lyr) || isTargetGuideLayer(lyr)) continue;
            if (lyr.parent === textLayer) {
                all.push(lyr);
                if (lyr.index < textLayer.index) {
                    above.push(lyr);
                } else {
                    below.push(lyr);
                }
            }
        }
        return { all: all, above: above, below: below };
    }

    /**
     * Resolves the active user target in `comp`:
     *   - { mode: "precomp", comp, precompLayer, precompItem, innerTextLayer, balloonLayer }
     *   - { mode: "text",    comp, textLayer, balloonLayer }
     */
    function resolveTargetContext(allowFallbackFirstLayer) {
        var comp = getActiveComp();
        if (!comp) return null;

        // If user is currently inside a "comic balloon <HEX>" precomp itself, check if they selected inner layers
        var sel = comp.selectedLayers || [];
        var i, lyr;

        for (i = 0; i < sel.length; i++) {
            lyr = sel[i];
            if (isTargetGuideLayer(lyr)) {
                var gHex = extractTargetGuideHex(lyr);
                var gTot = getCompLayerCount(comp);
                for (var gi = 1; gi <= gTot; gi++) {
                    var gl = getCompLayerAt(comp, gi);
                    if (!gl || gl === lyr) continue;
                    var st = readLayerStateEffect(gl);
                    if (isComicBalloonPrecompLayer(gl) && (!gHex || (st && st.precompHex === gHex) || gl.name === ("comic balloon " + gHex))) {
                        var gpItem = gl.source;
                        var gInTxt = null, gInBln = null;
                        var gpCnt = getCompLayerCount(gpItem);
                        for (var gk = 1; gk <= gpCnt; gk++) {
                            var gil = getCompLayerAt(gpItem, gk);
                            if (!gInTxt && isTextLayer(gil)) gInTxt = gil;
                            if (!gInBln && isComicBalloonShapeLayer(gil)) gInBln = gil;
                        }
                        if (gInTxt) {
                            return {
                                mode: "precomp",
                                comp: comp,
                                precompLayer: gl,
                                precompItem: gpItem,
                                textLayer: gInTxt,
                                balloonLayer: gInBln
                            };
                        }
                    }
                    if (isTextLayer(gl) && st && (!gHex || st.precompHex === gHex)) {
                        return {
                            mode: "text",
                            comp: comp,
                            textLayer: gl,
                            balloonLayer: findChildBalloonForText(comp, gl)
                        };
                    }
                }
            }
            if (isComicBalloonPrecompLayer(lyr)) {
                var pItem = lyr.source;
                var innerText = null;
                var innerBalloon = null;
                var pCount = getCompLayerCount(pItem);
                for (var k = 1; k <= pCount; k++) {
                    var il = getCompLayerAt(pItem, k);
                    if (!innerText && isTextLayer(il)) innerText = il;
                    if (!innerBalloon && isComicBalloonShapeLayer(il)) innerBalloon = il;
                }
                if (innerText) {
                    return {
                        mode: "precomp",
                        comp: comp,
                        precompLayer: lyr,
                        precompItem: pItem,
                        textLayer: innerText,
                        balloonLayer: innerBalloon
                    };
                }
            }
            if (isComicBalloonShapeLayer(lyr) && lyr.parent && isTextLayer(lyr.parent)) {
                return {
                    mode: "text",
                    comp: comp,
                    textLayer: lyr.parent,
                    balloonLayer: lyr
                };
            }
            if (isTextLayer(lyr)) {
                return {
                    mode: "text",
                    comp: comp,
                    textLayer: lyr,
                    balloonLayer: findChildBalloonForText(comp, lyr)
                };
            }
            // If user selected a Highlight or Color Emoji child layer, resolve to its parent text layer
            if (lyr && lyr.parent && isTextLayer(lyr.parent)) {
                return {
                    mode: "text",
                    comp: comp,
                    textLayer: lyr.parent,
                    balloonLayer: findChildBalloonForText(comp, lyr.parent)
                };
            }
        }

        if (allowFallbackFirstLayer) {
            var total = getCompLayerCount(comp);
            for (i = 1; i <= total; i++) {
                lyr = getCompLayerAt(comp, i);
                if (isComicBalloonPrecompLayer(lyr)) {
                    var pItem2 = lyr.source;
                    var innerText2 = null;
                    var innerBalloon2 = null;
                    var pCount2 = getCompLayerCount(pItem2);
                    for (var k2 = 1; k2 <= pCount2; k2++) {
                        var il2 = getCompLayerAt(pItem2, k2);
                        if (!innerText2 && isTextLayer(il2)) innerText2 = il2;
                        if (!innerBalloon2 && isComicBalloonShapeLayer(il2)) innerBalloon2 = il2;
                    }
                    if (innerText2) {
                        return {
                            mode: "precomp",
                            comp: comp,
                            precompLayer: lyr,
                            precompItem: pItem2,
                            textLayer: innerText2,
                            balloonLayer: innerBalloon2
                        };
                    }
                }
                if (isTextLayer(lyr)) {
                    return {
                        mode: "text",
                        comp: comp,
                        textLayer: lyr,
                        balloonLayer: findChildBalloonForText(comp, lyr)
                    };
                }
            }
        }

        return { mode: "none", comp: comp };
    }

    /**
     * Used in Live Demo / empty stage (&autobuild=true) when comp has zero layers:
     * Creates a clean sample comic text layer so Build works out of the box.
     */
    function ensureTargetOrSampleText() {
        var ctx = resolveTargetContext(true);
        if (!ctx) {
            if (typeof app !== "undefined" && app.project && app.project.items && typeof app.project.items.addComp === "function") {
                var newC = app.project.items.addComp("Main Comp", 1280, 720, 1, 10, 30);
                app.project.activeItem = newC;
                ctx = { mode: "none", comp: newC };
            } else {
                return null;
            }
        }
        if (ctx.mode !== "none") return ctx;

        var comp = ctx.comp;
        if (getCompLayerCount(comp) === 0 && comp.layers && typeof comp.layers.addText === "function") {
            var sampleStr = "POW! Comic Balloon\nReady for Action Right Now!\nLet's Go!";
            var tLayer = comp.layers.addText(sampleStr);
            tLayer.name = "Dialogue Text";
            try {
                var srcProp = tLayer.property("Source Text");
                if (srcProp) {
                    var doc = srcProp.value;
                    if (doc && typeof doc === "object") {
                        doc.text = sampleStr;
                        doc.fontSize = 44;
                        doc.leading = 54;
                        doc.fillColor = [0.07, 0.09, 0.14];
                        doc.applyFill = true;
                        if (typeof ParagraphJustification !== "undefined") {
                            doc.justification = ParagraphJustification.CENTER_JUSTIFY;
                        }
                        srcProp.setValue(doc);
                    }
                }
                tLayer.property("Transform").property("Position").setValue([comp.width / 2, comp.height * 0.44]);
                tLayer.selected = true;
            } catch (eSample) {}
            return {
                mode: "text",
                comp: comp,
                textLayer: tLayer,
                balloonLayer: null
            };
        }

        return ctx;
    }

    // -------------------------------------------------------------------------
    // 4. Original Text Box, Content & Transform Backup in Effect Layer Controls
    // -------------------------------------------------------------------------
    function getTextDocumentSafe(textLayer) {
        if (!textLayer) return null;
        try {
            var srcProp = textLayer.property("Source Text");
            if (!srcProp) {
                var tp = textLayer.property("ADBE Text Properties") || textLayer.property("Text");
                if (tp) srcProp = tp.property("ADBE Text Document") || tp.property("Source Text");
            }
            if (srcProp) return srcProp.value;
        } catch (e) {}
        return null;
    }

    function getLayerBounds(layer, compTime) {
        if (!layer) return { left: -120, top: -40, width: 240, height: 80 };
        var t = (compTime !== undefined) ? compTime : 0;
        try {
            if (typeof layer.sourceRectAtTime === "function") {
                var sr = layer.sourceRectAtTime(t, false);
                if (sr && (sr.width > 0 || sr.height > 0)) {
                    return { left: sr.left, top: sr.top, width: sr.width, height: sr.height };
                }
            }
        } catch (eSR) {}

        var doc = getTextDocumentSafe(layer);
        if (doc && doc.boxText && doc.boxTextSize) {
            var bp = doc.boxTextPos || [0, 0];
            return { left: bp[0], top: bp[1], width: doc.boxTextSize[0], height: doc.boxTextSize[1] };
        }
        return { left: -120, top: -40, width: 240, height: 80 };
    }

    function getTransformGroup(layer) {
        if (!layer) return null;
        try {
            var tr = layer.property("ADBE Transform Group") || layer.property("Transform") || layer.transform;
            if (tr) return tr;
        } catch (e) {}
        return layer.transform || null;
    }

    function getAnchorProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Anchor Point") || tr.property("Anchor Point") || tr.anchorPoint || null;
    }

    function getPositionProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Position") || tr.property("Position") || tr.position || null;
    }

    function getScaleProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Scale") || tr.property("Scale") || tr.scale || null;
    }

    function getRotationProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Rotate Z") || tr.property("Rotation") || tr.property("Z Rotation") || tr.rotation || tr.zRotation || null;
    }

    function getOrientationProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Orientation") || tr.property("Orientation") || tr.orientation || null;
    }

    function getOpacityProp(layer) {
        var tr = getTransformGroup(layer);
        if (!tr) return null;
        return tr.property("ADBE Opacity") || tr.property("Opacity") || tr.opacity || null;
    }

    function getLayerPositionValue(layer) {
        var tr = getTransformGroup(layer);
        var posProp = getPositionProp(layer);
        try {
            if (posProp && posProp.dimensionsSeparated && tr) {
                var xp = tr.property("ADBE Position_0") || tr.property("X Position");
                var yp = tr.property("ADBE Position_1") || tr.property("Y Position");
                var zp = tr.property("ADBE Position_2") || tr.property("Z Position");
                return [
                    xp ? (xp.value || 0) : 0,
                    yp ? (yp.value || 0) : 0,
                    zp ? (zp.value || 0) : 0
                ];
            }
            if (posProp && posProp.value) {
                var pv = posProp.value;
                return [pv[0] || 0, pv[1] || 0, pv.length > 2 ? (pv[2] || 0) : 0];
            }
        } catch (e) {}
        return [0, 0, 0];
    }

    function setLayerPositionSafe(layer, x, y, z) {
        var tr = getTransformGroup(layer);
        var posProp = getPositionProp(layer);
        if (!posProp) return;
        var is3D = Boolean(layer.threeDLayer);
        var zVal = (z !== undefined) ? z : 0;
        try {
            if (posProp.dimensionsSeparated && tr) {
                var xp = tr.property("ADBE Position_0") || tr.property("X Position");
                var yp = tr.property("ADBE Position_1") || tr.property("Y Position");
                var zp = is3D ? (tr.property("ADBE Position_2") || tr.property("Z Position")) : null;
                if (xp) xp.setValue(x);
                if (yp) yp.setValue(y);
                if (zp) zp.setValue(zVal);
                return;
            }
        } catch (eSep) {}
        try {
            var cur = posProp.value;
            if (is3D || (cur && cur.length >= 3)) {
                posProp.setValue([x, y, zVal]);
            } else {
                posProp.setValue([x, y]);
            }
        } catch (ePos1) {
            try { posProp.setValue([x, y]); } catch (ePos2) {}
        }
    }

    function setLayerAnchorSafe(layer, ax, ay, az) {
        var apProp = getAnchorProp(layer);
        if (!apProp) return;
        var is3D = Boolean(layer.threeDLayer);
        var zVal = (az !== undefined) ? az : 0;
        try {
            var cur = apProp.value;
            if (is3D || (cur && cur.length >= 3)) {
                apProp.setValue([ax, ay, zVal]);
            } else {
                apProp.setValue([ax, ay]);
            }
        } catch (eAp1) {
            try { apProp.setValue([ax, ay]); } catch (eAp2) {}
        }
    }

    function setLayerScaleSafe(layer, sx, sy, sz) {
        var scProp = getScaleProp(layer);
        if (!scProp) return;
        var is3D = Boolean(layer.threeDLayer);
        var zVal = (sz !== undefined) ? sz : 100;
        try {
            var cur = scProp.value;
            if (is3D || (cur && cur.length >= 3)) {
                scProp.setValue([sx, sy, zVal]);
            } else {
                scProp.setValue([sx, sy]);
            }
        } catch (eSc1) {
            try { scProp.setValue([sx, sy, zVal]); } catch (eSc2) {
                try { scProp.setValue([sx, sy]); } catch (eSc3) {}
            }
        }
    }

    function setLayerRotationSafe(layer, deg) {
        var rotProp = getRotationProp(layer);
        if (!rotProp) return;
        try { rotProp.setValue(Number(deg) || 0); } catch (eRot) {}
    }

    function capturePristineTextState(textLayer) {
        var apProp  = getAnchorProp(textLayer);
        var posProp = getPositionProp(textLayer);
        var scProp  = getScaleProp(textLayer);
        var rotProp = getRotationProp(textLayer);
        var opProp  = getOpacityProp(textLayer);
        var oriProp = getOrientationProp(textLayer);

        var doc = getTextDocumentSafe(textLayer);
        var textStr = "";
        var isBox = false;
        var boxSize = null;
        var boxPos = null;
        var fontSize = 36;
        var leading = 43.2;
        var fontName = "";
        var tracking = 0;
        var justification = null;
        var fillColor = null;
        var applyFill = true;
        var applyStroke = false;
        var strokeColor = null;
        var strokeWidth = 0;

        if (doc && typeof doc === "object") {
            textStr = (doc.text !== undefined) ? String(doc.text) : "";
            isBox = Boolean(doc.boxText);
            if (isBox && doc.boxTextSize) {
                boxSize = [Number(doc.boxTextSize[0]) || 240, Number(doc.boxTextSize[1]) || 80];
                if (doc.boxTextPos) boxPos = [Number(doc.boxTextPos[0]) || 0, Number(doc.boxTextPos[1]) || 0];
            }
            if (typeof doc.fontSize === "number") fontSize = doc.fontSize;
            if (typeof doc.leading === "number") leading = doc.leading;
            if (doc.font) fontName = String(doc.font);
            if (typeof doc.tracking === "number") tracking = doc.tracking;
            if (doc.justification !== undefined && doc.justification !== null) {
                var numJ = Number(doc.justification);
                justification = !isNaN(numJ) ? numJ : String(doc.justification);
            }
            if (doc.applyFill !== undefined) applyFill = Boolean(doc.applyFill);
            if (doc.applyFill && doc.fillColor) fillColor = [Number(doc.fillColor[0]) || 0, Number(doc.fillColor[1]) || 0, Number(doc.fillColor[2]) || 0];
            if (doc.applyStroke !== undefined) applyStroke = Boolean(doc.applyStroke);
            if (doc.applyStroke && doc.strokeColor) strokeColor = [Number(doc.strokeColor[0]) || 0, Number(doc.strokeColor[1]) || 0, Number(doc.strokeColor[2]) || 0];
            if (typeof doc.strokeWidth === "number") strokeWidth = doc.strokeWidth;
        } else if (typeof doc === "string") {
            textStr = doc;
        }

        var pVal = getLayerPositionValue(textLayer);
        var aVal = (apProp && apProp.value) ? apProp.value : [0, 0, 0];
        var sVal = (scProp && scProp.value) ? scProp.value : [100, 100, 100];
        var rVal = rotProp ? (Number(rotProp.value) || 0) : 0;
        var oVal = (opProp && opProp.value !== undefined) ? Number(opProp.value) : 100;
        var oriVal = (oriProp && oriProp.value) ? [Number(oriProp.value[0]) || 0, Number(oriProp.value[1]) || 0, Number(oriProp.value[2]) || 0] : [0, 0, 0];

        var apExpr = "";
        var posExpr = "";
        try { if (apProp && apProp.expression) apExpr = apProp.expression; } catch (e1) {}
        try { if (posProp && posProp.expression) posExpr = posProp.expression; } catch (e2) {}

        return {
            layerName: textLayer.name,
            text: textStr,
            isBox: isBox,
            boxSize: boxSize,
            boxPos: boxPos,
            fontSize: fontSize,
            leading: leading,
            font: fontName,
            tracking: tracking,
            justification: justification,
            applyFill: applyFill,
            fillColor: fillColor,
            applyStroke: applyStroke,
            strokeColor: strokeColor,
            strokeWidth: strokeWidth,
            position: [Number(pVal[0]) || 0, Number(pVal[1]) || 0, (pVal.length > 2 ? (Number(pVal[2]) || 0) : 0)],
            anchorPoint: [Number(aVal[0]) || 0, Number(aVal[1]) || 0, (aVal.length > 2 ? (Number(aVal[2]) || 0) : 0)],
            scale: [sVal[0] !== undefined ? Number(sVal[0]) : 100, sVal[1] !== undefined ? Number(sVal[1]) : 100, (sVal.length > 2 && sVal[2] !== undefined ? Number(sVal[2]) : 100)],
            rotation: rVal,
            orientation: oriVal,
            opacity: oVal,
            threeDLayer: Boolean(textLayer.threeDLayer),
            parentName: (textLayer.parent && textLayer.parent.name) ? textLayer.parent.name : "",
            anchorExpr: apExpr,
            posExpr: posExpr
        };
    }

    /**
     * Safely creates or updates an Effect Control on `layer`, re-acquiring `ADBE Effect Parade`
     * and the renamed effect each time so native After Effects never throws `Object is invalid`.
     */
    function ensureLayerEffectCtrl(layer, matchName, ctrlName, val) {
        if (!layer) return null;
        try {
            var fxParade = layer.property("ADBE Effect Parade") || layer.property("Effects");
            if (!fxParade) return null;
            var eff = fxParade.property(ctrlName);
            if (!eff) {
                eff = fxParade.addProperty(matchName);
                if (eff) {
                    eff.name = ctrlName;
                }
                fxParade = layer.property("ADBE Effect Parade") || layer.property("Effects");
                eff = fxParade ? (fxParade.property(ctrlName) || fxParade.property(fxParade.numProperties)) : null;
            }
            if (eff && val !== undefined) {
                var p = eff.property(1);
                if (p) p.setValue(val);
            }
            return eff;
        } catch (e) {
            return null;
        }
    }

    function writeLayerStateEffect(layer, stateEnvelope) {
        if (!layer || !stateEnvelope) return;
        try {
            var encoded = encodeURIComponent(JSONSafe.stringify(stateEnvelope, false));
            var mainEff = ensureLayerEffectCtrl(layer, "ADBE Slider Control", STATE_EFFECT_NAME, 1);
            if (mainEff) {
                var fxNow = layer.property("ADBE Effect Parade") || layer.property("Effects");
                var liveMain = fxNow ? (fxNow.property(STATE_EFFECT_NAME) || mainEff) : mainEff;
                var sp = liveMain.property("ADBE Slider Control-0001") || liveMain.property(1);
                if (sp) {
                    sp.expression = "/* ComicBalloonStateV2:" + encoded + " */\nvalue;";
                }
            }

            // Populate visible inspector Effect Controls for Original Transform & Text Box
            var orig = stateEnvelope.orig;
            if (orig) {
                ensureLayerEffectCtrl(layer, "ADBE Point Control",  "CB Orig Position", [orig.position[0], orig.position[1]]);
                ensureLayerEffectCtrl(layer, "ADBE Point Control",  "CB Orig Anchor",   [orig.anchorPoint[0], orig.anchorPoint[1]]);
                ensureLayerEffectCtrl(layer, "ADBE Point Control",  "CB Orig Scale",    [orig.scale[0], orig.scale[1]]);
                ensureLayerEffectCtrl(layer, "ADBE Slider Control", "CB Orig Rotation", Number(orig.rotation) || 0);
                if (orig.isBox && orig.boxSize) {
                    ensureLayerEffectCtrl(layer, "ADBE Point Control", "CB Orig Box Size", [orig.boxSize[0], orig.boxSize[1]]);
                }
            }
        } catch (e) {}
    }

    function readLayerStateEffect(layer) {
        if (!layer) return null;
        try {
            var fxParade = layer.property("ADBE Effect Parade") || layer.property("Effects");
            if (!fxParade) return null;
            var eff = fxParade.property(STATE_EFFECT_NAME);
            if (eff) {
                var sp = eff.property("ADBE Slider Control-0001") || eff.property(1);
                if (sp && sp.expression) {
                    var m = sp.expression.match(/\/\* ComicBalloonStateV2:([\s\S]*?) \*\//);
                    if (m && m[1]) {
                        var parsed = JSONSafe.parse(decodeURIComponent(m[1]));
                        if (parsed) return parsed;
                    }
                }
            }
            // Fallback: reconstruct original transform directly from visible CB Orig * Effect Controls if present
            var ePos = fxParade.property("CB Orig Position");
            var eAnc = fxParade.property("CB Orig Anchor");
            var eSca = fxParade.property("CB Orig Scale");
            var eRot = fxParade.property("CB Orig Rotation");
            var eBox = fxParade.property("CB Orig Box Size");
            if (ePos && eAnc) {
                var pv = ePos.property(1) ? ePos.property(1).value : [0, 0];
                var av = eAnc.property(1) ? eAnc.property(1).value : [0, 0];
                var sv = (eSca && eSca.property(1)) ? eSca.property(1).value : [100, 100];
                var rv = (eRot && eRot.property(1)) ? (Number(eRot.property(1).value) || 0) : 0;
                var bv = (eBox && eBox.property(1)) ? eBox.property(1).value : null;
                return {
                    version: 2,
                    orig: {
                        position: [pv[0] || 0, pv[1] || 0, 0],
                        anchorPoint: [av[0] || 0, av[1] || 0, 0],
                        scale: [sv[0] !== undefined ? sv[0] : 100, sv[1] !== undefined ? sv[1] : 100, 100],
                        rotation: rv,
                        isBox: Boolean(bv),
                        boxSize: bv ? [bv[0], bv[1]] : null,
                        threeDLayer: false
                    }
                };
            }
        } catch (e) {}
        return null;
    }

    function cleanupTextAnimationArtifacts(textLayer, balloonLayer) {
        if (!textLayer) return;

        // 1. Remove Comic Typewriter Animator from Text Layer
        try {
            var textProps = textLayer.property("ADBE Text Properties") || textLayer.property("Text");
            if (textProps) {
                var animators = textProps.property("ADBE Text Animators") || textProps.property("Animators");
                if (animators) {
                    var aCnt = (typeof animators.numProperties === "number")
                        ? animators.numProperties
                        : (animators.properties ? animators.properties.length : 0);
                    for (var ai = aCnt; ai >= 1; ai--) {
                        var anim = animators.property(ai);
                        if (anim && anim.name === TYPEWRITER_ANIMATOR_NAME && typeof anim.remove === "function") {
                            try { anim.remove(); } catch (eRA) {}
                        }
                    }
                }
            }
        } catch (eTAnim) {}

        // 2. Clear Alpha Track Matte from Text Layer & re-enable Balloon visibility
        try {
            var noMatte = (typeof TrackMatteType !== "undefined" && TrackMatteType.NO_TRACK_MATTE !== undefined)
                ? TrackMatteType.NO_TRACK_MATTE
                : 5012;
            if (typeof textLayer.setTrackMatte === "function") {
                textLayer.setTrackMatte(null, noMatte);
            } else if (textLayer.trackMatteType !== undefined && typeof TrackMatteType !== "undefined") {
                textLayer.trackMatteType = noMatte;
            }
        } catch (eTM) {}

        if (balloonLayer) {
            try { balloonLayer.enabled = true; } catch (eBE) {}
        }

        // 3. Remove fallback Bloat Mask from Text Layer if present
        try {
            var masks = textLayer.property("ADBE Mask Parade") || textLayer.property("Masks");
            if (masks) {
                var mProp = masks.property(BLOAT_MASK_NAME);
                if (mProp && typeof mProp.remove === "function") {
                    mProp.remove();
                }
            }
        } catch (eMsk) {}

        // 4. Remove Rovi Inner-Glow Fill helper layer if present
        try {
            var ownerComp = textLayer.containingComp || (balloonLayer ? balloonLayer.containingComp : null);
            if (ownerComp) {
                var lCnt = getCompLayerCount(ownerComp);
                for (var ri = lCnt; ri >= 1; ri--) {
                    var candL = getCompLayerAt(ownerComp, ri);
                    if (candL && isRoviFillLayer(candL) && (!candL.parent || candL.parent === textLayer)) {
                        try { candL.remove(); } catch (eRR) {}
                    }
                }
            }
        } catch (eRoviCln) {}
    }

    function removeStateEffectsFromLayer(layer) {
        if (!layer) return;
        try {
            var names = [
                STATE_EFFECT_NAME,
                "CB Orig Position",
                "CB Orig Anchor",
                "CB Orig Scale",
                "CB Orig Rotation",
                "CB Orig Box Size"
            ].concat(TIMING_EFFECT_NAMES);
            for (var i = 0; i < names.length; i++) {
                var fxParade = layer.property("ADBE Effect Parade") || layer.property("Effects");
                if (!fxParade) break;
                var eff = fxParade.property(names[i]);
                if (eff && typeof eff.remove === "function") {
                    try { eff.remove(); } catch (eR) {}
                }
            }
        } catch (e) {}
    }

    function restoreTextLayerFromOrigState(comp, textLayer, orig) {
        if (!textLayer || !orig) return;

        cleanupTextAnimationArtifacts(textLayer, null);

        // 1. Restore Text Box & Content (without touching read-only doc.boxText / doc.boxTextPos!)
        try {
            var srcProp = textLayer.property("Source Text") || (textLayer.property("ADBE Text Properties") && textLayer.property("ADBE Text Properties").property("ADBE Text Document"));
            if (srcProp) {
                var doc = srcProp.value;
                if (doc && typeof doc === "object") {
                    if (orig.isBox && orig.boxSize && doc.boxText) {
                        try {
                            doc.boxTextSize = [orig.boxSize[0], orig.boxSize[1]];
                        } catch (eBoxSz) {}
                    }
                    if (orig.text !== undefined) doc.text = orig.text;
                    if (orig.fontSize) doc.fontSize = orig.fontSize;
                    if (orig.leading) doc.leading = orig.leading;
                    if (orig.font) {
                        try { doc.font = orig.font; } catch (eF) {}
                    }
                    if (typeof orig.tracking === "number") doc.tracking = orig.tracking;
                    if (orig.justification !== null && orig.justification !== undefined && typeof orig.justification !== "object") {
                        try { doc.justification = orig.justification; } catch (eJ) {}
                    }
                    if (orig.fillColor) {
                        try {
                            doc.applyFill = orig.applyFill;
                            doc.fillColor = orig.fillColor;
                        } catch (eFC) {}
                    }
                    srcProp.setValue(doc);
                } else if (orig.text !== undefined) {
                    srcProp.setValue(orig.text);
                }
            }
        } catch (eTxt) {}

        // 2. Restore Layer Name, 3D Flag, Parent & Transform (each guarded independently via universal MatchNames)
        try { if (orig.layerName) textLayer.name = orig.layerName; } catch (eN) {}
        try { textLayer.threeDLayer = Boolean(orig.threeDLayer); } catch (e3D) {}

        if (comp && orig.parentName) {
            var pCount = getCompLayerCount(comp);
            for (var pi = 1; pi <= pCount; pi++) {
                var cand = getCompLayerAt(comp, pi);
                if (cand && cand !== textLayer && cand.name === orig.parentName) {
                    try { textLayer.parent = cand; } catch (ePar) {}
                    break;
                }
            }
        } else {
            try { textLayer.parent = null; } catch (ePar0) {}
        }

        var apProp  = getAnchorProp(textLayer);
        var posProp = getPositionProp(textLayer);
        var oriProp = getOrientationProp(textLayer);
        var opProp  = getOpacityProp(textLayer);

        if (apProp) {
            try { apProp.expression = orig.anchorExpr || ""; } catch (eAE) {}
            if (orig.anchorPoint) {
                setLayerAnchorSafe(textLayer, orig.anchorPoint[0] || 0, orig.anchorPoint[1] || 0, orig.anchorPoint[2] || 0);
            }
        }
        if (posProp) {
            try { posProp.expression = orig.posExpr || ""; } catch (ePE) {}
            if (orig.position) {
                setLayerPositionSafe(textLayer, orig.position[0] || 0, orig.position[1] || 0, orig.position[2] || 0);
            }
        }
        if (orig.scale) {
            setLayerScaleSafe(textLayer, orig.scale[0] !== undefined ? orig.scale[0] : 100, orig.scale[1] !== undefined ? orig.scale[1] : 100, orig.scale[2] !== undefined ? orig.scale[2] : 100);
        }
        if (orig.rotation !== undefined) {
            setLayerRotationSafe(textLayer, orig.rotation);
        }
        if (oriProp && orig.threeDLayer && orig.orientation) {
            try { oriProp.setValue(orig.orientation); } catch (eOri) {}
        }
        if (opProp && orig.opacity !== undefined) {
            try { opProp.setValue(orig.opacity); } catch (eOp) {}
        }

        removeStateEffectsFromLayer(textLayer);
    }

    // -------------------------------------------------------------------------
    // 5. Zero-Shift Center Anchor Point Alignment (AE-Align-AnchorPoint)
    // -------------------------------------------------------------------------
    /**
     * Places the text layer's Anchor Point at its exact horizontal & vertical
     * visual center [sr.left + sr.width/2, sr.top + sr.height/2] WITHOUT shifting
     * the text or any parented emoji/highlight layers on screen.
     * Note: Because P_new = P_old + R * S * (A_new - A_old), M_parent_world is
     * strictly invariant, so child layers keep their exact local coordinates!
     */
    function centerTextAnchorZeroShift(comp, textLayer) {
        var curTime = comp ? comp.time : 0;
        var bounds = getLayerBounds(textLayer, curTime);
        var centerAx = bounds.left + bounds.width / 2;
        var centerAy = bounds.top + bounds.height / 2;

        var apProp  = getAnchorProp(textLayer);
        var posProp = getPositionProp(textLayer);
        var scProp  = getScaleProp(textLayer);
        var rotProp = getRotationProp(textLayer);

        // Clear any dynamic anchor expressions from prior tools so centered bake is clean
        try { if (apProp && apProp.expression) apProp.expression = ""; } catch (e1) {}
        try { if (posProp && posProp.expression) posProp.expression = ""; } catch (e2) {}

        var curA = (apProp && apProp.value) ? apProp.value : [0, 0, 0];
        var curP = getLayerPositionValue(textLayer);
        var curS = (scProp && scProp.value) ? scProp.value : [100, 100, 100];
        var curR = rotProp ? (Number(rotProp.value) || 0) : 0;

        var deltaAx = centerAx - (curA[0] || 0);
        var deltaAy = centerAy - (curA[1] || 0);

        if (Math.abs(deltaAx) > 1e-5 || Math.abs(deltaAy) > 1e-5) {
            var sx = (curS[0] !== undefined ? curS[0] : 100) / 100;
            var sy = (curS[1] !== undefined ? curS[1] : 100) / 100;
            var sdx = deltaAx * sx;
            var sdy = deltaAy * sy;
            var rad = curR * (Math.PI / 180);
            var pDeltaX = sdx * Math.cos(rad) - sdy * Math.sin(rad);
            var pDeltaY = sdx * Math.sin(rad) + sdy * Math.cos(rad);

            setLayerAnchorSafe(textLayer, centerAx, centerAy, curA.length > 2 ? curA[2] : 0);
            setLayerPositionSafe(textLayer, curP[0] + pDeltaX, curP[1] + pDeltaY, curP.length > 2 ? curP[2] : 0);
        }

        return {
            bounds: bounds,
            centerAx: centerAx,
            centerAy: centerAy
        };
    }

    // -------------------------------------------------------------------------
    // 6. Parametric Balloon Geometry & Trim-Paths Tail Splicing Engine
    // -------------------------------------------------------------------------
    function lerp2D(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }

    function dist2D(a, b) {
        var dx = b[0] - a[0];
        var dy = b[1] - a[1];
        return Math.sqrt(dx * dx + dy * dy);
    }

    function evalCubicPt(p0, out0, in1, p1, t) {
        var isStraight = (Math.abs(out0[0]) < 1e-5 && Math.abs(out0[1]) < 1e-5 &&
                          Math.abs(in1[0]) < 1e-5 && Math.abs(in1[1]) < 1e-5);
        if (isStraight) return lerp2D(p0, p1, t);
        var c1 = [p0[0] + out0[0], p0[1] + out0[1]];
        var c2 = [p1[0] + in1[0], p1[1] + in1[1]];
        var mt = 1 - t;
        var mt2 = mt * mt;
        var t2 = t * t;
        return [
            mt2 * mt * p0[0] + 3 * mt2 * t * c1[0] + 3 * mt * t2 * c2[0] + t2 * t * p1[0],
            mt2 * mt * p0[1] + 3 * mt2 * t * c1[1] + 3 * mt * t2 * c2[1] + t2 * t * p1[1]
        ];
    }

    function splitCubicSegment(seg, t) {
        if (t <= 0) {
            return {
                left:  { p0: seg.p0, out0: [0, 0], in1: [0, 0], p1: seg.p0 },
                right: { p0: seg.p0, out0: seg.out0, in1: seg.in1, p1: seg.p1 }
            };
        }
        if (t >= 1) {
            return {
                left:  { p0: seg.p0, out0: seg.out0, in1: seg.in1, p1: seg.p1 },
                right: { p0: seg.p1, out0: [0, 0], in1: [0, 0], p1: seg.p1 }
            };
        }

        var isStraight = (Math.abs(seg.out0[0]) < 1e-5 && Math.abs(seg.out0[1]) < 1e-5 &&
                          Math.abs(seg.in1[0]) < 1e-5 && Math.abs(seg.in1[1]) < 1e-5);
        if (isStraight) {
            var mid = lerp2D(seg.p0, seg.p1, t);
            return {
                left:  { p0: seg.p0, out0: [0, 0], in1: [0, 0], p1: mid },
                right: { p0: mid,    out0: [0, 0], in1: [0, 0], p1: seg.p1 }
            };
        }

        var p0 = seg.p0;
        var c1 = [p0[0] + seg.out0[0], p0[1] + seg.out0[1]];
        var c2 = [seg.p1[0] + seg.in1[0], seg.p1[1] + seg.in1[1]];
        var p3 = seg.p1;

        var q0 = lerp2D(p0, c1, t);
        var q1 = lerp2D(c1, c2, t);
        var q2 = lerp2D(c2, p3, t);
        var r0 = lerp2D(q0, q1, t);
        var r1 = lerp2D(q1, q2, t);
        var s  = lerp2D(r0, r1, t);

        return {
            left: {
                p0: p0,
                out0: [q0[0] - p0[0], q0[1] - p0[1]],
                in1: [r0[0] - s[0], r0[1] - s[1]],
                p1: s
            },
            right: {
                p0: s,
                out0: [r1[0] - s[0], r1[1] - s[1]],
                in1: [q2[0] - p3[0], q2[1] - p3[1]],
                p1: p3
            }
        };
    }

    function annotateArcLengths(rawSegs) {
        var total = 0;
        var i, s;
        var SAMPLES = 16;
        for (i = 0; i < rawSegs.length; i++) {
            var seg = rawSegs[i];
            var cum = [0];
            var prev = seg.p0;
            var segLen = 0;
            for (s = 1; s <= SAMPLES; s++) {
                var pt = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, s / SAMPLES);
                segLen += dist2D(prev, pt);
                cum.push(segLen);
                prev = pt;
            }
            seg.samples = cum;
            seg.arcLen = Math.max(1e-4, segLen);
            total += seg.arcLen;
        }
        var acc = 0;
        for (i = 0; i < rawSegs.length; i++) {
            rawSegs[i].u0 = acc / total;
            acc += rawSegs[i].arcLen;
            rawSegs[i].u1 = (i === rawSegs.length - 1) ? 1.0 : (acc / total);
        }
        return rawSegs;
    }

    function arcFractionToBezierT(seg, frac) {
        if (frac <= 0) return 0;
        if (frac >= 1) return 1;
        var targetD = frac * seg.arcLen;
        var cum = seg.samples;
        var n = cum.length - 1;
        for (var i = 0; i < n; i++) {
            if (targetD <= cum[i + 1] || i === n - 1) {
                var span = cum[i + 1] - cum[i];
                var sub = (span > 1e-6) ? ((targetD - cum[i]) / span) : 0;
                return (i + sub) / n;
            }
        }
        return frac;
    }

    function evaluatePerimeterAtU(segs, uRaw) {
        var u = ((uRaw % 1) + 1) % 1;
        for (var i = 0; i < segs.length; i++) {
            var seg = segs[i];
            if (u <= seg.u1 || i === segs.length - 1) {
                var span = Math.max(1e-6, seg.u1 - seg.u0);
                var frac = Math.max(0, Math.min(1, (u - seg.u0) / span));
                var t = arcFractionToBezierT(seg, frac);
                var pt = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, t);
                var dt = 0.01;
                var pA = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, Math.max(0, t - dt));
                var pB = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, Math.min(1, t + dt));
                var tx = pB[0] - pA[0];
                var ty = pB[1] - pA[1];
                var tLen = Math.sqrt(tx * tx + ty * ty) || 1;
                // Clockwise in screen coords (+X right, +Y down): outward normal is [ty, -tx]
                var nx = ty / tLen;
                var ny = -tx / tLen;
                return { point: pt, normal: [nx, ny], segIndex: i, t: t };
            }
        }
        return { point: segs[0].p0, normal: [0, -1], segIndex: 0, t: 0 };
    }

    /**
     * Extracts an exact cubic Bézier chain along [uStart -> uEnd] clockwise around [0, 1).
     */
    function extractSubpathBetweenU(segs, uStartRaw, uEndRaw) {
        var uStart = ((uStartRaw % 1) + 1) % 1;
        var uEnd   = ((uEndRaw % 1) + 1) % 1;

        function extractLinearRange(a, b) {
            var out = [];
            if (b <= a + 1e-6) return out;
            for (var i = 0; i < segs.length; i++) {
                var seg = segs[i];
                if (seg.u1 <= a + 1e-7 || seg.u0 >= b - 1e-7) continue;
                var span = Math.max(1e-6, seg.u1 - seg.u0);
                var f0 = Math.max(0, Math.min(1, (a - seg.u0) / span));
                var f1 = Math.max(0, Math.min(1, (b - seg.u0) / span));
                if (f1 <= f0 + 1e-6) continue;
                var t0 = arcFractionToBezierT(seg, f0);
                var t1 = arcFractionToBezierT(seg, f1);
                if (t0 <= 1e-5 && t1 >= 1 - 1e-5) {
                    out.push({ p0: seg.p0, out0: seg.out0, in1: seg.in1, p1: seg.p1 });
                } else {
                    var firstSplit = splitCubicSegment(seg, t0);
                    var remT = (1 - t0 > 1e-6) ? ((t1 - t0) / (1 - t0)) : 1;
                    var secondSplit = splitCubicSegment(firstSplit.right, Math.max(0, Math.min(1, remT)));
                    out.push(secondSplit.left);
                }
            }
            return out;
        }

        if (uStart < uEnd) {
            return extractLinearRange(uStart, uEnd);
        }
        var part1 = extractLinearRange(uStart, 1.0);
        var part2 = extractLinearRange(0.0, uEnd);
        return part1.concat(part2);
    }

    function superellipsePoint(theta, a, b, n) {
        var ct = Math.cos(theta);
        var st = Math.sin(theta);
        var sc = (ct < 0) ? -1 : 1;
        var ss = (st < 0) ? -1 : 1;
        var exp = 2.0 / n;
        return [
            a * sc * Math.pow(Math.abs(ct), exp),
            b * ss * Math.pow(Math.abs(st), exp)
        ];
    }

    /**
     * Builds a smooth 72-segment arc-length-annotated base superellipse starting
     * clockwise at Top-Center (0, -B) so u in [0, 1) divides true perimeter length.
     */
    function buildSmoothBasePerimeter(A, B, nExp) {
        var steps = 72;
        var raw = [];
        var i;
        for (i = 0; i < steps; i++) {
            var a0 = -Math.PI / 2 + (2 * Math.PI * i) / steps;
            var a1 = -Math.PI / 2 + (2 * Math.PI * (i + 1)) / steps;
            raw.push({
                p0: superellipsePoint(a0, A, B, nExp),
                out0: [0, 0],
                in1: [0, 0],
                p1: superellipsePoint(a1, A, B, nExp)
            });
        }
        return annotateArcLengths(raw);
    }

    /**
     * Divides the closed `baseSegs` perimeter into `count` intervals:
     *   - When randPct == 0: exact constant visual chord width across every puff/spike.
     *   - When randPct > 0: deterministic randomized widths preserving exact `count`.
     */
    function computeIntervalWeights(count, randPct, salt, seedVal) {
        var r = clampNum(randPct, 0, 100, 0) / 100.0;
        var sNum = sanitizeSeedNumber(seedVal, DEFAULT_RANDOM_SEED);
        var chan = Math.round((salt || 0) * 10);
        var weights = [];
        var i;
        for (i = 0; i < count; i++) {
            var w = 1.0;
            if (r > 1e-4) {
                var signed = seededRandomSigned(sNum, chan, i + 1, count);
                w = Math.max(0.18, 1.0 + 0.80 * r * signed);
            }
            weights.push(w);
        }
        return weights;
    }

    function computePerimeterIntervals(baseSegs, count, randPct, salt, startU, remSpanU, seedVal) {
        var sU = (typeof startU === "number") ? (((startU % 1) + 1) % 1) : 0.0;
        var rSpan = (typeof remSpanU === "number") ? Math.max(0.05, Math.min(1.0, remSpanU)) : 1.0;
        var isFullLoop = (rSpan >= 0.999999);

        var weights = computeIntervalWeights(count, randPct, salt, seedVal);
        var sumW = 0;
        var i, iter;
        for (i = 0; i < count; i++) sumW += weights[i];

        var du = [];
        for (i = 0; i < count; i++) {
            du.push(weights[i] / (sumW || count));
        }

        // Equalize true chord widths around tight corners in 5 fast passes along [sU, sU + rSpan]
        if (baseSegs && baseSegs.length > 0) {
            for (iter = 0; iter < 5; iter++) {
                var uTmp = [sU];
                var accTmp = 0;
                for (i = 0; i < count; i++) {
                    accTmp += du[i];
                    uTmp.push(i === count - 1 ? (sU + rSpan) : (sU + accTmp * rSpan));
                }
                var ptsTmp = [];
                var nEval = isFullLoop ? count : (count + 1);
                for (i = 0; i < nEval; i++) {
                    ptsTmp.push(evaluatePerimeterAtU(baseSegs, uTmp[i] % 1).point);
                }
                var nextDu = [];
                var sumNext = 0;
                for (i = 0; i < count; i++) {
                    var pNext = isFullLoop ? ptsTmp[(i + 1) % count] : ptsTmp[i + 1];
                    var chord = dist2D(ptsTmp[i], pNext);
                    var corr = du[i] * (weights[i] / Math.max(1e-3, chord));
                    nextDu.push(corr);
                    sumNext += corr;
                }
                if (sumNext > 1e-6) {
                    for (i = 0; i < count; i++) {
                        du[i] = nextDu[i] / sumNext;
                    }
                }
            }
        }

        var uBounds = [sU];
        var acc = 0;
        for (i = 0; i < count; i++) {
            acc += du[i];
            uBounds.push(i === count - 1 ? (sU + rSpan) : (sU + acc * rSpan));
        }
        return uBounds;
    }

    /**
     * Measures each visual line of `textLayer` (supporting both Point Text line breaks
     * and Paragraph Box Text word-wrapping, plus Left / Center / Right justification),
     * returning line intervals relative to `[0, 0]` (the centered text anchor point).
     */
    function measureTextLineBoxes(comp, textLayer, bounds) {
        var tw = (bounds && bounds.width > 0) ? bounds.width : 200;
        var th = (bounds && bounds.height > 0) ? bounds.height : 60;
        var doc = getTextDocumentSafe(textLayer);
        if (!doc) {
            return [{ left: -tw * 0.5, right: tw * 0.5, cy: 0, fontH: th }];
        }

        var fullText = String((typeof doc === "object" && doc.text !== undefined) ? doc.text : doc);
        var fontSize = (typeof doc === "object" && Number(doc.fontSize) > 0) ? Number(doc.fontSize) : 36;
        var isBox = Boolean(typeof doc === "object" && doc.boxText && doc.boxTextSize);
        var boxWidth = isBox ? Number(doc.boxTextSize[0]) : tw;

        var just = "left";
        try {
            var jv = doc.justification;
            if (jv === 7414 || jv === 2 || jv === "center" || jv === "CENTER_JUSTIFY" ||
                (typeof ParagraphJustification !== "undefined" && jv === ParagraphJustification.CENTER_JUSTIFY)) {
                just = "center";
            } else if (jv === 7413 || jv === 1 || jv === "right" || jv === "RIGHT_JUSTIFY" ||
                (typeof ParagraphJustification !== "undefined" && jv === ParagraphJustification.RIGHT_JUSTIFY)) {
                just = "right";
            }
        } catch (eJ) {}

        var rawParas = fullText.split(/\r\n|\r|\n/);
        var visualLines = [];
        var lineWidths = [];
        var measLayer = null;

        try {
            if (comp && comp.layers && typeof comp.layers.addText === "function") {
                measLayer = comp.layers.addText("");
                measLayer.enabled = true;
                try { measLayer.property("Transform").property("Position").setValue([-9999, -9999]); } catch (eMP) {}
                var mDocProp = measLayer.property("Source Text");
                var mDoc = mDocProp ? mDocProp.value : null;
                if (mDoc && typeof mDoc === "object") {
                    mDoc.fontSize = fontSize;
                    if (doc.font) { try { mDoc.font = doc.font; } catch (eMF) {} }
                    if (doc.tracking !== undefined) { try { mDoc.tracking = doc.tracking; } catch (eMT) {} }
                    mDoc.applyStroke = false;
                    mDoc.applyFill = true;
                    try { mDoc.boxText = false; } catch (eMB) {}
                    try { mDocProp.setValue(mDoc); } catch (eMS) {}
                }

                var curT = comp.time || 0;
                var rawMeas = function (str) {
                    if (!str || str.length === 0) return 0;
                    if (mDoc && typeof mDoc === "object" && mDocProp) {
                        mDoc.text = str;
                        mDocProp.setValue(mDoc);
                    } else if (mDocProp) {
                        mDocProp.setValue(str);
                    }
                    var sr = measLayer.sourceRectAtTime(curT, false);
                    return (sr && sr.width > 0) ? sr.width : 0;
                };
                var pipeW = rawMeas("|");
                var measureAdv = function (str) {
                    if (!str || str.length === 0) return 0;
                    return Math.max(0, rawMeas(str + "|") - pipeW);
                };

                var pi, pw;
                if (!isBox || boxWidth <= 0) {
                    visualLines = rawParas;
                } else {
                    for (pi = 0; pi < rawParas.length; pi++) {
                        var words = rawParas[pi].match(/\S+/g) || [];
                        if (words.length === 0) {
                            visualLines.push("");
                            continue;
                        }
                        var curLine = words[0];
                        for (pw = 1; pw < words.length; pw++) {
                            var cand = curLine + " " + words[pw];
                            if (measureAdv(cand) > boxWidth && curLine.length > 0) {
                                visualLines.push(curLine);
                                curLine = words[pw];
                            } else {
                                curLine = cand;
                            }
                        }
                        visualLines.push(curLine);
                    }
                }

                for (pi = 0; pi < visualLines.length; pi++) {
                    var cleanStr = trimStr(visualLines[pi]);
                    if (cleanStr.length > 0) {
                        lineWidths.push({ idx: pi, width: Math.max(8, measureAdv(cleanStr)) });
                    }
                }
            }
        } catch (eMeas) {
        } finally {
            if (measLayer) {
                try { measLayer.remove(); } catch (eRemM) {}
            }
        }

        // Fallback proportional character-length widths if offscreen measure was unavailable
        if (lineWidths.length === 0) {
            for (var fi = 0; fi < rawParas.length; fi++) {
                var fsStr = trimStr(rawParas[fi]);
                if (fsStr.length > 0) {
                    lineWidths.push({ idx: fi, width: Math.max(12, fsStr.length * fontSize * 0.52) });
                }
            }
        }
        if (lineWidths.length === 0) {
            return [{ left: -tw * 0.5, right: tw * 0.5, cy: 0, fontH: th }];
        }

        var maxMeas = 0;
        var li;
        for (li = 0; li < lineWidths.length; li++) {
            if (lineWidths[li].width > maxMeas) maxMeas = lineWidths[li].width;
        }
        var wRatio = (maxMeas > 1e-3) ? (tw / maxMeas) : 1.0;

        var mCount = lineWidths.length;
        var effFontH = (mCount === 1) ? th : Math.min(fontSize, th / (1.0 + 0.55 * (mCount - 1)));
        var stepY = (mCount > 1) ? ((th - effFontH) / (mCount - 1)) : 0;

        var specs = [];
        for (li = 0; li < mCount; li++) {
            var sw = Math.max(12, Math.min(tw, lineWidths[li].width * wRatio));
            var lX, rX;
            if (just === "center") {
                lX = -sw * 0.5;
                rX =  sw * 0.5;
            } else if (just === "right") {
                lX = (tw * 0.5) - sw;
                rX =  tw * 0.5;
            } else {
                lX = -tw * 0.5;
                rX = -tw * 0.5 + sw;
            }
            var cy = (mCount === 1) ? 0 : (-th * 0.5 + effFontH * 0.5 + li * stepY);
            specs.push({
                left: lX,
                right: rX,
                cy: cy,
                fontH: effFontH
            });
        }
        return specs;
    }

    /**
     * Groups contiguous text lines whose width difference is no bigger than `maxRelDiff` (10%)
     * into unified single rectangular blocks (`left = minLeft`, `right = maxRight`),
     * used by the "blocky" ("Blocky") bubble shape.
     */
    function mergeContiguousBlockyLines(lines, maxRelDiff) {
        if (!lines || lines.length <= 1) return lines;
        var tol = (typeof maxRelDiff === "number" ? maxRelDiff : 0.10) + 1e-6;
        var merged = [];
        var nL = lines.length;
        var bStart = 0;

        while (bStart < nL) {
            var first = lines[bStart];
            var wFirst = Math.max(1.0, first.right - first.left);
            var minW = wFirst;
            var maxW = wFirst;
            var prevW = wFirst;
            var blockL = first.left;
            var blockR = first.right;
            var bEnd = bStart;

            while (bEnd + 1 < nL) {
                var cand = lines[bEnd + 1];
                var wCand = Math.max(1.0, cand.right - cand.left);
                var adjDiff = Math.abs(wCand - prevW) / Math.max(wCand, prevW);
                var nextMinW = Math.min(minW, wCand);
                var nextMaxW = Math.max(maxW, wCand);
                var spanDiff = (nextMaxW - nextMinW) / nextMaxW;

                if (adjDiff <= tol && spanDiff <= tol) {
                    bEnd++;
                    minW = nextMinW;
                    maxW = nextMaxW;
                    prevW = wCand;
                    if (cand.left < blockL) blockL = cand.left;
                    if (cand.right > blockR) blockR = cand.right;
                } else {
                    break;
                }
            }

            for (var k = bStart; k <= bEnd; k++) {
                merged.push({
                    left: blockL,
                    right: blockR,
                    cy: lines[k].cy,
                    fontH: lines[k].fontH
                });
            }
            bStart = bEnd + 1;
        }

        return merged;
    }

    /**
     * Builds the unified closed clockwise perimeter for "bubble_lines" ("Bubble Lines")
     * and "blocky" ("Blocky"):
     * inflates each text line (or merged 10%-width block) and unions all bands
     * into a single y-monotone contour with smooth rounded outer corners & inner step fillets.
     */
    function buildBubbleLinesPerimeterSegments(textW, textH, cfg, lineSpecs) {
        var isBlocky = (cfg.geometry === "blocky");
        var effPadX = Math.max(6, cfg.padX !== undefined ? cfg.padX : 24);
        var effPadY = Math.max(4, cfg.padY !== undefined ? cfg.padY : 16);
        var lines = lineSpecs;

        if (!lines || lines.length === 0) {
            if (cfg._isPreviewIcon) {
                if (isBlocky) {
                    var pHB = textH / 4.0;
                    lines = [
                        { left: -textW * 0.50, right: textW * 0.50, cy: -textH * 0.36, fontH: pHB },
                        { left: -textW * 0.50, right: textW * 0.44, cy: -textH * 0.12, fontH: pHB },
                        { left: -textW * 0.50, right: textW * 0.12, cy:  textH * 0.12, fontH: pHB },
                        { left: -textW * 0.50, right: textW * 0.08, cy:  textH * 0.36, fontH: pHB }
                    ];
                } else {
                    var pH = textH / 3.0;
                    lines = [
                        { left: -textW * 0.50, right: textW * 0.50, cy: -textH * 0.34, fontH: pH },
                        { left: -textW * 0.50, right: textW * 0.24, cy: 0,             fontH: pH },
                        { left: -textW * 0.50, right: -textW * 0.04, cy: textH * 0.34, fontH: pH }
                    ];
                }
            } else {
                lines = [{ left: -textW * 0.5, right: textW * 0.5, cy: 0, fontH: textH }];
            }
        }

        if (isBlocky) {
            lines = mergeContiguousBlockyLines(lines, 0.10);
        }

        var nL = lines.length;
        var rects = [];
        var i, j;

        for (i = 0; i < nL; i++) {
            var ln = lines[i];
            var fh = Math.max(8, ln.fontH || (textH / nL));
            var minAdjHalfH = fh * 0.5 + effPadY;
            if (i > 0) {
                minAdjHalfH = Math.max(minAdjHalfH, Math.abs(ln.cy - lines[i - 1].cy) * 0.54);
            }
            if (i < nL - 1) {
                minAdjHalfH = Math.max(minAdjHalfH, Math.abs(lines[i + 1].cy - ln.cy) * 0.54);
            }
            rects.push({
                L: ln.left - effPadX,
                R: ln.right + effPadX,
                y0: ln.cy - minAdjHalfH,
                y1: ln.cy + minAdjHalfH
            });
        }

        // Snap near-equal left/right line edges (< 5px in Bubble Lines; sub-pixel 0.25px in Blocky so >10% steps stay exact)
        var snapTol = isBlocky ? 0.25 : (cfg._isPreviewIcon ? 1.5 : 5.0);
        for (i = 0; i < rects.length - 1; i++) {
            if (Math.abs(rects[i + 1].L - rects[i].L) < snapTol) {
                var minL = Math.min(rects[i].L, rects[i + 1].L);
                rects[i].L = minL;
                rects[i + 1].L = minL;
            }
            if (Math.abs(rects[i + 1].R - rects[i].R) < snapTol) {
                var maxR = Math.max(rects[i].R, rects[i + 1].R);
                rects[i].R = maxR;
                rects[i + 1].R = maxR;
            }
        }

        // Guarantee generous horizontal bridge between consecutive lines so contour is 100% single-piece
        var minBridge = cfg._isPreviewIcon ? 10 : Math.max(20, Math.min(44, textW * 0.22));
        for (i = 0; i < rects.length - 1; i++) {
            var ov = Math.min(rects[i].R, rects[i + 1].R) - Math.max(rects[i].L, rects[i + 1].L);
            if (ov < minBridge) {
                var need = (minBridge - ov) * 0.5 + 1.0;
                if (rects[i].R < rects[i + 1].R) rects[i].R += need; else rects[i + 1].R += need;
                if (rects[i].L > rects[i + 1].L) rects[i].L -= need; else rects[i + 1].L -= need;
            }
        }

        // 1D vertical scanline union of overlapping line highlight rectangles
        var rawYs = [];
        for (i = 0; i < rects.length; i++) {
            rawYs.push(rects[i].y0);
            rawYs.push(rects[i].y1);
        }
        rawYs.sort(function (a, b) { return a - b; });

        var ys = [rawYs[0]];
        for (i = 1; i < rawYs.length; i++) {
            if (rawYs[i] - ys[ys.length - 1] > 0.5) {
                ys.push(rawYs[i]);
            }
        }

        var slabs = [];
        for (i = 0; i < ys.length - 1; i++) {
            var ym = 0.5 * (ys[i] + ys[i + 1]);
            var sL = 1e9;
            var sR = -1e9;
            for (j = 0; j < rects.length; j++) {
                if (ym >= rects[j].y0 - 0.1 && ym <= rects[j].y1 + 0.1) {
                    if (rects[j].L < sL) sL = rects[j].L;
                    if (rects[j].R > sR) sR = rects[j].R;
                }
            }
            if (sL < sR) {
                if (slabs.length > 0 &&
                    Math.abs(slabs[slabs.length - 1].L - sL) < 1.0 &&
                    Math.abs(slabs[slabs.length - 1].R - sR) < 1.0) {
                    slabs[slabs.length - 1].y1 = ys[i + 1];
                } else {
                    slabs.push({ y0: ys[i], y1: ys[i + 1], L: sL, R: sR });
                }
            }
        }

        // Absorb ultra-thin vertical slivers (< 4px) into neighboring slab for clean fillets
        var minSlabH = cfg._isPreviewIcon ? 2.0 : 5.0;
        for (i = slabs.length - 1; i >= 0; i--) {
            if (slabs.length > 1 && (slabs[i].y1 - slabs[i].y0) < minSlabH) {
                if (i > 0) {
                    slabs[i - 1].y1 = slabs[i].y1;
                    slabs[i - 1].L = Math.min(slabs[i - 1].L, slabs[i].L);
                    slabs[i - 1].R = Math.max(slabs[i - 1].R, slabs[i].R);
                    slabs.splice(i, 1);
                } else {
                    slabs[1].y0 = slabs[0].y0;
                    slabs[1].L = Math.min(slabs[1].L, slabs[0].L);
                    slabs[1].R = Math.max(slabs[1].R, slabs[0].R);
                    slabs.splice(0, 1);
                }
            }
        }

        // Trace clockwise rectilinear polygon starting at top-right corner of top slab
        var rawPts = [];
        var nS = slabs.length;
        rawPts.push([slabs[0].R, slabs[0].y0]);
        for (i = 0; i < nS; i++) {
            rawPts.push([slabs[i].R, slabs[i].y1]);
            if (i < nS - 1 && Math.abs(slabs[i + 1].R - slabs[i].R) > 0.5) {
                rawPts.push([slabs[i + 1].R, slabs[i].y1]);
            }
        }
        rawPts.push([slabs[nS - 1].L, slabs[nS - 1].y1]);
        for (i = nS - 1; i >= 0; i--) {
            rawPts.push([slabs[i].L, slabs[i].y0]);
            if (i > 0 && Math.abs(slabs[i - 1].L - slabs[i].L) > 0.5) {
                rawPts.push([slabs[i - 1].L, slabs[i].y0]);
            }
        }

        // Remove duplicate or collinear points so every vertex is a true 90-degree corner
        var dedup = [];
        for (i = 0; i < rawPts.length; i++) {
            var prevP = dedup.length > 0 ? dedup[dedup.length - 1] : rawPts[rawPts.length - 1];
            if (dist2D(prevP, rawPts[i]) > 0.5) {
                dedup.push(rawPts[i]);
            }
        }
        var corners = [];
        var nD = dedup.length;
        for (i = 0; i < nD; i++) {
            var pPrev = dedup[(i - 1 + nD) % nD];
            var pCur  = dedup[i];
            var pNext = dedup[(i + 1) % nD];
            var vx1 = pCur[0] - pPrev[0], vy1 = pCur[1] - pPrev[1];
            var vx2 = pNext[0] - pCur[0], vy2 = pNext[1] - pCur[1];
            var l1 = Math.sqrt(vx1 * vx1 + vy1 * vy1) || 1;
            var l2 = Math.sqrt(vx2 * vx2 + vy2 * vy2) || 1;
            var cross = (vx1 / l1) * (vy2 / l2) - (vy1 / l1) * (vx2 / l2);
            if (Math.abs(cross) > 0.05) {
                corners.push(pCur);
            }
        }

        var nC = corners.length;
        var cRad = Math.max(0, cfg.cornerRadius !== undefined ? cfg.cornerRadius : 18);
        var KB = 0.5522847498307936;
        var cornerSpecs = [];

        for (i = 0; i < nC; i++) {
            var cPrev = corners[(i - 1 + nC) % nC];
            var cCur  = corners[i];
            var cNext = corners[(i + 1) % nC];
            var dxIn  = cCur[0] - cPrev[0], dyIn  = cCur[1] - cPrev[1];
            var dxOut = cNext[0] - cCur[0], dyOut = cNext[1] - cCur[1];
            var lenIn  = Math.sqrt(dxIn * dxIn + dyIn * dyIn) || 1;
            var lenOut = Math.sqrt(dxOut * dxOut + dyOut * dyOut) || 1;
            var uIn  = [dxIn / lenIn, dyIn / lenIn];
            var uOut = [dxOut / lenOut, dyOut / lenOut];
            var rk = Math.min(cRad, lenIn * 0.46, lenOut * 0.46);

            cornerSpecs.push({
                arcStart: [cCur[0] - uIn[0] * rk,  cCur[1] - uIn[1] * rk],
                arcEnd:   [cCur[0] + uOut[0] * rk, cCur[1] + uOut[1] * rk],
                out0:     [uIn[0] * rk * KB,       uIn[1] * rk * KB],
                in1:      [-uOut[0] * rk * KB,     -uOut[1] * rk * KB],
                rk:       rk
            });
        }

        // Start closed perimeter at Top-Center of the top highlight edge (between corner nC-1 and corner 0)
        var topLeftEnd    = cornerSpecs[nC - 1].arcEnd;
        var topRightStart = cornerSpecs[0].arcStart;
        var topMid = [0.5 * (topLeftEnd[0] + topRightStart[0]), 0.5 * (topLeftEnd[1] + topRightStart[1])];

        var outSegs = [];
        function pushBLSeg(p0, out0, in1, p1, isCorner) {
            if (dist2D(p0, p1) > 0.05) {
                outSegs.push({ p0: p0, out0: out0, in1: in1, p1: p1, isCornerArc: Boolean(isCorner) });
            }
        }

        pushBLSeg(topMid, [0, 0], [0, 0], topRightStart, false);
        for (i = 0; i < nC; i++) {
            var cs = cornerSpecs[i];
            if (cs.rk > 0.05) {
                pushBLSeg(cs.arcStart, cs.out0, cs.in1, cs.arcEnd, true);
            }
            if (i < nC - 1) {
                pushBLSeg(cs.arcEnd, [0, 0], [0, 0], cornerSpecs[i + 1].arcStart, false);
            } else {
                pushBLSeg(cs.arcEnd, [0, 0], [0, 0], topMid, false);
            }
        }

        return annotateArcLengths(outSegs);
    }

    /**
     * Builds the classic 6-sided angular pointed-end "Electric" comic balloon (<=======>)
     * starting clockwise at Top-Center (0, -eB), with configurable side-tip pointiness,
     * vertical tip skew, and optional circular corner fillets.
     */
    function buildElectricPerimeterSegments(textW, textH, cfg, extraPad) {
        var padX = (cfg.padX !== undefined ? cfg.padX : 36) + (extraPad || 0);
        var padY = (cfg.padY !== undefined ? cfg.padY : 26) + (extraPad || 0);
        var w = Math.max(24, textW + padX * 2);
        var h = Math.max(24, textH + padY * 2);
        var a = w * 0.5;
        var eB = h * 0.5;

        var ePointPct = clampNum(cfg.electricPoint, 10, 150, 58);
        var eSkewPct  = clampNum(cfg.electricSkew, -75, 75, -22);

        // Guarantee full horizontal text clearance inside the flat top/bottom rails
        var minClearX = cfg._isPreviewIcon ? 2 : Math.max(8, padX * 0.48);
        var innerA = Math.max(textW * 0.5 + minClearX, a * 0.86);
        var pointJut = Math.max(cfg._isPreviewIcon ? 5 : 10, eB * (ePointPct / 100.0));
        var tipA = innerA + pointJut;

        var skewShift = (eSkewPct / 100.0) * eB * 0.65;
        var leftTipY  =  skewShift;
        var rightTipY = -skewShift;

        // 6 clockwise polygon corners starting at Top-Right
        var ec = [
            [ innerA, -eB],
            [ tipA,    rightTipY],
            [ innerA,  eB],
            [-innerA,  eB],
            [-tipA,    leftTipY],
            [-innerA, -eB]
        ];

        var eRad = Math.max(0, cfg.cornerRadius || 0);
        var eSpecs = [];
        var i;
        for (i = 0; i < 6; i++) {
            var cPrev = ec[(i + 5) % 6];
            var cCur  = ec[i];
            var cNext = ec[(i + 1) % 6];

            var dxIn  = cCur[0] - cPrev[0], dyIn  = cCur[1] - cPrev[1];
            var dxOut = cNext[0] - cCur[0], dyOut = cNext[1] - cCur[1];
            var lenIn  = Math.sqrt(dxIn * dxIn + dyIn * dyIn) || 1;
            var lenOut = Math.sqrt(dxOut * dxOut + dyOut * dyOut) || 1;
            var uIn  = [dxIn / lenIn, dyIn / lenIn];
            var uOut = [dxOut / lenOut, dyOut / lenOut];

            var dotTurn = clampNum(uIn[0] * uOut[0] + uIn[1] * uOut[1], -0.999, 0.999);
            var theta   = Math.acos(dotTurn);
            var tanHalf = Math.tan(theta * 0.5);

            var trimD = 0;
            var hLen  = 0;
            if (eRad > 0.05 && tanHalf > 1e-4) {
                trimD = Math.min(eRad * tanHalf, lenIn * 0.45, lenOut * 0.45);
                var rEff = trimD / tanHalf;
                hLen = (4.0 / 3.0) * Math.tan(theta * 0.25) * rEff;
            }

            eSpecs.push({
                arcStart: [cCur[0] - uIn[0] * trimD,  cCur[1] - uIn[1] * trimD],
                arcEnd:   [cCur[0] + uOut[0] * trimD, cCur[1] + uOut[1] * trimD],
                out0:     [uIn[0] * hLen,             uIn[1] * hLen],
                in1:      [-uOut[0] * hLen,           -uOut[1] * hLen],
                trimD:    trimD
            });
        }

        var topMid = [0.5 * (eSpecs[5].arcEnd[0] + eSpecs[0].arcStart[0]), -eB];
        var eSegs = [];
        function pushESeg(p0, out0, in1, p1, isCorner) {
            if (dist2D(p0, p1) > 0.05) {
                eSegs.push({ p0: p0, out0: out0, in1: in1, p1: p1, isCornerArc: Boolean(isCorner) });
            }
        }

        pushESeg(topMid, [0, 0], [0, 0], eSpecs[0].arcStart, false);
        for (i = 0; i < 6; i++) {
            var es = eSpecs[i];
            if (es.trimD > 0.05) {
                pushESeg(es.arcStart, es.out0, es.in1, es.arcEnd, true);
            }
            if (i < 5) {
                pushESeg(es.arcEnd, [0, 0], [0, 0], eSpecs[i + 1].arcStart, false);
            } else {
                pushESeg(es.arcEnd, [0, 0], [0, 0], topMid, false);
            }
        }

        return annotateArcLengths(eSegs);
    }

    function segUnitStartDir(seg) {
        var tx = seg.out0[0], ty = seg.out0[1];
        if (tx * tx + ty * ty < 1e-6) {
            var pA = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, 0.02);
            tx = pA[0] - seg.p0[0];
            ty = pA[1] - seg.p0[1];
        }
        var m = Math.sqrt(tx * tx + ty * ty) || 1;
        return [tx / m, ty / m];
    }

    function segUnitEndDir(seg) {
        var tx = -seg.in1[0], ty = -seg.in1[1];
        if (tx * tx + ty * ty < 1e-6) {
            var pB = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, 0.98);
            tx = seg.p1[0] - pB[0];
            ty = seg.p1[1] - pB[1];
        }
        var m = Math.sqrt(tx * tx + ty * ty) || 1;
        return [tx / m, ty / m];
    }

    function rotateClosedSegmentsToTopCenter(segs) {
        if (!segs || segs.length === 0) return segs;
        annotateArcLengths(segs);

        var bestU = 0;
        var bestScore = 1e18;
        var s, uCand, pt, score;
        var STEPS = 96;
        for (s = 0; s < STEPS; s++) {
            uCand = s / STEPS;
            pt = evaluatePerimeterAtU(segs, uCand).point;
            if (pt[1] <= 0) {
                score = Math.abs(pt[0]) + Math.max(0, pt[1]) * 10.0;
                if (score < bestScore) {
                    bestScore = score;
                    bestU = uCand;
                }
            }
        }
        // Fine local search around bestU
        var stepFine = 1.0 / (STEPS * 8);
        for (s = -8; s <= 8; s++) {
            uCand = (((bestU + s * stepFine) % 1) + 1) % 1;
            pt = evaluatePerimeterAtU(segs, uCand).point;
            if (pt[1] <= 0) {
                score = Math.abs(pt[0]);
                if (score < bestScore) {
                    bestScore = score;
                    bestU = uCand;
                }
            }
        }

        if (bestU <= 1e-4 || bestU >= 1.0 - 1e-4) {
            return segs;
        }

        var ev = evaluatePerimeterAtU(segs, bestU);
        var hitIdx = ev.segIndex;
        var hitT   = ev.t;
        var n = segs.length;
        var rotated = [];
        var i;

        if (hitT <= 1e-3) {
            for (i = 0; i < n; i++) {
                rotated.push(segs[(hitIdx + i) % n]);
            }
        } else if (hitT >= 1.0 - 1e-3) {
            for (i = 0; i < n; i++) {
                rotated.push(segs[(hitIdx + 1 + i) % n]);
            }
        } else {
            var sp = splitCubicSegment(segs[hitIdx], hitT);
            if (dist2D(sp.right.p0, sp.right.p1) > 0.05) rotated.push(sp.right);
            for (i = 1; i < n; i++) {
                rotated.push(segs[(hitIdx + i) % n]);
            }
            if (dist2D(sp.left.p0, sp.left.p1) > 0.05) rotated.push(sp.left);
        }

        return rotated.length > 0 ? annotateArcLengths(rotated) : segs;
    }

    /**
     * Universal Wobbly Outline modifier applicable to ALL balloon shapes:
     *   - When wobblyWaves <= 0 or wobblyDepth <= 0: returns `baseSegs` untouched (crisp outline).
     *   - For smooth closed contours (Rounded Corners, Wobbly, filleted Electric / Bubble Lines):
     *     applies closed-loop G1 centripetal Catmull-Rom waves with corner-shoulder protection.
     *   - For sharp-feature contours (Square, crisp Electric, Cloud cusps, Explosion spikes):
     *     pins every sharp corner/cusp/spike tip while making the smooth/straight edges between
     *     them organically wobbly, then re-anchors `u = 0` cleanly at Top-Center.
     */
    function applyWobblyToPerimeterSegments(baseSegs, cfg, rectCornerGuard) {
        if (!baseSegs || baseSegs.length === 0) return baseSegs;
        var rawW = (cfg.wobblyWaves !== undefined) ? cfg.wobblyWaves : cfg.dyamondWaves;
        var rawD = (cfg.wobblyDepth !== undefined) ? cfg.wobblyDepth : cfg.dyamondDepth;
        var rawR = (cfg.wobblyWidthRand !== undefined) ? cfg.wobblyWidthRand : cfg.dyamondWidthRand;

        var waves     = Math.round(clampNum(rawW, 0, 36, 0));
        var wDepthPct = clampNum(rawD, 0, 50, 0);
        var wRandPct  = clampNum(rawR !== undefined ? rawR : 65, 0, 100, 65);
        var seedVal   = sanitizeSeedNumber(cfg.randomSeed, DEFAULT_RANDOM_SEED);

        if (waves <= 0 || wDepthPct <= 0.01) {
            return baseSegs;
        }

        var nBase = baseSegs.length;
        var sharpIdx = [];
        var i;
        for (i = 0; i < nBase; i++) {
            var prevSeg = baseSegs[(i - 1 + nBase) % nBase];
            var curSeg  = baseSegs[i];
            var dPrev = segUnitEndDir(prevSeg);
            var dCur  = segUnitStartDir(curSeg);
            var dotJ  = dPrev[0] * dCur[0] + dPrev[1] * dCur[1];
            if (dotJ < 0.92) {
                sharpIdx.push(i);
            }
        }

        // Bounding half-extents for inward clamping
        var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        for (i = 0; i < nBase; i++) {
            var bp = baseSegs[i].p0;
            if (bp[0] < minX) minX = bp[0];
            if (bp[0] > maxX) maxX = bp[0];
            if (bp[1] < minY) minY = bp[1];
            if (bp[1] > maxY) maxY = bp[1];
        }
        var halfW = Math.max(12, 0.5 * (maxX - minX));
        var halfH = Math.max(12, 0.5 * (maxY - minY));
        var maxInward = Math.min(halfW, halfH) * 0.24;
        var rFrac = wRandPct / 100.0;
        var tension = 0.36;

        // CASE A: Smooth closed contour (no sharp vertices)
        if (sharpIdx.length === 0) {
            var numPts = Math.max(4, waves * 2);
            var uWaves = computePerimeterIntervals(baseSegs, numPts, wRandPct, 31.7, 0.0, 1.0, seedVal);
            var evals = [];
            var wi;
            for (wi = 0; wi < numPts; wi++) {
                evals.push(evaluatePerimeterAtU(baseSegs, uWaves[wi]));
            }

            var wavePts = [];
            for (wi = 0; wi < numPts; wi++) {
                var prevEv = evals[(wi - 1 + numPts) % numPts];
                var curEv  = evals[wi];
                var nextEv = evals[(wi + 1) % numPts];
                var localSpan = 0.5 * (dist2D(prevEv.point, curEv.point) + dist2D(curEv.point, nextEv.point));

                var ampMod = 1.0;
                if (rFrac > 1e-4) {
                    var aSigned = seededRandomSigned(seedVal, 413, wi + 1, waves);
                    ampMod = Math.max(0.20, 1.0 + 0.65 * rFrac * aSigned);
                }

                var sign = (wi % 2 === 0) ? 1.0 : -1.0;
                var mag  = localSpan * (wDepthPct / 100.0) * ampMod;

                var inProtectedCorner = false;
                if (rectCornerGuard) {
                    var inCornerX = Math.abs(curEv.point[0]) > (rectCornerGuard.dA - rectCornerGuard.dR * 1.15);
                    var inCornerY = Math.abs(curEv.point[1]) > (rectCornerGuard.dB - rectCornerGuard.dR * 1.15);
                    inProtectedCorner = (inCornerX && inCornerY);
                } else if (baseSegs[curEv.segIndex] && baseSegs[curEv.segIndex].isCornerArc) {
                    inProtectedCorner = true;
                }

                if (inProtectedCorner) {
                    if (sign < 0) {
                        mag *= 0.15;
                    } else {
                        mag *= 0.45;
                    }
                } else if (sign < 0 && mag > maxInward) {
                    mag = maxInward;
                }

                var disp = sign * mag;
                wavePts.push([
                    curEv.point[0] + curEv.normal[0] * disp,
                    curEv.point[1] + curEv.normal[1] * disp
                ]);
            }

            var inHandles  = [];
            var outHandles = [];
            for (wi = 0; wi < numPts; wi++) {
                var pPrev = wavePts[(wi - 1 + numPts) % numPts];
                var pCur  = wavePts[wi];
                var pNext = wavePts[(wi + 1) % numPts];

                var dx1 = pCur[0] - pPrev[0];
                var dy1 = pCur[1] - pPrev[1];
                var d1  = Math.sqrt(dx1 * dx1 + dy1 * dy1) || 1;

                var dx2 = pNext[0] - pCur[0];
                var dy2 = pNext[1] - pCur[1];
                var d2  = Math.sqrt(dx2 * dx2 + dy2 * dy2) || 1;

                var tx = (dx1 / d1) * d2 + (dx2 / d2) * d1;
                var ty = (dy1 / d1) * d2 + (dy2 / d2) * d1;
                var tMag = Math.sqrt(tx * tx + ty * ty) || 1;
                tx /= tMag;
                ty /= tMag;

                inHandles.push([-tx * d1 * tension, -ty * d1 * tension]);
                outHandles.push([tx * d2 * tension,  ty * d2 * tension]);
            }

            var outSmooth = [];
            for (wi = 0; wi < numPts; wi++) {
                var nxt = (wi + 1) % numPts;
                outSmooth.push({
                    p0: wavePts[wi],
                    out0: outHandles[wi],
                    in1: inHandles[nxt],
                    p1: wavePts[nxt]
                });
            }
            return annotateArcLengths(outSmooth);
        }

        // CASE B: Sharp-cornered / cusped / spiked shapes — pin sharp vertices & wobble sub-chains
        var K = sharpIdx.length;
        var chains = [];
        var totalPerim = 0;
        var c, sIdx, endIdx;
        for (c = 0; c < K; c++) {
            sIdx = sharpIdx[c];
            endIdx = sharpIdx[(c + 1) % K];
            var sub = [];
            var walk = sIdx;
            var guard = 0;
            var isCurvedChain = false;
            while (guard < nBase + 1) {
                var sg = baseSegs[walk];
                sub.push({
                    p0: sg.p0,
                    out0: sg.out0,
                    in1: sg.in1,
                    p1: sg.p1
                });
                if (sg.out0[0] * sg.out0[0] + sg.out0[1] * sg.out0[1] > 0.05 ||
                    sg.in1[0] * sg.in1[0] + sg.in1[1] * sg.in1[1] > 0.05) {
                    isCurvedChain = true;
                }
                walk = (walk + 1) % nBase;
                guard++;
                if (walk === endIdx) break;
            }
            annotateArcLengths(sub);
            var cLen = 0;
            for (i = 0; i < sub.length; i++) cLen += sub[i].arcLen;
            totalPerim += cLen;
            chains.push({ segs: sub, len: cLen, curved: isCurvedChain });
        }

        var totalHalfWaves = Math.max(2, waves * 2);
        var accLen = 0;
        var prevQuota = 0;
        var globalWaveIdx = 0;
        var sharpOutSegs = [];

        for (c = 0; c < K; c++) {
            var ch = chains[c];
            accLen += ch.len;
            var curQuota = Math.round((accLen / Math.max(1e-4, totalPerim)) * totalHalfWaves);
            var m = Math.max(0, curQuota - prevQuota);
            prevQuota = curQuota;

            if (m <= 0 || ch.len < 4.0) {
                for (i = 0; i < ch.segs.length; i++) {
                    sharpOutSegs.push(ch.segs[i]);
                }
                continue;
            }

            // Build interval weights along this sub-chain (m interior wave extrema -> m + 1 intervals)
            var nInt = m + 1;
            var wArr = [];
            var wSum = 0;
            var k;
            for (k = 0; k < nInt; k++) {
                var wk = 1.0;
                if (rFrac > 1e-4) {
                    var sgnW = seededRandomSigned(seedVal, 174, globalWaveIdx + k + 1, c * 131 + waves);
                    wk = Math.max(0.25, 1.0 + 0.72 * rFrac * sgnW);
                }
                wArr.push(wk);
                wSum += wk;
            }
            var uNodes = [0];
            var uAcc = 0;
            for (k = 0; k < nInt; k++) {
                uAcc += wArr[k] / (wSum || nInt);
                uNodes.push(k === nInt - 1 ? 1.0 : uAcc);
            }

            var chainPts = [];
            if (ch.curved) {
                // Subdivide each interval at its midpoint so underlying curve lobes (e.g. Cloud puffs) stay round
                chainPts.push(ch.segs[0].p0);
                for (k = 0; k < nInt; k++) {
                    var uMid = 0.5 * (uNodes[k] + uNodes[k + 1]);
                    var evMid = evaluatePerimeterAtU(ch.segs, uMid);
                    // Interpolate displacement smoothly across the curved arc
                    var dispStart = 0;
                    var dispEnd   = 0;
                    if (k > 0) {
                        dispStart = chainPts[chainPts.length - 1]._disp || 0;
                    }
                    var nextDisp = 0;
                    if (k < nInt - 1) {
                        var evPeak = evaluatePerimeterAtU(ch.segs, uNodes[k + 1]);
                        var spanEst = ch.len / nInt;
                        var aModC = 1.0;
                        if (rFrac > 1e-4) {
                            aModC = Math.max(0.25, 1.0 + 0.60 * rFrac * seededRandomSigned(seedVal, 413, globalWaveIdx + 1, waves));
                        }
                        var sgnC = (globalWaveIdx % 2 === 0) ? 1.0 : -1.0;
                        globalWaveIdx++;
                        var magC = spanEst * (wDepthPct / 100.0) * aModC;
                        if (sgnC < 0 && magC > maxInward) magC = maxInward;
                        nextDisp = sgnC * magC;

                        var midDisp = 0.5 * (dispStart + nextDisp);
                        chainPts.push([
                            evMid.point[0] + evMid.normal[0] * midDisp,
                            evMid.point[1] + evMid.normal[1] * midDisp
                        ]);

                        var pkPt = [
                            evPeak.point[0] + evPeak.normal[0] * nextDisp,
                            evPeak.point[1] + evPeak.normal[1] * nextDisp
                        ];
                        pkPt._disp = nextDisp;
                        chainPts.push(pkPt);
                    } else {
                        var tailDisp = 0.5 * dispStart;
                        chainPts.push([
                            evMid.point[0] + evMid.normal[0] * tailDisp,
                            evMid.point[1] + evMid.normal[1] * tailDisp
                        ]);
                    }
                }
                chainPts.push(ch.segs[ch.segs.length - 1].p1);
            } else {
                // Straight sub-chain (Square, Electric, Explosion, sharp Bubble Lines)
                chainPts.push(ch.segs[0].p0);
                for (k = 1; k <= m; k++) {
                    var evN = evaluatePerimeterAtU(ch.segs, uNodes[k]);
                    var evPrev = evaluatePerimeterAtU(ch.segs, uNodes[k - 1]);
                    var evNext = evaluatePerimeterAtU(ch.segs, uNodes[k + 1]);
                    var lSpan = 0.5 * (dist2D(evPrev.point, evN.point) + dist2D(evN.point, evNext.point));

                    var aModS = 1.0;
                    if (rFrac > 1e-4) {
                        aModS = Math.max(0.20, 1.0 + 0.65 * rFrac * seededRandomSigned(seedVal, 413, globalWaveIdx + 1, waves));
                    }
                    var sgnS = (globalWaveIdx % 2 === 0) ? 1.0 : -1.0;
                    globalWaveIdx++;

                    var magS = lSpan * (wDepthPct / 100.0) * aModS;
                    if (sgnS < 0 && magS > maxInward) magS = maxInward;
                    var dispS = sgnS * magS;
                    chainPts.push([
                        evN.point[0] + evN.normal[0] * dispS,
                        evN.point[1] + evN.normal[1] * dispS
                    ]);
                }
                chainPts.push(ch.segs[ch.segs.length - 1].p1);
            }

            var nCP = chainPts.length;
            var cIn  = [];
            var cOut = [];
            for (k = 0; k < nCP; k++) {
                if (k === 0) {
                    var fDx = chainPts[1][0] - chainPts[0][0];
                    var fDy = chainPts[1][1] - chainPts[0][1];
                    cIn.push([0, 0]);
                    cOut.push([fDx * 0.30, fDy * 0.30]);
                } else if (k === nCP - 1) {
                    var lDx = chainPts[nCP - 2][0] - chainPts[nCP - 1][0];
                    var lDy = chainPts[nCP - 2][1] - chainPts[nCP - 1][1];
                    cIn.push([lDx * 0.30, lDy * 0.30]);
                    cOut.push([0, 0]);
                } else {
                    var qPrev = chainPts[k - 1];
                    var qCur  = chainPts[k];
                    var qNext = chainPts[k + 1];

                    var vx1 = qCur[0] - qPrev[0], vy1 = qCur[1] - qPrev[1];
                    var vl1 = Math.sqrt(vx1 * vx1 + vy1 * vy1) || 1;
                    var vx2 = qNext[0] - qCur[0], vy2 = qNext[1] - qCur[1];
                    var vl2 = Math.sqrt(vx2 * vx2 + vy2 * vy2) || 1;

                    var qtx = (vx1 / vl1) * vl2 + (vx2 / vl2) * vl1;
                    var qty = (vy1 / vl1) * vl2 + (vy2 / vl2) * vl1;
                    var qtMag = Math.sqrt(qtx * qtx + qty * qty) || 1;
                    qtx /= qtMag;
                    qty /= qtMag;

                    cIn.push([-qtx * vl1 * tension, -qty * vl1 * tension]);
                    cOut.push([qtx * vl2 * tension,  qty * vl2 * tension]);
                }
            }

            for (k = 0; k < nCP - 1; k++) {
                if (dist2D(chainPts[k], chainPts[k + 1]) > 0.05) {
                    sharpOutSegs.push({
                        p0: [chainPts[k][0], chainPts[k][1]],
                        out0: cOut[k],
                        in1: cIn[k + 1],
                        p1: [chainPts[k + 1][0], chainPts[k + 1][1]]
                    });
                }
            }
        }

        return rotateClosedSegmentsToTopCenter(sharpOutSegs);
    }

    /**
     * Builds the closed clockwise perimeter segments starting at Top-Center (0, -b)
     * for any of the 7 Balloon Geometries (square, rounded, electric, cloud, explosion,
     * wobbly, bubble_lines) and applies optional universal Wobbly waves when > 0.
     */
    function buildBalloonPerimeterSegments(textW, textH, cfg, lineSpecs) {
        var geom = cfg.geometry || "rounded";
        if (geom === "dyamond" || geom === "diamond") geom = "wobbly";

        var rawWWaves = (cfg.wobblyWaves !== undefined) ? cfg.wobblyWaves : cfg.dyamondWaves;
        var rawWDepth = (cfg.wobblyDepth !== undefined) ? cfg.wobblyDepth : cfg.dyamondDepth;
        var effWaves  = Math.round(clampNum(rawWWaves, 0, 36, geom === "wobbly" ? 14 : 0));
        var effWDepth = clampNum(rawWDepth, 0, 50, geom === "wobbly" ? 10 : 0);
        var hasWobble = (effWaves > 0 && effWDepth > 0.01);

        var padX = cfg.padX;
        var padY = cfg.padY;
        var w = Math.max(24, textW + padX * 2);
        var h = Math.max(24, textH + padY * 2);

        // Cushion inward wave troughs slightly so universal wobbly never touches text
        var wobblePad = 0;
        if (hasWobble && geom !== "wobbly") {
            var estPerim = 2.0 * (w + h);
            var estHalfWave = estPerim / Math.max(4, effWaves * 2);
            wobblePad = estHalfWave * (effWDepth / 100.0) * (cfg._isPreviewIcon ? 0.25 : 0.55);
        }

        var a = w / 2 + wobblePad;
        var b = h / 2 + wobblePad;
        var segs = [];

        if (geom === "bubble_lines" || geom === "blocky") {
            var blCfg = cfg;
            if (wobblePad > 0.5) {
                blCfg = cloneObject(cfg);
                blCfg.padX = (cfg.padX !== undefined ? cfg.padX : 24) + wobblePad * 0.7;
                blCfg.padY = (cfg.padY !== undefined ? cfg.padY : 16) + wobblePad * 0.5;
            }
            var blSegs = buildBubbleLinesPerimeterSegments(textW, textH, blCfg, lineSpecs);
            return applyWobblyToPerimeterSegments(blSegs, cfg, null);
        }

        if (geom === "electric") {
            var elSegs = buildElectricPerimeterSegments(textW, textH, cfg, wobblePad);
            return applyWobblyToPerimeterSegments(elSegs, cfg, null);
        }

        if (geom === "square" || geom === "rounded") {
            var r = (geom === "square") ? 0 : Math.max(0, Math.min(cfg.cornerRadius || 0, a, b));
            var K = 0.5522847498307936;

            function pushLine(p0, p1) {
                if (dist2D(p0, p1) > 0.05) {
                    segs.push({ p0: p0, out0: [0, 0], in1: [0, 0], p1: p1 });
                }
            }

            // Clockwise from Top-Center (0, -b)
            pushLine([0, -b], [a - r, -b]);
            if (r > 0.05) {
                segs.push({ p0: [a - r, -b], out0: [r * K, 0], in1: [0, -r * K], p1: [a, -b + r] });
            }
            pushLine([a, -b + r], [a, b - r]);
            if (r > 0.05) {
                segs.push({ p0: [a, b - r], out0: [0, r * K], in1: [r * K, 0], p1: [a - r, b] });
            }
            pushLine([a - r, b], [-a + r, b]);
            if (r > 0.05) {
                segs.push({ p0: [-a + r, b], out0: [-r * K, 0], in1: [0, r * K], p1: [-a, b - r] });
            }
            pushLine([-a, b - r], [-a, -b + r]);
            if (r > 0.05) {
                segs.push({ p0: [-a, -b + r], out0: [0, -r * K], in1: [-r * K, 0], p1: [-a + r, -b] });
            }
            pushLine([-a + r, -b], [0, -b]);

            annotateArcLengths(segs);
            var sqGuard = (r > 0.05) ? { dA: a, dB: b, dR: r } : null;
            return applyWobblyToPerimeterSegments(segs, cfg, sqGuard);
        }

        if (geom === "wobbly") {
            var approxPerim = 2.0 * (w + h);
            var approxHalfWave = hasWobble ? (approxPerim / Math.max(4, effWaves * 2)) : 0;
            var inwardAllowance = hasWobble ? (approxHalfWave * (effWDepth / 100.0) * 0.75) : 0;
            var dA = Math.max(w / 2, textW / 2 + 6 + inwardAllowance);
            var dB = Math.max(h / 2, textH / 2 + 6 + inwardAllowance);
            var dR = Math.max(6, Math.min(cfg.cornerRadius !== undefined ? cfg.cornerRadius : 28, dA * 0.75, dB * 0.75));
            var KD = 0.5522847498307936;

            var rectSegs = [];
            function pushDLine(p0, p1) {
                if (dist2D(p0, p1) > 0.05) {
                    rectSegs.push({ p0: p0, out0: [0, 0], in1: [0, 0], p1: p1 });
                }
            }
            pushDLine([0, -dB], [dA - dR, -dB]);
            if (dR > 0.05) rectSegs.push({ p0: [dA - dR, -dB], out0: [dR * KD, 0], in1: [0, -dR * KD], p1: [dA, -dB + dR] });
            pushDLine([dA, -dB + dR], [dA, dB - dR]);
            if (dR > 0.05) rectSegs.push({ p0: [dA, dB - dR], out0: [0, dR * KD], in1: [dR * KD, 0], p1: [dA - dR, dB] });
            pushDLine([dA - dR, dB], [-dA + dR, dB]);
            if (dR > 0.05) rectSegs.push({ p0: [-dA + dR, dB], out0: [-dR * KD, 0], in1: [0, dR * KD], p1: [-dA, dB - dR] });
            pushDLine([-dA, dB - dR], [-dA, -dB + dR]);
            if (dR > 0.05) rectSegs.push({ p0: [-dA, -dB + dR], out0: [0, -dR * KD], in1: [-dR * KD, 0], p1: [-dA + dR, -dB] });
            pushDLine([-dA + dR, -dB], [0, -dB]);
            annotateArcLengths(rectSegs);

            var wobCfg = cfg;
            if (cfg.wobblyWaves === undefined && cfg.dyamondWaves === undefined) {
                wobCfg = cloneObject(cfg);
                wobCfg.wobblyWaves = effWaves;
                wobCfg.wobblyDepth = effWDepth;
            }
            return applyWobblyToPerimeterSegments(rectSegs, wobCfg, { dA: dA, dB: dB, dR: dR });
        }

        return buildCloudOrExplosionSegments(
            buildCloudOrExplosionBasePerimeter(textW, textH, cfg),
            cfg,
            0.0,
            1.0
        );
    }

    /**
     * Applies Universal Wobbly waves to an open or cusp-started segment sequence (`segs`)
     * while pinning the exact start endpoint (`segs[0].p0`), end endpoint (`segs[last].p1`),
     * and every interior sharp cusp / valley / spike tip — WITHOUT rotating start index.
     */
    function applyWobblyToOpenChain(segs, cfg) {
        if (!segs || segs.length === 0) return segs;
        var rawW = (cfg.wobblyWaves !== undefined) ? cfg.wobblyWaves : cfg.dyamondWaves;
        var rawD = (cfg.wobblyDepth !== undefined) ? cfg.wobblyDepth : cfg.dyamondDepth;
        var rawR = (cfg.wobblyWidthRand !== undefined) ? cfg.wobblyWidthRand : cfg.dyamondWidthRand;

        var waves     = Math.round(clampNum(rawW, 0, 36, 0));
        var wDepthPct = clampNum(rawD, 0, 50, 0);
        var wRandPct  = clampNum(rawR !== undefined ? rawR : 65, 0, 100, 65);
        var seedVal   = sanitizeSeedNumber(cfg.randomSeed, DEFAULT_RANDOM_SEED);

        if (waves <= 0 || wDepthPct <= 0.01) {
            return segs;
        }

        var nSegs = segs.length;
        var breakIdx = [0];
        var i;
        for (i = 1; i < nSegs; i++) {
            var dPrev = segUnitEndDir(segs[i - 1]);
            var dCur  = segUnitStartDir(segs[i]);
            if (dPrev[0] * dCur[0] + dPrev[1] * dCur[1] < 0.92) {
                breakIdx.push(i);
            }
        }
        breakIdx.push(nSegs);

        var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        for (i = 0; i < nSegs; i++) {
            var bp = segs[i].p0;
            if (bp[0] < minX) minX = bp[0];
            if (bp[0] > maxX) maxX = bp[0];
            if (bp[1] < minY) minY = bp[1];
            if (bp[1] > maxY) maxY = bp[1];
        }
        var maxInward = Math.min(Math.max(12, 0.5 * (maxX - minX)), Math.max(12, 0.5 * (maxY - minY))) * 0.24;
        var rFrac = wRandPct / 100.0;
        var tension = 0.36;

        var chains = [];
        var totalLen = 0;
        var c;
        for (c = 0; c < breakIdx.length - 1; c++) {
            var sI = breakIdx[c];
            var eI = breakIdx[c + 1];
            var sub = [];
            var isCurved = false;
            for (i = sI; i < eI; i++) {
                var sg = segs[i];
                sub.push({ p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1 });
                if (sg.out0[0] * sg.out0[0] + sg.out0[1] * sg.out0[1] > 0.05 ||
                    sg.in1[0] * sg.in1[0] + sg.in1[1] * sg.in1[1] > 0.05) {
                    isCurved = true;
                }
            }
            annotateArcLengths(sub);
            var cLen = 0;
            for (i = 0; i < sub.length; i++) cLen += sub[i].arcLen;
            totalLen += cLen;
            chains.push({ segs: sub, len: cLen, curved: isCurved });
        }

        var totalHalfWaves = Math.max(2, waves * 2);
        var accLen = 0;
        var prevQuota = 0;
        var globalWaveIdx = 0;
        var outSegs = [];

        for (c = 0; c < chains.length; c++) {
            var ch = chains[c];
            accLen += ch.len;
            var curQuota = Math.round((accLen / Math.max(1e-4, totalLen)) * totalHalfWaves);
            var m = Math.max(0, curQuota - prevQuota);
            prevQuota = curQuota;

            if (m <= 0 || ch.len < 4.0) {
                for (i = 0; i < ch.segs.length; i++) outSegs.push(ch.segs[i]);
                continue;
            }

            var nInt = m + 1;
            var wArr = [];
            var wSum = 0;
            var k;
            for (k = 0; k < nInt; k++) {
                var wk = 1.0;
                if (rFrac > 1e-4) {
                    wk = Math.max(0.25, 1.0 + 0.72 * rFrac * seededRandomSigned(seedVal, 174, globalWaveIdx + k + 1, c * 131 + waves));
                }
                wArr.push(wk);
                wSum += wk;
            }
            var uNodes = [0];
            var uAcc = 0;
            for (k = 0; k < nInt; k++) {
                uAcc += wArr[k] / (wSum || nInt);
                uNodes.push(k === nInt - 1 ? 1.0 : uAcc);
            }

            var chainPts = [];
            if (ch.curved) {
                chainPts.push(ch.segs[0].p0);
                for (k = 0; k < nInt; k++) {
                    var uMidC = 0.5 * (uNodes[k] + uNodes[k + 1]);
                    var evMid = evaluatePerimeterAtU(ch.segs, uMidC);
                    var dispStart = (k > 0) ? (chainPts[chainPts.length - 1]._disp || 0) : 0;
                    if (k < nInt - 1) {
                        var evPeak = evaluatePerimeterAtU(ch.segs, uNodes[k + 1]);
                        var spanEst = ch.len / nInt;
                        var aModC = 1.0;
                        if (rFrac > 1e-4) {
                            aModC = Math.max(0.25, 1.0 + 0.60 * rFrac * seededRandomSigned(seedVal, 413, globalWaveIdx + 1, waves));
                        }
                        var sgnC = (globalWaveIdx % 2 === 0) ? 1.0 : -1.0;
                        globalWaveIdx++;
                        var magC = spanEst * (wDepthPct / 100.0) * aModC;
                        if (sgnC < 0 && magC > maxInward) magC = maxInward;
                        var nextDisp = sgnC * magC;

                        var midDisp = 0.5 * (dispStart + nextDisp);
                        chainPts.push([
                            evMid.point[0] + evMid.normal[0] * midDisp,
                            evMid.point[1] + evMid.normal[1] * midDisp
                        ]);

                        var pkPt = [
                            evPeak.point[0] + evPeak.normal[0] * nextDisp,
                            evPeak.point[1] + evPeak.normal[1] * nextDisp
                        ];
                        pkPt._disp = nextDisp;
                        chainPts.push(pkPt);
                    } else {
                        var tailDisp = 0.5 * dispStart;
                        chainPts.push([
                            evMid.point[0] + evMid.normal[0] * tailDisp,
                            evMid.point[1] + evMid.normal[1] * tailDisp
                        ]);
                    }
                }
                chainPts.push(ch.segs[ch.segs.length - 1].p1);
            } else {
                chainPts.push(ch.segs[0].p0);
                for (k = 1; k <= m; k++) {
                    var evN = evaluatePerimeterAtU(ch.segs, uNodes[k]);
                    var evPrev = evaluatePerimeterAtU(ch.segs, uNodes[k - 1]);
                    var evNext = evaluatePerimeterAtU(ch.segs, uNodes[k + 1]);
                    var lSpan = 0.5 * (dist2D(evPrev.point, evN.point) + dist2D(evN.point, evNext.point));

                    var aModS = 1.0;
                    if (rFrac > 1e-4) {
                        aModS = Math.max(0.20, 1.0 + 0.65 * rFrac * seededRandomSigned(seedVal, 413, globalWaveIdx + 1, waves));
                    }
                    var sgnS = (globalWaveIdx % 2 === 0) ? 1.0 : -1.0;
                    globalWaveIdx++;

                    var magS = lSpan * (wDepthPct / 100.0) * aModS;
                    if (sgnS < 0 && magS > maxInward) magS = maxInward;
                    var dispS = sgnS * magS;
                    chainPts.push([
                        evN.point[0] + evN.normal[0] * dispS,
                        evN.point[1] + evN.normal[1] * dispS
                    ]);
                }
                chainPts.push(ch.segs[ch.segs.length - 1].p1);
            }

            var nCP = chainPts.length;
            var cIn  = [];
            var cOut = [];
            for (k = 0; k < nCP; k++) {
                if (k === 0) {
                    cIn.push([0, 0]);
                    cOut.push([(chainPts[1][0] - chainPts[0][0]) * 0.30, (chainPts[1][1] - chainPts[0][1]) * 0.30]);
                } else if (k === nCP - 1) {
                    cIn.push([(chainPts[nCP - 2][0] - chainPts[nCP - 1][0]) * 0.30, (chainPts[nCP - 2][1] - chainPts[nCP - 1][1]) * 0.30]);
                    cOut.push([0, 0]);
                } else {
                    var qPrev = chainPts[k - 1], qCur = chainPts[k], qNext = chainPts[k + 1];
                    var vx1 = qCur[0] - qPrev[0], vy1 = qCur[1] - qPrev[1];
                    var vl1 = Math.sqrt(vx1 * vx1 + vy1 * vy1) || 1;
                    var vx2 = qNext[0] - qCur[0], vy2 = qNext[1] - qCur[1];
                    var vl2 = Math.sqrt(vx2 * vx2 + vy2 * vy2) || 1;
                    var qtx = (vx1 / vl1) * vl2 + (vx2 / vl2) * vl1;
                    var qty = (vy1 / vl1) * vl2 + (vy2 / vl2) * vl1;
                    var qtMag = Math.sqrt(qtx * qtx + qty * qty) || 1;
                    qtx /= qtMag; qty /= qtMag;
                    cIn.push([-qtx * vl1 * tension, -qty * vl1 * tension]);
                    cOut.push([qtx * vl2 * tension,  qty * vl2 * tension]);
                }
            }

            for (k = 0; k < nCP - 1; k++) {
                if (dist2D(chainPts[k], chainPts[k + 1]) > 0.05) {
                    outSegs.push({
                        p0: [chainPts[k][0], chainPts[k][1]],
                        out0: cOut[k],
                        in1: cIn[k + 1],
                        p1: [chainPts[k + 1][0], chainPts[k + 1][1]]
                    });
                }
            }
        }

        return annotateArcLengths(outSegs);
    }

    /**
     * Builds the smooth inner superellipse base perimeter for `cloud` and `explosion`
     * with text-corner and inward-wobble clearance.
     */
    function buildCloudOrExplosionBasePerimeter(textW, textH, cfg) {
        var rawWWaves = (cfg.wobblyWaves !== undefined) ? cfg.wobblyWaves : cfg.dyamondWaves;
        var rawWDepth = (cfg.wobblyDepth !== undefined) ? cfg.wobblyDepth : cfg.dyamondDepth;
        var effWaves  = Math.round(clampNum(rawWWaves, 0, 36, 0));
        var effWDepth = clampNum(rawWDepth, 0, 50, 0);
        var hasWobble = (effWaves > 0 && effWDepth > 0.01);

        var w = Math.max(24, textW + (cfg.padX || 0) * 2);
        var h = Math.max(24, textH + (cfg.padY || 0) * 2);
        var wobblePad = 0;
        if (hasWobble) {
            var estPerim = 2.0 * (w + h);
            var estHalfWave = estPerim / Math.max(4, effWaves * 2);
            wobblePad = estHalfWave * (effWDepth / 100.0) * (cfg._isPreviewIcon ? 0.25 : 0.55);
        }

        var a = w / 2 + wobblePad;
        var b = h / 2 + wobblePad;
        var halfTW = textW / 2 + 4;
        var halfTH = textH / 2 + 4;
        var nExp = 2.8;
        var A = a * 1.06;
        var B = b * 1.06;
        var diagCheck = Math.pow(Math.pow(halfTW / A, nExp) + Math.pow(halfTH / B, nExp), 1.0 / nExp);
        if (diagCheck > 0.96) {
            var scaleUp = diagCheck / 0.96;
            A *= scaleUp;
            B *= scaleUp;
        }
        return buildSmoothBasePerimeter(A, B, nExp);
    }

    /**
     * Divides the sub-arc `[startU, startU + remSpanU]` on `baseSegs` into `cloud` puffs
     * or `explosion` spikes. When `remSpanU < 1`, `startU` (`uB`) and `startU + remSpanU` (`uA`)
     * are the exact pre-calculated tail insert points so EVERY puff/spike is 100% uncut.
     */
    function buildCloudOrExplosionSegments(baseSegs, cfg, startU, remSpanU) {
        var geom = cfg.geometry || "cloud";
        var isFull = (remSpanU === undefined || remSpanU >= 0.999999);
        var sU = (typeof startU === "number") ? (((startU % 1) + 1) % 1) : 0.0;
        var rSpan = isFull ? 1.0 : Math.max(0.05, Math.min(1.0, remSpanU));
        var seedVal = sanitizeSeedNumber(cfg.randomSeed, DEFAULT_RANDOM_SEED);
        var segs = [];

        if (geom === "cloud") {
            var puffs = Math.max(6, Math.min(30, Math.round(cfg.cloudPuffs || 12)));
            var depthPct = clampNum(cfg.cloudDepth, 10, 120, 42);
            var puffRand = clampNum(cfg.cloudWidthRand, 0, 100, 0);
            var uPuffs = computePerimeterIntervals(baseSegs, puffs, puffRand, 17.3, sU, rSpan, seedVal);
            var cusps = [];
            var ci;
            for (ci = 0; ci <= puffs; ci++) {
                if (ci === puffs && isFull) {
                    cusps.push(cusps[0]);
                } else {
                    cusps.push(evaluatePerimeterAtU(baseSegs, uPuffs[ci] % 1).point);
                }
            }
            for (ci = 0; ci < puffs; ci++) {
                var c0 = cusps[ci];
                var c1 = cusps[ci + 1];
                var ex = c1[0] - c0[0];
                var ey = c1[1] - c0[1];
                var puffWidth = Math.sqrt(ex * ex + ey * ey) || 1;
                var nx = ey / puffWidth;
                var ny = -ex / puffWidth;
                var lobeD = puffWidth * (depthPct / 100.0);
                segs.push({
                    p0: c0,
                    out0: [ex * 0.18 + nx * lobeD * 1.33, ey * 0.18 + ny * lobeD * 1.33],
                    in1: [-ex * 0.18 + nx * lobeD * 1.33, -ey * 0.18 + ny * lobeD * 1.33],
                    p1: c1
                });
            }
            annotateArcLengths(segs);
            return applyWobblyToOpenChain(segs, cfg);
        }

        // Explosion / Shout
        var spikes = Math.max(6, Math.min(40, Math.round(cfg.spikeCount || 18)));
        var sDepthPct = clampNum(cfg.spikeDepth, 15, 220, 85);
        var spikeRand = clampNum(cfg.spikeWidthRand, 0, 100, 0);
        var uSpikes = computePerimeterIntervals(baseSegs, spikes, spikeRand, 53.7, sU, rSpan, seedVal);
        var valleys = [];
        var si;
        for (si = 0; si <= spikes; si++) {
            if (si === spikes && isFull) {
                valleys.push(valleys[0]);
            } else {
                valleys.push(evaluatePerimeterAtU(baseSegs, uSpikes[si] % 1).point);
            }
        }
        for (si = 0; si < spikes; si++) {
            var v0 = valleys[si];
            var v1 = valleys[si + 1];
            var sx = v1[0] - v0[0];
            var sy = v1[1] - v0[1];
            var spikeWidth = Math.sqrt(sx * sx + sy * sy) || 1;
            var cnx = sy / spikeWidth;
            var cny = -sx / spikeWidth;

            var midU = ((uSpikes[si] + uSpikes[si + 1]) * 0.5) % 1;
            var midPt = evaluatePerimeterAtU(baseSegs, midU).point;
            var rMag = Math.sqrt(midPt[0] * midPt[0] + midPt[1] * midPt[1]) || 1;
            var rnx = midPt[0] / rMag;
            var rny = midPt[1] / rMag;

            var onx = cnx * 0.65 + rnx * 0.35;
            var ony = cny * 0.65 + rny * 0.35;
            var oMag = Math.sqrt(onx * onx + ony * ony) || 1;
            onx /= oMag;
            ony /= oMag;

            var spikeH = spikeWidth * (sDepthPct / 100.0);
            var tipPt = [midPt[0] + onx * spikeH, midPt[1] + ony * spikeH];

            segs.push({ p0: v0,    out0: [0, 0], in1: [0, 0], p1: tipPt });
            segs.push({ p0: tipPt, out0: [0, 0], in1: [0, 0], p1: v1 });
        }
        annotateArcLengths(segs);
        return applyWobblyToOpenChain(segs, cfg);
    }

    function segmentsToClosedShapeData(segs) {
        var verts = [];
        var inT = [];
        var outT = [];
        var n = segs.length;
        for (var i = 0; i < n; i++) {
            var prev = segs[(i - 1 + n) % n];
            var cur  = segs[i];
            verts.push(cur.p0);
            inT.push(prev.in1);
            outT.push(cur.out0);
        }
        return { vertices: verts, inTangents: inT, outTangents: outT, closed: true };
    }

    function circleShapeData(cx, cy, r) {
        var k = r * 0.5522847498307936;
        return {
            vertices: [
                [cx, cy - r],
                [cx + r, cy],
                [cx, cy + r],
                [cx - r, cy]
            ],
            inTangents: [
                [-k, 0],
                [0, -k],
                [k, 0],
                [0, k]
            ],
            outTangents: [
                [k, 0],
                [0, k],
                [-k, 0],
                [0, -k]
            ],
            closed: true
        };
    }

    /**
     * Finds the arc-length parameter `u` in [0, 1) on `segs` whose point is closest to `targetPt`.
     */
    function findClosestPerimeterU(segs, targetPt) {
        if (!segs || segs.length === 0 || !targetPt) return 0.56;
        var tx = targetPt[0] || 0;
        var ty = targetPt[1] || 0;
        var bestU = 0;
        var bestD = 1e18;
        var COARSE = 120;
        var s, uC, pt, dx, dy, d2;
        for (s = 0; s < COARSE; s++) {
            uC = s / COARSE;
            pt = evaluatePerimeterAtU(segs, uC).point;
            dx = pt[0] - tx;
            dy = pt[1] - ty;
            d2 = dx * dx + dy * dy;
            if (d2 < bestD) {
                bestD = d2;
                bestU = uC;
            }
        }
        var baseU = bestU;
        var fineStep = 1.0 / (COARSE * 8);
        for (s = -8; s <= 8; s++) {
            uC = (((baseU + s * fineStep) % 1) + 1) % 1;
            pt = evaluatePerimeterAtU(segs, uC).point;
            dx = pt[0] - tx;
            dy = pt[1] - ty;
            d2 = dx * dx + dy * dy;
            if (d2 < bestD) {
                bestD = d2;
                bestU = uC;
            }
        }
        return bestU;
    }

    function worldPointToBalloonLocal(worldPt, centerPos, scaleArr, rotDeg) {
        var dx = (worldPt[0] || 0) - (centerPos[0] || 0);
        var dy = (worldPt[1] || 0) - (centerPos[1] || 0);
        var rad = -((rotDeg || 0) * Math.PI / 180.0);
        var cr = Math.cos(rad), sr = Math.sin(rad);
        var rx = dx * cr - dy * sr;
        var ry = dx * sr + dy * cr;
        var sx = ((scaleArr && scaleArr[0]) ? scaleArr[0] : 100) / 100.0;
        var sy = ((scaleArr && scaleArr[1]) ? scaleArr[1] : 100) / 100.0;
        if (Math.abs(sx) < 1e-4) sx = 1.0;
        if (Math.abs(sy) < 1e-4) sy = 1.0;
        return [rx / sx, ry / sy];
    }

    function balloonLocalToWorldPoint(localPt, centerPos, scaleArr, rotDeg) {
        var sx = ((scaleArr && scaleArr[0]) ? scaleArr[0] : 100) / 100.0;
        var sy = ((scaleArr && scaleArr[1]) ? scaleArr[1] : 100) / 100.0;
        var lx = (localPt[0] || 0) * sx;
        var ly = (localPt[1] || 0) * sy;
        var rad = (rotDeg || 0) * Math.PI / 180.0;
        var cr = Math.cos(rad), sr = Math.sin(rad);
        return [
            (centerPos[0] || 0) + (lx * cr - ly * sr),
            (centerPos[1] || 0) + (lx * sr + ly * cr)
        ];
    }

    /**
     * Generates complete Balloon + Tail Shape specifications and exact outer bounds.
     * For `cloud` and `explosion`, priority 1 is calculating the tail insert points on
     * the base balloon perimeter, and priority 2 (only after) is dividing the remaining
     * perimeter space into complete, uncut puffs or spikes.
     */
    function computeBalloonAndTail(textW, textH, cfg, lineSpecs, targetLocalPt) {
        var geom = cfg.geometry || "rounded";
        if (geom === "dyamond" || geom === "diamond") geom = "wobbly";
        var isTailFirstGeom = (geom === "cloud" || geom === "explosion");

        var basePerimeterSegs = isTailFirstGeom ? buildCloudOrExplosionBasePerimeter(textW, textH, cfg) : null;
        var segs = isTailFirstGeom ? null : buildBalloonPerimeterSegments(textW, textH, cfg, lineSpecs);
        var refPerimeterSegs = isTailFirstGeom ? basePerimeterSegs : segs;

        var tailStyle = cfg.tailStyle || "none";
        var isSplicedTail = (tailStyle === "triangle" || tailStyle === "curved_triangle" || tailStyle === "lightning");
        var useTargetMode = (cfg.tailPlacementMode === "target" && tailStyle !== "none" && targetLocalPt && targetLocalPt.length >= 2);

        var paddedBoxW = Math.max(40, (textW || 160) + (cfg.padX || 0) * 2.0);
        var paddedBoxH = Math.max(30, (textH || 60) + (cfg.padY || 0) * 2.0);
        var minBoxDim  = Math.min(paddedBoxW, paddedBoxH);
        var refPerimPx = Math.max(600, Math.min(1300, 2.0 * (paddedBoxW + paddedBoxH)));
        var widSlider  = clampNum(cfg.tailStartWidth !== undefined ? cfg.tailStartWidth : 2.5, 0.1, 4.0, 2.5);
        var targetTailWidthPx = Math.max(1.2, Math.min(minBoxDim * 0.65, (widSlider / 100.0) * refPerimPx));
        var maxTailChordPx    = Math.min(minBoxDim * 0.80, targetTailWidthPx * 1.55);

        var offFrac = (cfg.tailOffset || 0) / 360.0;
        var posCenterPct = (cfg.tailPosition !== undefined)
            ? clampNum(cfg.tailPosition, 0, 100, 56)
            : (((cfg.tailStart || 54.75) + (cfg.tailEnd || 57.25)) * 0.5);
        var uMid = (((posCenterPct / 100.0) + offFrac) % 1 + 1) % 1;

        var closestU = uMid;
        if (useTargetMode) {
            closestU = findClosestPerimeterU(refPerimeterSegs, targetLocalPt);
            uMid = (((closestU + offFrac) % 1) + 1) % 1;
        }

        // Step 1: Compute exact tail origin midpoint & tip FIRST so tail direction is known before solving base width
        var midEval = evaluatePerimeterAtU(refPerimeterSegs, uMid);
        var pMid = midEval.point;
        var nOut = midEval.normal;

        var tailLen = Math.max(15, cfg.tailLength || 85);
        var pTip;

        if (useTargetMode) {
            var cEvTarget = evaluatePerimeterAtU(refPerimeterSegs, closestU);
            var vxC = targetLocalPt[0] - cEvTarget.point[0];
            var vyC = targetLocalPt[1] - cEvTarget.point[1];
            var dC  = Math.sqrt(vxC * vxC + vyC * vyC);
            var dotC = vxC * cEvTarget.normal[0] + vyC * cEvTarget.normal[1];
            if (dotC > 1.0 && dC > 2.0) {
                pTip = [targetLocalPt[0], targetLocalPt[1]];
                tailLen = Math.max(4.0, dist2D(pMid, pTip));
            } else {
                pTip = [pMid[0] + nOut[0] * 18.0, pMid[1] + nOut[1] * 18.0];
                tailLen = 18.0;
            }
        } else {
            // Blend outward perimeter normal with aspect-normalized radial vector so wide boxes never skew tails sideways
            var arX = pMid[0] / Math.max(20, paddedBoxW * 0.5);
            var arY = pMid[1] / Math.max(15, paddedBoxH * 0.5);
            var rLen = Math.sqrt(arX * arX + arY * arY) || 1;
            var rx = arX / rLen;
            var ry = arY / rLen;
            var dirX = nOut[0] * 0.68 + rx * 0.32;
            var dirY = nOut[1] * 0.68 + ry * 0.32;
            var dirMag = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
            var baseOutAng = Math.atan2(dirY / dirMag, dirX / dirMag);
            var tipAng = baseOutAng + ((cfg.tailAngle || 0) * Math.PI / 180.0);

            pTip = [
                pMid[0] + tailLen * Math.cos(tipAng),
                pMid[1] + tailLen * Math.sin(tipAng)
            ];
        }

        // Step 2: Solve for [uA, uB] around uMid via binary search so actual visual tail start width === targetTailWidthPx
        // across all shapes, corners, Wobbly waves, and slant angles!
        var span = widSlider / 100.0;
        var uA = ((uMid - span * 0.5) % 1 + 1) % 1;
        var uB = (uMid + span * 0.5) % 1;

        if (isSplicedTail) {
            var hLo = 0.0004;
            var hHi = 0.18;
            for (var bs = 0; bs < 12; bs++) {
                var hMid = (hLo + hHi) * 0.5;
                var pt1 = evaluatePerimeterAtU(refPerimeterSegs, uMid - hMid).point;
                var pt2 = evaluatePerimeterAtU(refPerimeterSegs, uMid + hMid).point;
                var chX = pt2[0] - pt1[0];
                var chY = pt2[1] - pt1[1];
                var chordW = Math.sqrt(chX * chX + chY * chY);
                var cmX = (pt1[0] + pt2[0]) * 0.5;
                var cmY = (pt1[1] + pt2[1]) * 0.5;
                var tvX = pTip[0] - cmX;
                var tvY = pTip[1] - cmY;
                var tvL = Math.sqrt(tvX * tvX + tvY * tvY) || 1;
                var perpW = Math.abs(chX * (tvY / tvL) - chY * (tvX / tvL));
                var effW  = Math.max(perpW, chordW * 0.65);
                if (effW < targetTailWidthPx && chordW < maxTailChordPx) {
                    hLo = hMid;
                } else {
                    hHi = hMid;
                }
            }
            var solvedHalf = (hLo + hHi) * 0.5;
            span = solvedHalf * 2.0;
            uA = ((uMid - solvedHalf) % 1 + 1) % 1;
            uB = (uMid + solvedHalf) % 1;
        }

        // Priority 2 for Cloud / Explosion: now that tail insert points (uA, uB, uMid) are fixed
        // on the base perimeter, divide ONLY the remaining perimeter space into puffs or spikes.
        var prebuiltOpenChain = null;
        if (isTailFirstGeom) {
            if (isSplicedTail) {
                prebuiltOpenChain = buildCloudOrExplosionSegments(basePerimeterSegs, cfg, uB, 1.0 - span);
                segs = prebuiltOpenChain;
            } else if (tailStyle === "line" || tailStyle === "clouds") {
                segs = buildCloudOrExplosionSegments(basePerimeterSegs, cfg, uMid, 1.0);
            } else {
                segs = buildCloudOrExplosionSegments(basePerimeterSegs, cfg, 0.0, 1.0);
            }
        }

        var bodyShape = null;
        var extraShapes = []; // { name, shapeData, filled, stroked, isLine }

        if (tailStyle === "none") {
            bodyShape = segmentsToClosedShapeData(segs);

        } else if (tailStyle === "line") {
            bodyShape = segmentsToClosedShapeData(segs);
            extraShapes.push({
                name: "Tail Line",
                shapeData: {
                    vertices: [pMid, pTip],
                    inTangents: [[0, 0], [0, 0]],
                    outTangents: [[0, 0], [0, 0]],
                    closed: false
                },
                filled: false,
                stroked: true,
                isLine: true
            });

        } else if (tailStyle === "clouds") {
            bodyShape = segmentsToClosedShapeData(segs);
            var rBase = Math.max(9, Math.min(22, tailLen * 0.17));
            var puffsSpec = [
                { frac: 0.34, r: rBase },
                { frac: 0.68, r: rBase * 0.65 },
                { frac: 0.96, r: rBase * 0.40 }
            ];
            for (var pi = 0; pi < puffsSpec.length; pi++) {
                var pf = puffsSpec[pi];
                var cx = pMid[0] + (pTip[0] - pMid[0]) * pf.frac;
                var cy = pMid[1] + (pTip[1] - pMid[1]) * pf.frac;
                extraShapes.push({
                    name: "Thought Cloud " + (pi + 1),
                    shapeData: circleShapeData(cx, cy, pf.r),
                    filled: true,
                    stroked: true,
                    isLine: false,
                    strokeScale: (pi === 0 ? 0.9 : (pi === 1 ? 0.8 : 0.7))
                });
            }

        } else if (isSplicedTail) {
            // Splice open perimeter chain clockwise from uB around to uA
            var chain = isTailFirstGeom ? prebuiltOpenChain : extractSubpathBetweenU(segs, uB, uA);
            if (!chain || chain.length === 0) {
                bodyShape = segmentsToClosedShapeData(segs);
            } else {
                var b2 = chain[0].p0;
                var b1 = chain[chain.length - 1].p1;

                var verts = [];
                var inT = [];
                var outT = [];

                verts.push(b2);
                inT.push([0, 0]);
                outT.push(chain[0].out0);

                for (var m = 1; m < chain.length; m++) {
                    verts.push(chain[m].p0);
                    inT.push(chain[m - 1].in1);
                    outT.push(chain[m].out0);
                }

                verts.push(b1);
                inT.push(chain[chain.length - 1].in1);
                outT.push([0, 0]);

                if (tailStyle === "triangle") {
                    verts.push(pTip);
                    inT.push([0, 0]);
                    outT.push([0, 0]);

                } else if (tailStyle === "curved_triangle") {
                    // Curved Triangle (comic swooping horn): deterministic bow direction strictly controlled by Tail Curve (-100%..+100%)
                    var cMid = [(b1[0] + b2[0]) * 0.5, (b1[1] + b2[1]) * 0.5];
                    var cvx = pTip[0] - cMid[0];
                    var cvy = pTip[1] - cMid[1];
                    var cLen = Math.sqrt(cvx * cvx + cvy * cvy) || 1;
                    var ux = cvx / cLen;
                    var uy = cvy / cLen;
                    // Deterministic clockwise perpendicular [-uy, ux]: never flips sign across slant or perimeter quadrants!
                    var bxDir = -uy;
                    var byDir = ux;

                    var tbx = b2[0] - b1[0];
                    var tby = b2[1] - b1[1];
                    var tbLen = Math.sqrt(tbx * tbx + tby * tby) || 1;
                    var perpProjHalfW = 0.5 * Math.abs(tbx * uy - tby * ux);
                    var baseHalfW = Math.max(1.0, Math.min(tbLen * 0.5, Math.max(tbLen * 0.22, perpProjHalfW)));

                    var curveFrac = clampNum(cfg.tailCurve !== undefined ? cfg.tailCurve : 45, -100, 100, 45) / 100.0;
                    var bowDist = cLen * 0.44 * curveFrac;

                    var sc1 = [cMid[0] + cvx * 0.32 + bxDir * (bowDist * 0.95), cMid[1] + cvy * 0.32 + byDir * (bowDist * 0.95)];
                    var sc2 = [cMid[0] + cvx * 0.68 + bxDir * (bowDist * 0.65), cMid[1] + cvy * 0.68 + byDir * (bowDist * 0.65)];

                    var d1x = sc2[0] - cMid[0];
                    var d1y = sc2[1] - cMid[1];
                    var d1Len = Math.sqrt(d1x * d1x + d1y * d1y) || 1;
                    var n1x = d1y / d1Len;
                    var n1y = -d1x / d1Len;

                    var d2x = pTip[0] - sc1[0];
                    var d2y = pTip[1] - sc1[1];
                    var d2Len = Math.sqrt(d2x * d2x + d2y * d2y) || 1;
                    var n2x = d2y / d2Len;
                    var n2y = -d2x / d2Len;

                    // Ensure Side 1 stays aligned with b1 and Side 2 with b2 even under extreme Offset
                    var sideSign = ((b1[0] - b2[0]) * n1x + (b1[1] - b2[1]) * n1y >= 0) ? 1 : -1;
                    n1x *= sideSign; n1y *= sideSign;
                    n2x *= sideSign; n2y *= sideSign;

                    var cw1 = baseHalfW * 0.60;
                    var cw2 = baseHalfW * 0.22;

                    var c1Side1 = [sc1[0] + n1x * cw1, sc1[1] + n1y * cw1];
                    var c1Side2 = [sc1[0] - n1x * cw1, sc1[1] - n1y * cw1];
                    var c2Side1 = [sc2[0] + n2x * cw2, sc2[1] + n2y * cw2];
                    var c2Side2 = [sc2[0] - n2x * cw2, sc2[1] - n2y * cw2];

                    // Attach outgoing handle on b1, add pTip with in/out handles, and attach incoming handle on b2 (verts[0])
                    outT[verts.length - 1] = [c1Side1[0] - b1[0], c1Side1[1] - b1[1]];
                    verts.push(pTip);
                    inT.push([c2Side1[0] - pTip[0], c2Side1[1] - pTip[1]]);
                    outT.push([c2Side2[0] - pTip[0], c2Side2[1] - pTip[1]]);
                    inT[0] = [c1Side2[0] - b2[0], c1Side2[1] - b2[1]];

                } else {
                    // Non-self-intersecting ribbon lightning bolt from B1 -> zig-zag -> pTip -> B2
                    var midBase = [(b1[0] + b2[0]) * 0.5, (b1[1] + b2[1]) * 0.5];
                    var vx = pTip[0] - midBase[0];
                    var vy = pTip[1] - midBase[1];
                    var bx = b1[0] - b2[0];
                    var by = b1[1] - b2[1];
                    var bDist = Math.sqrt(bx * bx + by * by) || 1;
                    var px = bx / bDist;
                    var py = by / bDist;
                    var w0 = Math.max(1.5, bDist * 0.5);
                    var jog = Math.max(9, tailLen * 0.14);

                    var h1 = w0 * 0.56;
                    var h2 = w0 * 0.36;

                    var l1 = [midBase[0] + vx * 0.48 + px * (jog + h1),        midBase[1] + vy * 0.48 + py * (jog + h1)];
                    var l2 = [midBase[0] + vx * 0.41 + px * (-0.35 * jog + h2), midBase[1] + vy * 0.41 + py * (-0.35 * jog + h2)];
                    var r2 = [midBase[0] + vx * 0.35 + px * (-0.35 * jog - h2), midBase[1] + vy * 0.35 + py * (-0.35 * jog - h2)];
                    var r1 = [midBase[0] + vx * 0.42 + px * (jog - h1),        midBase[1] + vy * 0.42 + py * (jog - h1)];

                    var boltPts = [l1, l2, pTip, r2, r1];
                    for (var bi = 0; bi < boltPts.length; bi++) {
                        verts.push(boltPts[bi]);
                        inT.push([0, 0]);
                        outT.push([0, 0]);
                    }
                }

                bodyShape = {
                    vertices: verts,
                    inTangents: inT,
                    outTangents: outT,
                    closed: true
                };
            }
        }

        // Compute exact bounding box across body + tail + strokes so precomp never clips
        var minX = -textW / 2, maxX = textW / 2;
        var minY = -textH / 2, maxY = textH / 2;

        function expandWithShape(sd) {
            if (!sd || !sd.vertices) return;
            var nV = sd.vertices.length;
            for (var i = 0; i < nV; i++) {
                var p0 = sd.vertices[i];
                minX = Math.min(minX, p0[0]); maxX = Math.max(maxX, p0[0]);
                minY = Math.min(minY, p0[1]); maxY = Math.max(maxY, p0[1]);
                if (sd.closed || i < nV - 1) {
                    var j = (i + 1) % nV;
                    for (var ks = 1; ks <= 3; ks++) {
                        var pSample = evalCubicPt(p0, sd.outTangents[i], sd.inTangents[j], sd.vertices[j], ks * 0.25);
                        minX = Math.min(minX, pSample[0]); maxX = Math.max(maxX, pSample[0]);
                        minY = Math.min(minY, pSample[1]); maxY = Math.max(maxY, pSample[1]);
                    }
                }
            }
        }

        expandWithShape(bodyShape);
        for (var ei = 0; ei < extraShapes.length; ei++) {
            expandWithShape(extraShapes[ei].shapeData);
        }

        var maxSW = 0;
        if (cfg.strokeStyle === "solid" || cfg.strokeStyle === "dotted") {
            maxSW = cfg.strokeWidth || 5;
        } else if (cfg.strokeStyle === "variable") {
            maxSW = Math.max(cfg.strokeMinWidth || 2, cfg.strokeMaxWidth || 9);
        } else if (tailStyle === "line") {
            maxSW = cfg.strokeWidth || 4;
        }
        var margin = maxSW + 14;

        return {
            perimeterSegs: segs,
            basePerimeterSegs: basePerimeterSegs,
            bodyShape: bodyShape,
            extraShapes: extraShapes,
            pMid: pMid,
            pTip: pTip,
            uA: uA,
            uB: uB,
            uMid: uMid,
            targetTailWidthPx: targetTailWidthPx,
            maxTailChordPx: maxTailChordPx,
            bounds: {
                minX: minX - margin,
                maxX: maxX + margin,
                minY: minY - margin,
                maxY: maxY + margin
            }
        };
    }

    // -------------------------------------------------------------------------
    // 7. Shape Layer Vector Construction (Fill + Solid / Variable / Dotted Stroke)
    // -------------------------------------------------------------------------
    function populateVectorGroup(rootContents, groupName, shapeData, cfg, opts) {
        var grp = rootContents.addProperty("ADBE Vector Group");
        grp.name = groupName;
        var gContents = grp.property("Contents") || grp.property("ADBE Vectors Group");

        var pathGroup = gContents.addProperty("ADBE Vector Shape - Group");
        var shapeObj = new ShapeClass();
        shapeObj.vertices = shapeData.vertices;
        shapeObj.inTangents = shapeData.inTangents;
        shapeObj.outTangents = shapeData.outTangents;
        shapeObj.closed = Boolean(shapeData.closed);

        var pathProp = pathGroup.property("Path") || pathGroup.property("ADBE Vector Shape");
        pathProp.setValue(shapeObj);

        var wantFill = (opts && opts.filled !== undefined) ? opts.filled : cfg.fillEnabled;
        if (wantFill && cfg.fillEnabled) {
            var fillProp = gContents.addProperty("ADBE Vector Graphic - Fill");
            var fRgb = hexToRgb(cfg.fillColor);
            var cProp = fillProp.property("Color") || fillProp.property("ADBE Vector Fill Color");
            if (cProp) cProp.setValue([fRgb[0], fRgb[1], fRgb[2], 1]);
            var fOp = fillProp.property("Opacity") || fillProp.property("ADBE Vector Fill Opacity");
            if (fOp) fOp.setValue(clampNum(cfg.fillOpacity, 0, 100, 100));
        }

        var isLineOnly = Boolean(opts && opts.isLine);
        var sScale = (opts && opts.strokeScale) ? opts.strokeScale : 1.0;
        var effStrokeStyle = cfg.strokeStyle;
        if (isLineOnly && effStrokeStyle === "none") {
            effStrokeStyle = "solid"; // Line tail must have a visible stroke
        }

        if (effStrokeStyle !== "none") {
            var strokeProp = gContents.addProperty("ADBE Vector Graphic - Stroke");
            var sRgb = hexToRgb(cfg.strokeColor);
            var scProp = strokeProp.property("Color") || strokeProp.property("ADBE Vector Stroke Color");
            if (scProp) scProp.setValue([sRgb[0], sRgb[1], sRgb[2], 1]);

            var useRoundJoin = (cfg.geometry === "rounded" || cfg.geometry === "cloud" || cfg.tailStyle === "curved_triangle" || effStrokeStyle === "dotted" || cfg.animStyle === "sparse_dots");
            try {
                var lcProp = strokeProp.property("Line Cap") || strokeProp.property("ADBE Vector Stroke Line Cap");
                if (lcProp) lcProp.setValue(2); // Round Cap
                var ljProp = strokeProp.property("Line Join") || strokeProp.property("ADBE Vector Stroke Line Join");
                if (ljProp) ljProp.setValue(useRoundJoin ? 2 : 1); // Round or Miter
                var mlProp = strokeProp.property("Miter Limit") || strokeProp.property("ADBE Vector Stroke Miter Limit");
                if (mlProp) mlProp.setValue(10);
            } catch (eCap) {}

            var swProp = strokeProp.property("Stroke Width") || strokeProp.property("ADBE Vector Stroke Width");

            if (effStrokeStyle === "solid") {
                if (swProp) swProp.setValue(Math.max(0.5, (cfg.strokeWidth || 5) * sScale));

            } else if (effStrokeStyle === "variable") {
                var minW = Math.min(cfg.strokeMinWidth || 2, cfg.strokeMaxWidth || 9) * sScale;
                var maxW = Math.max(cfg.strokeMinWidth || 2, cfg.strokeMaxWidth || 9) * sScale;
                if (maxW < 0.5) maxW = 0.5;
                if (swProp) swProp.setValue(maxW);

                var ratioPct = Math.max(0, Math.min(100, (minW / maxW) * 100));
                try {
                    var taper = strokeProp.taper || strokeProp.property("ADBE Vector Taper") || strokeProp.property("Taper");
                    if (taper) {
                        var pSL = taper.startLength || taper.property("ADBE Vector Taper Start Length") || taper.property("Start Length");
                        var pEL = taper.endLength   || taper.property("ADBE Vector Taper End Length")   || taper.property("End Length");
                        var pSW = taper.startWidth  || taper.property("ADBE Vector Taper Start Width")  || taper.property("Start Width");
                        var pEW = taper.endWidth    || taper.property("ADBE Vector Taper End Width")    || taper.property("End Width");
                        var pSE = taper.startEase   || taper.property("ADBE Vector Taper Start Ease")   || taper.property("Start Ease");
                        var pEE = taper.endEase     || taper.property("ADBE Vector Taper End Ease")     || taper.property("End Ease");

                        if (isLineOnly) {
                            if (pSL) pSL.setValue(0);
                            if (pEL) pEL.setValue(100);
                            if (pSW) pSW.setValue(100);
                            if (pEW) pEW.setValue(ratioPct);
                        } else {
                            if (pSL) pSL.setValue(50);
                            if (pEL) pEL.setValue(50);
                            if (pSW) pSW.setValue(ratioPct);
                            if (pEW) pEW.setValue(ratioPct);
                            if (pSE) pSE.setValue(25);
                            if (pEE) pEE.setValue(25);
                        }
                    }
                } catch (eTaper) {}

            } else if (effStrokeStyle === "dotted") {
                var dotW = Math.max(1, (cfg.strokeWidth || 4) * sScale);
                if (swProp) swProp.setValue(dotW);
                try {
                    var dashes = strokeProp.dashes || strokeProp.property("ADBE Vector Stroke Dashes") || strokeProp.property("Dashes");
                    if (dashes && typeof dashes.addProperty === "function") {
                        var d1 = dashes.addProperty("ADBE Vector Stroke Dash 1");
                        if (d1) d1.setValue(Math.max(0.5, dotW * 0.25)); // With Round Cap, short dash renders crisp round whisper dots
                        var g1 = dashes.addProperty("ADBE Vector Stroke Gap 1");
                        if (g1) g1.setValue(Math.max(dotW * 1.6, (cfg.dotGap || 12) * sScale));
                    }
                } catch (eDash) {}
            }

            // Style 3 ("sparse_dots"): ensure Dash 1 & Gap 1 exist on non-dotted strokes too so they animate from sparse dots -> solid
            if (cfg.animStyle === "sparse_dots" && effStrokeStyle !== "dotted") {
                try {
                    var dashesAnim = strokeProp.dashes || strokeProp.property("ADBE Vector Stroke Dashes") || strokeProp.property("Dashes");
                    if (dashesAnim && typeof dashesAnim.addProperty === "function") {
                        var da1 = dashesAnim.property("ADBE Vector Stroke Dash 1") || dashesAnim.addProperty("ADBE Vector Stroke Dash 1");
                        if (da1) da1.setValue(180);
                        var ga1 = dashesAnim.property("ADBE Vector Stroke Gap 1") || dashesAnim.addProperty("ADBE Vector Stroke Gap 1");
                        if (ga1) ga1.setValue(0);
                    }
                } catch (eDashA) {}
            }
        }

        return grp;
    }

    function createOrRebuildBalloonLayer(comp, textLayer, existingBalloon, geoResult, cfg) {
        var balloonLayer = existingBalloon;
        if (!balloonLayer) {
            balloonLayer = comp.layers.addShape();
        }
        balloonLayer.name = BALLOON_LAYER_NAME;
        try { balloonLayer.comment = BALLOON_LAYER_TAG; } catch (eC) {}
        try { balloonLayer.label = 11; } catch (eL) {}
        try { balloonLayer.enabled = true; } catch (eEn) {}

        var is3D = Boolean(textLayer.threeDLayer);
        try { balloonLayer.threeDLayer = is3D; } catch (e3D) {}

        // Link Balloon as child of Text Layer: in After Effects, child Position is in parent's layer space,
        // so placing Position at textLayer's centered Anchor Point aligns balloon [0, 0] with the text center!
        var textApProp = getAnchorProp(textLayer);
        var textAp = (textApProp && textApProp.value) ? textApProp.value : [0, 0, 0];
        var tApX = Number(textAp[0]) || 0;
        var tApY = Number(textAp[1]) || 0;
        var tApZ = textAp.length > 2 ? (Number(textAp[2]) || 0) : 0;

        balloonLayer.parent = textLayer;
        setLayerAnchorSafe(balloonLayer, 0, 0, 0);
        setLayerPositionSafe(balloonLayer, tApX, tApY, tApZ);
        setLayerScaleSafe(balloonLayer, 100, 100, 100);
        setLayerRotationSafe(balloonLayer, 0);

        // Place Balloon directly behind text layer & behind any AE-Text-Highlight child layer
        var sibs = collectSiblingChildren(comp, textLayer);
        var lowestBelow = textLayer;
        for (var bi = 0; bi < sibs.below.length; bi++) {
            if (sibs.below[bi].index > lowestBelow.index) {
                lowestBelow = sibs.below[bi];
            }
        }
        try { balloonLayer.moveAfter(lowestBelow); } catch (eMv) {}

        // Clear previous vector contents
        var rootContents = balloonLayer.property("Contents") || balloonLayer.property("ADBE Root Vectors Group");
        if (rootContents) {
            var numP = (typeof rootContents.numProperties === "number")
                ? rootContents.numProperties
                : (rootContents.properties ? rootContents.properties.length : 0);
            for (var p = numP; p >= 1; p--) {
                var oldProp = rootContents.property(p);
                if (oldProp && typeof oldProp.remove === "function") {
                    try { oldProp.remove(); } catch (eRem) {}
                }
            }

            // Add Main Balloon Body (with spliced tail if triangle/lightning)
            populateVectorGroup(rootContents, "Balloon Body", geoResult.bodyShape, cfg, {
                filled: true,
                stroked: true,
                isLine: false
            });

            // Add Extra Tail Shapes (Line or Thinking Clouds)
            for (var ei = 0; ei < geoResult.extraShapes.length; ei++) {
                var ex = geoResult.extraShapes[ei];
                populateVectorGroup(rootContents, ex.name, ex.shapeData, cfg, ex);
            }
        }

        return balloonLayer;
    }

    // -------------------------------------------------------------------------
    // 7B. Timing & Status Telemetry Effects + In / Out Animation Engine
    //     Styles:
    //       1. "clementine": Typewriter + Stroke Trim from Tail Tip + Fill Fade
    //       2. "bloat":      Typewriter + Horizontal Width Expand Mask + Stroke Width 0->Max + Fill 100%
    //       3. "sparse_dots":Typewriter + Sparse Dotted Line -> Solid Stroke + Fill Fade
    // -------------------------------------------------------------------------
    function countReadableChars(textLayer) {
        var doc = getTextDocumentSafe(textLayer);
        var txt = "";
        if (doc && typeof doc === "object" && doc.text !== undefined) {
            txt = String(doc.text);
        } else if (typeof doc === "string") {
            txt = doc;
        }
        var flat = txt.replace(/[\r\n]+/g, "");
        return flat.length > 0 ? flat.length : 1;
    }

    function computeEffectiveReadTime(cfg, charCount) {
        if (cfg.linkReadTime) {
            var c = Math.max(1, charCount || 1);
            var sp25 = clampNum(cfg.secPer25, 0.2, 10, 1.2);
            return Math.max(0.2, Math.round(((c / 25.0) * sp25) * 100) / 100);
        }
        return clampNum(cfg.readTime, 0.2, 60, 2.0);
    }

    /**
     * Finds the exact normalized arc-length fraction f in [0, 1) along a closed
     * ShapeData path closest to `targetPt` (e.g. `pTip` of the tail).
     */
    function computePointArcFraction(shapeData, targetPt) {
        if (!shapeData || !shapeData.vertices || shapeData.vertices.length < 2 || !targetPt) {
            return 0.5;
        }
        var verts = shapeData.vertices;
        var inT = shapeData.inTangents || [];
        var outT = shapeData.outTangents || [];
        var n = verts.length;
        var segCount = shapeData.closed ? n : (n - 1);
        var STEPS = 24;
        var cumLen = 0;
        var bestDist2 = 1e18;
        var bestLen = 0;
        var i, s;

        for (i = 0; i < segCount; i++) {
            var j = (i + 1) % n;
            var p0 = verts[i];
            var o0 = outT[i] || [0, 0];
            var i1 = inT[j] || [0, 0];
            var p1 = verts[j];
            var prev = p0;
            for (s = 0; s <= STEPS; s++) {
                var pt = (s === 0) ? p0 : evalCubicPt(p0, o0, i1, p1, s / STEPS);
                if (s > 0) {
                    cumLen += dist2D(prev, pt);
                }
                var dx = pt[0] - targetPt[0];
                var dy = pt[1] - targetPt[1];
                var d2 = dx * dx + dy * dy;
                if (d2 < bestDist2) {
                    bestDist2 = d2;
                    bestLen = cumLen;
                }
                prev = pt;
            }
        }
        if (cumLen <= 1e-5) return 0.5;
        return ((bestLen / cumLen) % 1 + 1) % 1;
    }

    function setLayerEffectExpression(layer, ctrlName, exprStr) {
        if (!layer || !ctrlName) return;
        try {
            var fx = layer.property("ADBE Effect Parade") || layer.property("Effects");
            var eff = fx ? fx.property(ctrlName) : null;
            var p = eff ? eff.property(1) : null;
            if (p) p.expression = exprStr || "";
        } catch (e) {}
    }

    /**
     * Attaches user-accessible Timing & Status Effect Controls onto `layer`:
     *   - Bubble Start Delay (s)
     *   - Bubble In Time (s)
     *   - Bubble Link Read Time (Checkbox)
     *   - Bubble Sec Per 25 Chars
     *   - Bubble Read Time (s)
     *   - Bubble Out Time (s)
     *   - Bubble Status          (0=waiting, 1=start, 2=in, 3=reading, 4=out, 5=end)
     *   - Bubble In Timing       (0 - 100%)
     *   - Bubble Reading Timing  (0 - 100%)
     *   - Bubble Out Timing      (0 - 100%)
     *   - Bubble Envelope        (0 - 100% active visibility progress)
     */
    function applyTimingAndStatusEffects(layer, cfg, charCount, linkOpts) {
        if (!layer) return;
        var fxParade = layer.property("ADBE Effect Parade") || layer.property("Effects");
        if (!fxParade) return;

        var startDelay = clampNum(cfg.startDelay, 0, 30, 0);
        var enableIn   = (cfg.enableIn !== undefined ? Boolean(cfg.enableIn) : true) ? 1 : 0;
        var inTime     = clampNum(cfg.inTime, 0.1, 10, 0.6);
        var enableOut  = (cfg.enableOut !== undefined ? Boolean(cfg.enableOut) : true) ? 1 : 0;
        var outTime    = clampNum(cfg.outTime, 0.1, 10, 0.5);
        var secPer25   = clampNum(cfg.secPer25, 0.2, 10, 1.2);
        var linkRead   = cfg.linkReadTime ? 1 : 0;
        var effRead    = computeEffectiveReadTime(cfg, charCount);
        var bakedChars = Math.max(1, charCount || 1);

        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Start Delay (s)", startDelay);
        ensureLayerEffectCtrl(layer, "ADBE Checkbox Control", "Bubble Enable In",       enableIn);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble In Time (s)",     inTime);
        ensureLayerEffectCtrl(layer, "ADBE Checkbox Control", "Bubble Link Read Time",  linkRead);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Sec Per 25 Chars", secPer25);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Read Time (s)",   effRead);
        ensureLayerEffectCtrl(layer, "ADBE Checkbox Control", "Bubble Enable Out",      enableOut);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Out Time (s)",    outTime);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Status",          0);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble In Timing",       0);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Reading Timing",  0);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Out Timing",      0);
        ensureLayerEffectCtrl(layer, "ADBE Slider Control",   "Bubble Envelope",        100);

        // Mirror input controls from outer precomp layer when inside a precomp
        if (linkOpts && linkOpts.outerCompName && linkOpts.outerLayerName) {
            var oc = escapeJsonStr(linkOpts.outerCompName);
            var ol = escapeJsonStr(linkOpts.outerLayerName);
            function mirrorOuter(effName) {
                return 'var v = value;\ntry { v = comp("' + oc + '").layer("' + ol + '").effect("' + effName + '")(1).value; } catch (e) {}\nv;';
            }
            setLayerEffectExpression(layer, "Bubble Start Delay (s)", mirrorOuter("Bubble Start Delay (s)"));
            setLayerEffectExpression(layer, "Bubble Enable In",       mirrorOuter("Bubble Enable In"));
            setLayerEffectExpression(layer, "Bubble In Time (s)",     mirrorOuter("Bubble In Time (s)"));
            setLayerEffectExpression(layer, "Bubble Link Read Time",  mirrorOuter("Bubble Link Read Time"));
            setLayerEffectExpression(layer, "Bubble Sec Per 25 Chars", mirrorOuter("Bubble Sec Per 25 Chars"));
            setLayerEffectExpression(layer, "Bubble Enable Out",      mirrorOuter("Bubble Enable Out"));
            setLayerEffectExpression(layer, "Bubble Out Time (s)",    mirrorOuter("Bubble Out Time (s)"));
        } else {
            setLayerEffectExpression(layer, "Bubble Start Delay (s)", "");
            setLayerEffectExpression(layer, "Bubble Enable In",       "");
            setLayerEffectExpression(layer, "Bubble In Time (s)",     "");
            setLayerEffectExpression(layer, "Bubble Link Read Time",  "");
            setLayerEffectExpression(layer, "Bubble Sec Per 25 Chars", "");
            setLayerEffectExpression(layer, "Bubble Enable Out",      "");
            setLayerEffectExpression(layer, "Bubble Out Time (s)",    "");
        }

        // Dynamic Read-Time expression (links to 25-character reading speed when checkbox is ON)
        var readSourceSnippet = "";
        if (linkOpts && linkOpts.innerCompName && linkOpts.innerTextName) {
            readSourceSnippet =
                'var st = comp("' + escapeJsonStr(linkOpts.innerCompName) + '").layer("' + escapeJsonStr(linkOpts.innerTextName) + '").text.sourceText.value;\n';
        } else {
            readSourceSnippet =
                'var st = thisLayer.text.sourceText.value;\n';
        }

        var manualFallbackSnippet = "var outVal = value;\n";
        if (linkOpts && linkOpts.outerCompName && linkOpts.outerLayerName) {
            manualFallbackSnippet =
                'var outVal = value;\n' +
                'try { outVal = comp("' + escapeJsonStr(linkOpts.outerCompName) + '").layer("' + escapeJsonStr(linkOpts.outerLayerName) + '").effect("Bubble Read Time (s)")(1).value; } catch (eM) {}\n';
        }

        var readExpr =
            'var isLinked = effect("Bubble Link Read Time")(1).value;\n' +
            manualFallbackSnippet +
            'if (isLinked && Number(isLinked) > 0.5) {\n' +
            '    var sp25 = Math.max(0.05, effect("Bubble Sec Per 25 Chars")(1).value);\n' +
            '    var nChars = ' + bakedChars + ';\n' +
            '    try {\n' +
            '        ' + readSourceSnippet +
            '        var s = (st && st.text !== undefined) ? String(st.text) : String(st);\n' +
            '        s = s.replace(/[\\r\\n]+/g, "");\n' +
            '        if (s.length > 0) nChars = s.length;\n' +
            '    } catch (eTxt) {}\n' +
            '    outVal = Math.max(0.1, (nChars / 25.0) * sp25);\n' +
            '}\n' +
            'outVal;';
        setLayerEffectExpression(layer, "Bubble Read Time (s)", readExpr);

        var commonHeader =
            'var useIn = (Number(effect("Bubble Enable In")(1).value) > 0.5);\n' +
            'var useOut = (Number(effect("Bubble Enable Out")(1).value) > 0.5);\n' +
            'var dly = Math.max(0, effect("Bubble Start Delay (s)")(1).value);\n' +
            'var tIn = useIn ? Math.max(0.01, effect("Bubble In Time (s)")(1).value) : 0.0;\n' +
            'var tRd = Math.max(0.01, effect("Bubble Read Time (s)")(1).value);\n' +
            'var tOt = useOut ? Math.max(0.01, effect("Bubble Out Time (s)")(1).value) : 0.0;\n' +
            'var inPt = (thisLayer && thisLayer.inPoint !== undefined) ? thisLayer.inPoint : 0;\n' +
            'var t0 = inPt + dly;\n' +
            'var t1 = t0 + tIn;\n' +
            'var t2 = t1 + tRd;\n' +
            'var t3 = t2 + tOt;\n';

        var statusExpr =
            '/* Bubble Status: 0=waiting, 1=start, 2=in, 3=reading, 4=out, 5=end */\n' +
            commonHeader +
            'var fd = (thisComp && thisComp.frameDuration) ? thisComp.frameDuration : (1.0 / 30.0);\n' +
            'var st = 0;\n' +
            'if (time < t0 - fd * 0.5) { st = 0; }\n' +
            'else if (Math.abs(time - t0) <= fd * 0.5) { st = 1; }\n' +
            'else if (useIn && time < t1) { st = 2; }\n' +
            'else if (time < t2) { st = 3; }\n' +
            'else if (useOut && time < t3) { st = 4; }\n' +
            'else { st = 5; }\n' +
            'st;';
        setLayerEffectExpression(layer, "Bubble Status", statusExpr);

        setLayerEffectExpression(layer, "Bubble In Timing",
            commonHeader +
            'var p = 0;\n' +
            'if (time < t0) { p = 0; }\n' +
            'else if (!useIn || time >= t1) { p = 100; }\n' +
            'else { p = ((time - t0) / tIn) * 100.0; }\n' +
            'p;'
        );

        setLayerEffectExpression(layer, "Bubble Reading Timing",
            commonHeader +
            'var p = 0;\n' +
            'if (time <= t1) { p = 0; }\n' +
            'else if (time >= t2) { p = 100; }\n' +
            'else { p = ((time - t1) / tRd) * 100.0; }\n' +
            'p;'
        );

        setLayerEffectExpression(layer, "Bubble Out Timing",
            commonHeader +
            'var p = 0;\n' +
            'if (!useOut || time <= t2) { p = 0; }\n' +
            'else if (time >= t3) { p = 100; }\n' +
            'else { p = ((time - t2) / tOt) * 100.0; }\n' +
            'p;'
        );

        setLayerEffectExpression(layer, "Bubble Envelope",
            commonHeader +
            'var env = 100.0;\n' +
            'if (time < t0) { env = 0.0; }\n' +
            'else if (useIn && time < t1) { env = ((time - t0) / tIn) * 100.0; }\n' +
            'else if (time <= t2 || !useOut) { env = 100.0; }\n' +
            'else if (time < t3) { env = (1.0 - (time - t2) / tOt) * 100.0; }\n' +
            'else { env = 0.0; }\n' +
            'clamp(env, 0, 100);'
        );
    }

    function applyTypewriterAnimator(textLayer) {
        if (!textLayer) return;
        try {
            var textProps = textLayer.property("ADBE Text Properties") || textLayer.property("Text");
            if (!textProps) return;
            var animators = textProps.property("ADBE Text Animators") || textProps.property("Animators");
            if (!animators || typeof animators.addProperty !== "function") return;

            var anim = animators.addProperty("ADBE Text Animator");
            if (!anim) return;
            anim.name = TYPEWRITER_ANIMATOR_NAME;

            var aProps = anim.property("ADBE Text Animator Properties") || anim.property("Properties");
            if (aProps && typeof aProps.addProperty === "function") {
                var opProp = aProps.addProperty("ADBE Text Opacity");
                if (opProp) opProp.setValue(0);
            }

            var sels = anim.property("ADBE Text Selectors") || anim.property("Selectors");
            if (sels) {
                var sel = sels.property(1);
                if (!sel && typeof sels.addProperty === "function") {
                    sel = sels.addProperty("ADBE Text Selector");
                }
                if (sel) {
                    var startProp = sel.property("ADBE Text Percent Start") || sel.property("Start");
                    var endProp   = sel.property("ADBE Text Percent End")   || sel.property("End");
                    if (endProp) endProp.setValue(100);
                    if (startProp) {
                        startProp.setValue(0);
                        startProp.expression = 'clamp(effect("Bubble Envelope")(1).value, 0, 100);';
                    }
                    var adv = sel.property("ADBE Text Range Advanced") || sel.property("Advanced");
                    if (adv) {
                        var sm = adv.property("ADBE Text Range Smoothness") || adv.property("Smoothness");
                        if (sm) sm.setValue(0);
                    }
                }
            }
        } catch (eTW) {}
    }

    function serialize2DArrayCompact(arr) {
        var parts = [];
        for (var i = 0; i < arr.length; i++) {
            var x = Math.round((arr[i][0] || 0) * 100) / 100;
            var y = Math.round((arr[i][1] || 0) * 100) / 100;
            parts.push("[" + x + "," + y + "]");
        }
        return "[" + parts.join(",") + "]";
    }

    function serializeSegsCompact(segs) {
        var parts = [];
        for (var i = 0; i < segs.length; i++) {
            var s = segs[i];
            parts.push("[" +
                (Math.round(s.p0[0] * 100) / 100) + "," +
                (Math.round(s.p0[1] * 100) / 100) + "," +
                (Math.round(s.out0[0] * 100) / 100) + "," +
                (Math.round(s.out0[1] * 100) / 100) + "," +
                (Math.round(s.in1[0] * 100) / 100) + "," +
                (Math.round(s.in1[1] * 100) / 100) + "," +
                (Math.round(s.p1[0] * 100) / 100) + "," +
                (Math.round(s.p1[1] * 100) / 100) + "," +
                (Math.round((s.u0 || 0) * 10000) / 10000) + "," +
                (Math.round((s.u1 !== undefined ? s.u1 : 1) * 10000) / 10000) +
            "]");
        }
        return "[" + parts.join(",") + "]";
    }

    function serializePerimeterSamplesCompact(segs, count) {
        var n = count || 96;
        var parts = [];
        for (var i = 0; i < n; i++) {
            var u = i / n;
            var pt = evaluatePerimeterAtU(segs, u).point;
            parts.push("[" +
                (Math.round(pt[0] * 10) / 10) + "," +
                (Math.round(pt[1] * 10) / 10) + "," +
                (Math.round(u * 10000) / 10000) +
            "]");
        }
        return "[" + parts.join(",") + "]";
    }

    /**
     * Builds an ES3 expression snippet that defines `V0`, `I0`, `O0`, and `IS_CLOSED`
     * dynamically from the draggable Target Guide Layer ("Tail Target <HEX>"), placing
     * the tail's origin at the closest point on the balloon perimeter to the guide layer.
     */
    function buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, role, cloudIdx) {
        if (!geoResult || !geoResult.perimeterSegs || !targetLink || !targetLink.guideName) return "";
        var geom = cfg.geometry || "rounded";
        if (geom === "dyamond" || geom === "diamond") geom = "wobbly";
        var isTailFirstGeom = ((geom === "cloud" || geom === "explosion") && Boolean(geoResult.basePerimeterSegs));

        var segs = isTailFirstGeom ? geoResult.basePerimeterSegs : geoResult.perimeterSegs;
        var fbTip = targetLink.fallbackTip || geoResult.pTip || [0, 90];
        var fbX = Math.round((fbTip[0] || 0) * 100) / 100;
        var fbY = Math.round((fbTip[1] || 0) * 100) / 100;

        var targetCoordSnippet = "";
        if (targetLink.outerCompName && targetLink.precompLayerName) {
            targetCoordSnippet =
                'var T = [' + fbX + ',' + fbY + '];\n' +
                'try {\n' +
                '    var oC = comp("' + escapeJsonStr(targetLink.outerCompName) + '");\n' +
                '    var gL = oC.layer("' + escapeJsonStr(targetLink.guideName) + '");\n' +
                '    var pL = oC.layer("' + escapeJsonStr(targetLink.precompLayerName) + '");\n' +
                '    var gW = gL.toComp(gL.transform.anchorPoint.value);\n' +
                '    var pP = pL.fromComp(gW);\n' +
                '    var cO = pL.transform.anchorPoint.value;\n' +
                '    T = [pP[0] - cO[0], pP[1] - cO[1]];\n' +
                '} catch (eTG) {}\n';
        } else {
            targetCoordSnippet =
                'var T = [' + fbX + ',' + fbY + '];\n' +
                'try {\n' +
                '    var gL = thisComp.layer("' + escapeJsonStr(targetLink.guideName) + '");\n' +
                '    var gW = gL.toComp(gL.transform.anchorPoint.value);\n' +
                '    var lP = thisLayer.fromComp(gW);\n' +
                '    var lA = thisLayer.transform.anchorPoint.value;\n' +
                '    T = [lP[0] - (lA[0] || 0), lP[1] - (lA[1] || 0)];\n' +
                '} catch (eTG) {}\n';
        }

        var widSliderExpr = clampNum(cfg.tailStartWidth !== undefined ? cfg.tailStartWidth : 2.5, 0.1, 4.0, 2.5);
        var targetWPx = Math.round(((geoResult.targetTailWidthPx !== undefined) ? geoResult.targetTailWidthPx : (widSliderExpr * 9.5)) * 100) / 100;
        var maxChordExpr = Math.round(((geoResult.maxTailChordPx !== undefined) ? geoResult.maxTailChordPx : (targetWPx * 1.55)) * 100) / 100;
        var offFrac   = Math.round(((cfg.tailOffset || 0) / 360.0) * 100000) / 100000;
        var curveFrac = Math.round((clampNum(cfg.tailCurve !== undefined ? cfg.tailCurve : 45, -100, 100, 45) / 100.0) * 1000) / 1000;
        var tStyle    = cfg.tailStyle || "triangle";

        var solverHeader =
            targetCoordSnippet +
            'var S = ' + serializeSegsCompact(segs) + ';\n' +
            'var P = ' + serializePerimeterSamplesCompact(segs, 120) + ';\n' +
            'function evalS(sg, t) {\n' +
            '    if (Math.abs(sg[2]) < 1e-4 && Math.abs(sg[3]) < 1e-4 && Math.abs(sg[4]) < 1e-4 && Math.abs(sg[5]) < 1e-4) {\n' +
            '        return [sg[0] + (sg[6] - sg[0]) * t, sg[1] + (sg[7] - sg[1]) * t];\n' +
            '    }\n' +
            '    var mt = 1.0 - t, ax = sg[0], ay = sg[1], bx = ax + sg[2], by = ay + sg[3], dx = sg[6], dy = sg[7], cx = dx + sg[4], cy = dy + sg[5];\n' +
            '    return [mt*mt*mt*ax + 3*mt*mt*t*bx + 3*mt*t*t*cx + t*t*t*dx, mt*mt*mt*ay + 3*mt*mt*t*by + 3*mt*t*t*cy + t*t*t*dy];\n' +
            '}\n' +
            'function evalU(uR) {\n' +
            '    var u = ((uR % 1) + 1) % 1, si;\n' +
            '    for (si = 0; si < S.length; si++) {\n' +
            '        var sg = S[si];\n' +
            '        if (u <= sg[9] || si === S.length - 1) {\n' +
            '            var spn = Math.max(1e-6, sg[9] - sg[8]);\n' +
            '            var t = clamp((u - sg[8]) / spn, 0, 1);\n' +
            '            var pt = evalS(sg, t);\n' +
            '            var pA = evalS(sg, Math.max(0, t - 0.01));\n' +
            '            var pB = evalS(sg, Math.min(1, t + 0.01));\n' +
            '            var tx = pB[0] - pA[0], ty = pB[1] - pA[1], tl = Math.sqrt(tx*tx + ty*ty) || 1;\n' +
            '            return { pt: pt, n: [ty / tl, -tx / tl] };\n' +
            '        }\n' +
            '    }\n' +
            '    return { pt: [S[0][0], S[0][1]], n: [0, -1] };\n' +
            '}\n' +
            'var bestU = P[0][2], bestD = 1e18, ki, ddx, ddy, dd;\n' +
            'for (ki = 0; ki < P.length; ki++) {\n' +
            '    ddx = P[ki][0] - T[0]; ddy = P[ki][1] - T[1]; dd = ddx*ddx + ddy*ddy;\n' +
            '    if (dd < bestD) { bestD = dd; bestU = P[ki][2]; }\n' +
            '}\n' +
            'var baseU = bestU, fStep = 1.0 / 960.0;\n' +
            'for (ki = -8; ki <= 8; ki++) {\n' +
            '    var cU = (((baseU + ki * fStep) % 1) + 1) % 1;\n' +
            '    var cp = evalU(cU).pt;\n' +
            '    ddx = cp[0] - T[0]; ddy = cp[1] - T[1]; dd = ddx*ddx + ddy*ddy;\n' +
            '    if (dd < bestD) { bestD = dd; bestU = cU; }\n' +
            '}\n' +
            'baseU = bestU; fStep = 1.0 / 5760.0;\n' +
            'for (ki = -6; ki <= 6; ki++) {\n' +
            '    var cU2 = (((baseU + ki * fStep) % 1) + 1) % 1;\n' +
            '    var cp2 = evalU(cU2).pt;\n' +
            '    ddx = cp2[0] - T[0]; ddy = cp2[1] - T[1]; dd = ddx*ddx + ddy*ddy;\n' +
            '    if (dd < bestD) { bestD = dd; bestU = cU2; }\n' +
            '}\n' +
            'var cEv = evalU(bestU);\n' +
            'var uOrig = (((bestU + ' + offFrac + ') % 1) + 1) % 1;\n' +
            'var mEv = evalU(uOrig);\n' +
            'var pMid = mEv.pt, nOut = mEv.n;\n' +
            'var vxC = T[0] - cEv.pt[0], vyC = T[1] - cEv.pt[1];\n' +
            'var dC = Math.sqrt(vxC*vxC + vyC*vyC);\n' +
            'var dotC = vxC * cEv.n[0] + vyC * cEv.n[1];\n' +
            'var pTip = (dotC > 1.0 && dC > 2.0) ? [T[0], T[1]] : [pMid[0] + nOut[0] * 18.0, pMid[1] + nOut[1] * 18.0];\n' +
            'var dxT = pTip[0] - pMid[0], dyT = pTip[1] - pMid[1];\n' +
            'var tLen = Math.max(4.0, Math.sqrt(dxT*dxT + dyT*dyT));\n' +
            'function solveSpanW(twPx, mxPx) {\n' +
            '    var lo = 0.0004, hi = 0.18, bi;\n' +
            '    for (bi = 0; bi < 10; bi++) {\n' +
            '        var md = (lo + hi) * 0.5;\n' +
            '        var q1 = evalU(uOrig - md).pt, q2 = evalU(uOrig + md).pt;\n' +
            '        var cxW = q2[0] - q1[0], cyW = q2[1] - q1[1];\n' +
            '        var cW = Math.sqrt(cxW*cxW + cyW*cyW);\n' +
            '        var tvx = pTip[0] - (q1[0] + q2[0]) * 0.5, tvy = pTip[1] - (q1[1] + q2[1]) * 0.5;\n' +
            '        var tvL = Math.sqrt(tvx*tvx + tvy*tvy) || 1;\n' +
            '        var pW = Math.abs(cxW * (tvy / tvL) - cyW * (tvx / tvL));\n' +
            '        if (Math.max(pW, cW * 0.65) < twPx && cW < mxPx) lo = md; else hi = md;\n' +
            '    }\n' +
            '    return (lo + hi);\n' +
            '}\n';

        if (role === "line") {
            return (
                solverHeader +
                'var V0 = [pMid, pTip];\n' +
                'var I0 = [[0,0],[0,0]];\n' +
                'var O0 = [[0,0],[0,0]];\n' +
                'var IS_CLOSED = false;\n'
            );
        }

        if (role === "cloud") {
            var cIdx = cloudIdx || 1;
            var frac = (cIdx === 1) ? 0.34 : ((cIdx === 2) ? 0.68 : 0.96);
            var rMul = (cIdx === 1) ? 1.00 : ((cIdx === 2) ? 0.65 : 0.40);
            return (
                solverHeader +
                'var rB = clamp(tLen * 0.17, 9, 22) * ' + rMul.toFixed(2) + ';\n' +
                'var ccx = pMid[0] + (pTip[0] - pMid[0]) * ' + frac.toFixed(2) + ';\n' +
                'var ccy = pMid[1] + (pTip[1] - pMid[1]) * ' + frac.toFixed(2) + ';\n' +
                'var ck = rB * 0.55228475;\n' +
                'var V0 = [[ccx, ccy - rB], [ccx + rB, ccy], [ccx, ccy + rB], [ccx - rB, ccy]];\n' +
                'var I0 = [[-ck, 0], [0, -ck], [ck, 0], [0, ck]];\n' +
                'var O0 = [[ck, 0], [0, ck], [-ck, 0], [0, -ck]];\n' +
                'var IS_CLOSED = true;\n'
            );
        }

        // role === "body" (spliced tail) or "closed_body" (cusp-aligned closed Cloud/Explosion)
        var tailBuildSnippet = "";
        if (role === "body") {
            if (tStyle === "triangle") {
                tailBuildSnippet =
                    'V0.push(pTip); I0.push([0,0]); O0.push([0,0]);\n';
            } else if (tStyle === "curved_triangle") {
                tailBuildSnippet =
                    'var cMid = [(b1[0] + b2[0]) * 0.5, (b1[1] + b2[1]) * 0.5];\n' +
                    'var cvx = pTip[0] - cMid[0], cvy = pTip[1] - cMid[1];\n' +
                    'var cLen = Math.sqrt(cvx*cvx + cvy*cvy) || 1;\n' +
                    'var uxC = cvx / cLen, uyC = cvy / cLen;\n' +
                    'var bxD = -uyC, byD = uxC;\n' +
                    'var tbx = b2[0] - b1[0], tby = b2[1] - b1[1];\n' +
                    'var tbLen = Math.sqrt(tbx*tbx + tby*tby) || 1;\n' +
                    'var pProjHW = 0.5 * Math.abs(tbx * uyC - tby * uxC);\n' +
                    'var baseHW = Math.max(1.0, Math.min(tbLen * 0.5, Math.max(tbLen * 0.22, pProjHW)));\n' +
                    'var bowD = cLen * 0.44 * ' + curveFrac + ';\n' +
                    'var sc1 = [cMid[0] + cvx * 0.32 + bxD * (bowD * 0.95), cMid[1] + cvy * 0.32 + byD * (bowD * 0.95)];\n' +
                    'var sc2 = [cMid[0] + cvx * 0.68 + bxD * (bowD * 0.65), cMid[1] + cvy * 0.68 + byD * (bowD * 0.65)];\n' +
                    'var d1x = sc2[0] - cMid[0], d1y = sc2[1] - cMid[1], d1L = Math.sqrt(d1x*d1x + d1y*d1y) || 1;\n' +
                    'var n1x = d1y / d1L, n1y = -d1x / d1L;\n' +
                    'var d2x = pTip[0] - sc1[0], d2y = pTip[1] - sc1[1], d2L = Math.sqrt(d2x*d2x + d2y*d2y) || 1;\n' +
                    'var n2x = d2y / d2L, n2y = -d2x / d2L;\n' +
                    'var sSgn = ((b1[0] - b2[0]) * n1x + (b1[1] - b2[1]) * n1y >= 0) ? 1 : -1;\n' +
                    'n1x *= sSgn; n1y *= sSgn; n2x *= sSgn; n2y *= sSgn;\n' +
                    'var cw1 = baseHW * 0.60, cw2 = baseHW * 0.22;\n' +
                    'O0[V0.length - 1] = [sc1[0] + n1x * cw1 - b1[0], sc1[1] + n1y * cw1 - b1[1]];\n' +
                    'V0.push(pTip);\n' +
                    'I0.push([sc2[0] + n2x * cw2 - pTip[0], sc2[1] + n2y * cw2 - pTip[1]]);\n' +
                    'O0.push([sc2[0] - n2x * cw2 - pTip[0], sc2[1] - n2y * cw2 - pTip[1]]);\n' +
                    'I0[0] = [sc1[0] - n1x * cw1 - b2[0], sc1[1] - n1y * cw1 - b2[1]];\n';
            } else {
                tailBuildSnippet =
                    'var midB = [(b1[0] + b2[0]) * 0.5, (b1[1] + b2[1]) * 0.5];\n' +
                    'var vxB = pTip[0] - midB[0], vyB = pTip[1] - midB[1];\n' +
                    'var bxB = b1[0] - b2[0], byB = b1[1] - b2[1];\n' +
                    'var bDist = Math.sqrt(bxB*bxB + byB*byB) || 1;\n' +
                    'var pxB = bxB / bDist, pyB = byB / bDist;\n' +
                    'var w0B = Math.max(1.5, bDist * 0.5), jog = Math.max(9, tLen * 0.14);\n' +
                    'var h1B = w0B * 0.56, h2B = w0B * 0.36;\n' +
                    'var bPts = [\n' +
                    '    [midB[0] + vxB * 0.48 + pxB * (jog + h1B), midB[1] + vyB * 0.48 + pyB * (jog + h1B)],\n' +
                    '    [midB[0] + vxB * 0.41 + pxB * (-0.35 * jog + h2B), midB[1] + vyB * 0.41 + pyB * (-0.35 * jog + h2B)],\n' +
                    '    pTip,\n' +
                    '    [midB[0] + vxB * 0.35 + pxB * (-0.35 * jog - h2B), midB[1] + vyB * 0.35 + pyB * (-0.35 * jog - h2B)],\n' +
                    '    [midB[0] + vxB * 0.42 + pxB * (jog - h1B), midB[1] + vyB * 0.42 + pyB * (jog - h1B)]\n' +
                    '];\n' +
                    'for (var bi = 0; bi < 5; bi++) { V0.push(bPts[bi]); I0.push([0,0]); O0.push([0,0]); }\n';
            }
        }

        // Tail-First Dynamic Solver for Cloud & Explosion:
        //   1. Computes tail insert points (uA, uB) on smooth base perimeter S first (from shortest-distance bestU + Offset).
        //   2. Divides ONLY the remaining space [startU, startU + remSpan] into uncut puffs or spikes.
        if (isTailFirstGeom) {
            var countItems = (geom === "cloud")
                ? Math.max(6, Math.min(30, Math.round(cfg.cloudPuffs || 12)))
                : Math.max(6, Math.min(40, Math.round(cfg.spikeCount || 18)));
            var randVal = (geom === "cloud")
                ? clampNum(cfg.cloudWidthRand, 0, 100, 0)
                : clampNum(cfg.spikeWidthRand, 0, 100, 0);
            var saltVal = (geom === "cloud") ? 17.3 : 53.7;
            var dynSeed = sanitizeSeedNumber(cfg.randomSeed, DEFAULT_RANDOM_SEED);
            var wArr = computeIntervalWeights(countItems, randVal, saltVal, dynSeed);
            var wParts = [];
            for (var wi = 0; wi < wArr.length; wi++) {
                wParts.push(String(Math.round(wArr[wi] * 10000) / 10000));
            }
            var isSplicedRole = (role === "body");
            var itemBuildExpr = "";
            if (geom === "cloud") {
                var cDepthFrac = Math.round((clampNum(cfg.cloudDepth, 10, 120, 42) / 100.0) * 10000) / 10000;
                itemBuildExpr =
                    'var pO = [], pI = [], ci;\n' +
                    'for (ci = 0; ci < N; ci++) {\n' +
                    '    var c0 = pts[ci], c1 = pts[ci + 1];\n' +
                    '    var ex = c1[0] - c0[0], ey = c1[1] - c0[1];\n' +
                    '    var pw = Math.sqrt(ex*ex + ey*ey) || 1;\n' +
                    '    var nx = ey / pw, ny = -ex / pw;\n' +
                    '    var lD = pw * ' + cDepthFrac + ' * 1.33;\n' +
                    '    pO.push([ex * 0.18 + nx * lD, ey * 0.18 + ny * lD]);\n' +
                    '    pI.push([-ex * 0.18 + nx * lD, -ey * 0.18 + ny * lD]);\n' +
                    '}\n' +
                    (isSplicedRole
                        ? (
                            'var b2 = pts[0], b1 = pts[N];\n' +
                            'V0.push(b2); I0.push([0,0]); O0.push(pO[0]);\n' +
                            'for (ci = 1; ci < N; ci++) {\n' +
                            '    V0.push(pts[ci]); I0.push(pI[ci - 1]); O0.push(pO[ci]);\n' +
                            '}\n' +
                            'V0.push(b1); I0.push(pI[N - 1]); O0.push([0,0]);\n' +
                            tailBuildSnippet
                        )
                        : (
                            'for (ci = 0; ci < N; ci++) {\n' +
                            '    V0.push(pts[ci]); I0.push(pI[(ci - 1 + N) % N]); O0.push(pO[ci]);\n' +
                            '}\n'
                        )
                    );
            } else {
                var sDepthFrac = Math.round((clampNum(cfg.spikeDepth, 15, 220, 85) / 100.0) * 10000) / 10000;
                itemBuildExpr =
                    'var sj;\n' +
                    'for (sj = 0; sj < N; sj++) {\n' +
                    '    var v0 = pts[sj], v1 = pts[sj + 1];\n' +
                    '    var sx = v1[0] - v0[0], sy = v1[1] - v0[1];\n' +
                    '    var sw = Math.sqrt(sx*sx + sy*sy) || 1;\n' +
                    '    var cnx = sy / sw, cny = -sx / sw;\n' +
                    '    var mU = ((uBnd[sj] + uBnd[sj + 1]) * 0.5) % 1;\n' +
                    '    var mP = evalU(mU).pt;\n' +
                    '    var rM = Math.sqrt(mP[0]*mP[0] + mP[1]*mP[1]) || 1;\n' +
                    '    var onx = cnx * 0.65 + (mP[0] / rM) * 0.35;\n' +
                    '    var ony = cny * 0.65 + (mP[1] / rM) * 0.35;\n' +
                    '    var oM = Math.sqrt(onx*onx + ony*ony) || 1;\n' +
                    '    var sH = sw * ' + sDepthFrac + ';\n' +
                    '    var tp = [mP[0] + (onx / oM) * sH, mP[1] + (ony / oM) * sH];\n' +
                    '    V0.push(v0); I0.push([0,0]); O0.push([0,0]);\n' +
                    '    V0.push(tp); I0.push([0,0]); O0.push([0,0]);\n' +
                    '}\n' +
                    (isSplicedRole
                        ? (
                            'var b2 = pts[0], b1 = pts[N];\n' +
                            'V0.push(b1); I0.push([0,0]); O0.push([0,0]);\n' +
                            tailBuildSnippet
                        )
                        : ''
                    );
            }

            return (
                solverHeader +
                'var W = [' + wParts.join(",") + '], N = W.length;\n' +
                'var spW = ' + (isSplicedRole ? ('solveSpanW(' + targetWPx + ',' + maxChordExpr + ')') : '0.0') + ';\n' +
                'var sU = ' + (isSplicedRole ? '((uOrig + spW * 0.5) % 1)' : 'uOrig') + ';\n' +
                'var rSpan = 1.0 - spW;\n' +
                'var sumW = 0, ii, it;\n' +
                'for (ii = 0; ii < N; ii++) sumW += W[ii];\n' +
                'var du = [];\n' +
                'for (ii = 0; ii < N; ii++) du.push(W[ii] / (sumW || N));\n' +
                'var uBnd = [], pts = [];\n' +
                'for (it = 0; it < 3; it++) {\n' +
                '    uBnd = [sU]; var accT = 0;\n' +
                '    for (ii = 0; ii < N; ii++) { accT += du[ii]; uBnd.push(ii === N - 1 ? (sU + rSpan) : (sU + accT * rSpan)); }\n' +
                '    pts = [];\n' +
                '    for (ii = 0; ii <= N; ii++) {\n' +
                '        if (ii === N && spW <= 1e-6) pts.push(pts[0]);\n' +
                '        else pts.push(evalU(uBnd[ii] % 1).pt);\n' +
                '    }\n' +
                '    var nxtDu = [], sNxt = 0;\n' +
                '    for (ii = 0; ii < N; ii++) {\n' +
                '        var dxC = pts[ii + 1][0] - pts[ii][0], dyC = pts[ii + 1][1] - pts[ii][1];\n' +
                '        var chd = Math.sqrt(dxC*dxC + dyC*dyC) || 1e-3;\n' +
                '        var cr = du[ii] * (W[ii] / chd);\n' +
                '        nxtDu.push(cr); sNxt += cr;\n' +
                '    }\n' +
                '    if (sNxt > 1e-6) { for (ii = 0; ii < N; ii++) du[ii] = nxtDu[ii] / sNxt; }\n' +
                '}\n' +
                'uBnd = [sU]; var accF = 0;\n' +
                'for (ii = 0; ii < N; ii++) { accF += du[ii]; uBnd.push(ii === N - 1 ? (sU + rSpan) : (sU + accF * rSpan)); }\n' +
                'pts = [];\n' +
                'for (ii = 0; ii <= N; ii++) {\n' +
                '    if (ii === N && spW <= 1e-6) pts.push(pts[0]);\n' +
                '    else pts.push(evalU(uBnd[ii] % 1).pt);\n' +
                '}\n' +
                'var V0 = [], I0 = [], O0 = [];\n' +
                itemBuildExpr +
                'var IS_CLOSED = true;\n'
            );
        }

        return (
            solverHeader +
            'function splitSeg(sg, t) {\n' +
            '    if (Math.abs(sg[2]) < 1e-4 && Math.abs(sg[3]) < 1e-4 && Math.abs(sg[4]) < 1e-4 && Math.abs(sg[5]) < 1e-4) {\n' +
            '        var mx = sg[0] + (sg[6] - sg[0]) * t, my = sg[1] + (sg[7] - sg[1]) * t;\n' +
            '        return { L: [sg[0], sg[1], 0, 0, 0, 0, mx, my], R: [mx, my, 0, 0, 0, 0, sg[6], sg[7]] };\n' +
            '    }\n' +
            '    var ax = sg[0], ay = sg[1], bx = ax + sg[2], by = ay + sg[3], dx = sg[6], dy = sg[7], cx = dx + sg[4], cy = dy + sg[5];\n' +
            '    var q0x = ax + (bx - ax)*t, q0y = ay + (by - ay)*t;\n' +
            '    var q1x = bx + (cx - bx)*t, q1y = by + (cy - by)*t;\n' +
            '    var q2x = cx + (dx - cx)*t, q2y = cy + (dy - cy)*t;\n' +
            '    var r0x = q0x + (q1x - q0x)*t, r0y = q0y + (q1y - q0y)*t;\n' +
            '    var r1x = q1x + (q2x - q1x)*t, r1y = q1y + (q2y - q1y)*t;\n' +
            '    var sx = r0x + (r1x - r0x)*t, sy = r0y + (r1y - r0y)*t;\n' +
            '    return {\n' +
            '        L: [ax, ay, q0x - ax, q0y - ay, r0x - sx, r0y - sy, sx, sy],\n' +
            '        R: [sx, sy, r1x - sx, r1y - sy, q2x - dx, q2y - dy, dx, dy]\n' +
            '    };\n' +
            '}\n' +
            'function subLin(a, b) {\n' +
            '    var out = [];\n' +
            '    if (b <= a + 1e-6) return out;\n' +
            '    for (var i = 0; i < S.length; i++) {\n' +
            '        var sg = S[i];\n' +
            '        if (sg[9] <= a + 1e-7 || sg[8] >= b - 1e-7) continue;\n' +
            '        var sp = Math.max(1e-6, sg[9] - sg[8]);\n' +
            '        var t0 = clamp((a - sg[8]) / sp, 0, 1);\n' +
            '        var t1 = clamp((b - sg[8]) / sp, 0, 1);\n' +
            '        if (t1 <= t0 + 1e-6) continue;\n' +
            '        if (t0 <= 1e-5 && t1 >= 1.0 - 1e-5) {\n' +
            '            out.push([sg[0], sg[1], sg[2], sg[3], sg[4], sg[5], sg[6], sg[7]]);\n' +
            '        } else {\n' +
            '            var s1 = splitSeg(sg, t0);\n' +
            '            var rem = (1.0 - t0 > 1e-6) ? clamp((t1 - t0) / (1.0 - t0), 0, 1) : 1.0;\n' +
            '            var s2 = splitSeg(s1.R, rem);\n' +
            '            out.push(s2.L);\n' +
            '        }\n' +
            '    }\n' +
            '    return out;\n' +
            '}\n' +
            'var spW = solveSpanW(' + targetWPx + ',' + maxChordExpr + ');\n' +
            'var uA = ((uOrig - spW * 0.5) % 1 + 1) % 1;\n' +
            'var uB = (uOrig + spW * 0.5) % 1;\n' +
            'var ch = (uB < uA) ? subLin(uB, uA) : subLin(uB, 1.0).concat(subLin(0.0, uA));\n' +
            'var V0 = [], I0 = [], O0 = [];\n' +
            'if (ch.length > 0) {\n' +
            '    var b2 = [ch[0][0], ch[0][1]];\n' +
            '    var lastC = ch[ch.length - 1];\n' +
            '    var b1 = [lastC[6], lastC[7]];\n' +
            '    V0.push(b2); I0.push([0,0]); O0.push([ch[0][2], ch[0][3]]);\n' +
            '    for (var mi = 1; mi < ch.length; mi++) {\n' +
            '        V0.push([ch[mi][0], ch[mi][1]]);\n' +
            '        I0.push([ch[mi - 1][4], ch[mi - 1][5]]);\n' +
            '        O0.push([ch[mi][2], ch[mi][3]]);\n' +
            '    }\n' +
            '    V0.push(b1); I0.push([lastC[4], lastC[5]]); O0.push([0,0]);\n' +
            tailBuildSnippet +
            '} else {\n' +
            '    for (var fi = 0; fi < S.length; fi++) {\n' +
            '        var pr = S[(fi - 1 + S.length) % S.length], cu = S[fi];\n' +
            '        V0.push([cu[0], cu[1]]); I0.push([pr[4], pr[5]]); O0.push([cu[2], cu[3]]);\n' +
            '    }\n' +
            '}\n' +
            'var IS_CLOSED = true;\n'
        );
    }

    function applyDynamicTargetTailPaths(balloonLayer, geoResult, cfg, targetLink) {
        if (!balloonLayer || !geoResult || !targetLink || !targetLink.guideName) return;
        if (cfg.tailPlacementMode !== "target" || !cfg.tailStyle || cfg.tailStyle === "none") return;

        var rootContents = balloonLayer.property("Contents") || balloonLayer.property("ADBE Root Vectors Group");
        if (!rootContents) return;
        var numGroups = (typeof rootContents.numProperties === "number")
            ? rootContents.numProperties
            : (rootContents.properties ? rootContents.properties.length : 0);

        var tStyle = cfg.tailStyle;
        var isTailFirstBody = ((cfg.geometry === "cloud" || cfg.geometry === "explosion") && Boolean(geoResult.basePerimeterSegs));
        for (var gi = 1; gi <= numGroups; gi++) {
            var grp = rootContents.property(gi);
            if (!grp) continue;
            var gCont = grp.property("Contents") || grp.property("ADBE Vectors Group");
            if (!gCont) continue;
            var pathG = gCont.property("ADBE Vector Shape - Group") || gCont.property("Path 1");
            if (!pathG) continue;
            var pathP = pathG.property("Path") || pathG.property("ADBE Vector Shape");
            if (!pathP) continue;

            var snippet = "";
            if (grp.name === "Balloon Body" && (tStyle === "triangle" || tStyle === "curved_triangle" || tStyle === "lightning")) {
                snippet = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "body", 0);
            } else if (grp.name === "Balloon Body" && isTailFirstBody && (tStyle === "line" || tStyle === "clouds")) {
                snippet = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "closed_body", 0);
            } else if (grp.name === "Tail Line" && tStyle === "line") {
                snippet = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "line", 0);
            } else if (grp.name.indexOf("Thought Cloud ") === 0 && tStyle === "clouds") {
                var cIdx = parseInt(grp.name.replace("Thought Cloud ", ""), 10) || 1;
                snippet = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "cloud", cIdx);
            }
            if (snippet) {
                pathP.expression = snippet + "createPath(V0, I0, O0, IS_CLOSED);";
            }
        }
    }

    /**
     * Generates a createPath(...) expression that expands the balloon's width
     * horizontally from 0 -> full width WITHOUT Scale distortion (preserving
     * corner radii, Electric chevrons, puff curves, and spike tips along the caps).
     */
    function buildBloatPathExpression(shapeData, halfTextW, cfg, envRefExpr, offsetXY, dynamicSnippet) {
        var bodyHalfW = Math.max(12, halfTextW + (cfg.padX || 0));
        if (shapeData && shapeData.vertices) {
            for (var vi = 0; vi < shapeData.vertices.length; vi++) {
                var avx = Math.abs(shapeData.vertices[vi][0] || 0);
                if (cfg.geometry === "electric" && avx > bodyHalfW) {
                    bodyHalfW = avx;
                }
            }
        }

        var capR = 16;
        if (cfg.geometry === "square") {
            capR = 2;
        } else if (cfg.geometry === "electric") {
            capR = Math.min(bodyHalfW * 0.80, Math.max(14, bodyHalfW - halfTextW));
        } else if (cfg.geometry === "rounded" || cfg.geometry === "wobbly" || cfg.geometry === "bubble_lines" || cfg.geometry === "blocky") {
            capR = Math.min(bodyHalfW * 0.9, Math.max(4, cfg.cornerRadius || 0));
        } else {
            capR = Math.min(bodyHalfW * 0.65, 22);
        }
        var splitX = Math.max(0, Math.round((bodyHalfW - capR) * 100) / 100);
        bodyHalfW  = Math.round(bodyHalfW * 100) / 100;
        capR       = Math.round(capR * 100) / 100;

        var offX = offsetXY ? (Math.round(offsetXY[0] * 100) / 100) : 0;
        var offY = offsetXY ? (Math.round(offsetXY[1] * 100) / 100) : 0;

        var sourceInit = dynamicSnippet
            ? dynamicSnippet
            : (
                'var V0 = ' + serialize2DArrayCompact(shapeData.vertices) + ';\n' +
                'var I0 = ' + serialize2DArrayCompact(shapeData.inTangents) + ';\n' +
                'var O0 = ' + serialize2DArrayCompact(shapeData.outTangents) + ';\n' +
                'var IS_CLOSED = ' + (shapeData.closed ? "true" : "false") + ';\n'
            );

        return (
            'var env = clamp(' + envRefExpr + ', 0, 100) / 100.0;\n' +
            'var p = env * env * (3.0 - 2.0 * env);\n' +
            sourceInit +
            'var fullW = ' + bodyHalfW + ';\n' +
            'var capR = ' + capR + ';\n' +
            'var splitX = ' + splitX + ';\n' +
            'var targetW = fullW * p;\n' +
            'var q = 1.0;\n' +
            'var k = 1.0;\n' +
            'if (fullW > capR + 0.01) {\n' +
            '    if (targetW >= capR) {\n' +
            '        q = (targetW - capR) / (fullW - capR);\n' +
            '        k = 1.0;\n' +
            '    } else {\n' +
            '        q = 0.0;\n' +
            '        k = (capR > 0.01) ? (targetW / capR) : p;\n' +
            '    }\n' +
            '} else {\n' +
            '    q = 0.0;\n' +
            '    k = p;\n' +
            '}\n' +
            'var shift = (1.0 - q) * splitX;\n' +
            'var n = V0.length;\n' +
            'var V = [];\n' +
            'var IT = [];\n' +
            'var OT = [];\n' +
            'for (var i = 0; i < n; i++) {\n' +
            '    var vx = V0[i][0], vy = V0[i][1];\n' +
            '    var ix = I0[i][0], iy = I0[i][1];\n' +
            '    var ox = O0[i][0], oy = O0[i][1];\n' +
            '    var nx, nix, nox;\n' +
            '    if (vx > splitX) { nx = (vx - shift) * k; nix = ix * k; nox = ox * k; }\n' +
            '    else if (vx < -splitX) { nx = (vx + shift) * k; nix = ix * k; nox = ox * k; }\n' +
            '    else { nx = (vx * q) * k; nix = (ix * q) * k; nox = (ox * q) * k; }\n' +
            '    V.push([nx + ' + offX + ', vy + ' + offY + ']);\n' +
            '    IT.push([nix, iy]);\n' +
            '    OT.push([nox, oy]);\n' +
            '}\n' +
            'createPath(V, IT, OT, IS_CLOSED);'
        );
    }

    /**
     * Creates the masked companion Shape Layer ("Comic Balloon Rovi Fill") directly
     * behind `balloonLayer` for Style 4 ("rovi"):
     *   - Clipped strictly to the balloon interior via native AE Masks (ADBE Mask Parade)
     *     so zero stroke glow ever bleeds outside the perimeter.
     *   - Uses 4 concentric round-capped/round-joined Stroke bands in `fillColor` driven
     *     by the exact same Trim Paths arc from the tail tip as the outer stroke:
     *     expanding inward toward the center while thickening and gaining opacity until
     *     100% of the balloon interior is uniformly filled at `p = 1`.
     */
    function createRoviInnerGlowFillLayer(comp, textLayer, balloonLayer, geoResult, textBounds, cfg, bodyOffsetDeg, hasTailLead, envFromChildExpr, targetLink) {
        if (!comp || !textLayer || !balloonLayer || !cfg.fillEnabled) return null;
        var layerFillOp = clampNum(cfg.fillOpacity, 0, 100, 100);
        if (layerFillOp <= 0.01) return null;

        var roviLayer = comp.layers.addShape();
        roviLayer.name = ROVI_FILL_LAYER_NAME;
        try { roviLayer.comment = ROVI_FILL_LAYER_TAG; } catch (eRC) {}
        try { roviLayer.label = 11; } catch (eRL) {}
        try { roviLayer.enabled = true; } catch (eRE) {}

        var is3D = Boolean(textLayer.threeDLayer);
        try { roviLayer.threeDLayer = is3D; } catch (eR3D) {}

        var rTextApProp = getAnchorProp(textLayer);
        var rTextAp = (rTextApProp && rTextApProp.value) ? rTextApProp.value : [0, 0, 0];
        var rApX = Number(rTextAp[0]) || 0;
        var rApY = Number(rTextAp[1]) || 0;
        var rApZ = rTextAp.length > 2 ? (Number(rTextAp[2]) || 0) : 0;

        roviLayer.parent = textLayer;
        setLayerAnchorSafe(roviLayer, 0, 0, 0);
        setLayerPositionSafe(roviLayer, rApX, rApY, rApZ);
        setLayerScaleSafe(roviLayer, 100, 100, 100);
        setLayerRotationSafe(roviLayer, 0);
        var rOp = getOpacityProp(roviLayer);
        if (rOp) rOp.setValue(layerFillOp);

        try { roviLayer.moveAfter(balloonLayer); } catch (eRMv) {}

        var isDynTarget = Boolean(targetLink && targetLink.guideName && cfg.tailPlacementMode === "target" && cfg.tailStyle && cfg.tailStyle !== "none");
        var isTailFirstRovi = ((cfg.geometry === "cloud" || cfg.geometry === "explosion") && Boolean(geoResult.basePerimeterSegs));
        var dynBodyPathExpr = "";
        if (isDynTarget && (cfg.tailStyle === "triangle" || cfg.tailStyle === "curved_triangle" || cfg.tailStyle === "lightning")) {
            var bSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "body", 0);
            if (bSnip) dynBodyPathExpr = bSnip + "createPath(V0, I0, O0, IS_CLOSED);";
        } else if (isDynTarget && isTailFirstRovi && (cfg.tailStyle === "line" || cfg.tailStyle === "clouds")) {
            var cbSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "closed_body", 0);
            if (cbSnip) dynBodyPathExpr = cbSnip + "createPath(V0, I0, O0, IS_CLOSED);";
        }

        // 1. Add Interior Clipping Masks (ADBE Mask Parade) so stroke expands strictly inward
        var masksParade = roviLayer.property("ADBE Mask Parade") || roviLayer.property("Masks");
        function appendInteriorMask(maskName, sd, dynExpr) {
            if (!masksParade || typeof masksParade.addProperty !== "function" || !sd || !sd.vertices) return;
            try {
                var mAtom = masksParade.addProperty("ADBE Mask Atom");
                if (!mAtom) return;
                mAtom.name = maskName;
                var mShapeProp = mAtom.property("ADBE Mask Shape") || mAtom.property("Mask Path");
                if (mShapeProp) {
                    var mObj = new ShapeClass();
                    mObj.vertices = sd.vertices;
                    mObj.inTangents = sd.inTangents;
                    mObj.outTangents = sd.outTangents;
                    mObj.closed = Boolean(sd.closed);
                    mShapeProp.setValue(mObj);
                    if (dynExpr) mShapeProp.expression = dynExpr;
                }
                if (typeof MaskMode !== "undefined" && MaskMode.ADD !== undefined) {
                    try { mAtom.maskMode = MaskMode.ADD; } catch (eMM) {}
                }
            } catch (eAddM) {}
        }

        appendInteriorMask("Rovi Body Mask", geoResult.bodyShape, dynBodyPathExpr);
        var ei;
        for (ei = 0; ei < geoResult.extraShapes.length; ei++) {
            if (geoResult.extraShapes[ei].filled) {
                var cDynM = "";
                if (isDynTarget && cfg.tailStyle === "clouds" && geoResult.extraShapes[ei].name.indexOf("Thought Cloud ") === 0) {
                    var cIdxM = parseInt(geoResult.extraShapes[ei].name.replace("Thought Cloud ", ""), 10) || 1;
                    var cSnipM = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "cloud", cIdxM);
                    if (cSnipM) cDynM = cSnipM + "createPath(V0, I0, O0, IS_CLOSED);";
                }
                appendInteriorMask("Rovi " + geoResult.extraShapes[ei].name + " Mask", geoResult.extraShapes[ei].shapeData, cDynM);
            }
        }

        // 2. Populate Concentric Inner-Glow Expanding Stroke Bands
        var rContents = roviLayer.property("Contents") || roviLayer.property("ADBE Root Vectors Group");
        if (!rContents) return roviLayer;

        var fRgb = hexToRgb(cfg.fillColor);
        var balloonW = Math.max(24, (textBounds.width || 160) + (cfg.padX || 0) * 2);
        var balloonH = Math.max(24, (textBounds.height || 80) + (cfg.padY || 0) * 2);
        var spanW = Math.max(balloonW, (geoResult.bounds.maxX - geoResult.bounds.minX));
        var spanH = Math.max(balloonH, (geoResult.bounds.maxY - geoResult.bounds.minY));
        var fullCoverW = Math.min(2000, Math.round(Math.max(100, Math.min(spanW, spanH) * 1.35 + Math.max(balloonW, balloonH) * 0.35)));

        var ROVI_BANDS = [
            { name: "Deep Center Fill", wScale: 1.00, wExp: 1.60, opFormula: "(p <= 0.002) ? 0 : Math.min(100.0, 100.0 * (0.22 * p + 0.78 * Math.pow(p, 2.8)))" },
            { name: "Inner Glow Mid",   wScale: 0.68, wExp: 1.45, opFormula: "(p <= 0.002) ? 0 : Math.min(100.0, 100.0 * Math.pow(p, 1.85))" },
            { name: "Inner Glow Near",  wScale: 0.40, wExp: 1.30, opFormula: "(p <= 0.002) ? 0 : Math.min(100.0, 100.0 * Math.pow(p, 1.15))" },
            { name: "Inner Rim Core",   wScale: 0.18, wExp: 1.15, opFormula: "(p <= 0.002) ? 0 : Math.min(100.0, 100.0 * Math.pow(p, 0.65))" }
        ];

        function addGlowBandsForShape(baseLabel, sd, coverW, offsetDeg, pHeaderExpr, dynExpr) {
            if (!sd || !sd.vertices) return;
            for (var bi = 0; bi < ROVI_BANDS.length; bi++) {
                var band = ROVI_BANDS[bi];
                var bGrp = rContents.addProperty("ADBE Vector Group");
                bGrp.name = baseLabel + " - " + band.name;
                var bCont = bGrp.property("Contents") || bGrp.property("ADBE Vectors Group");
                if (!bCont) continue;

                var pGrp = bCont.addProperty("ADBE Vector Shape - Group");
                var sObj = new ShapeClass();
                sObj.vertices = sd.vertices;
                sObj.inTangents = sd.inTangents;
                sObj.outTangents = sd.outTangents;
                sObj.closed = Boolean(sd.closed);
                var pProp = pGrp.property("Path") || pGrp.property("ADBE Vector Shape");
                if (pProp) {
                    pProp.setValue(sObj);
                    if (dynExpr) pProp.expression = dynExpr;
                }

                var stProp = bCont.addProperty("ADBE Vector Graphic - Stroke");
                if (stProp) {
                    var colP = stProp.property("Color") || stProp.property("ADBE Vector Stroke Color");
                    if (colP) colP.setValue([fRgb[0], fRgb[1], fRgb[2], 1]);
                    try {
                        var lcP = stProp.property("Line Cap") || stProp.property("ADBE Vector Stroke Line Cap");
                        if (lcP) lcP.setValue(2); // Round Cap
                        var ljP = stProp.property("Line Join") || stProp.property("ADBE Vector Stroke Line Join");
                        if (ljP) ljP.setValue(2); // Round Join for smooth inward glow curvature
                        var mlP = stProp.property("Miter Limit") || stProp.property("ADBE Vector Stroke Miter Limit");
                        if (mlP) mlP.setValue(10);
                    } catch (eCapR) {}

                    var maxBandW = Math.max(4, Math.round(coverW * band.wScale * 10) / 10);
                    var swP = stProp.property("Stroke Width") || stProp.property("ADBE Vector Stroke Width");
                    if (swP) {
                        swP.setValue(maxBandW);
                        swP.expression = pHeaderExpr + "value * Math.pow(p, " + band.wExp.toFixed(2) + ");";
                    }
                    var soP = stProp.property("Opacity") || stProp.property("ADBE Vector Stroke Opacity");
                    if (soP) {
                        soP.setValue(100);
                        soP.expression = pHeaderExpr + band.opFormula + ";";
                    }
                }

                var trm = bCont.addProperty("ADBE Vector Filter - Trim");
                if (trm) {
                    var tS = trm.property("Start")  || trm.property("ADBE Vector Trim Start");
                    var tE = trm.property("End")    || trm.property("ADBE Vector Trim End");
                    var tO = trm.property("Offset") || trm.property("ADBE Vector Trim Offset");
                    if (tO && offsetDeg) tO.setValue(offsetDeg);
                    if (tS) tS.expression = pHeaderExpr + "50.0 - 50.0 * p;";
                    if (tE) tE.expression = pHeaderExpr + "50.0 + 50.0 * p;";
                }
            }
        }

        var leadStartB = hasTailLead ? 0.26 : 0.0;
        var leadSpanB  = hasTailLead ? 0.74 : 1.0;
        var bodyPHeader =
            "var raw = " + envFromChildExpr + " / 100.0;\n" +
            "var p = clamp((raw - " + leadStartB.toFixed(2) + ") / " + leadSpanB.toFixed(2) + ", 0, 1);\n";
        addGlowBandsForShape("Body", geoResult.bodyShape, fullCoverW, bodyOffsetDeg, bodyPHeader, dynBodyPathExpr);

        for (ei = 0; ei < geoResult.extraShapes.length; ei++) {
            var exS = geoResult.extraShapes[ei];
            if (exS.filled && exS.shapeData && exS.shapeData.vertices && exS.shapeData.vertices.length >= 3) {
                var cIdxR = parseInt(exS.name.replace("Thought Cloud ", ""), 10) || 1;
                var p0R = (3 - cIdxR) * 0.10;
                var p1R = p0R + 0.14;
                var cloudPHeader =
                    "var raw = " + envFromChildExpr + " / 100.0;\n" +
                    "var p = clamp((raw - " + p0R.toFixed(2) + ") / " + (p1R - p0R).toFixed(2) + ", 0, 1);\n";
                var cloudDiam = dist2D(exS.shapeData.vertices[0], exS.shapeData.vertices[2]);
                var cloudCoverW = Math.max(18, Math.round(cloudDiam * 1.40));
                var cDynB = "";
                if (isDynTarget && cfg.tailStyle === "clouds") {
                    var cSnipB = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "cloud", cIdxR);
                    if (cSnipB) cDynB = cSnipB + "createPath(V0, I0, O0, IS_CLOSED);";
                }
                addGlowBandsForShape(exS.name, exS.shapeData, cloudCoverW, 0, cloudPHeader, cDynB);
            }
        }

        return roviLayer;
    }

    function applyInOutAnimationRig(comp, textLayer, balloonLayer, geoResult, textBounds, cfg, precompLayer, outerCompName, hexCode) {
        if (!textLayer || !balloonLayer) return;

        var charCount = countReadableChars(textLayer);

        // Always populate Timing & Bubble Status Effects so custom user expressions can read them
        if (precompLayer && outerCompName) {
            applyTimingAndStatusEffects(precompLayer, cfg, charCount, {
                innerCompName: comp.name,
                innerTextName: textLayer.name
            });
            applyTimingAndStatusEffects(textLayer, cfg, charCount, {
                outerCompName: outerCompName,
                outerLayerName: precompLayer.name
            });
        } else {
            applyTimingAndStatusEffects(textLayer, cfg, charCount, null);
        }

        var targetLink = null;
        if (cfg.tailPlacementMode === "target" && cfg.tailStyle && cfg.tailStyle !== "none" && hexCode) {
            targetLink = {
                guideName: TARGET_GUIDE_PREFIX + hexCode,
                outerCompName: outerCompName || "",
                precompLayerName: precompLayer ? precompLayer.name : "",
                fallbackTip: geoResult.pTip
            };
        }

        var style = cfg.animStyle || "none";
        if (style === "none") {
            if (targetLink) {
                applyDynamicTargetTailPaths(balloonLayer, geoResult, cfg, targetLink);
            }
            return;
        }

        // All active styles animate text with AE's basic Opacity Typewriter Animator
        applyTypewriterAnimator(textLayer);

        var rootContents = balloonLayer.property("Contents") || balloonLayer.property("ADBE Root Vectors Group");
        if (!rootContents) return;

        var envFromChildExpr = '(thisLayer.hasParent ? parent.effect("Bubble Envelope")(1).value : 100)';
        var numGroups = (typeof rootContents.numProperties === "number")
            ? rootContents.numProperties
            : (rootContents.properties ? rootContents.properties.length : 0);

        var gi, grp, gCont, fillG, fillOp, strokeG, strokeOp, strokeW, pathG, pathP;

        if (targetLink && style !== "bloat") {
            applyDynamicTargetTailPaths(balloonLayer, geoResult, cfg, targetLink);
        }

        // ---------------------------------------------------------------------
        // STYLE 1 ("clementine") & STYLE 4 ("rovi"):
        //   - Outer Stroke grows from the tip of the tail via Trim Paths
        //   - "clementine": flat Fill fades from opacity 0 to 100
        //   - "rovi": flat Fill is 0; masked inner-glow stroke expands inward
        //             from the growing perimeter toward the center to fill
        // ---------------------------------------------------------------------
        if (style === "clementine" || style === "rovi") {
            var tailStyle = cfg.tailStyle || "none";
            var hasTailLead = (tailStyle === "line" || tailStyle === "clouds");
            var bodyTargetPt = [0, (textBounds.height / 2) + (cfg.padY || 26)];
            if (tailStyle === "triangle" || tailStyle === "curved_triangle" || tailStyle === "lightning") {
                bodyTargetPt = geoResult.pTip;
            } else if (hasTailLead) {
                bodyTargetPt = geoResult.pMid;
            }

            var fTip = computePointArcFraction(geoResult.bodyShape, bodyTargetPt);
            var bodyOffsetDeg = Math.round(((((fTip - 0.5) % 1) + 1) % 1) * 360 * 100) / 100;

            for (gi = 1; gi <= numGroups; gi++) {
                grp = rootContents.property(gi);
                if (!grp) continue;
                gCont = grp.property("Contents") || grp.property("ADBE Vectors Group");
                if (!gCont) continue;

                fillG = gCont.property("ADBE Vector Graphic - Fill") || gCont.property("Fill 1") || gCont.property("Fill");
                if (fillG) {
                    fillOp = fillG.property("Opacity") || fillG.property("ADBE Vector Fill Opacity");
                    if (fillOp) {
                        if (style === "rovi") {
                            fillOp.setValue(0);
                            fillOp.expression = "0;";
                        } else {
                            fillOp.expression = 'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\nvalue * p;';
                        }
                    }
                }

                strokeG = gCont.property("ADBE Vector Graphic - Stroke") || gCont.property("Stroke 1") || gCont.property("Stroke");
                if (strokeG) {
                    strokeOp = strokeG.property("Opacity") || strokeG.property("ADBE Vector Stroke Opacity");
                    if (strokeOp) {
                        strokeOp.expression = '(' + envFromChildExpr + ' <= 0.2) ? 0 : value;';
                    }

                    var trimG = gCont.addProperty("ADBE Vector Filter - Trim");
                    if (trimG) {
                        var trStart  = trimG.property("Start")  || trimG.property("ADBE Vector Trim Start");
                        var trEnd    = trimG.property("End")    || trimG.property("ADBE Vector Trim End");
                        var trOffset = trimG.property("Offset") || trimG.property("ADBE Vector Trim Offset");

                        if (grp.name === "Tail Line") {
                            // Line vertices are [pMid (0%), pTip (100%)]: grow from tip (100% -> 0%) during first 28% of envelope
                            if (trEnd) trEnd.setValue(100);
                            if (trStart) {
                                trStart.expression =
                                    'var p = clamp((' + envFromChildExpr + ' / 100.0) / 0.28, 0, 1);\n' +
                                    '100.0 - 100.0 * p;';
                            }
                        } else if (grp.name.indexOf("Thought Cloud ") === 0) {
                            var cIdx = parseInt(grp.name.replace("Thought Cloud ", ""), 10) || 1;
                            // Cloud 3 (tip) grows first [0..0.14], Cloud 2 [0.10..0.24], Cloud 1 [0.20..0.34]
                            var p0c = (3 - cIdx) * 0.10;
                            var p1c = p0c + 0.14;
                            if (trStart) {
                                trStart.expression =
                                    'var raw = ' + envFromChildExpr + ' / 100.0;\n' +
                                    'var p = clamp((raw - ' + p0c.toFixed(2) + ') / ' + (p1c - p0c).toFixed(2) + ', 0, 1);\n' +
                                    '50.0 - 50.0 * p;';
                            }
                            if (trEnd) {
                                trEnd.expression =
                                    'var raw = ' + envFromChildExpr + ' / 100.0;\n' +
                                    'var p = clamp((raw - ' + p0c.toFixed(2) + ') / ' + (p1c - p0c).toFixed(2) + ', 0, 1);\n' +
                                    '50.0 + 50.0 * p;';
                            }
                        } else {
                            // Main Balloon Body: emerges symmetrically from tail tip (or pMid after lead-in tail)
                            if (trOffset) trOffset.setValue(bodyOffsetDeg);
                            var leadStart = hasTailLead ? 0.26 : 0.0;
                            var leadSpan  = hasTailLead ? 0.74 : 1.0;
                            if (trStart) {
                                trStart.expression =
                                    'var raw = ' + envFromChildExpr + ' / 100.0;\n' +
                                    'var p = clamp((raw - ' + leadStart.toFixed(2) + ') / ' + leadSpan.toFixed(2) + ', 0, 1);\n' +
                                    '50.0 - 50.0 * p;';
                            }
                            if (trEnd) {
                                trEnd.expression =
                                    'var raw = ' + envFromChildExpr + ' / 100.0;\n' +
                                    'var p = clamp((raw - ' + leadStart.toFixed(2) + ') / ' + leadSpan.toFixed(2) + ', 0, 1);\n' +
                                    '50.0 + 50.0 * p;';
                            }
                        }
                    }
                }
            }

            if (style === "rovi" && cfg.fillEnabled) {
                createRoviInnerGlowFillLayer(
                    comp,
                    textLayer,
                    balloonLayer,
                    geoResult,
                    textBounds,
                    cfg,
                    bodyOffsetDeg,
                    hasTailLead,
                    envFromChildExpr,
                    targetLink
                );
            }
            return;
        }

        // ---------------------------------------------------------------------
        // STYLE 2: "bloat"
        //   - Balloon expands horizontally in width (createPath, NOT Scale!)
        //   - Balloon masks the Text Layer (Alpha Track Matte + kept visible)
        //   - Stroke thickness grows from 0 to selected thickness
        //   - Fill stays at 100% (selected fillOpacity) while active
        // ---------------------------------------------------------------------
        if (style === "bloat") {
            var halfTW = (textBounds.width || 160) / 2.0;

            for (gi = 1; gi <= numGroups; gi++) {
                grp = rootContents.property(gi);
                if (!grp) continue;
                gCont = grp.property("Contents") || grp.property("ADBE Vectors Group");
                if (!gCont) continue;

                pathG = gCont.property("ADBE Vector Shape - Group") || gCont.property("Path 1");
                if (pathG) {
                    pathP = pathG.property("Path") || pathG.property("ADBE Vector Shape");
                    if (pathP) {
                        var srcShape = (grp.name === "Balloon Body") ? geoResult.bodyShape : null;
                        if (!srcShape) {
                            for (var esi = 0; esi < geoResult.extraShapes.length; esi++) {
                                if (geoResult.extraShapes[esi].name === grp.name) {
                                    srcShape = geoResult.extraShapes[esi].shapeData;
                                    break;
                                }
                            }
                        }
                        if (srcShape) {
                            var bloatDynSnip = "";
                            if (targetLink) {
                                var isTailFirstBloat = ((cfg.geometry === "cloud" || cfg.geometry === "explosion") && Boolean(geoResult.basePerimeterSegs));
                                if (grp.name === "Balloon Body" && (cfg.tailStyle === "triangle" || cfg.tailStyle === "curved_triangle" || cfg.tailStyle === "lightning")) {
                                    bloatDynSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "body", 0);
                                } else if (grp.name === "Balloon Body" && isTailFirstBloat && (cfg.tailStyle === "line" || cfg.tailStyle === "clouds")) {
                                    bloatDynSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "closed_body", 0);
                                } else if (grp.name === "Tail Line" && cfg.tailStyle === "line") {
                                    bloatDynSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "line", 0);
                                } else if (grp.name.indexOf("Thought Cloud ") === 0 && cfg.tailStyle === "clouds") {
                                    var bcIdx = parseInt(grp.name.replace("Thought Cloud ", ""), 10) || 1;
                                    bloatDynSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "cloud", bcIdx);
                                }
                            }
                            pathP.expression = buildBloatPathExpression(srcShape, halfTW, cfg, envFromChildExpr, null, bloatDynSnip);
                        }
                    }
                }

                fillG = gCont.property("ADBE Vector Graphic - Fill") || gCont.property("Fill 1") || gCont.property("Fill");
                if (fillG) {
                    fillOp = fillG.property("Opacity") || fillG.property("ADBE Vector Fill Opacity");
                    if (fillOp) {
                        // 100% (user's fillOpacity) throughout active bloat; 0% only when completely closed
                        fillOp.expression = '(' + envFromChildExpr + ' <= 0.1) ? 0 : value;';
                    }
                }

                strokeG = gCont.property("ADBE Vector Graphic - Stroke") || gCont.property("Stroke 1") || gCont.property("Stroke");
                if (strokeG) {
                    strokeW = strokeG.property("Stroke Width") || strokeG.property("ADBE Vector Stroke Width");
                    if (strokeW) {
                        strokeW.expression = 'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\nvalue * p;';
                    }
                    strokeOp = strokeG.property("Opacity") || strokeG.property("ADBE Vector Stroke Opacity");
                    if (strokeOp) {
                        strokeOp.expression = '(' + envFromChildExpr + ' <= 0.1) ? 0 : value;';
                    }
                }
            }

            // Mask the Text Layer with the horizontally expanding Balloon
            var usedTrackMatte = false;
            try {
                if (typeof textLayer.setTrackMatte === "function") {
                    var alphaType = (typeof TrackMatteType !== "undefined" && TrackMatteType.ALPHA !== undefined)
                        ? TrackMatteType.ALPHA
                        : 5013;
                    textLayer.setTrackMatte(balloonLayer, alphaType);
                    balloonLayer.enabled = true; // Keep balloon visible behind text while acting as Alpha Matte
                    usedTrackMatte = true;
                }
            } catch (eMatte) {}

            // Fallback for older AE versions (< 2023) without layer.setTrackMatte(...)
            if (!usedTrackMatte) {
                try {
                    var masks = textLayer.property("ADBE Mask Parade") || textLayer.property("Masks");
                    if (masks && typeof masks.addProperty === "function") {
                        var mAtom = masks.property(BLOAT_MASK_NAME) || masks.addProperty("ADBE Mask Atom");
                        if (mAtom) {
                            mAtom.name = BLOAT_MASK_NAME;
                            var mShapeProp = mAtom.property("ADBE Mask Shape") || mAtom.property("Mask Path");
                            if (mShapeProp) {
                                var tAp = textLayer.property("Transform").property("Anchor Point").value;
                                var maskDynSnip = "";
                                if (targetLink && (cfg.tailStyle === "triangle" || cfg.tailStyle === "curved_triangle" || cfg.tailStyle === "lightning")) {
                                    maskDynSnip = buildDynamicTargetShapeSnippet(geoResult, cfg, targetLink, "body", 0);
                                }
                                mShapeProp.expression = buildBloatPathExpression(
                                    geoResult.bodyShape,
                                    halfTW,
                                    cfg,
                                    'effect("Bubble Envelope")(1).value',
                                    [tAp[0] || 0, tAp[1] || 0],
                                    maskDynSnip
                                );
                            }
                        }
                    }
                } catch (eOldMask) {}
            }
            return;
        }

        // ---------------------------------------------------------------------
        // STYLE 3: "sparse_dots"
        //   - Stroke appears from a very sparse dotted line to a solid line
        //   - Fill gains in opacity from 0 to selected fillOpacity
        // ---------------------------------------------------------------------
        if (style === "sparse_dots") {
            for (gi = 1; gi <= numGroups; gi++) {
                grp = rootContents.property(gi);
                if (!grp) continue;
                gCont = grp.property("Contents") || grp.property("ADBE Vectors Group");
                if (!gCont) continue;

                fillG = gCont.property("ADBE Vector Graphic - Fill") || gCont.property("Fill 1") || gCont.property("Fill");
                if (fillG) {
                    fillOp = fillG.property("Opacity") || fillG.property("ADBE Vector Fill Opacity");
                    if (fillOp) {
                        fillOp.expression = 'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\nvalue * p;';
                    }
                }

                strokeG = gCont.property("ADBE Vector Graphic - Stroke") || gCont.property("Stroke 1") || gCont.property("Stroke");
                if (strokeG) {
                    strokeOp = strokeG.property("Opacity") || strokeG.property("ADBE Vector Stroke Opacity");
                    if (strokeOp) {
                        strokeOp.expression =
                            'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\n' +
                            '(p <= 0.002) ? 0 : Math.min(value, value * p * 5.0);';
                    }
                    var dashesG = strokeG.dashes || strokeG.property("ADBE Vector Stroke Dashes") || strokeG.property("Dashes");
                    if (dashesG) {
                        var dProp = dashesG.property("ADBE Vector Stroke Dash 1") || dashesG.property("Dash") || dashesG.property(1);
                        var gProp = dashesG.property("ADBE Vector Stroke Gap 1")  || dashesG.property("Gap")  || dashesG.property(2);
                        if (dProp) {
                            dProp.expression =
                                'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\n' +
                                '0.5 + 220.0 * Math.pow(p, 1.6);';
                        }
                        if (gProp) {
                            gProp.expression =
                                'var p = clamp(' + envFromChildExpr + ', 0, 100) / 100.0;\n' +
                                '140.0 * Math.pow(1.0 - p, 1.8);';
                        }
                    }
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // 8. Build / Update & Remove / Reverse Orchestrator (AE-text-precomp)
    // -------------------------------------------------------------------------
    function moveLayerBetweenComps(layer, fromComp, toComp, targetOneBasedIdx) {
        if (typeof layer.copyToComp === "function") {
            layer.copyToComp(toComp);
            var copied = getCompLayerAt(toComp, 1);
            if (copied && targetOneBasedIdx > 1) {
                var refLyr = getCompLayerAt(toComp, Math.min(targetOneBasedIdx, getCompLayerCount(toComp)));
                if (refLyr && refLyr !== copied) {
                    try { copied.moveAfter(refLyr); } catch (eM) {}
                }
            }
            return copied;
        }
        // AE_JS_builder direct LayerCollection transfer (preserves all effects, animators & children)
        if (fromComp && fromComp.layers && toComp && toComp.layers && typeof fromComp.layers.indexOf === "function") {
            var pos = fromComp.layers.indexOf(layer);
            if (pos !== -1) fromComp.layers.splice(pos, 1);
            layer.containingComp = toComp;
            var ins = Math.max(0, Math.min(toComp.layers.length, (targetOneBasedIdx || 1) - 1));
            toComp.layers.splice(ins, 0, layer);
            if (fromComp.layers._notify) fromComp.layers._notify();
            if (toComp.layers._notify) toComp.layers._notify();
            return layer;
        }
        return null;
    }

    function findLayerByCommentToken(comp, token) {
        if (!comp || !token) return null;
        var cnt = getCompLayerCount(comp);
        for (var i = 1; i <= cnt; i++) {
            var lyr = getCompLayerAt(comp, i);
            if (lyr) {
                try {
                    if (lyr.comment && String(lyr.comment).indexOf(token) !== -1) {
                        return lyr;
                    }
                } catch (eC) {}
            }
        }
        return null;
    }

    function stripCommentToken(layer, token) {
        if (!layer || !token) return;
        try {
            if (layer.comment && String(layer.comment).indexOf(token) !== -1) {
                layer.comment = String(layer.comment).replace(token, "");
            }
        } catch (eSC) {}
    }

    function unpackPrecompToParentComp(parentComp, precompLayer, precompItem, keepBalloon) {
        var preIndex = precompLayer.index;
        var prePos = getLayerPositionValue(precompLayer);
        var preScProp = getScaleProp(precompLayer);
        var preScale = (preScProp && preScProp.value) ? preScProp.value : [100, 100, 100];
        var preRotProp = getRotationProp(precompLayer);
        var preRot = preRotProp ? (Number(preRotProp.value) || 0) : 0;
        var preParent = precompLayer.parent;
        var pre3D = Boolean(precompLayer.threeDLayer);

        // Find reference layer directly below precompLayer so unpacked layers land in the exact slot
        var refLayerBelow = null;
        var parentTotalBefore = getCompLayerCount(parentComp);
        for (var rbi = preIndex + 1; rbi <= parentTotalBefore; rbi++) {
            var candBelow = getCompLayerAt(parentComp, rbi);
            if (candBelow && candBelow !== precompLayer) {
                refLayerBelow = candBelow;
                break;
            }
        }
        var refBelowToken = "";
        if (refLayerBelow) {
            refBelowToken = "[CB_REF_" + generateHexId(6) + "]";
            try { refLayerBelow.comment = (refLayerBelow.comment || "") + refBelowToken; } catch (eRT) { refBelowToken = ""; }
        }

        var innerText = null;
        var innerBalloon = null;
        var layersToExtract = [];
        var count = getCompLayerCount(precompItem);
        var i;
        for (i = 1; i <= count; i++) {
            var il = getCompLayerAt(precompItem, i);
            if (!il) continue;
            if (isRoviFillLayer(il)) continue;
            if (isComicBalloonShapeLayer(il) && !innerBalloon) innerBalloon = il;
            if (!keepBalloon && isComicBalloonShapeLayer(il)) continue;
            if (isTextLayer(il) && !innerText) innerText = il;
            layersToExtract.push(il);
        }

        if (innerText) {
            cleanupTextAnimationArtifacts(innerText, innerBalloon);
        }

        // Record parent relationships inside precomp and tag each layer BEFORE copying
        var batchUid = generateHexId(6);
        var relMap = [];
        for (i = 0; i < layersToExtract.length; i++) {
            var srcL = layersToExtract[i];
            var apP = getAnchorProp(srcL);
            var scP = getScaleProp(srcL);
            var tok = "[CB_UNPACK_" + batchUid + "_" + i + "]";
            var prevComment = "";
            try { prevComment = srcL.comment || ""; } catch (ePC) {}
            try { srcL.comment = prevComment + tok; } catch (eTC) {}
            relMap.push({
                token: tok,
                origComment: prevComment,
                wasParentedToText: (srcL.parent === innerText),
                isText: (srcL === innerText),
                localPos: getLayerPositionValue(srcL),
                localAP: (apP && apP.value) ? [apP.value[0] || 0, apP.value[1] || 0, apP.value.length > 2 ? (apP.value[2] || 0) : 0] : [0, 0, 0],
                localScale: (scP && scP.value) ? [scP.value[0] !== undefined ? scP.value[0] : 100, scP.value[1] !== undefined ? scP.value[1] : 100, (scP.value.length > 2 && scP.value[2] !== undefined) ? scP.value[2] : 100] : [100, 100, 100]
            });
            try { srcL.parent = null; } catch (eU) {}
        }

        // Copy layers into parentComp first
        var directMoved = [];
        for (i = 0; i < layersToExtract.length; i++) {
            var mv = moveLayerBetweenComps(layersToExtract[i], precompItem, parentComp, preIndex + i);
            directMoved.push(mv);
        }

        // Remove precompLayer & precompItem BEFORE configuring unpacked layers so native AE never invalidates restored references!
        try { precompLayer.remove(); } catch (eRL) {}
        try {
            if (typeof precompItem.remove === "function") {
                precompItem.remove();
            } else if (typeof app !== "undefined" && app.project && app.project.items && typeof app.project.items.indexOf === "function") {
                var idx = app.project.items.indexOf(precompItem);
                if (idx !== -1) app.project.items.splice(idx, 1);
            }
        } catch (eRI) {}

        // Re-acquire fresh live Layer objects in parentComp by comment token & restore stacking order
        var liveRefBelow = refBelowToken ? findLayerByCommentToken(parentComp, refBelowToken) : null;
        if (liveRefBelow && refBelowToken) stripCommentToken(liveRefBelow, refBelowToken);

        var movedLayers = [];
        for (i = 0; i < relMap.length; i++) {
            var liveL = findLayerByCommentToken(parentComp, relMap[i].token) || directMoved[i];
            if (liveL) {
                if (liveRefBelow && liveL !== liveRefBelow) {
                    try { liveL.moveBefore(liveRefBelow); } catch (eMvB) {}
                    liveL = findLayerByCommentToken(parentComp, relMap[i].token) || liveL;
                }
                stripCommentToken(liveL, relMap[i].token);
            }
            movedLayers.push(liveL);
        }

        var restoredText = null;
        var restoredBalloon = null;
        for (i = 0; i < movedLayers.length; i++) {
            if (relMap[i].isText) restoredText = movedLayers[i];
            if (movedLayers[i] && isComicBalloonShapeLayer(movedLayers[i])) restoredBalloon = movedLayers[i];
        }

        if (restoredText) {
            try { restoredText.threeDLayer = pre3D; } catch (e3) {}
            try { restoredText.parent = preParent || null; } catch (eP) {}
            setLayerPositionSafe(restoredText, prePos[0], prePos[1], prePos[2] || 0);
            setLayerScaleSafe(restoredText, preScale[0] !== undefined ? preScale[0] : 100, preScale[1] !== undefined ? preScale[1] : 100, preScale[2] !== undefined ? preScale[2] : 100);
            setLayerRotationSafe(restoredText, preRot);

            for (i = 0; i < movedLayers.length; i++) {
                var ml = movedLayers[i];
                if (ml && ml !== restoredText && relMap[i].wasParentedToText) {
                    try { ml.threeDLayer = pre3D; } catch (eC3) {}
                    ml.parent = restoredText;
                    setLayerAnchorSafe(ml, relMap[i].localAP[0], relMap[i].localAP[1], relMap[i].localAP[2] || 0);
                    setLayerPositionSafe(ml, relMap[i].localPos[0], relMap[i].localPos[1], relMap[i].localPos[2] || 0);
                    setLayerScaleSafe(ml, relMap[i].localScale[0], relMap[i].localScale[1], relMap[i].localScale[2] || 100);
                }
            }
        }

        return { textLayer: restoredText, balloonLayer: restoredBalloon };
    }

    function executeBuildOrUpdate(cfg, preferredHex) {
        var ctx = ensureTargetOrSampleText();
        if (!ctx || ctx.mode === "none") {
            throw new Error("Please select an existing Text Layer (or Comic Balloon) in an active composition.");
        }

        var comp = ctx.comp;
        var wantsTargetGuide = (cfg.tailPlacementMode === "target" && cfg.tailStyle && cfg.tailStyle !== "none");

        // Case 1: Existing Precomp Selected & Make Precomp is STILL ON -> Fast In-Place Update!
        if (ctx.mode === "precomp" && cfg.makePrecomp) {
            var pLayer = ctx.precompLayer;
            var pItem  = ctx.precompItem;
            var innerText = ctx.textLayer;

            cleanupTextAnimationArtifacts(innerText, ctx.balloonLayer);

            var pPos1  = getLayerPositionValue(pLayer);
            var pScP1  = getScaleProp(pLayer);
            var pSc1   = (pScP1 && pScP1.value) ? pScP1.value : [100, 100, 100];
            var pRotP1 = getRotationProp(pLayer);
            var pRot1  = pRotP1 ? (Number(pRotP1.value) || 0) : 0;

            var existingEnv = readLayerStateEffect(pLayer) || readLayerStateEffect(innerText) || {};
            var origRec = existingEnv.orig;
            if (!origRec) {
                // Reconstruct outer-comp original state from pLayer (NEVER from innerText's precomp-local [preW/2, preH/2]!)
                origRec = capturePristineTextState(innerText);
                var inApP = getAnchorProp(innerText);
                var inAp = (inApP && inApP.value) ? inApP.value : [0, 0, 0];
                var sx1 = (pSc1[0] !== undefined ? pSc1[0] : 100) / 100.0;
                var sy1 = (pSc1[1] !== undefined ? pSc1[1] : 100) / 100.0;
                var rad1 = pRot1 * (Math.PI / 180.0);
                var dx1 = (inAp[0] || 0) * sx1;
                var dy1 = (inAp[1] || 0) * sy1;
                origRec.anchorPoint = [0, 0, 0];
                origRec.position = [
                    pPos1[0] - (dx1 * Math.cos(rad1) - dy1 * Math.sin(rad1)),
                    pPos1[1] - (dx1 * Math.sin(rad1) + dy1 * Math.cos(rad1)),
                    pPos1[2] || 0
                ];
                origRec.scale = [pSc1[0] !== undefined ? pSc1[0] : 100, pSc1[1] !== undefined ? pSc1[1] : 100, pSc1.length > 2 ? pSc1[2] : 100];
                origRec.rotation = pRot1;
                origRec.threeDLayer = Boolean(pLayer.threeDLayer);
                origRec.parentName = (pLayer.parent && pLayer.parent.name) ? pLayer.parent.name : "";
            }
            var hexCode = trimStr(pItem.name.replace(/^comic balloon\s+/i, "")) || existingEnv.precompHex || preferredHex || generateHexId(4);

            var centered = centerTextAnchorZeroShift(pItem, innerText);
            var lineSpecsPre = (cfg.geometry === "bubble_lines" || cfg.geometry === "blocky") ? measureTextLineBoxes(pItem, innerText, centered.bounds) : null;

            var targetLocalPre = null;
            var pLayerTok1 = "[CB_PL_" + generateHexId(6) + "]";
            try { pLayer.comment = (pLayer.comment || "") + pLayerTok1; } catch (ePLT) { pLayerTok1 = ""; }

            if (wantsTargetGuide) {
                var guide1 = findTargetGuideLayer(comp, hexCode);
                if (!guide1) {
                    var defCfg1 = cloneObject(cfg);
                    defCfg1.tailPlacementMode = "perimeter";
                    var defGeo1 = computeBalloonAndTail(centered.bounds.width, centered.bounds.height, defCfg1, lineSpecsPre, null);
                    var defWorld1 = balloonLocalToWorldPoint(defGeo1.pTip, pPos1, pSc1, pRot1);
                    guide1 = ensureTargetGuideLayer(comp, hexCode, defWorld1, pLayer);
                } else {
                    ensureTargetGuideLayer(comp, hexCode, [0, 0], pLayer);
                }
                if (guide1) {
                    var gPos1 = getLayerPositionValue(guide1);
                    targetLocalPre = worldPointToBalloonLocal(gPos1, pPos1, pSc1, pRot1);
                }
            } else {
                removeTargetGuideLayer(comp, hexCode);
            }

            if (pLayerTok1) {
                pLayer = findLayerByCommentToken(comp, pLayerTok1) || pLayer;
                stripCommentToken(pLayer, pLayerTok1);
            }

            var geo = computeBalloonAndTail(centered.bounds.width, centered.bounds.height, cfg, lineSpecsPre, targetLocalPre);

            var halfW = Math.max(20, Math.ceil(Math.max(Math.abs(geo.bounds.minX), Math.abs(geo.bounds.maxX))));
            var halfH = Math.max(20, Math.ceil(Math.max(Math.abs(geo.bounds.minY), Math.abs(geo.bounds.maxY))));
            var newW = halfW * 2;
            var newH = halfH * 2;

            pItem.width = newW;
            pItem.height = newH;

            setLayerPositionSafe(innerText, newW / 2, newH / 2, 0);
            setLayerScaleSafe(innerText, 100, 100, 100);
            setLayerRotationSafe(innerText, 0);

            var rebuiltBalloon = createOrRebuildBalloonLayer(pItem, innerText, ctx.balloonLayer, geo, cfg);

            try { if (pLayer.canSetCollapseTransformation) pLayer.collapseTransformation = true; } catch (eCT1) {}
            setLayerAnchorSafe(pLayer, newW / 2, newH / 2, 0);

            applyInOutAnimationRig(pItem, innerText, rebuiltBalloon, geo, centered.bounds, cfg, pLayer, comp.name, hexCode);

            var envUpdate = { version: 2, precompHex: hexCode, orig: origRec, config: cfg };
            writeLayerStateEffect(innerText, envUpdate);
            writeLayerStateEffect(pLayer, envUpdate);

            if (pItem._notify) pItem._notify();
            if (comp._notify) comp._notify();

            return { precompName: pItem.name, precompHex: hexCode, isUpdate: true, mode: "precomp" };
        }

        // Case 2: Existing Precomp Selected, but user unchecked Make Precomp -> Unpack first!
        var targetText = ctx.textLayer;
        var targetBalloon = ctx.balloonLayer;
        var priorEnv = null;

        if (ctx.mode === "precomp" && !cfg.makePrecomp) {
            priorEnv = readLayerStateEffect(ctx.precompLayer) || readLayerStateEffect(ctx.textLayer);
            var unpacked = unpackPrecompToParentComp(comp, ctx.precompLayer, ctx.precompItem, true);
            targetText = unpacked.textLayer;
            targetBalloon = unpacked.balloonLayer;
        } else {
            priorEnv = readLayerStateEffect(targetText);
        }

        if (!targetText) {
            throw new Error("Could not locate target text layer.");
        }

        cleanupTextAnimationArtifacts(targetText, targetBalloon);

        var isUpdateRun = Boolean(priorEnv && priorEnv.orig);
        var origState = isUpdateRun ? priorEnv.orig : capturePristineTextState(targetText);
        var activeHex = (priorEnv && priorEnv.precompHex) ? priorEnv.precompHex : (preferredHex || generateHexId(4));
        var precompName = "";
        if (cfg.makePrecomp) {
            precompName = generateUniquePrecompName(activeHex);
            activeHex = trimStr(precompName.replace(/^comic balloon\s+/i, "")) || activeHex;
        }

        // Center Anchor Point of Text Layer (Zero-Shift)
        var cInfo = centerTextAnchorZeroShift(comp, targetText);

        var outerPos   = getLayerPositionValue(targetText);
        var outerScP   = getScaleProp(targetText);
        var outerScale = (outerScP && outerScP.value) ? [outerScP.value[0] !== undefined ? outerScP.value[0] : 100, outerScP.value[1] !== undefined ? outerScP.value[1] : 100, outerScP.value.length > 2 ? outerScP.value[2] : 100] : [100, 100, 100];
        var outerRotP  = getRotationProp(targetText);
        var outerRot   = outerRotP ? (Number(outerRotP.value) || 0) : 0;
        var outerParent = targetText.parent;
        var outerParentName = (outerParent && outerParent.name) ? outerParent.name : "";
        var outer3D    = Boolean(targetText.threeDLayer);

        // Build Balloon + Tail Geometry & linked child Shape Layer
        var lineSpecsMain = (cfg.geometry === "bubble_lines" || cfg.geometry === "blocky") ? measureTextLineBoxes(comp, targetText, cInfo.bounds) : null;
        var targetLocalMain = null;
        var activeGuideLayer = null;

        var tTokM = "[CB_TT_" + generateHexId(6) + "]";
        try { targetText.comment = (targetText.comment || "") + tTokM; } catch (eTTM) { tTokM = ""; }

        if (wantsTargetGuide) {
            activeGuideLayer = findTargetGuideLayer(comp, activeHex);
            if (!activeGuideLayer) {
                var defCfgM = cloneObject(cfg);
                defCfgM.tailPlacementMode = "perimeter";
                var defGeoM = computeBalloonAndTail(cInfo.bounds.width, cInfo.bounds.height, defCfgM, lineSpecsMain, null);
                var defWorldM = balloonLocalToWorldPoint(defGeoM.pTip, outerPos, outerScale, outerRot);
                activeGuideLayer = ensureTargetGuideLayer(comp, activeHex, defWorldM, targetText);
            } else {
                activeGuideLayer = ensureTargetGuideLayer(comp, activeHex, [0, 0], targetText);
            }
            if (activeGuideLayer) {
                var gPosM = getLayerPositionValue(activeGuideLayer);
                targetLocalMain = worldPointToBalloonLocal(gPosM, outerPos, outerScale, outerRot);
            }
        } else {
            removeTargetGuideLayer(comp, activeHex);
        }

        if (tTokM) {
            targetText = findLayerByCommentToken(comp, tTokM) || targetText;
            stripCommentToken(targetText, tTokM);
            targetBalloon = findChildBalloonForText(comp, targetText) || targetBalloon;
        }

        var geoData = computeBalloonAndTail(cInfo.bounds.width, cInfo.bounds.height, cfg, lineSpecsMain, targetLocalMain);
        targetBalloon = createOrRebuildBalloonLayer(comp, targetText, targetBalloon, geoData, cfg);

        var env = { version: 2, precompHex: activeHex, orig: origState, config: cfg };
        writeLayerStateEffect(targetText, env);

        // If Make Precomp is OFF, rig timing/animation directly in current comp
        if (!cfg.makePrecomp) {
            applyInOutAnimationRig(comp, targetText, targetBalloon, geoData, cInfo.bounds, cfg, null, "", activeHex);
            activeGuideLayer = wantsTargetGuide ? findTargetGuideLayer(comp, activeHex) : null;
            if (activeGuideLayer) {
                try { activeGuideLayer.moveBefore(targetText); } catch (eGMvT) {}
            }
            try {
                var cLen = getCompLayerCount(comp);
                for (var s = 1; s <= cLen; s++) getCompLayerAt(comp, s).selected = false;
                targetText.selected = true;
            } catch (eSel) {}
            if (comp._notify) comp._notify();
            return { precompName: null, precompHex: activeHex, isUpdate: isUpdateRun, mode: "text" };
        }

        // Case 3: Precompose Text + Child Balloon (+ any Emoji / Highlight children) into "comic balloon <HEX>"
        var halfCW = Math.max(20, Math.ceil(Math.max(Math.abs(geoData.bounds.minX), Math.abs(geoData.bounds.maxX))));
        var halfCH = Math.max(20, Math.ceil(Math.max(Math.abs(geoData.bounds.minY), Math.abs(geoData.bounds.maxY))));
        var preW = halfCW * 2;
        var preH = halfCH * 2;

        var sibGroup = collectSiblingChildren(comp, targetText);
        var indicesToPrecomp = [];
        var si;
        for (si = 0; si < sibGroup.above.length; si++) indicesToPrecomp.push(sibGroup.above[si].index);
        indicesToPrecomp.push(targetText.index);
        for (si = 0; si < sibGroup.below.length; si++) indicesToPrecomp.push(sibGroup.below[si].index);
        indicesToPrecomp.push(targetBalloon.index);
        indicesToPrecomp.sort(function (a, b) { return a - b; });

        // Tag first non-precomped layer below our group so we can restore exact stacking slot after precompose()
        var precompBelowTok = "";
        var totalBeforePre = getCompLayerCount(comp);
        for (si = indicesToPrecomp[0] + 1; si <= totalBeforePre; si++) {
            var inSet = false;
            for (var ii = 0; ii < indicesToPrecomp.length; ii++) {
                if (indicesToPrecomp[ii] === si) { inSet = true; break; }
            }
            if (!inSet) {
                var lBelow = getCompLayerAt(comp, si);
                if (lBelow) {
                    precompBelowTok = "[CB_PBLW_" + generateHexId(6) + "]";
                    try { lBelow.comment = (lBelow.comment || "") + precompBelowTok; } catch (ePBT) { precompBelowTok = ""; }
                    break;
                }
            }
        }

        var actualHex = activeHex;
        env.precompHex = actualHex;

        var precompItem = comp.layers.precompose(indicesToPrecomp, precompName, true);
        precompItem.width = preW;
        precompItem.height = preH;

        // Inside precompItem: place centered textLayer at [preW/2, preH/2] with neutral local scale/rot
        // (Note: innerBln is parented to innerTxt with Position = innerTxt.AnchorPoint, so it automatically moves with innerTxt!)
        var innerTxt = null;
        var innerBln = null;
        var innerCnt = getCompLayerCount(precompItem);
        for (si = 1; si <= innerCnt; si++) {
            var cand = getCompLayerAt(precompItem, si);
            if (!innerTxt && isTextLayer(cand)) innerTxt = cand;
            if (!innerBln && isComicBalloonShapeLayer(cand)) innerBln = cand;
        }
        if (innerTxt) {
            try { innerTxt.threeDLayer = false; } catch (eI3) {}
            setLayerPositionSafe(innerTxt, preW / 2, preH / 2, 0);
            setLayerScaleSafe(innerTxt, 100, 100, 100);
            setLayerRotationSafe(innerTxt, 0);
            writeLayerStateEffect(innerTxt, env);
        }
        for (si = 1; si <= innerCnt; si++) {
            var ch = getCompLayerAt(precompItem, si);
            if (ch && ch !== innerTxt) {
                try { ch.threeDLayer = false; } catch (eCh3) {}
            }
        }

        // Locate the true precompLayer by name / source FIRST (in native AE, precompose() places it at index 1, NOT insertSlot!)
        var precompLayer = comp.layers.byName(precompName);
        if (!precompLayer) {
            var pcScanCnt = getCompLayerCount(comp);
            for (si = 1; si <= pcScanCnt; si++) {
                var pcCand = getCompLayerAt(comp, si);
                if (pcCand && (pcCand.source === precompItem || pcCand.name === precompName)) {
                    precompLayer = pcCand;
                    break;
                }
            }
        }

        if (precompBelowTok) {
            var liveBelow = findLayerByCommentToken(comp, precompBelowTok);
            if (liveBelow) {
                if (precompLayer && precompLayer !== liveBelow) {
                    try { precompLayer.moveBefore(liveBelow); } catch (eMvPB) {}
                }
                stripCommentToken(liveBelow, precompBelowTok);
                precompLayer = comp.layers.byName(precompName) || precompLayer;
            }
        } else if (precompLayer && indicesToPrecomp[0] > 1) {
            // Precomped layers were at the bottom of the comp below other layers (e.g. Tail Target Null)
            try { precompLayer.moveToEnd(); } catch (eMvEnd) {}
            precompLayer = comp.layers.byName(precompName) || precompLayer;
        }

        if (precompLayer) {
            try { precompLayer.threeDLayer = outer3D; } catch (eP3) {}
            try { if (precompLayer.canSetCollapseTransformation) precompLayer.collapseTransformation = true; } catch (eCT) {}
            // Set parent BEFORE setting Position/Scale/Rotation so outerPos/outerRot are applied in parent space!
            if (outerParentName) {
                var parCnt = getCompLayerCount(comp);
                for (si = 1; si <= parCnt; si++) {
                    var parCand = getCompLayerAt(comp, si);
                    if (parCand && parCand !== precompLayer && parCand.name === outerParentName) {
                        try { precompLayer.parent = parCand; } catch (ePP) {}
                        break;
                    }
                }
            } else {
                try { precompLayer.parent = null; } catch (ePP0) {}
            }
            setLayerAnchorSafe(precompLayer, preW / 2, preH / 2, 0);
            setLayerPositionSafe(precompLayer, outerPos[0], outerPos[1], outerPos[2] || 0);
            setLayerScaleSafe(precompLayer, outerScale[0], outerScale[1], outerScale[2] || 100);
            setLayerRotationSafe(precompLayer, outerRot);
            writeLayerStateEffect(precompLayer, env);

            activeGuideLayer = wantsTargetGuide ? findTargetGuideLayer(comp, actualHex) : null;
            if (activeGuideLayer) {
                try { activeGuideLayer.moveBefore(precompLayer); } catch (eGMvP) {}
                precompLayer = comp.layers.byName(precompName) || precompLayer;
            }

            if (innerTxt && innerBln) {
                applyInOutAnimationRig(precompItem, innerTxt, innerBln, geoData, cInfo.bounds, cfg, precompLayer, comp.name, actualHex);
            }

            try {
                var tot = getCompLayerCount(comp);
                for (si = 1; si <= tot; si++) getCompLayerAt(comp, si).selected = false;
                precompLayer.selected = true;
            } catch (eSel2) {}
        }

        if (precompItem._notify) precompItem._notify();
        if (comp._notify) comp._notify();

        return { precompName: precompName, precompHex: actualHex, isUpdate: isUpdateRun, mode: "precomp" };
    }

    /**
     * Reverses the entire Comic Balloon process:
     *   - Unpacks precomposition if precomposed
     *   - Removes the Balloon layer, Target Guide Layer & animation artifacts
     *   - Re-acquires the live unpacked Text Layer AFTER all layer removals so native AE never invalidates it
     *   - Restores original text box, content, position, anchor point, scale, and rotation from Effects
     */
    function executeRemoveAndReverse() {
        var ctx = resolveTargetContext(true);
        if (!ctx || ctx.mode === "none") {
            throw new Error("No Comic Balloon or Text Layer found to revert.");
        }

        var comp = ctx.comp;
        var textLayer = null;
        var env = null;
        var remHex = "";
        var restoreTok = "[CB_RESTORE_" + generateHexId(6) + "]";

        if (ctx.mode === "precomp") {
            var pLayR = ctx.precompLayer;
            var inTxtR = ctx.textLayer;
            env = readLayerStateEffect(pLayR) || readLayerStateEffect(inTxtR);

            // If reverting an older precomp where env.orig was missing or held precomp-local [preW/2, preH/2],
            // reconstruct accurate main-comp transform from pLayR BEFORE unpacking!
            if (!env || !env.orig) {
                var pPosR = getLayerPositionValue(pLayR);
                var pScPR = getScaleProp(pLayR);
                var pScR  = (pScPR && pScPR.value) ? pScPR.value : [100, 100, 100];
                var pRotPR = getRotationProp(pLayR);
                var pRotR = pRotPR ? (Number(pRotPR.value) || 0) : 0;
                var inApPR = getAnchorProp(inTxtR);
                var inApR = (inApPR && inApPR.value) ? inApPR.value : [0, 0, 0];
                var sxR = (pScR[0] !== undefined ? pScR[0] : 100) / 100.0;
                var syR = (pScR[1] !== undefined ? pScR[1] : 100) / 100.0;
                var radR = pRotR * (Math.PI / 180.0);
                var dxR = (inApR[0] || 0) * sxR;
                var dyR = (inApR[1] || 0) * syR;
                var fallbackOrig = capturePristineTextState(inTxtR);
                fallbackOrig.anchorPoint = [0, 0, 0];
                fallbackOrig.position = [
                    pPosR[0] - (dxR * Math.cos(radR) - dyR * Math.sin(radR)),
                    pPosR[1] - (dxR * Math.sin(radR) + dyR * Math.cos(radR)),
                    pPosR[2] || 0
                ];
                fallbackOrig.scale = [pScR[0] !== undefined ? pScR[0] : 100, pScR[1] !== undefined ? pScR[1] : 100, pScR.length > 2 ? pScR[2] : 100];
                fallbackOrig.rotation = pRotR;
                fallbackOrig.threeDLayer = Boolean(pLayR.threeDLayer);
                fallbackOrig.parentName = (pLayR.parent && pLayR.parent.name) ? pLayR.parent.name : "";
                env = { version: 2, orig: fallbackOrig };
            }

            remHex = trimStr(ctx.precompItem.name.replace(/^comic balloon\s+/i, "")) || ((env && env.precompHex) ? env.precompHex : "");
            var unpacked = unpackPrecompToParentComp(comp, ctx.precompLayer, ctx.precompItem, false);
            textLayer = unpacked.textLayer;
            if (textLayer) {
                try { textLayer.comment = (textLayer.comment || "") + restoreTok; } catch (eRTk1) {}
            }
        } else {
            textLayer = ctx.textLayer;
            env = readLayerStateEffect(textLayer);
            remHex = (env && env.precompHex) ? env.precompHex : "";
            if (textLayer) {
                try { textLayer.comment = (textLayer.comment || "") + restoreTok; } catch (eRTk2) {}
            }
            cleanupTextAnimationArtifacts(textLayer, ctx.balloonLayer);
            if (ctx.balloonLayer) {
                try { ctx.balloonLayer.remove(); } catch (eRB) {}
            }
            textLayer = findLayerByCommentToken(comp, restoreTok) || textLayer;
            // Remove any extra child balloon layers attached to textLayer
            var extraB = findChildBalloonForText(comp, textLayer);
            while (extraB) {
                try { extraB.remove(); } catch (eEB) { break; }
                textLayer = findLayerByCommentToken(comp, restoreTok) || textLayer;
                extraB = findChildBalloonForText(comp, textLayer);
            }
        }

        // Remove Target Null Layer BEFORE re-acquiring live textLayer so index shifts never invalidate textLayer!
        removeTargetGuideLayer(comp, remHex);

        textLayer = findLayerByCommentToken(comp, restoreTok) || textLayer;
        if (textLayer) {
            stripCommentToken(textLayer, restoreTok);
            if (env && env.orig) {
                restoreTextLayerFromOrigState(comp, textLayer, env.orig);
            } else {
                cleanupTextAnimationArtifacts(textLayer, null);
                removeStateEffectsFromLayer(textLayer);
            }
            try {
                var tot = getCompLayerCount(comp);
                for (var i = 1; i <= tot; i++) getCompLayerAt(comp, i).selected = false;
                textLayer.selected = true;
            } catch (eS) {}
        }

        if (comp._notify) comp._notify();
        return true;
    }

    // -------------------------------------------------------------------------
    // 9. Color Picker Helper (Native AE $.colorPicker + Web Simulator Picker)
    // -------------------------------------------------------------------------
    function createColorPickerRow(parent, labelStr, defaultHex, onColorChanged, labelW) {
        var grp = parent.add("group");
        grp.orientation = "row";
        grp.alignment = ["fill", "center"];
        grp.alignChildren = ["left", "center"];
        grp.spacing = 5;

        var lbl = grp.add("statictext", undefined, labelStr);
        lbl.preferredSize = [labelW || 72, -1];

        var btnSwatch = grp.add("button", undefined, "");
        btnSwatch.preferredSize = [28, 20];
        btnSwatch.helpTip = "Click to open color picker";

        var txtHex = grp.add("edittext", undefined, defaultHex);
        txtHex.preferredSize = [64, 20];
        txtHex.characters = 7;

        var picker = {
            group: grp,
            label: lbl,
            swatch: btnSwatch,
            edittext: txtHex,
            value: defaultHex,
            setColor: null
        };

        btnSwatch.onDraw = function () {
            try {
                var g = this.graphics;
                var rgb = hexToRgb(picker.value);
                var brush = g.newBrush(g.BrushType.SOLID_COLOR, [rgb[0], rgb[1], rgb[2], 1.0]);
                var pen = g.newPen(g.PenType.SOLID_COLOR, [0.55, 0.55, 0.55, 1.0], 1);
                g.newPath();
                g.rectPath(0, 0, this.size ? this.size[0] : 28, this.size ? this.size[1] : 20);
                g.fillPath(brush);
                g.strokePath(pen);
            } catch (e) {}
        };

        function setColor(hexStr, fireCallback) {
            if (!hexStr) return;
            var clean = trimStr(hexStr).toUpperCase();
            if (clean.charAt(0) !== "#") clean = "#" + clean;
            if (!/^#[0-9A-F]{6}$/.test(clean)) return;

            picker.value = clean;
            txtHex.text = clean;

            try { if (btnSwatch.notify) btnSwatch.notify("onDraw"); } catch (eN) {}
            try {
                // Trigger background color in AE_JS_builder
                btnSwatch.graphics.newBrush(btnSwatch.graphics.BrushType.SOLID_COLOR, hexToRgb(clean));
            } catch (eG) {}
            if (btnSwatch.domElement) {
                btnSwatch.domElement.style.backgroundColor = clean;
                btnSwatch.domElement.style.border = "1px solid #888";
            }
            if (fireCallback && typeof onColorChanged === "function") {
                onColorChanged(clean);
            }
        }
        picker.setColor = setColor;

        btnSwatch.onClick = function () {
            var cur = picker.value || "#FFFFFF";
            if (typeof window !== "undefined" && typeof window.openWindowsColorPicker === "function") {
                window.openWindowsColorPicker(cur, function (picked) {
                    setColor(picked, true);
                });
                return;
            }
            if (typeof $.colorPicker === "function") {
                var res = $.colorPicker(parseInt(cur.replace("#", ""), 16));
                if (res !== -1 && res !== undefined && res !== null) {
                    var hs = Number(res).toString(16);
                    while (hs.length < 6) hs = "0" + hs;
                    setColor("#" + hs, true);
                }
            }
        };

        txtHex.onChange = function () {
            var v = trimStr(txtHex.text).toUpperCase();
            if (v.charAt(0) !== "#") v = "#" + v;
            if (/^#[0-9A-F]{6}$/.test(v)) {
                setColor(v, true);
            } else {
                txtHex.text = picker.value;
            }
        };

        setColor(defaultHex, false);
        return picker;
    }

    function createSliderRow(parent, labelStr, defVal, minVal, maxVal, unitStr, onValueChanged, decimals, fixedDecimals) {
        var dec = (typeof decimals === "number" && decimals > 0) ? decimals : 0;
        var factor = (dec > 0) ? Math.pow(10, dec) : 1;
        var stepVal = (dec > 0) ? (1 / factor) : 1;

        function fmtNum(val) {
            var r = Math.round(val * factor) / factor;
            if (dec > 0 && fixedDecimals) return r.toFixed(dec);
            return String(r);
        }

        var grp = parent.add("group");
        grp.orientation = "row";
        grp.alignment = ["fill", "center"];
        grp.alignChildren = ["left", "center"];
        grp.spacing = 4;

        var lbl = grp.add("statictext", undefined, labelStr);
        lbl.preferredSize = [84, -1];

        var sld = grp.add("slider", undefined, defVal, minVal, maxVal);
        sld.minvalue = minVal;
        sld.maxvalue = maxVal;
        sld.stepdelta = stepVal;
        sld.value = defVal;
        sld.alignment = ["fill", "center"];
        sld.preferredSize = [48, -1];

        var txt = grp.add("edittext", undefined, fmtNum(defVal));
        txt.preferredSize = [36, 20];

        var uLbl = grp.add("statictext", undefined, unitStr || "");
        uLbl.preferredSize = [12, -1];

        function syncDomStep() {
            if (sld.domElement && sld.domElement.step !== String(stepVal)) {
                sld.domElement.step = String(stepVal);
            }
        }

        function setVal(v, notify) {
            syncDomStep();
            var clamped = clampNum(v, minVal, maxVal, defVal);
            var rounded = Math.round(clamped * factor) / factor;
            sld.value = rounded;
            txt.text = fmtNum(rounded);
            if (notify && typeof onValueChanged === "function") onValueChanged(rounded);
        }

        sld.onChanging = sld.onChange = function () {
            syncDomStep();
            var clamped = clampNum(sld.value, minVal, maxVal, defVal);
            var r = Math.round(clamped * factor) / factor;
            txt.text = fmtNum(r);
            if (typeof onValueChanged === "function") onValueChanged(r);
        };

        txt.onChange = function () {
            setVal(txt.text, true);
        };

        return {
            group: grp,
            label: lbl,
            slider: sld,
            edittext: txt,
            unitLabel: uLbl,
            syncDomStep: syncDomStep,
            getValue: function () {
                var c = clampNum(txt.text, minVal, maxVal, defVal);
                return Math.round(c * factor) / factor;
            },
            setValue: setVal
        };
    }

    function createToggleSliderRow(parent, labelStr, defEnabled, defVal, minVal, maxVal, unitStr, onValueChanged, decimals, fixedDecimals) {
        var dec = (typeof decimals === "number" && decimals > 0) ? decimals : 0;
        var factor = (dec > 0) ? Math.pow(10, dec) : 1;
        var stepVal = (dec > 0) ? (1 / factor) : 1;

        function fmtNum(val) {
            var r = Math.round(val * factor) / factor;
            if (dec > 0 && fixedDecimals) return r.toFixed(dec);
            return String(r);
        }

        var grp = parent.add("group");
        grp.orientation = "row";
        grp.alignment = ["fill", "center"];
        grp.alignChildren = ["left", "center"];
        grp.spacing = 4;

        var chk = grp.add("checkbox", undefined, labelStr);
        chk.preferredSize = [76, -1];
        chk.value = Boolean(defEnabled);

        var sld = grp.add("slider", undefined, defVal, minVal, maxVal);
        sld.minvalue = minVal;
        sld.maxvalue = maxVal;
        sld.stepdelta = stepVal;
        sld.value = defVal;
        sld.alignment = ["fill", "center"];
        sld.preferredSize = [48, -1];

        var txt = grp.add("edittext", undefined, fmtNum(defVal));
        txt.preferredSize = [36, 20];

        var uLbl = grp.add("statictext", undefined, unitStr || "");
        uLbl.preferredSize = [12, -1];

        function syncDomStep() {
            if (sld.domElement && sld.domElement.step !== String(stepVal)) {
                sld.domElement.step = String(stepVal);
            }
        }

        function syncEnabledState() {
            var en = Boolean(chk.value);
            sld.enabled = en;
            txt.enabled = en;
            if (uLbl) uLbl.enabled = en;
        }

        function setVal(v, notify) {
            syncDomStep();
            var clamped = clampNum(v, minVal, maxVal, defVal);
            var rounded = Math.round(clamped * factor) / factor;
            sld.value = rounded;
            txt.text = fmtNum(rounded);
            if (notify && typeof onValueChanged === "function") onValueChanged(rounded);
        }

        chk.onClick = function () {
            syncEnabledState();
            if (typeof onValueChanged === "function") onValueChanged(sld.value);
        };

        sld.onChanging = sld.onChange = function () {
            syncDomStep();
            var clamped = clampNum(sld.value, minVal, maxVal, defVal);
            var r = Math.round(clamped * factor) / factor;
            txt.text = fmtNum(r);
            if (typeof onValueChanged === "function") onValueChanged(r);
        };

        txt.onChange = function () {
            setVal(txt.text, true);
        };

        syncEnabledState();

        return {
            group: grp,
            checkbox: chk,
            label: chk,
            slider: sld,
            edittext: txt,
            unitLabel: uLbl,
            isToggleSlider: true,
            syncDomStep: syncDomStep,
            isEnabled: function () { return Boolean(chk.value); },
            setEnabled: function (en, notify) {
                chk.value = Boolean(en);
                syncEnabledState();
                if (notify && typeof onValueChanged === "function") onValueChanged(sld.value);
            },
            getValue: function () {
                var c = clampNum(txt.text, minVal, maxVal, defVal);
                return Math.round(c * factor) / factor;
            },
            setValue: setVal
        };
    }

    // -------------------------------------------------------------------------
    // 10. Ground-Up ScriptUI Interface Construction (Responsive 2-Column Sliders)
    //     Layout Order:
    //       1. Presets (Very Top: Dropdown + Store, Rename, Delete, Open, Download)
    //       2. Tabs: [ Balloon ]  [ Tail ]  [ Appearance ]  [ In / Out ]
    //       3. Bottom: Precomp Option + [ Build / Update ] + [ Remove Balloon ]
    // -------------------------------------------------------------------------
    function buildUI(thisObj) {
        var win = (thisObj instanceof Panel)
            ? thisObj
            : new Window("palette", SCRIPT_NAME + " " + SCRIPT_VERSION, undefined, { resizeable: true });

        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 5;
        win.margins = 7;

        var pendingHex = generateHexId(4);

        // Responsive 2-column <-> 1-column registry
        var TWO_COL_BREAKPOINT = 445;
        var responsivePairs = [];
        var responsiveSliders = [];

        function createTwoColRow(parent, minW) {
            var rowGrp = parent.add("group");
            rowGrp.orientation = "row";
            rowGrp.alignment = ["fill", "top"];
            rowGrp.alignChildren = ["fill", "center"];
            rowGrp.spacing = 8;
            responsivePairs.push({
                group: rowGrp,
                minWidth: (typeof minW === "number" && minW > 0) ? minW : TWO_COL_BREAKPOINT,
                lastTwoCol: null
            });
            return rowGrp;
        }

        function regSlider(ctrl) {
            responsiveSliders.push(ctrl);
            return ctrl;
        }

        // =====================================================================
        // TOP: PRESETS MANAGER + SELECTION / LIVE DEMO BAR
        // =====================================================================
        var pnlPresets = win.add("panel", undefined, "Presets");
        pnlPresets.orientation = "column";
        pnlPresets.alignChildren = ["fill", "top"];
        pnlPresets.spacing = 4;
        pnlPresets.margins = [7, 9, 7, 6];

        var grpPresetSel = pnlPresets.add("group");
        grpPresetSel.orientation = "row";
        grpPresetSel.alignment = ["fill", "top"];
        grpPresetSel.spacing = 6;

        var lblPreset = grpPresetSel.add("statictext", undefined, "Preset:");
        lblPreset.preferredSize = [42, -1];

        var ddPreset = grpPresetSel.add("dropdownlist", undefined, []);
        ddPreset.alignment = ["fill", "center"];

        var grpPresetBtns = pnlPresets.add("group");
        grpPresetBtns.orientation = "row";
        grpPresetBtns.alignment = ["fill", "top"];
        grpPresetBtns.spacing = 4;

        var btnStorePreset    = grpPresetBtns.add("button", undefined, "Store");
        var btnRenamePreset   = grpPresetBtns.add("button", undefined, "Rename");
        var btnDeletePreset   = grpPresetBtns.add("button", undefined, "Delete");
        var btnOpenPreset     = grpPresetBtns.add("button", undefined, "Open");
        var btnDownloadPreset = grpPresetBtns.add("button", undefined, "Download");

        btnStorePreset.alignment    = ["fill", "center"];
        btnRenamePreset.alignment   = ["fill", "center"];
        btnDeletePreset.alignment   = ["fill", "center"];
        btnOpenPreset.alignment     = ["fill", "center"];
        btnDownloadPreset.alignment = ["fill", "center"];

        btnStorePreset.preferredSize    = [-1, 22];
        btnRenamePreset.preferredSize   = [-1, 22];
        btnDeletePreset.preferredSize   = [-1, 22];
        btnOpenPreset.preferredSize     = [-1, 22];
        btnDownloadPreset.preferredSize = [-1, 22];

        btnStorePreset.helpTip    = "Save current settings as a new or existing preset";
        btnRenamePreset.helpTip   = "Rename the selected preset";
        btnDeletePreset.helpTip   = "Delete the selected preset";
        btnOpenPreset.helpTip     = "Open / import preset(s) from a .json file";
        btnDownloadPreset.helpTip = "Download / export the selected preset as a .json file";

        // Active Target Layer Bar
        var grpTargetBar = win.add("group");
        grpTargetBar.orientation = "row";
        grpTargetBar.alignment = ["fill", "top"];
        grpTargetBar.spacing = 6;

        var lblTargetLayer = grpTargetBar.add("statictext", undefined, "Target: Scanning active composition...");
        lblTargetLayer.alignment = ["fill", "center"];

        var btnRefresh = grpTargetBar.add("button", undefined, "Refresh");
        btnRefresh.preferredSize = [56, 20];

        var btnLiveDemo = grpTargetBar.add("button", undefined, "Live Demo");
        btnLiveDemo.preferredSize = [68, 20];
        btnLiveDemo.helpTip = LIVE_DEMO_URL;
        btnLiveDemo.onClick = function () { openExternalUrl(LIVE_DEMO_URL); };

        // =====================================================================
        // MIDDLE: TABS (1. Balloon | 2. Tail | 3. Appearance | 4. In / Out)
        // =====================================================================
        var tabs = win.add("tabbedpanel");
        tabs.alignment = ["fill", "fill"];

        // ---------------------------------------------------------------------
        // TAB 1: BALLOON (Geometry, Universal Wobbly & Exterior Padding)
        // ---------------------------------------------------------------------
        var tabBalloon = tabs.add("tab", undefined, "Balloon");
        tabBalloon.orientation = "column";
        tabBalloon.alignChildren = ["fill", "top"];
        tabBalloon.spacing = 5;
        tabBalloon.margins = 6;

        var pnlGeom = tabBalloon.add("panel", undefined, "Balloon Geometry");
        pnlGeom.orientation = "column";
        pnlGeom.alignChildren = ["fill", "top"];
        pnlGeom.spacing = 4;
        pnlGeom.margins = [7, 9, 7, 6];

        var pairShapeCorner = createTwoColRow(pnlGeom);
        var grpGeomRow = pairShapeCorner.add("group");
        grpGeomRow.orientation = "row";
        grpGeomRow.alignment = ["fill", "center"];
        grpGeomRow.spacing = 5;
        var lblGeom = grpGeomRow.add("statictext", undefined, "Shape:");
        lblGeom.preferredSize = [42, -1];
        var ddGeometry = grpGeomRow.add("dropdownlist", undefined, GEOMETRY_LABELS);
        ddGeometry.alignment = ["fill", "center"];
        ddGeometry.selection = 1;

        var suppressGeomAutoDefaults = false;
        var lastManualGeomKey = "rounded";

        var ctrlCornerRadius   = regSlider(createSliderRow(pairShapeCorner, "Corner Radius:", 28, 0, 150, "px", refreshPreviewCanvas));

        var pairElectric       = createTwoColRow(pnlGeom);
        var ctrlElectricPoint  = regSlider(createSliderRow(pairElectric, "Electric Point:", 58,  10, 150, "%", refreshPreviewCanvas));
        var ctrlElectricSkew   = regSlider(createSliderRow(pairElectric, "Electric Skew:", -22, -75,  75, "%", refreshPreviewCanvas));

        var pairCloud          = createTwoColRow(pnlGeom);
        var ctrlCloudPuffs     = regSlider(createSliderRow(pairCloud, "Cloud Puffs:",       12,   6,  30, "",  refreshPreviewCanvas));
        var ctrlCloudDepth     = regSlider(createSliderRow(pairCloud, "Puff Depth:",        42,  10, 120, "%", refreshPreviewCanvas));
        var ctrlCloudWidthRand = regSlider(createSliderRow(pnlGeom,   "Puff Width Rand:",    0,   0, 100, "%", refreshPreviewCanvas));

        var pairBurst          = createTwoColRow(pnlGeom);
        var ctrlSpikeCount     = regSlider(createSliderRow(pairBurst, "Burst Spikes:",      18,   6,  40, "",  refreshPreviewCanvas));
        var ctrlSpikeDepth     = regSlider(createSliderRow(pairBurst, "Spike Depth:",       85,  15, 220, "%", refreshPreviewCanvas));
        var ctrlSpikeWidthRand = regSlider(createSliderRow(pnlGeom,   "Spike Width Rand:",   0,   0, 100, "%", refreshPreviewCanvas));

        ctrlElectricPoint.group.helpTip   = "Controls how far the pointed left & right Electric side chevrons jut outward (% of half-height).";
        ctrlElectricSkew.group.helpTip    = "Tilts the left & right Electric side tips vertically (0% = symmetric <--->, +/- slants tips).";
        ctrlCloudDepth.group.helpTip      = "Puff depth relative (%) to each individual puff's width.";
        ctrlCloudWidthRand.group.helpTip  = "0% = constant arc-length puff width; >0% = randomizes puff widths while keeping exact puff count.";
        ctrlSpikeDepth.group.helpTip      = "Spike height relative (%) to each individual spike's base width.";
        ctrlSpikeWidthRand.group.helpTip  = "0% = constant arc-length spike width; >0% = randomizes spike widths while keeping exact spike count.";

        var pnlWobbly = tabBalloon.add("panel", undefined, "Wobbly Outline (All Shapes — 0 = Crisp)");
        pnlWobbly.orientation = "column";
        pnlWobbly.alignChildren = ["fill", "top"];
        pnlWobbly.spacing = 4;
        pnlWobbly.margins = [7, 9, 7, 6];

        var pairWobbly          = createTwoColRow(pnlWobbly);
        var ctrlWobblyWaves     = regSlider(createSliderRow(pairWobbly, "Wobbly Waves:",    0,  0,  36, "",  refreshPreviewCanvas));
        var ctrlWobblyDepth     = regSlider(createSliderRow(pairWobbly, "Wave Depth:",      0,  0,  50, "%", refreshPreviewCanvas));
        var ctrlWobblyWidthRand = regSlider(createSliderRow(pnlWobbly,  "Wave Width Rand:", 65, 0, 100, "%", refreshPreviewCanvas));

        ctrlWobblyWaves.group.helpTip     = "0 = crisp non-wobbly shape; >0 = adds hand-drawn wobbly waves to ANY selected balloon shape.";
        ctrlWobblyDepth.group.helpTip     = "0% = crisp non-wobbly shape; >0% = wave amplitude relative (%) to each wave's local span.";
        ctrlWobblyWidthRand.group.helpTip = "0% = uniform smooth waves; >0% = organic hand-drawn irregular wave widths & heights.";

        var pnlPadding = tabBalloon.add("panel", undefined, "Exterior Padding & Centering");
        pnlPadding.orientation = "column";
        pnlPadding.alignChildren = ["fill", "top"];
        pnlPadding.spacing = 4;
        pnlPadding.margins = [7, 9, 7, 6];

        var pairPad  = createTwoColRow(pnlPadding);
        var ctrlPadX = regSlider(createSliderRow(pairPad, "Padding X:", 36, 0, 150, "px", refreshPreviewCanvas));
        var ctrlPadY = regSlider(createSliderRow(pairPad, "Padding Y:", 26, 0, 150, "px", refreshPreviewCanvas));

        var lblAnchorNote = pnlPadding.add("statictext", undefined, "Anchor Points centered (H & V) with Balloon linked as child.");
        lblAnchorNote.helpTip = "Compatible with AE-replace-color-emojis, AE-advanced-text-wrap, and AE-Text-Highlight.";

        function syncBalloonShapeVisibility() {
            var idx = ddGeometry.selection ? ddGeometry.selection.index : 1;
            var key = GEOMETRY_KEYS[idx] || "rounded";

            if (!suppressGeomAutoDefaults && key !== lastManualGeomKey) {
                if (key === "wobbly" && (ctrlWobblyWaves.getValue() <= 0 || ctrlWobblyDepth.getValue() <= 0)) {
                    ctrlWobblyWaves.setValue(14, false);
                    ctrlWobblyDepth.setValue(10, false);
                }
                if (key === "electric" && lastManualGeomKey !== "electric") {
                    ctrlCornerRadius.setValue(0, false);
                } else if ((key === "rounded" || key === "wobbly") && lastManualGeomKey === "electric" && ctrlCornerRadius.getValue() <= 0) {
                    ctrlCornerRadius.setValue(28, false);
                } else if ((key === "bubble_lines" || key === "blocky") && lastManualGeomKey === "electric" && ctrlCornerRadius.getValue() <= 0) {
                    ctrlCornerRadius.setValue(key === "blocky" ? 14 : 18, false);
                }
            }
            lastManualGeomKey = key;

            ctrlCornerRadius.group.enabled   = (key === "rounded" || key === "electric" || key === "wobbly" || key === "bubble_lines" || key === "blocky");
            ctrlElectricPoint.group.enabled  = (key === "electric");
            ctrlElectricSkew.group.enabled   = (key === "electric");
            ctrlCloudPuffs.group.enabled     = (key === "cloud");
            ctrlCloudDepth.group.enabled     = (key === "cloud");
            ctrlCloudWidthRand.group.enabled = (key === "cloud");
            ctrlSpikeCount.group.enabled     = (key === "explosion");
            ctrlSpikeDepth.group.enabled     = (key === "explosion");
            ctrlSpikeWidthRand.group.enabled = (key === "explosion");

            // Wobbly Outline controls are ALWAYS enabled so ALL shapes can be made wobbly (or 0 for crisp)
            ctrlWobblyWaves.group.enabled     = true;
            ctrlWobblyDepth.group.enabled     = true;
            ctrlWobblyWidthRand.group.enabled = true;
            refreshPreviewCanvas();
        }
        ddGeometry.onChange = syncBalloonShapeVisibility;

        // ---------------------------------------------------------------------
        // TAB 2: TAIL (Style + Placement Mode: Perimeter % OR Draggable Guide)
        // ---------------------------------------------------------------------
        var tabTail = tabs.add("tab", undefined, "Tail");
        tabTail.orientation = "column";
        tabTail.alignChildren = ["fill", "top"];
        tabTail.spacing = 5;
        tabTail.margins = 6;

        var pnlTailStyle = tabTail.add("panel", undefined, "Tail Style & Placement Method");
        pnlTailStyle.orientation = "column";
        pnlTailStyle.alignChildren = ["fill", "top"];
        pnlTailStyle.spacing = 4;
        pnlTailStyle.margins = [7, 9, 7, 6];

        var pairTailHeader = createTwoColRow(pnlTailStyle);
        var grpTailTypeRow = pairTailHeader.add("group");
        grpTailTypeRow.orientation = "row";
        grpTailTypeRow.alignment = ["fill", "center"];
        grpTailTypeRow.alignChildren = ["left", "center"];
        grpTailTypeRow.spacing = 5;
        var lblTailStyle = grpTailTypeRow.add("statictext", undefined, "Tail Type:");
        lblTailStyle.preferredSize = [56, -1];
        var ddTailStyle = grpTailTypeRow.add("dropdownlist", undefined, TAIL_LABELS);
        ddTailStyle.alignment = ["fill", "center"];
        ddTailStyle.selection = 2;

        var grpTailModeRow = pairTailHeader.add("group");
        grpTailModeRow.orientation = "row";
        grpTailModeRow.alignment = ["fill", "center"];
        grpTailModeRow.alignChildren = ["left", "center"];
        grpTailModeRow.spacing = 5;
        var lblTailMode = grpTailModeRow.add("statictext", undefined, "Placement:");
        lblTailMode.preferredSize = [60, -1];
        var ddTailPlacement = grpTailModeRow.add("dropdownlist", undefined, TAIL_PLACEMENT_LABELS);
        ddTailPlacement.alignment = ["fill", "center"];
        ddTailPlacement.selection = 0;
        ddTailPlacement.helpTip = 'Method 1: Trim-Paths Perimeter (%). Method 2: Creates a draggable Null Object ("Tail Target <HEX>") — connects the very tip of the tail to the closest point on the bubble perimeter (with optional Offset).';

        // Trim-Paths-Style Perimeter Placement Panel (Left Column: Graphic | Right Column: 3 Sliders)
        var pnlTrim = tabTail.add("panel", undefined, "Perimeter Placement & Base Width");
        pnlTrim.orientation = "column";
        pnlTrim.alignChildren = ["fill", "top"];
        pnlTrim.spacing = 4;
        pnlTrim.margins = [7, 9, 7, 6];

        var pairTrimSplit = createTwoColRow(pnlTrim);

        var grpTrimLeft = pairTrimSplit.add("group");
        grpTrimLeft.orientation = "column";
        grpTrimLeft.alignment = ["fill", "fill"];
        grpTrimLeft.alignChildren = ["fill", "fill"];
        grpTrimLeft.spacing = 0;
        grpTrimLeft.margins = 0;

        var previewWidget = grpTrimLeft.add("button", undefined, "");
        previewWidget.alignment = ["fill", "fill"];
        previewWidget.preferredSize = [180, 74];
        previewWidget.helpTip = "Click or drag around the balloon perimeter to set Tail Position (%) — 0% = Top, 25% = Right, 50% = Bottom, 75% = Left";

        var grpTrimRight = pairTrimSplit.add("group");
        grpTrimRight.orientation = "column";
        grpTrimRight.alignment = ["fill", "center"];
        grpTrimRight.alignChildren = ["fill", "top"];
        grpTrimRight.spacing = 4;
        grpTrimRight.margins = 0;

        var ctrlTailPos    = regSlider(createSliderRow(grpTrimRight, "Position:",         56,   0, 100, "%", refreshPreviewCanvas, 1, false));
        var ctrlTailWidth  = regSlider(createSliderRow(grpTrimRight, "Tail Start Width:", 2.5, 0.1, 4.0, "",  refreshPreviewCanvas, 1, true));
        var ctrlTailOffset = regSlider(createSliderRow(grpTrimRight, "Offset:",            0, -180, 180, "°", refreshPreviewCanvas, 0, false));

        var pnlTailTarget = tabTail.add("panel", undefined, "Tail Target Length, Slant & Curve");
        pnlTailTarget.orientation = "column";
        pnlTailTarget.alignChildren = ["fill", "top"];
        pnlTailTarget.spacing = 4;
        pnlTailTarget.margins = [7, 9, 7, 6];

        var pairTailLenAngle = createTwoColRow(pnlTailTarget);
        var ctrlTailLength   = regSlider(createSliderRow(pairTailLenAngle, "Tail Length:", 85,   15, 350, "px", refreshPreviewCanvas));
        var ctrlTailAngle    = regSlider(createSliderRow(pairTailLenAngle, "Tip Slant:",   12,  -70,  70, "°",  refreshPreviewCanvas));
        var ctrlTailCurve    = regSlider(createSliderRow(pnlTailTarget,    "Tail Curve:",  45, -100, 100, "%",  refreshPreviewCanvas));
        ctrlTailCurve.group.helpTip = "Controls the swooping bend of the Curved Triangle tail (-100% to +100%).";

        function snapPerimeterAt(centerPct) {
            var p = Math.round((((centerPct % 100) + 100) % 100) * 10) / 10;
            ctrlTailOffset.setValue(0, false);
            ctrlTailPos.setValue(p, true);
        }

        previewWidget.onClick = function () {
            // Cycle clockwise in 45° steps when clicked in native AE (or pointer drag handler in web demo)
            var nextOff = ctrlTailOffset.getValue() + 45;
            if (nextOff > 180) nextOff -= 360;
            ctrlTailOffset.setValue(nextOff, true);
        };

        function syncTailControlsVisibility() {
            var idx = ddTailStyle.selection ? ddTailStyle.selection.index : 0;
            var key = TAIL_KEYS[idx] || "none";
            var hasTail = (key !== "none");

            var pIdx = ddTailPlacement.selection ? ddTailPlacement.selection.index : 0;
            var pMode = TAIL_PLACEMENT_KEYS[pIdx] || "perimeter";
            var isTargetMode = (pMode === "target");

            ddTailPlacement.enabled      = hasTail;
            pnlTrim.enabled              = hasTail;
            previewWidget.enabled        = hasTail;
            ctrlTailPos.group.enabled    = (hasTail && !isTargetMode);
            ctrlTailWidth.group.enabled  = hasTail;
            // Offset stays enabled in BOTH modes so Null Object mode can also offset the closest-point origin!
            ctrlTailOffset.group.enabled = hasTail;

            pnlTailTarget.enabled         = hasTail;
            ctrlTailLength.group.enabled  = (hasTail && !isTargetMode);
            ctrlTailAngle.group.enabled   = (hasTail && !isTargetMode);
            ctrlTailCurve.group.enabled   = (hasTail && key === "curved_triangle");
            refreshPreviewCanvas();
        }
        ddTailStyle.onChange      = syncTailControlsVisibility;
        ddTailPlacement.onChange  = syncTailControlsVisibility;

        // ---------------------------------------------------------------------
        // TAB 3: APPEARANCE (Fill, Stroke Style & Thickness, Colors)
        // ---------------------------------------------------------------------
        var tabAppearance = tabs.add("tab", undefined, "Appearance");
        tabAppearance.orientation = "column";
        tabAppearance.alignChildren = ["fill", "top"];
        tabAppearance.spacing = 5;
        tabAppearance.margins = 6;

        var pnlFill = tabAppearance.add("panel", undefined, "Fill");
        pnlFill.orientation = "column";
        pnlFill.alignChildren = ["fill", "top"];
        pnlFill.spacing = 4;
        pnlFill.margins = [7, 9, 7, 6];

        var chkFillEnabled  = pnlFill.add("checkbox", undefined, "Enable Balloon Fill");
        chkFillEnabled.value = true;
        var pairFill        = createTwoColRow(pnlFill);
        var cpFillColor     = createColorPickerRow(pairFill, "Fill Color:", "#FFFFFF", refreshPreviewCanvas, 64);
        var ctrlFillOpacity = regSlider(createSliderRow(pairFill, "Fill Opacity:", 100, 0, 100, "%", refreshPreviewCanvas));

        chkFillEnabled.onClick = function () {
            cpFillColor.group.enabled = chkFillEnabled.value;
            ctrlFillOpacity.group.enabled = chkFillEnabled.value;
            refreshPreviewCanvas();
        };

        var pnlStroke = tabAppearance.add("panel", undefined, "Lines / Stroke Style & Color");
        pnlStroke.orientation = "column";
        pnlStroke.alignChildren = ["fill", "top"];
        pnlStroke.spacing = 4;
        pnlStroke.margins = [7, 9, 7, 6];

        var pairStrokeHeader = createTwoColRow(pnlStroke);
        var grpStrokeStyle = pairStrokeHeader.add("group");
        grpStrokeStyle.orientation = "row";
        grpStrokeStyle.alignment = ["fill", "center"];
        grpStrokeStyle.spacing = 5;
        var lblStrokeStyle = grpStrokeStyle.add("statictext", undefined, "Stroke Style:");
        lblStrokeStyle.preferredSize = [68, -1];
        var ddStrokeStyle = grpStrokeStyle.add("dropdownlist", undefined, STROKE_LABELS);
        ddStrokeStyle.alignment = ["fill", "center"];
        ddStrokeStyle.selection = 1;

        var cpStrokeColor = createColorPickerRow(pairStrokeHeader, "Stroke Color:", "#111111", refreshPreviewCanvas, 72);

        var pairStrokeMain     = createTwoColRow(pnlStroke);
        var ctrlStrokeWidth    = regSlider(createSliderRow(pairStrokeMain, "Thickness:",     5, 1, 40, "px", refreshPreviewCanvas));
        var ctrlDotGap         = regSlider(createSliderRow(pairStrokeMain, "Dot Spacing:",  12, 3, 50, "px", refreshPreviewCanvas));

        var pairStrokeVar      = createTwoColRow(pnlStroke);
        var ctrlStrokeMinWidth = regSlider(createSliderRow(pairStrokeVar, "Min Thickness:", 2, 1, 30, "px", refreshPreviewCanvas));
        var ctrlStrokeMaxWidth = regSlider(createSliderRow(pairStrokeVar, "Max Thickness:", 9, 1, 50, "px", refreshPreviewCanvas));

        function syncStrokeControlsVisibility() {
            var idx = ddStrokeStyle.selection ? ddStrokeStyle.selection.index : 1;
            var key = STROKE_KEYS[idx] || "solid";
            var hasStroke = (key !== "none");
            cpStrokeColor.group.enabled      = hasStroke;
            ctrlStrokeWidth.group.enabled    = (key === "solid" || key === "dotted");
            ctrlStrokeMinWidth.group.enabled = (key === "variable");
            ctrlStrokeMaxWidth.group.enabled = (key === "variable");
            ctrlDotGap.group.enabled         = (key === "dotted");
            refreshPreviewCanvas();
        }
        ddStrokeStyle.onChange = syncStrokeControlsVisibility;

        // ---------------------------------------------------------------------
        // TAB 4: IN / OUT (Animation Styles, Read-Time Link & Expression Effects)
        // ---------------------------------------------------------------------
        var tabInOut = tabs.add("tab", undefined, "In / Out");
        tabInOut.orientation = "column";
        tabInOut.alignChildren = ["fill", "top"];
        tabInOut.spacing = 5;
        tabInOut.margins = 6;

        var pnlAnimStyle = tabInOut.add("panel", undefined, "In / Out Animation Style");
        pnlAnimStyle.orientation = "column";
        pnlAnimStyle.alignChildren = ["fill", "top"];
        pnlAnimStyle.spacing = 4;
        pnlAnimStyle.margins = [7, 9, 7, 6];

        var grpAnimRow = pnlAnimStyle.add("group");
        grpAnimRow.orientation = "row";
        grpAnimRow.alignment = ["fill", "top"];
        grpAnimRow.spacing = 6;
        var lblAnimStyle = grpAnimRow.add("statictext", undefined, "Style:");
        lblAnimStyle.preferredSize = [48, -1];
        var ddAnimStyle = grpAnimRow.add("dropdownlist", undefined, ANIM_LABELS);
        ddAnimStyle.alignment = ["fill", "center"];
        ddAnimStyle.selection = 0;

        var lblAnimDesc = pnlAnimStyle.add("statictext", undefined, "Static balloon (Timing & Status effects still generated).");
        lblAnimDesc.alignment = ["fill", "top"];

        var pnlTiming = tabInOut.add("panel", undefined, "Timing & Reading Duration");
        pnlTiming.orientation = "column";
        pnlTiming.alignChildren = ["fill", "top"];
        pnlTiming.spacing = 4;
        pnlTiming.margins = [7, 9, 7, 6];

        var pairFadeInOut  = createTwoColRow(pnlTiming);
        var ctrlInTime     = regSlider(createToggleSliderRow(pairFadeInOut, "Fade In:",  true, 0.6, 0.1, 5.0, "s", onTimingControlChanged, 1, true));
        var ctrlOutTime    = regSlider(createToggleSliderRow(pairFadeInOut, "Fade Out:", true, 0.5, 0.1, 5.0, "s", onTimingControlChanged, 1, true));

        var pairDelayRead  = createTwoColRow(pnlTiming);
        var ctrlStartDelay = regSlider(createSliderRow(pairDelayRead, "Start Delay:", 0.0, 0.0, 10.0, "s", onTimingControlChanged, 1, true));
        var ctrlReadTime   = regSlider(createSliderRow(pairDelayRead, "Read Time:",   2.0, 0.2, 20.0, "s", onTimingControlChanged, 1, true));

        ctrlInTime.checkbox.helpTip  = "Activate or disable Fade In (uncheck to use Fade Out only).";
        ctrlOutTime.checkbox.helpTip = "Activate or disable Fade Out (uncheck to use Fade In only).";

        var chkLinkReadTime = pnlTiming.add("checkbox", undefined, "Link Read Time to Text Length (25 chars)");
        chkLinkReadTime.value = true;
        chkLinkReadTime.helpTip = "Automatically computes Read Time from text length based on seconds per 25 characters.";

        var ctrlSecPer25 = regSlider(createSliderRow(pnlTiming, "Sec / 25 Chars:", 1.2, 0.2, 5.0, "s", onTimingControlChanged, 1, true));

        var lblReadSummary = pnlTiming.add("statictext", undefined, "Status Effect: 0=waiting, 1=start, 2=in, 3=reading, 4=out, 5=end");
        lblReadSummary.alignment = ["fill", "top"];
        lblReadSummary.helpTip = 'Creates "Bubble Status", "Bubble Enable In", "Bubble Enable Out", and In / Reading / Out timing Effects for custom expressions.';

        function syncInOutControlsVisibility() {
            var aIdx = ddAnimStyle.selection ? ddAnimStyle.selection.index : 0;
            var aKey = ANIM_KEYS[aIdx] || "none";
            if (aKey === "clementine") {
                lblAnimDesc.text = "Typewriter text + Stroke trims from tail tip + Fill fades 0-100%.";
            } else if (aKey === "rovi") {
                lblAnimDesc.text = "Typewriter + Stroke trims from tail + Inner-glow stroke expands to fill.";
            } else if (aKey === "bloat") {
                lblAnimDesc.text = "Typewriter text + Balloon width expands masking text + Stroke 0->Max.";
            } else if (aKey === "sparse_dots") {
                lblAnimDesc.text = "Typewriter text + Sparse dotted stroke coalesces to solid + Fill fades.";
            } else {
                lblAnimDesc.text = "Static balloon (Timing & Status effects still generated).";
            }

            var hasIn  = ctrlInTime.isEnabled();
            var hasOut = ctrlOutTime.isEnabled();
            var modeTag = (hasIn && hasOut)
                ? "In+Out"
                : (hasIn ? "In Only" : (hasOut ? "Out Only" : "In/Out Off"));

            var isLinked = Boolean(chkLinkReadTime.value);
            ctrlSecPer25.group.enabled = isLinked;
            ctrlReadTime.group.enabled = !isLinked;

            if (isLinked) {
                var cTarget = resolveTargetContext(true);
                var nChars = (cTarget && cTarget.textLayer) ? countReadableChars(cTarget.textLayer) : 33;
                var autoRd = Math.max(0.2, Math.round(((nChars / 25.0) * ctrlSecPer25.getValue()) * 10) / 10);
                ctrlReadTime.setValue(autoRd, false);
                lblReadSummary.text = "[" + modeTag + "] Auto Read: " + autoRd.toFixed(1) + "s (" + nChars + " chars) | Status: 0..5";
            } else {
                lblReadSummary.text = "[" + modeTag + "] Status: 0=wait, 1=start, 2=in, 3=read, 4=out, 5=end";
            }
        }

        function onTimingControlChanged() {
            syncInOutControlsVisibility();
        }

        ddAnimStyle.onChange = syncInOutControlsVisibility;
        chkLinkReadTime.onClick = syncInOutControlsVisibility;

        // ---------------------------------------------------------------------
        // TAB 5: SEED (Unified Random Seed — Copy, Paste & Re-Shuffle)
        // ---------------------------------------------------------------------
        var tabSeed = tabs.add("tab", undefined, "Seed");
        tabSeed.orientation = "column";
        tabSeed.alignChildren = ["fill", "top"];
        tabSeed.spacing = 5;
        tabSeed.margins = 6;

        var pnlSeedMain = tabSeed.add("panel", undefined, "Unified Random Seed");
        pnlSeedMain.orientation = "column";
        pnlSeedMain.alignChildren = ["fill", "top"];
        pnlSeedMain.spacing = 6;
        pnlSeedMain.margins = [8, 10, 8, 8];

        var lblSeedIntro = pnlSeedMain.add(
            "statictext",
            undefined,
            "Unifies all random elements in this script under a single reproducible seed number:",
            { multiline: true }
        );
        lblSeedIntro.alignment = ["fill", "top"];

        var grpSeedInputRow = pnlSeedMain.add("group");
        grpSeedInputRow.orientation = "row";
        grpSeedInputRow.alignment = ["fill", "center"];
        grpSeedInputRow.spacing = 6;

        var lblSeedField = grpSeedInputRow.add("statictext", undefined, "Seed:");
        lblSeedField.preferredSize = [42, -1];

        var edtSeed = grpSeedInputRow.add("edittext", undefined, String(DEFAULT_RANDOM_SEED));
        edtSeed.alignment = ["fill", "center"];
        edtSeed.preferredSize = [110, 24];
        edtSeed.helpTip = "Current unified random seed (0 - 999999999). Type or copy/paste (Ctrl+C / Ctrl+V) any seed number.";

        var btnCopySeed = grpSeedInputRow.add("button", undefined, "Copy");
        btnCopySeed.preferredSize = [54, 24];
        btnCopySeed.helpTip = "Copy current seed number to clipboard.";

        var btnPasteSeed = grpSeedInputRow.add("button", undefined, "Paste");
        btnPasteSeed.preferredSize = [54, 24];
        btnPasteSeed.helpTip = "Paste a seed number from clipboard.";

        var btnReshuffleSeed = pnlSeedMain.add("button", undefined, "Re-Shuffle Seed");
        btnReshuffleSeed.alignment = ["fill", "center"];
        btnReshuffleSeed.preferredSize = [-1, 28];
        btnReshuffleSeed.helpTip = "Generate a new random seed and reshuffle all randomized puffs, spikes, and wobbly waves.";

        var chkAutoApplySeed = pnlSeedMain.add("checkbox", undefined, "Auto-Update Active Balloon on Seed Change");
        chkAutoApplySeed.value = true;
        chkAutoApplySeed.helpTip = "When checked, Re-Shuffle or Paste immediately updates an existing Comic Balloon on the selected layer.";

        var pnlSeedScope = tabSeed.add("panel", undefined, "Unified Seed Scope");
        pnlSeedScope.orientation = "column";
        pnlSeedScope.alignChildren = ["fill", "top"];
        pnlSeedScope.spacing = 3;
        pnlSeedScope.margins = [8, 10, 8, 8];

        var lblSeedItem1 = pnlSeedScope.add("statictext", undefined, "• Cloud Shape: Puff Width Randomizer");
        lblSeedItem1.alignment = ["fill", "top"];
        var lblSeedItem2 = pnlSeedScope.add("statictext", undefined, "• Explosion / Shout: Spike Width Randomizer");
        lblSeedItem2.alignment = ["fill", "top"];
        var lblSeedItem3 = pnlSeedScope.add("statictext", undefined, "• Wobbly & Universal Wobbly: Wave Widths & Depths");
        lblSeedItem3.alignment = ["fill", "top"];
        var lblSeedHint = pnlSeedScope.add(
            "statictext",
            undefined,
            "Copy & paste the same seed across balloons for identical randomness, or Re-Shuffle for a unique variation.",
            { multiline: true }
        );
        lblSeedHint.alignment = ["fill", "top"];

        function commitSeedValue(nextSeedRaw, reasonLabel) {
            var cleanSeed = sanitizeSeedNumber(nextSeedRaw, DEFAULT_RANDOM_SEED);
            edtSeed.text = String(cleanSeed);
            refreshPreviewCanvas();

            if (chkAutoApplySeed.value) {
                var ctxNow = resolveTargetContext(false);
                var hasActiveBalloon = Boolean(
                    ctxNow && (ctxNow.mode === "precomp" || (ctxNow.mode === "text" && ctxNow.balloonLayer))
                );
                if (hasActiveBalloon) {
                    var appRefS = (typeof app !== "undefined") ? app : globalObj.app;
                    if (appRefS && typeof appRefS.beginUndoGroup === "function") {
                        appRefS.beginUndoGroup(SCRIPT_NAME + ": " + (reasonLabel || "Update Seed"));
                    }
                    try {
                        executeBuildOrUpdate(collectUIConfig(), pendingHex);
                        lblStatus.text = (reasonLabel || "Seed") + ": " + cleanSeed + " (applied to active balloon).";
                        return cleanSeed;
                    } catch (eSeedUpd) {
                    } finally {
                        if (appRefS && typeof appRefS.endUndoGroup === "function") {
                            appRefS.endUndoGroup();
                        }
                    }
                }
            }
            lblStatus.text = (reasonLabel || "Seed set to") + ": " + cleanSeed;
            return cleanSeed;
        }

        edtSeed.onChange = function () {
            commitSeedValue(edtSeed.text, "Seed updated");
        };

        btnCopySeed.onClick = function () {
            var cleanStr = copySeedToClipboard(edtSeed.text);
            edtSeed.text = cleanStr;
            try {
                edtSeed.active = true;
                if (edtSeed.domElement && typeof edtSeed.domElement.select === "function") {
                    edtSeed.domElement.select();
                }
            } catch (eSelS) {}
            lblStatus.text = "Copied seed " + cleanStr + " to clipboard.";
        };

        btnPasteSeed.onClick = function () {
            readSeedFromClipboard(function (clipTxt) {
                if (!clipTxt || !trimStr(String(clipTxt)).length) {
                    lblStatus.text = "Clipboard is empty — paste directly into the Seed box (Ctrl+V / Cmd+V).";
                    return;
                }
                commitSeedValue(clipTxt, "Pasted seed");
            });
        };

        btnReshuffleSeed.onClick = function () {
            var nextSeed = generateRandomSeedNumber(edtSeed.text);
            commitSeedValue(nextSeed, "Re-Shuffled seed");
        };

        // ---------------------------------------------------------------------
        // TAB 6: TIPS (Companion Scripts, Workflow Tips & GitHub Updates)
        // ---------------------------------------------------------------------
        var tabTips = tabs.add("tab", undefined, "Tips");
        tabTips.orientation = "column";
        tabTips.alignChildren = ["fill", "top"];
        tabTips.spacing = 5;
        tabTips.margins = 6;

        var pnlCompanions = tabTips.add("panel", undefined, "Combine with Companion Scripts");
        pnlCompanions.orientation = "column";
        pnlCompanions.alignChildren = ["fill", "top"];
        pnlCompanions.spacing = 4;
        pnlCompanions.margins = [7, 9, 7, 6];

        var lblCompIntro = pnlCompanions.add(
            "statictext",
            undefined,
            "Use in combination with these scripts for even better results (child layers stay linked & precomposed automatically):",
            { multiline: true }
        );
        lblCompIntro.alignment = ["fill", "top"];

        function bindClickableLink(ctrl, targetUrl) {
            if (!ctrl || !targetUrl) return;
            ctrl.helpTip = targetUrl;
            ctrl.onClick = function () { openExternalUrl(targetUrl); };
            if (typeof ctrl.addEventListener === "function") {
                try {
                    ctrl.addEventListener("mousedown", function () { openExternalUrl(targetUrl); });
                } catch (eEv) {}
            }
        }

        function addCompanionCard(parentContainer, scriptTitle, tipSummary, targetUrl) {
            var grpCard = parentContainer.add("group");
            grpCard.orientation = "column";
            grpCard.alignChildren = ["fill", "top"];
            grpCard.spacing = 1;

            var rowTop = grpCard.add("group");
            rowTop.orientation = "row";
            rowTop.alignment = ["fill", "center"];
            rowTop.spacing = 6;

            var lblTitle = rowTop.add("statictext", undefined, "• " + scriptTitle + " — " + tipSummary);
            lblTitle.alignment = ["fill", "center"];
            lblTitle.helpTip = scriptTitle + ": " + tipSummary + "\n" + targetUrl;

            var btnOpen = rowTop.add("button", undefined, "GitHub");
            btnOpen.preferredSize = [58, 20];
            btnOpen.helpTip = "Open " + targetUrl;
            btnOpen.onClick = function () { openExternalUrl(targetUrl); };

            var lblUrl = grpCard.add("statictext", undefined, "   " + targetUrl);
            lblUrl.alignment = ["fill", "top"];
            bindClickableLink(lblUrl, targetUrl);
        }

        addCompanionCard(
            pnlCompanions,
            "AE-advanced-text-wrap",
            "Balance & contour lines before building",
            COMPANION_WRAP_URL
        );
        addCompanionCard(
            pnlCompanions,
            "AE-Text-Highlight",
            "Highlight key words behind dialogue",
            COMPANION_HIGHLIGHT_URL
        );
        addCompanionCard(
            pnlCompanions,
            "AE-replace-color-emojis",
            "Crisp vector color emojis inside bubbles",
            COMPANION_EMOJIS_URL
        );

        var pnlWorkflowTips = tabTips.add("panel", undefined, "Best-Practice Workflow Tips");
        pnlWorkflowTips.orientation = "column";
        pnlWorkflowTips.alignChildren = ["fill", "top"];
        pnlWorkflowTips.spacing = 2;
        pnlWorkflowTips.margins = [7, 9, 7, 6];

        var tip1 = pnlWorkflowTips.add("statictext", undefined, "1. Order: Wrap text -> Add highlights / emojis -> Build Balloon.");
        tip1.alignment = ["fill", "top"];
        var tip2 = pnlWorkflowTips.add("statictext", undefined, "2. Tail Aiming: Use '2. Null Object Target' to drag tail tips live.");
        tip2.alignment = ["fill", "top"];
        var tip3 = pnlWorkflowTips.add("statictext", undefined, "3. Custom Rigs: Read 'Bubble Status' (0..5) effect in expressions.");
        tip3.alignment = ["fill", "top"];

        var pnlRepoLinks = tabTips.add("panel", undefined, "Updates & Feature Requests");
        pnlRepoLinks.orientation = "column";
        pnlRepoLinks.alignChildren = ["fill", "top"];
        pnlRepoLinks.spacing = 4;
        pnlRepoLinks.margins = [7, 9, 7, 6];

        var lblRepoDesc = pnlRepoLinks.add("statictext", undefined, "For updates, new features, or bug reports, visit the GitHub repository:");
        lblRepoDesc.alignment = ["fill", "top"];

        var lblMainRepoUrl = pnlRepoLinks.add("statictext", undefined, REPO_URL);
        lblMainRepoUrl.alignment = ["fill", "top"];
        bindClickableLink(lblMainRepoUrl, REPO_URL);

        var grpRepoBtns = pnlRepoLinks.add("group");
        grpRepoBtns.orientation = "row";
        grpRepoBtns.alignment = ["fill", "top"];
        grpRepoBtns.spacing = 6;

        var btnRepoMain = grpRepoBtns.add("button", undefined, "GitHub Repository");
        btnRepoMain.alignment = ["fill", "center"];
        btnRepoMain.preferredSize = [-1, 24];
        btnRepoMain.helpTip = REPO_URL;
        btnRepoMain.onClick = function () { openExternalUrl(REPO_URL); };

        var btnRepoIssues = grpRepoBtns.add("button", undefined, "Updates / Requests");
        btnRepoIssues.alignment = ["fill", "center"];
        btnRepoIssues.preferredSize = [-1, 24];
        btnRepoIssues.helpTip = ISSUES_URL;
        btnRepoIssues.onClick = function () { openExternalUrl(ISSUES_URL); };

        tabs.selection = tabBalloon;

        // =====================================================================
        // BOTTOM: MAKE PRECOMP + BUILD / UPDATE / REMOVE
        // =====================================================================
        var pnlFooter = win.add("panel", undefined, "Output & Actions");
        pnlFooter.orientation = "column";
        pnlFooter.alignChildren = ["fill", "top"];
        pnlFooter.spacing = 6;
        pnlFooter.margins = [8, 10, 8, 8];

        var chkMakePrecomp = pnlFooter.add("checkbox", undefined, 'Make Precomp ("comic balloon ' + pendingHex + '")');
        chkMakePrecomp.value = true;
        chkMakePrecomp.helpTip = 'Precomposes the centered Text Layer + linked Balloon child into "comic balloon <HEX>" (Default: Yes).';

        var grpMainBtns = pnlFooter.add("group");
        grpMainBtns.orientation = "row";
        grpMainBtns.alignment = ["fill", "top"];
        grpMainBtns.spacing = 6;

        var btnBuildUpdate = grpMainBtns.add("button", undefined, "Build / Update Balloon");
        btnBuildUpdate.alignment = ["fill", "center"];
        btnBuildUpdate.preferredSize = [-1, 30];
        btnBuildUpdate.helpTip = "Creates a Comic Balloon from the selected Text Layer, or updates an existing Comic Balloon.";

        var btnRemove = grpMainBtns.add("button", undefined, "Remove Balloon");
        btnRemove.preferredSize = [120, 30];
        btnRemove.helpTip = "Removes the balloon/precomp and reverses the text box back to its exact original state.";

        var lblStatus = win.add("statictext", undefined, "Ready. Select a Text Layer and click Build / Update Balloon.");
        lblStatus.alignment = ["fill", "bottom"];

        // =====================================================================
        // UI <-> CONFIG READ / WRITE & LIVE TRIM-PERIMETER PREVIEW RENDERER
        // =====================================================================
        function collectUIConfig() {
            var gIdx = ddGeometry.selection ? ddGeometry.selection.index : 1;
            var tIdx = ddTailStyle.selection ? ddTailStyle.selection.index : 2;
            var pIdx = ddTailPlacement.selection ? ddTailPlacement.selection.index : 0;
            var sIdx = ddStrokeStyle.selection ? ddStrokeStyle.selection.index : 1;
            var aIdx = ddAnimStyle.selection ? ddAnimStyle.selection.index : 0;

            var minW = ctrlStrokeMinWidth.getValue();
            var maxW = ctrlStrokeMaxWidth.getValue();
            if (minW > maxW) {
                var swap = minW; minW = maxW; maxW = swap;
            }

            var tPos   = ctrlTailPos.getValue();
            var tWidth = ctrlTailWidth.getValue();
            var halfTW = tWidth * 0.5;
            var tStart = ((tPos - halfTW) % 100 + 100) % 100;
            var tEnd   = ((tPos + halfTW) % 100 + 100) % 100;

            return {
                geometry: GEOMETRY_KEYS[gIdx] || "rounded",
                padX: ctrlPadX.getValue(),
                padY: ctrlPadY.getValue(),
                cornerRadius: ctrlCornerRadius.getValue(),
                electricPoint: Math.round(ctrlElectricPoint.getValue()),
                electricSkew: Math.round(ctrlElectricSkew.getValue()),
                cloudPuffs: Math.round(ctrlCloudPuffs.getValue()),
                cloudDepth: ctrlCloudDepth.getValue(),
                cloudWidthRand: ctrlCloudWidthRand.getValue(),
                spikeCount: Math.round(ctrlSpikeCount.getValue()),
                spikeDepth: ctrlSpikeDepth.getValue(),
                spikeWidthRand: ctrlSpikeWidthRand.getValue(),
                wobblyWaves: Math.round(ctrlWobblyWaves.getValue()),
                wobblyDepth: ctrlWobblyDepth.getValue(),
                wobblyWidthRand: ctrlWobblyWidthRand.getValue(),
                randomSeed: sanitizeSeedNumber(edtSeed.text, DEFAULT_RANDOM_SEED),
                tailStyle: TAIL_KEYS[tIdx] || "triangle",
                tailPlacementMode: TAIL_PLACEMENT_KEYS[pIdx] || "perimeter",
                tailTargetSnapTip: true,
                tailPosition: tPos,
                tailStartWidth: tWidth,
                tailStart: tStart,
                tailEnd: tEnd,
                tailOffset: ctrlTailOffset.getValue(),
                tailLength: ctrlTailLength.getValue(),
                tailAngle: ctrlTailAngle.getValue(),
                tailCurve: ctrlTailCurve.getValue(),
                fillEnabled: Boolean(chkFillEnabled.value),
                fillColor: cpFillColor.value || "#FFFFFF",
                fillOpacity: ctrlFillOpacity.getValue(),
                strokeStyle: STROKE_KEYS[sIdx] || "solid",
                strokeColor: cpStrokeColor.value || "#111111",
                strokeWidth: ctrlStrokeWidth.getValue(),
                strokeMinWidth: minW,
                strokeMaxWidth: maxW,
                dotGap: ctrlDotGap.getValue(),
                animStyle: ANIM_KEYS[aIdx] || "none",
                startDelay: ctrlStartDelay.getValue(),
                enableIn: ctrlInTime.isEnabled(),
                inTime: ctrlInTime.getValue(),
                readTime: ctrlReadTime.getValue(),
                linkReadTime: Boolean(chkLinkReadTime.value),
                secPer25: ctrlSecPer25.getValue(),
                enableOut: ctrlOutTime.isEnabled(),
                outTime: ctrlOutTime.getValue(),
                makePrecomp: Boolean(chkMakePrecomp.value)
            };
        }

        function indexOfKey(arr, key, fallback) {
            for (var i = 0; i < arr.length; i++) {
                if (arr[i] === key) return i;
            }
            return fallback || 0;
        }

        function applyConfigToUI(rawCfg) {
            var c = normalizePresetData(rawCfg);
            suppressGeomAutoDefaults = true;
            lastManualGeomKey = c.geometry;

            ddGeometry.selection      = indexOfKey(GEOMETRY_KEYS, c.geometry, 1);
            ddTailStyle.selection     = indexOfKey(TAIL_KEYS, c.tailStyle, 2);
            ddTailPlacement.selection = indexOfKey(TAIL_PLACEMENT_KEYS, c.tailPlacementMode, 0);
            ddStrokeStyle.selection   = indexOfKey(STROKE_KEYS, c.strokeStyle, 1);
            ddAnimStyle.selection     = indexOfKey(ANIM_KEYS, c.animStyle, 0);

            ctrlPadX.setValue(c.padX, false);
            ctrlPadY.setValue(c.padY, false);
            ctrlCornerRadius.setValue(c.cornerRadius, false);
            ctrlElectricPoint.setValue(c.electricPoint, false);
            ctrlElectricSkew.setValue(c.electricSkew, false);
            ctrlCloudPuffs.setValue(c.cloudPuffs, false);
            ctrlCloudDepth.setValue(c.cloudDepth, false);
            ctrlCloudWidthRand.setValue(c.cloudWidthRand, false);
            ctrlSpikeCount.setValue(c.spikeCount, false);
            ctrlSpikeDepth.setValue(c.spikeDepth, false);
            ctrlSpikeWidthRand.setValue(c.spikeWidthRand, false);
            ctrlWobblyWaves.setValue(c.wobblyWaves, false);
            ctrlWobblyDepth.setValue(c.wobblyDepth, false);
            ctrlWobblyWidthRand.setValue(c.wobblyWidthRand, false);
            if (rawCfg && rawCfg.randomSeed !== undefined) {
                edtSeed.text = String(c.randomSeed);
            } else {
                edtSeed.text = String(sanitizeSeedNumber(edtSeed.text, DEFAULT_RANDOM_SEED));
            }

            ctrlTailPos.setValue(c.tailPosition, false);
            ctrlTailWidth.setValue(c.tailStartWidth, false);
            ctrlTailOffset.setValue(c.tailOffset, false);
            ctrlTailLength.setValue(c.tailLength, false);
            ctrlTailAngle.setValue(c.tailAngle, false);
            ctrlTailCurve.setValue(c.tailCurve, false);

            chkFillEnabled.value = Boolean(c.fillEnabled);
            cpFillColor.setColor(c.fillColor, false);
            ctrlFillOpacity.setValue(c.fillOpacity, false);
            cpFillColor.group.enabled = chkFillEnabled.value;
            ctrlFillOpacity.group.enabled = chkFillEnabled.value;

            cpStrokeColor.setColor(c.strokeColor, false);
            ctrlStrokeWidth.setValue(c.strokeWidth, false);
            ctrlStrokeMinWidth.setValue(c.strokeMinWidth, false);
            ctrlStrokeMaxWidth.setValue(c.strokeMaxWidth, false);
            ctrlDotGap.setValue(c.dotGap, false);

            ctrlStartDelay.setValue(c.startDelay, false);
            ctrlInTime.setEnabled(c.enableIn, false);
            ctrlInTime.setValue(c.inTime, false);
            ctrlReadTime.setValue(c.readTime, false);
            chkLinkReadTime.value = Boolean(c.linkReadTime);
            ctrlSecPer25.setValue(c.secPer25, false);
            ctrlOutTime.setEnabled(c.enableOut, false);
            ctrlOutTime.setValue(c.outTime, false);

            chkMakePrecomp.value = Boolean(c.makePrecomp);

            syncBalloonShapeVisibility();
            suppressGeomAutoDefaults = false;

            syncTailControlsVisibility();
            syncStrokeControlsVisibility();
            syncInOutControlsVisibility();
            refreshPreviewCanvas();
        }

        function buildPreviewOutlineData(baseW, baseH, cfg) {
            var isLineShape = (cfg.geometry === "bubble_lines" || cfg.geometry === "blocky");
            var pCfg = {
                geometry: cfg.geometry,
                padX: isLineShape ? 9 : (cfg.geometry === "electric" ? 10 : 12),
                padY: isLineShape ? 5 : 8,
                cornerRadius: Math.min(isLineShape ? 6 : 12, cfg.cornerRadius * 0.4),
                electricPoint: cfg.electricPoint,
                electricSkew: cfg.electricSkew,
                cloudPuffs: cfg.cloudPuffs,
                cloudDepth: cfg.cloudDepth,
                cloudWidthRand: cfg.cloudWidthRand,
                spikeCount: Math.min(18, cfg.spikeCount),
                spikeDepth: Math.min(95, cfg.spikeDepth),
                spikeWidthRand: cfg.spikeWidthRand,
                wobblyWaves: cfg.wobblyWaves,
                wobblyDepth: cfg.wobblyDepth,
                wobblyWidthRand: cfg.wobblyWidthRand,
                randomSeed: cfg.randomSeed,
                _isPreviewIcon: true
            };

            var off = (cfg.tailOffset || 0) / 360.0;
            var isTargetMode = (cfg.tailPlacementMode === "target");
            var isTF = (cfg.geometry === "cloud" || cfg.geometry === "explosion");
            var isSpl = (cfg.tailStyle === "triangle" || cfg.tailStyle === "curved_triangle" || cfg.tailStyle === "lightning");
            var sp = clampNum(cfg.tailStartWidth, 0.1, 4.0, 2.5) / 100.0;
            if (sp < 0.005) sp = 0.005;

            var fixedTargetLocal = [-22, 31];
            var u1, u2, uMid;

            if (isTF && cfg.tailStyle !== "none") {
                var pBase = buildCloudOrExplosionBasePerimeter(baseW, baseH, pCfg);
                if (isTargetMode) {
                    var cU = findClosestPerimeterU(pBase, fixedTargetLocal);
                    uMid = (((cU + off) % 1) + 1) % 1;
                    u1 = ((uMid - sp * 0.5) % 1 + 1) % 1;
                    u2 = (uMid + sp * 0.5) % 1;
                } else {
                    u1 = (((cfg.tailStart / 100.0) + off) % 1 + 1) % 1;
                    u2 = (((cfg.tailEnd / 100.0) + off) % 1 + 1) % 1;
                    sp = ((u2 - u1) % 1 + 1) % 1;
                    if (sp > 0.5) { var tmpU = u1; u1 = u2; u2 = tmpU; sp = 1 - sp; }
                    if (sp < 0.005) sp = 0.005;
                    uMid = (u1 + sp * 0.5) % 1;
                }
                var pChain = isSpl
                    ? buildCloudOrExplosionSegments(pBase, pCfg, u2, 1.0 - sp)
                    : buildCloudOrExplosionSegments(pBase, pCfg, uMid, 1.0);
                var arcPtsLocal = [];
                var k;
                for (k = 0; k <= 12; k++) {
                    arcPtsLocal.push(evaluatePerimeterAtU(pBase, u1 + sp * (k / 12)).point);
                }
                var mEvBase = evaluatePerimeterAtU(pBase, uMid);
                return {
                    outlineSegs: pChain,
                    isOpenWithGap: isSpl,
                    arcPts: arcPtsLocal,
                    midEval: mEvBase,
                    targetTipLocal: isTargetMode ? fixedTargetLocal : null
                };
            }

            var fullSegs = buildBalloonPerimeterSegments(baseW, baseH, pCfg);
            if (isTargetMode) {
                var cUF = findClosestPerimeterU(fullSegs, fixedTargetLocal);
                uMid = (((cUF + off) % 1) + 1) % 1;
                u1 = ((uMid - sp * 0.5) % 1 + 1) % 1;
                u2 = (uMid + sp * 0.5) % 1;
            } else {
                u1 = (((cfg.tailStart / 100.0) + off) % 1 + 1) % 1;
                u2 = (((cfg.tailEnd / 100.0) + off) % 1 + 1) % 1;
                sp = ((u2 - u1) % 1 + 1) % 1;
                if (sp > 0.5) { var tmpU2 = u1; u1 = u2; u2 = tmpU2; sp = 1 - sp; }
                if (sp < 0.005) sp = 0.005;
                uMid = (u1 + sp * 0.5) % 1;
            }
            var arcStd = [];
            var j;
            for (j = 0; j <= 14; j++) {
                arcStd.push(evaluatePerimeterAtU(fullSegs, u1 + sp * (j / 14)).point);
            }
            return {
                outlineSegs: fullSegs,
                isOpenWithGap: false,
                arcPts: arcStd,
                midEval: evaluatePerimeterAtU(fullSegs, uMid),
                targetTipLocal: isTargetMode ? fixedTargetLocal : null
            };
        }

        // Custom-drawn Trim-Paths Perimeter Preview (ScriptUI Graphics + Web DOM SVG)
        previewWidget.onDraw = function () {
            try {
                var cfg = collectUIConfig();
                var w = (this.size && this.size[0] > 40) ? this.size[0] : 200;
                var h = (this.size && this.size[1] > 30) ? this.size[1] : 74;
                var g = this.graphics;
                var bgBrush = g.newBrush(g.BrushType.SOLID_COLOR, [0.14, 0.16, 0.20, 1]);
                g.newPath();
                g.rectPath(0, 0, w, h);
                g.fillPath(bgBrush);

                var baseW = Math.max(64, Math.min(116, w * (cfg.geometry === "electric" ? 0.44 : 0.54)));
                var pData = buildPreviewOutlineData(baseW, 28, cfg);
                var previewSegs = pData.outlineSegs;

                var cx = w * 0.5;
                var cy = h * 0.47;
                var penDim = g.newPen(g.PenType.SOLID_COLOR, [0.55, 0.62, 0.72, 1], 1.5);
                g.newPath();
                for (var s = 0; s <= 56; s++) {
                    var pt = evaluatePerimeterAtU(previewSegs, s / 56).point;
                    if (s === 0) g.moveTo(cx + pt[0], cy + pt[1]);
                    else g.lineTo(cx + pt[0], cy + pt[1]);
                }
                if (pData.isOpenWithGap && previewSegs.length > 0) {
                    g.lineTo(cx + previewSegs[0].p0[0], cy + previewSegs[0].p0[1]);
                }
                g.strokePath(penDim);

                if (cfg.tailStyle !== "none") {
                    var penHi = g.newPen(g.PenType.SOLID_COLOR, [0.15, 0.82, 0.98, 1], 3);
                    g.newPath();
                    for (var k = 0; k < pData.arcPts.length; k++) {
                        var pArc = pData.arcPts[k];
                        if (k === 0) g.moveTo(cx + pArc[0], cy + pArc[1]);
                        else g.lineTo(cx + pArc[0], cy + pArc[1]);
                    }
                    g.strokePath(penHi);

                    var mEv = pData.midEval;
                    var tipP;
                    if (pData.targetTipLocal) {
                        tipP = [cx + pData.targetTipLocal[0], cy + pData.targetTipLocal[1]];
                    } else {
                        var outA = Math.atan2(mEv.normal[1], mEv.normal[0]) + (cfg.tailAngle * Math.PI / 180);
                        tipP = [cx + mEv.point[0] + 15 * Math.cos(outA), cy + mEv.point[1] + 15 * Math.sin(outA)];
                    }
                    var penTip = g.newPen(g.PenType.SOLID_COLOR, [1.0, 0.72, 0.15, 1], 2);
                    g.newPath();
                    g.moveTo(cx + mEv.point[0], cy + mEv.point[1]);
                    g.lineTo(tipP[0], tipP[1]);
                    g.strokePath(penTip);
                }
            } catch (eDraw) {}
        };

        function refreshPreviewCanvas() {
            try {
                var fracSliders = [ctrlTailPos, ctrlTailWidth, ctrlStartDelay, ctrlInTime, ctrlOutTime, ctrlReadTime, ctrlSecPer25];
                for (var fi = 0; fi < fracSliders.length; fi++) {
                    if (fracSliders[fi] && fracSliders[fi].syncDomStep) fracSliders[fi].syncDomStep();
                }
            } catch (eStep) {}

            if (!previewWidget) return;
            try { if (previewWidget.notify) previewWidget.notify("onDraw"); } catch (eN) {}

            // Rich full-column interactive SVG preview inside AE_JS_builder Web Simulator
            if (previewWidget.domElement) {
                try {
                    var cfg = collectUIConfig();
                    var el = previewWidget.domElement;
                    if (el.classList && typeof el.classList.remove === "function") {
                        el.classList.remove("scriptui-color-swatch-btn");
                    }
                    el.style.width = "100%";
                    el.style.maxWidth = "none";
                    el.style.minWidth = "0";
                    el.style.height = "74px";
                    el.style.minHeight = "74px";
                    el.style.flex = "1";
                    el.style.display = "block";
                    el.style.padding = "0";
                    el.style.background = "#181c24";
                    el.style.border = "1px solid #334155";
                    el.style.borderRadius = "4px";
                    el.style.overflow = "hidden";
                    el.style.cursor = (cfg.tailPlacementMode === "target") ? "default" : "crosshair";

                    var vbW = 200;
                    var vbH = 74;
                    var cx = vbW * 0.5;
                    var cy = 35;

                    var pDataSvg = buildPreviewOutlineData(cfg.geometry === "electric" ? 86 : 104, 26, cfg);
                    var segs = pDataSvg.outlineSegs;

                    var ptsAll = [];
                    var s;
                    for (s = 0; s <= 72; s++) {
                        var p = evaluatePerimeterAtU(segs, s / 72).point;
                        ptsAll.push((cx + p[0]).toFixed(1) + "," + (cy + p[1]).toFixed(1));
                    }

                    var hiSvg = "";
                    if (cfg.tailStyle !== "none") {
                        var arcPts = [];
                        for (s = 0; s < pDataSvg.arcPts.length; s++) {
                            var pa = pDataSvg.arcPts[s];
                            arcPts.push((cx + pa[0]).toFixed(1) + "," + (cy + pa[1]).toFixed(1));
                        }
                        var mEv = pDataSvg.midEval;
                        var txNum, tyNum;
                        if (pDataSvg.targetTipLocal) {
                            txNum = cx + pDataSvg.targetTipLocal[0];
                            tyNum = cy + pDataSvg.targetTipLocal[1];
                        } else {
                            var outA = Math.atan2(mEv.point[1], mEv.point[0]) + (cfg.tailAngle * Math.PI / 180);
                            txNum = cx + mEv.point[0] + 15 * Math.cos(outA);
                            tyNum = cy + mEv.point[1] + 15 * Math.sin(outA);
                        }
                        var mxNum = cx + mEv.point[0];
                        var myNum = cy + mEv.point[1];
                        var tx = txNum.toFixed(1);
                        var ty = tyNum.toFixed(1);
                        var mx = mxNum.toFixed(1);
                        var my = myNum.toFixed(1);

                        var pointerLineSvg = '<line x1="' + mx + '" y1="' + my + '" x2="' + tx + '" y2="' + ty + '" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>';
                        if (cfg.tailStyle === "curved_triangle") {
                            var pdx = txNum - mxNum;
                            var pdy = tyNum - myNum;
                            var pLen = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
                            var ppx = -pdy / pLen;
                            var ppy = pdx / pLen;
                            var pBow = (cfg.tailCurve / 100.0) * 8.5;
                            var qx = ((mxNum + txNum) * 0.5 + ppx * pBow).toFixed(1);
                            var qy = ((myNum + tyNum) * 0.5 + ppy * pBow).toFixed(1);
                            pointerLineSvg = '<path d="M ' + mx + ' ' + my + ' Q ' + qx + ' ' + qy + ' ' + tx + ' ' + ty + '" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>';
                        }

                        var tipGlyphSvg = '<circle cx="' + tx + '" cy="' + ty + '" r="2.8" fill="#fbbf24"/>';
                        if (cfg.tailPlacementMode === "target") {
                            var nx0 = (txNum - 4.5).toFixed(1);
                            var ny0 = (tyNum - 4.5).toFixed(1);
                            tipGlyphSvg =
                                '<rect x="' + nx0 + '" y="' + ny0 + '" width="9" height="9" fill="rgba(239,68,68,0.18)" stroke="#ef4444" stroke-width="1.4"/>' +
                                '<circle cx="' + tx + '" cy="' + ty + '" r="1.8" fill="#fbbf24"/>';
                        }

                        hiSvg =
                            '<polyline points="' + arcPts.join(" ") + '" fill="none" stroke="#22d3ee" stroke-width="3.5" stroke-linecap="round"/>' +
                            pointerLineSvg +
                            tipGlyphSvg;
                    }

                    el.innerHTML =
                        '<svg width="100%" height="100%" viewBox="0 0 ' + vbW + ' ' + vbH + '" preserveAspectRatio="xMidYMid meet" style="display:block;pointer-events:none;">' +
                        '<polygon points="' + ptsAll.join(" ") + '" fill="rgba(255,255,255,0.08)" stroke="#64748b" stroke-width="1.5"/>' +
                        hiSvg +
                        '</svg>';

                    if (!el._trimDragBound) {
                        el._trimDragBound = true;
                        var updateFromMouse = function (ev) {
                            if (ddTailPlacement.selection && ddTailPlacement.selection.index === 1) return;
                            var rect = el.getBoundingClientRect();
                            var rw = rect.width || vbW;
                            var rh = rect.height || vbH;
                            var dx = ((ev.clientX - rect.left) / rw) * vbW - cx;
                            var dy = ((ev.clientY - rect.top) / rh) * vbH - cy;
                            var angDeg = Math.atan2(dy, dx) * (180 / Math.PI);
                            // Top-Center (-90 deg) corresponds to 0% perimeter
                            var pct = (((angDeg + 90) / 360) * 100 % 100 + 100) % 100;
                            snapPerimeterAt(pct);
                        };
                        el.onclick = null;
                        previewWidget.onClick = null;
                        el.addEventListener("pointerdown", function (ev) {
                            if (ddTailPlacement.selection && ddTailPlacement.selection.index === 1) return;
                            ev.preventDefault();
                            updateFromMouse(ev);
                            var onMove = function (me) { updateFromMouse(me); };
                            var onUp = function () {
                                document.removeEventListener("pointermove", onMove);
                                document.removeEventListener("pointerup", onUp);
                            };
                            document.addEventListener("pointermove", onMove);
                            document.addEventListener("pointerup", onUp);
                        });
                    }
                } catch (eDom) {}
            }
        }

        // =====================================================================
        // PRESET CRUD & JSON IMPORT / DOWNLOAD WIRING
        // =====================================================================
        var suppressPresetOnChange = false;

        function populatePresetDropdown(selectName) {
            suppressPresetOnChange = true;
            ddPreset.removeAll();
            var names = [];
            var targetIdx = 0;
            var idx = 0;
            for (var k in PRESETS) {
                if (PRESETS.hasOwnProperty(k)) {
                    ddPreset.add("item", k);
                    if (selectName && k === selectName) targetIdx = idx;
                    names.push(k);
                    idx++;
                }
            }
            if (names.length > 0) {
                ddPreset.selection = targetIdx;
            }
            suppressPresetOnChange = false;
            return names;
        }

        function getSelectedPresetName() {
            return ddPreset.selection ? ddPreset.selection.text : "";
        }

        ddPreset.onChange = function () {
            if (suppressPresetOnChange) return;
            var name = getSelectedPresetName();
            if (name && PRESETS[name]) {
                applyConfigToUI(PRESETS[name]);
                lblStatus.text = 'Loaded preset: "' + name + '"';
            }
        };

        // 1. STORE PRESET
        btnStorePreset.onClick = function () {
            var curName = getSelectedPresetName() || "My Comic Preset";
            var entered = (typeof prompt === "function") ? prompt("Store Preset Name:", curName) : curName;
            if (entered === null || entered === undefined) return;
            var cleanName = trimStr(entered);
            if (!cleanName) return;

            PRESETS[cleanName] = normalizePresetData(collectUIConfig());
            persistPresets();
            populatePresetDropdown(cleanName);
            lblStatus.text = 'Stored preset: "' + cleanName + '"';
        };

        // 2. RENAME PRESET
        btnRenamePreset.onClick = function () {
            var oldName = getSelectedPresetName();
            if (!oldName || !PRESETS[oldName]) return;
            var entered = (typeof prompt === "function") ? prompt('Rename Preset "' + oldName + '" to:', oldName) : null;
            if (entered === null || entered === undefined) return;
            var newName = trimStr(entered);
            if (!newName || newName === oldName) return;

            var rebuilt = {};
            for (var k in PRESETS) {
                if (PRESETS.hasOwnProperty(k)) {
                    if (k === oldName) rebuilt[newName] = PRESETS[oldName];
                    else rebuilt[k] = PRESETS[k];
                }
            }
            PRESETS = rebuilt;
            persistPresets();
            populatePresetDropdown(newName);
            lblStatus.text = 'Renamed preset to: "' + newName + '"';
        };

        // 3. DELETE PRESET
        btnDeletePreset.onClick = function () {
            var curName = getSelectedPresetName();
            if (!curName || !PRESETS[curName]) return;
            if (typeof confirm === "function") {
                if (!confirm('Delete preset "' + curName + '"?')) return;
            }
            delete PRESETS[curName];

            var remaining = 0;
            for (var k in PRESETS) { if (PRESETS.hasOwnProperty(k)) remaining++; }
            if (remaining === 0) {
                PRESETS = { "Classic Speech": getDefaultPresets()["Classic Speech"] };
            }

            persistPresets();
            var names = populatePresetDropdown();
            if (names.length > 0 && PRESETS[names[0]]) {
                applyConfigToUI(PRESETS[names[0]]);
            }
            lblStatus.text = 'Deleted preset: "' + curName + '"';
        };

        function ingestImportedPresetJson(rawJsonText, fallbackFileName) {
            var parsed = JSONSafe.parse(rawJsonText);
            if (!parsed || typeof parsed !== "object") {
                throw new Error("Invalid preset JSON content.");
            }

            var firstImported = "";
            if (parsed.presets && typeof parsed.presets === "object") {
                for (var pk in parsed.presets) {
                    if (parsed.presets.hasOwnProperty(pk)) {
                        PRESETS[pk] = normalizePresetData(parsed.presets[pk]);
                        if (!firstImported) firstImported = pk;
                    }
                }
            } else if (parsed.preset && typeof parsed.preset === "object") {
                var singleName = trimStr(parsed.name) || fallbackFileName || "Imported Preset";
                PRESETS[singleName] = normalizePresetData(parsed.preset);
                firstImported = singleName;
            } else if (parsed.geometry || parsed.tailStyle || parsed.strokeStyle) {
                var directName = trimStr(parsed.name) || fallbackFileName || "Imported Preset";
                PRESETS[directName] = normalizePresetData(parsed);
                firstImported = directName;
            } else {
                for (var mk in parsed) {
                    if (parsed.hasOwnProperty(mk) && parsed[mk] && typeof parsed[mk] === "object") {
                        PRESETS[mk] = normalizePresetData(parsed[mk]);
                        if (!firstImported) firstImported = mk;
                    }
                }
            }

            if (!firstImported) throw new Error("No valid preset entries found in JSON.");
            persistPresets();
            populatePresetDropdown(firstImported);
            applyConfigToUI(PRESETS[firstImported]);
            lblStatus.text = 'Opened preset: "' + firstImported + '"';
        }

        // 4. OPEN PRESET (.json)
        btnOpenPreset.onClick = function () {
            // Web Simulator (AE_JS_builder): HTML5 File Picker
            if (typeof document !== "undefined" && typeof document.createElement === "function" && typeof FileReader !== "undefined") {
                var fileIn = document.createElement("input");
                fileIn.type = "file";
                fileIn.accept = ".json,application/json";
                fileIn.style.display = "none";
                document.body.appendChild(fileIn);
                fileIn.addEventListener("change", function () {
                    var f = fileIn.files && fileIn.files[0];
                    if (f) {
                        var reader = new FileReader();
                        reader.onload = function (ev) {
                            try {
                                var baseN = String(f.name || "Imported").replace(/\.json$/i, "");
                                ingestImportedPresetJson(String(ev.target.result || ""), baseN);
                            } catch (err) {
                                lblStatus.text = "Error opening preset: " + err.message;
                            }
                        };
                        reader.readAsText(f);
                    }
                    if (fileIn.parentNode) fileIn.parentNode.removeChild(fileIn);
                });
                fileIn.click();
                return;
            }

            // Native After Effects: File.openDialog
            if (typeof File !== "undefined" && typeof File.openDialog === "function") {
                var selFile = File.openDialog("Open Comic Balloon Preset (.json)", "*.json");
                if (!selFile) return;
                try {
                    selFile.encoding = "UTF-8";
                    if (selFile.open("r")) {
                        var txt = selFile.read();
                        selFile.close();
                        var fBase = decodeURI(selFile.name || "Imported").replace(/\.json$/i, "");
                        ingestImportedPresetJson(txt, fBase);
                    }
                } catch (eOpen) {
                    lblStatus.text = "Error opening JSON: " + eOpen.message;
                }
            }
        };

        // 5. DOWNLOAD PRESET (.json)
        btnDownloadPreset.onClick = function () {
            var curName = getSelectedPresetName() || "Comic_Balloon_Preset";
            var curData = collectUIConfig();
            var exportObj = {
                name: curName,
                generator: SCRIPT_NAME + " " + SCRIPT_VERSION,
                preset: normalizePresetData(curData)
            };
            var jsonOut = JSONSafe.stringify(exportObj, true);
            var safeFile = curName.replace(/[^A-Za-z0-9_\-]+/g, "_") + ".json";

            // Web Simulator (AE_JS_builder): Instant Browser File Download
            if (typeof document !== "undefined" && typeof Blob !== "undefined" && typeof URL !== "undefined" && URL.createObjectURL) {
                try {
                    var blob = new Blob([jsonOut], { type: "application/json;charset=utf-8" });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement("a");
                    a.href = url;
                    a.download = safeFile;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                    lblStatus.text = 'Downloaded preset JSON: "' + safeFile + '"';
                    return;
                } catch (eBlob) {}
            }

            // Native After Effects: File.saveDialog (fallback to Desktop)
            if (typeof File !== "undefined") {
                var outFile = null;
                if (typeof File.saveDialog === "function") {
                    outFile = File.saveDialog("Download / Save Comic Balloon Preset (.json)", "*.json");
                }
                if (!outFile && typeof Folder !== "undefined" && Folder.desktop) {
                    outFile = new File(Folder.desktop.fsName + "/" + safeFile);
                }
                if (!outFile) return;
                if (!/\.json$/i.test(outFile.fsName)) {
                    outFile = new File(outFile.fsName + ".json");
                }
                try {
                    outFile.encoding = "UTF-8";
                    if (outFile.open("w")) {
                        outFile.write(jsonOut);
                        outFile.close();
                        lblStatus.text = "Saved preset to: " + outFile.name;
                    }
                } catch (eSave) {
                    lblStatus.text = "Error saving JSON: " + eSave.message;
                }
            }
        };

        // =====================================================================
        // TARGET DETECTION & ACTION BUTTON HANDLERS
        // =====================================================================
        function syncTargetStatus(loadExistingConfig) {
            var ctx = resolveTargetContext(false);
            if (!ctx) {
                lblTargetLayer.text = "Target: No active composition.";
                return;
            }
            if (ctx.mode === "precomp") {
                var envP = readLayerStateEffect(ctx.precompLayer) || readLayerStateEffect(ctx.textLayer);
                var hexP = (envP && envP.precompHex) ? envP.precompHex : pendingHex;
                pendingHex = hexP;
                chkMakePrecomp.text = 'Make Precomp ("comic balloon ' + pendingHex + '")';
                lblTargetLayer.text = 'Target: "' + ctx.precompLayer.name + '" (Active Balloon Precomp)';
                btnBuildUpdate.text = "Update Comic Balloon";
                if (loadExistingConfig && envP && envP.config) {
                    applyConfigToUI(envP.config);
                }
            } else if (ctx.mode === "text") {
                var envT = readLayerStateEffect(ctx.textLayer);
                if (envT && envT.precompHex) pendingHex = envT.precompHex;
                chkMakePrecomp.text = 'Make Precomp ("comic balloon ' + pendingHex + '")';
                if (ctx.balloonLayer || envT) {
                    lblTargetLayer.text = 'Target: "' + ctx.textLayer.name + '" (Balloon Linked)';
                    btnBuildUpdate.text = "Update Comic Balloon";
                    if (loadExistingConfig && envT && envT.config) {
                        applyConfigToUI(envT.config);
                    }
                } else {
                    lblTargetLayer.text = 'Target: "' + ctx.textLayer.name + '" (Text Layer)';
                    btnBuildUpdate.text = "Build / Update Balloon";
                }
            } else {
                chkMakePrecomp.text = 'Make Precomp ("comic balloon ' + pendingHex + '")';
                lblTargetLayer.text = "Target: Select a Text Layer in Comp.";
                btnBuildUpdate.text = "Build / Update Balloon";
            }
            syncInOutControlsVisibility();
        }

        btnRefresh.onClick = function () {
            syncTargetStatus(true);
            lblStatus.text = "Refreshed active layer selection.";
        };

        btnBuildUpdate.onClick = function () {
            var cfg = collectUIConfig();
            var appRef = (typeof app !== "undefined") ? app : globalObj.app;
            if (appRef && typeof appRef.beginUndoGroup === "function") {
                appRef.beginUndoGroup(SCRIPT_NAME + ": Build / Update");
            }
            try {
                var res = executeBuildOrUpdate(cfg, pendingHex);
                pendingHex = generateHexId(4);
                syncTargetStatus(false);

                // In AE_JS_builder live demo, restart playhead at 0s so In/Out animation plays immediately
                try {
                    if (cfg.animStyle !== "none" && typeof window !== "undefined" && window.aeRenderer && window.aeRenderer.comp) {
                        window.aeRenderer.comp.time = 0;
                        window.aeRenderer.isPlaying = true;
                    }
                } catch (ePlay) {}

                var animTag = (cfg.animStyle && cfg.animStyle !== "none") ? (" [" + cfg.animStyle + "]") : "";
                if (res.mode === "precomp") {
                    lblStatus.text = (res.isUpdate ? "Updated: " : "Built: ") + '"' + res.precompName + '"' + animTag;
                } else {
                    lblStatus.text = (res.isUpdate ? "Updated" : "Built") + " Comic Balloon (linked child)" + animTag + ".";
                }
            } catch (err) {
                lblStatus.text = "Error: " + err.message;
            } finally {
                if (appRef && typeof appRef.endUndoGroup === "function") {
                    appRef.endUndoGroup();
                }
            }
        };

        btnRemove.onClick = function () {
            var appRef = (typeof app !== "undefined") ? app : globalObj.app;
            if (appRef && typeof appRef.beginUndoGroup === "function") {
                appRef.beginUndoGroup(SCRIPT_NAME + ": Remove & Revert");
            }
            try {
                executeRemoveAndReverse();
                pendingHex = generateHexId(4);
                syncTargetStatus(false);
                lblStatus.text = "Removed balloon and restored original text layer.";
            } catch (err) {
                lblStatus.text = "Revert: " + err.message;
            } finally {
                if (appRef && typeof appRef.endUndoGroup === "function") {
                    appRef.endUndoGroup();
                }
            }
        };

        // Initialize Presets & UI State
        var initNames = populatePresetDropdown("Classic Speech");
        if (initNames.length > 0) {
            var firstKey = PRESETS["Classic Speech"] ? "Classic Speech" : initNames[0];
            applyConfigToUI(PRESETS[firstKey]);
        }
        syncTargetStatus(true);

        var lastGlobalTwoCol = null;

        function measureWindowWidth() {
            try {
                if (win.domWrapper && typeof win.domWrapper.getBoundingClientRect === "function") {
                    var wr = win.domWrapper.getBoundingClientRect();
                    if (wr && wr.width > 0) return wr.width;
                }
                if (win.size && win.size.length >= 1 && win.size[0] > 0) {
                    return win.size[0];
                }
                if (win.bounds) {
                    if (typeof win.bounds.width === "number" && win.bounds.width > 0) return win.bounds.width;
                    if (win.bounds.length >= 3 && (win.bounds[2] - win.bounds[0]) > 0) {
                        return win.bounds[2] - win.bounds[0];
                    }
                }
            } catch (eW) {}
            return 480;
        }

        function applyResponsiveLayout(forceReflow) {
            var w = measureWindowWidth();
            var anyModeChanged = false;
            var pi;
            for (pi = 0; pi < responsivePairs.length; pi++) {
                var item = responsivePairs[pi];
                var useTwoCol = (w >= item.minWidth);
                if (forceReflow || item.lastTwoCol !== useTwoCol) {
                    item.lastTwoCol = useTwoCol;
                    anyModeChanged = true;
                    var g = item.group;
                    var isPreviewRow = (item.minWidth < 400);
                    g.orientation = useTwoCol ? "row" : "column";
                    g.alignChildren = isPreviewRow
                        ? ["center", "center"]
                        : (useTwoCol ? ["fill", "center"] : ["fill", "top"]);
                    g.spacing = useTwoCol ? 8 : 4;
                    if (g.domElement && g.domElement.style) {
                        g.domElement.style.flexDirection = useTwoCol ? "row" : "column";
                        g.domElement.style.alignItems = isPreviewRow
                            ? "center"
                            : (useTwoCol ? "center" : "stretch");
                        g.domElement.style.gap = (useTwoCol ? 8 : 4) + "px";
                    }
                }
            }

            var globalTwoCol = (w >= TWO_COL_BREAKPOINT);
            if (forceReflow || lastGlobalTwoCol !== globalTwoCol) {
                lastGlobalTwoCol = globalTwoCol;
                anyModeChanged = true;
                var si;
                for (si = 0; si < responsiveSliders.length; si++) {
                    var sc = responsiveSliders[si];
                    var lblW = sc.isToggleSlider ? (globalTwoCol ? 76 : 92) : (globalTwoCol ? 84 : 96);
                    var txtW = globalTwoCol ? 36 : 42;
                    var gapW = globalTwoCol ? 4 : 6;
                    sc.label.preferredSize = [lblW, -1];
                    sc.edittext.preferredSize = [txtW, 20];
                    sc.group.spacing = gapW;

                    if (sc.isToggleSlider && sc.checkbox && sc.checkbox.domElement) {
                        var chkWrap = sc.checkbox.domElement.parentNode;
                        if (chkWrap && chkWrap.style) chkWrap.style.width = lblW + "px";
                    } else if (sc.label && sc.label.domElement && sc.label.domElement.style) {
                        sc.label.domElement.style.width = lblW + "px";
                    }
                    if (sc.edittext && sc.edittext.domElement && sc.edittext.domElement.style) {
                        sc.edittext.domElement.style.width = txtW + "px";
                    }
                    if (sc.group && sc.group.domElement && sc.group.domElement.style) {
                        sc.group.domElement.style.gap = gapW + "px";
                    }
                }
            }

            // Native After Effects ScriptUI AutoLayout reflow / resize
            if (!win.domWrapper && win.layout) {
                try {
                    if (anyModeChanged) win.layout.layout(true);
                    else win.layout.resize();
                } catch (eLay) {}
            }
        }

        win.onResizing = win.onResize = function () {
            applyResponsiveLayout(false);
        };

        if (win instanceof Window) {
            win.center();
            win.show();
        } else if (win.layout) {
            win.layout.layout(true);
        }

        applyResponsiveLayout(true);

        if (win.domWrapper && typeof ResizeObserver === "function") {
            try {
                var ro = new ResizeObserver(function () {
                    applyResponsiveLayout(false);
                });
                ro.observe(win.domWrapper);
            } catch (eRO) {}
        }

        setTimeoutSafe(function () {
            applyResponsiveLayout(false);
            refreshPreviewCanvas();
        });

        return win;
    }

    function setTimeoutSafe(fn) {
        if (typeof setTimeout === "function") {
            setTimeout(fn, 30);
        } else {
            try { fn(); } catch (e) {}
        }
    }

    buildUI(thisObj);

})(this);
