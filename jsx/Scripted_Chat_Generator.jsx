// =============================================================================
// ADOBE AFTER EFFECTS EXTENDSCRIPT & SCRIPTUI PANEL:
// AE SCRIPTED COMIC CHAT GENERATOR (Scripted_Chat_Generator.jsx v2.0.0)
// =============================================================================
//
// Rebuilt from the ground up on top of:
//   - AE-comic-text-bubble   (8 comic balloon geometries, 6 tail styles, wobbly
//                             outlines, variable/dotted strokes, Clementine /
//                             Bloat / Sparse Dotted / Rovi animations, Seed)
//   - AE-text-precomp        (Zero-shift precomposition with non-clipping bounds)
//   - AE-Align-AnchorPoint   (Exact center anchor alignment without shift)
//   - AE-advanced-text-wrap  (pretty / balance / auto / none text wrapping)
//   - AE-replace-color-emojis / AE-Text-Highlight compatible layer structure
//
// Features:
//   - Multi-message animated comic chat conversations from /conversation/*.json
//   - Emoji Reactions ("reactions": [{ emoji, count, delay }]) with bounce pop-in
//   - Automatic timestamps (24h / 12h), independent real vs. fake delays
//   - Per-message comic balloon, tail, stroke, color & animation overrides
//   - Automatic vertical overflow scrolling & screen mask clipping
//   - ES3-safe for Adobe After Effects CS6 - CC 2026+ & AE_JS_builder
// =============================================================================

(function (thisObj) {
    "use strict";

    var SCRIPT_NAME    = "AE Scripted Comic Chat";
    var SCRIPT_VERSION = "v2.0.0";
    var REPO_URL       = "https://github.com/work2survive/AE_scripted_Chat";
    var COMIC_BUBBLE_URL = "https://github.com/work2survive/AE-comic-text-bubble";
    var PRECOMP_URL    = "https://github.com/work2survive/AE-text-precomp";
    var ALIGN_URL      = "https://github.com/work2survive/AE-Align-AnchorPoint";
    var EMOJIS_URL     = "https://github.com/work2survive/AE-replace-color-emojis";
    var WRAP_URL       = "https://github.com/work2survive/AE-advanced-text-wrap";
    var HIGHLIGHT_URL  = "https://github.com/work2survive/AE-Text-Highlight";
    var LIVE_DEMO_URL  = "https://work2survive.github.io/AE_JS_builder/?jsx=Scripted_Chat_Generator.jsx&autobuild=true";

    // =========================================================================
    // 1. SAFE ENVIRONMENT, POLYFILLS & ES3 JSON HELPERS
    // =========================================================================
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

    function hexToRgb(hex) {
        if (!hex) return [1.0, 1.0, 1.0];
        var str = String(hex);
        var rgbaM = str.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
        if (rgbaM) {
            return [
                clampNum(parseFloat(rgbaM[1]) / 255, 0, 1, 1),
                clampNum(parseFloat(rgbaM[2]) / 255, 0, 1, 1),
                clampNum(parseFloat(rgbaM[3]) / 255, 0, 1, 1)
            ];
        }
        var clean = str.replace("#", "");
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
        var r = Math.max(0, Math.min(255, Math.round((rgb[0] || 0) * 255)));
        var g = Math.max(0, Math.min(255, Math.round((rgb[1] || 0) * 255)));
        var b = Math.max(0, Math.min(255, Math.round((rgb[2] || 0) * 255)));
        var toHex = function (n) {
            var s = n.toString(16).toUpperCase();
            return s.length < 2 ? "0" + s : s;
        };
        return "#" + toHex(r) + toHex(g) + toHex(b);
    }

    function openExternalUrl(url) {
        if (!url) return;
        try {
            if (typeof window !== "undefined" && typeof window.open === "function") {
                window.open(url, "_blank");
                return;
            }
        } catch (eWin) {}
        try {
            if (typeof system !== "undefined" && typeof system.callSystem === "function") {
                var isMac = ($.os && $.os.indexOf("Mac") !== -1);
                if (isMac) system.callSystem('open "' + url + '"');
                else system.callSystem('cmd.exe /c start "" "' + url + '"');
            }
        } catch (eSys) {}
    }

    // =========================================================================
    // 2. DETERMINISTIC SEEDED PRNG (From AE-comic-text-bubble)
    // =========================================================================
    function imul32(a, b) {
        var ah = (a >>> 16) & 0xffff;
        var al = a & 0xffff;
        var bh = (b >>> 16) & 0xffff;
        var bl = b & 0xffff;
        return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
    }

    function sanitizeSeedNumber(val, fallback) {
        var fb = (fallback !== undefined) ? (Math.floor(Math.abs(fallback)) >>> 0) : 48271;
        if (fb === 0) fb = 48271;
        if (val === undefined || val === null || val === "") return fb;
        var s = trimStr(String(val));
        if (/^-?\d+$/.test(s)) {
            var n = parseInt(s, 10);
            if (!isNaN(n) && isFinite(n)) {
                var u = (Math.floor(Math.abs(n)) % 2147483647) >>> 0;
                return u === 0 ? fb : u;
            }
        }
        var h = 2166136261 >>> 0;
        for (var i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = imul32(h, 16777619) >>> 0;
        }
        h = (h % 2147483647) >>> 0;
        return h === 0 ? fb : h;
    }

    function generateRandomSeedNumber(excludeSeed) {
        var s = 48271;
        for (var attempt = 0; attempt < 5; attempt++) {
            var hi = Math.floor(Math.random() * 32767) & 0x7fff;
            var lo = Math.floor(Math.random() * 65535) & 0xffff;
            s = (((hi << 16) | lo) % 2147483646) + 1;
            if (s !== excludeSeed) break;
        }
        return s;
    }

    function seededRandomUnit(seedNum, channelId, indexA, indexB) {
        var h = sanitizeSeedNumber(seedNum, 48271);
        h ^= imul32((channelId || 1) | 0, 0x9e3779b1);
        h = imul32(h ^ (h >>> 16), 0x85ebca6b);
        h ^= imul32(((indexA || 0) + 1) | 0, 0xc2b2ae35);
        h = imul32(h ^ (h >>> 13), 0x27d4eb2f);
        if (indexB !== undefined) {
            h ^= imul32(((indexB || 0) + 1) | 0, 0x165667b1);
            h = imul32(h ^ (h >>> 15), 0x85ebca6b);
        }
        h = (h ^ (h >>> 16)) >>> 0;
        return (h % 1000000) / 1000000;
    }

    function seededRandomSigned(seedNum, channelId, indexA, indexB) {
        return seededRandomUnit(seedNum, channelId, indexA, indexB) * 2.0 - 1.0;
    }

    // =========================================================================
    // 3. PRESETS, FONTS & CONVERSATION DATA MANAGER
    // =========================================================================
    var GEOMETRY_OPTIONS = [
        { id: "rounded",      label: "Rounded Corners" },
        { id: "square",       label: "Square" },
        { id: "electric",     label: "Electric" },
        { id: "cloud",        label: "Cloud Shape (Thoughts)" },
        { id: "explosion",    label: "Explosion / Shout" },
        { id: "wobbly",       label: "Wobbly" },
        { id: "bubble_lines", label: "Bubble Lines" },
        { id: "blocky",       label: "Blocky" }
    ];

    var TAIL_STYLE_OPTIONS = [
        { id: "curved_triangle", label: "Curved Triangle" },
        { id: "triangle",        label: "Triangle Sharp" },
        { id: "lightning",       label: "Lightning Shaped" },
        { id: "clouds",          label: "Thinking Clouds" },
        { id: "line",            label: "Line" },
        { id: "none",            label: "None" }
    ];

    var STROKE_STYLE_OPTIONS = [
        { id: "solid",    label: "Solid" },
        { id: "variable", label: "Variable Thickness" },
        { id: "dotted",   label: "Dotted (Whisper)" },
        { id: "none",     label: "None" }
    ];

    var ANIM_STYLE_OPTIONS = [
        { id: "clementine",    label: "Clementine (Stroke + Fade)" },
        { id: "bloat",         label: "Bloat (Path Width Expand)" },
        { id: "sparse_dotted", label: "Sparse Dotted to Solid" },
        { id: "rovi",          label: "Rovi (Inner-Glow Fill)" },
        { id: "none",          label: "None (Pop / Fade)" }
    ];

    var TEXT_WRAP_OPTIONS = ["pretty", "balance", "auto", "none"];
    var TEXT_EFFECT_OPTIONS = ["none", "nod", "shake", "blink"];

    var FONTS = [
        { name: "SF Pro (Apple / iOS)",      family: "SFProText-Regular", aeCandidates: ["SFProText-Regular", "SFProDisplay-Regular", "HelveticaNeue", "ArialMT", "Arial"] },
        { name: "Roboto (Google / Android)", family: "Roboto-Regular",    aeCandidates: ["Roboto-Regular", "GoogleSans-Regular", "SegoeUI", "ArialMT", "Arial"] },
        { name: "Comic Sans / Chalkboard",   family: "ComicSansMS",       aeCandidates: ["ComicSansMS", "ChalkboardSE-Regular", "Chalkboard", "ArialMT", "Arial"] },
        { name: "Segoe UI (Windows)",        family: "SegoeUI",           aeCandidates: ["SegoeUI", "Tahoma", "ArialMT", "Arial"] },
        { name: "Helvetica Neue",            family: "HelveticaNeue",     aeCandidates: ["HelveticaNeue", "Helvetica", "ArialMT", "Arial"] },
        { name: "Inter",                     family: "Inter-Regular",     aeCandidates: ["Inter-Regular", "Inter", "SegoeUI", "ArialMT", "Arial"] },
        { name: "Open Sans",                 family: "OpenSans-Regular",  aeCandidates: ["OpenSans-Regular", "OpenSans", "SegoeUI", "ArialMT", "Arial"] },
        { name: "System Default",            family: "ArialMT",           aeCandidates: ["ArialMT", "Arial", "HelveticaNeue", "SegoeUI"] }
    ];

    var EMOJI_FONTS = [
        { name: "Auto (Preset Default)",       family: "NotoColorEmoji",    aeCandidates: ["NotoColorEmoji", "AppleColorEmoji", "SegoeUIEmoji"] },
        { name: "Noto Color Emoji (Google)",   family: "NotoColorEmoji",    aeCandidates: ["NotoColorEmoji", "NotoColorEmoji-Regular", "SegoeUIEmoji", "AppleColorEmoji"] },
        { name: "Apple Color Emoji (Apple)",   family: "AppleColorEmoji",   aeCandidates: ["AppleColorEmoji", "NotoColorEmoji", "SegoeUIEmoji"] },
        { name: "Segoe UI Emoji (Windows)",    family: "SegoeUIEmoji",      aeCandidates: ["SegoeUIEmoji", "NotoColorEmoji", "AppleColorEmoji"] },
        { name: "Twemoji Mozilla (Twitter)",   family: "TwemojiMozilla",    aeCandidates: ["TwemojiMozilla", "TwitterColorEmoji", "NotoColorEmoji", "SegoeUIEmoji"] }
    ];

    var DEFAULT_PRESETS = {
        "Classic Comic Chat": {
            label: "Classic Comic Speech",
            theme: "light",
            geometry: "rounded",
            padX: 26, padY: 18, cornerRadius: 22,
            wobblyWaves: 0, wobblyDepth: 0,
            tailStyle: "curved_triangle", tailLength: 36, tailStartWidth: 2.4, tailAngle: 12, tailCurve: 45,
            strokeStyle: "solid", strokeWidth: 4, strokeMinWidth: 2, strokeMaxWidth: 7, dotGap: 12,
            animStyle: "clementine",
            font: "SF Pro (Apple / iOS)", bubbleGap: 22,
            screenBg: "#F8FAFC",
            sentFill: "#FFE066", sentStroke: "#111827", sentText: "#111827", sentTime: "#4B5563",
            receivedFill: "#FFFFFF", receivedStroke: "#111827", receivedText: "#111827", receivedTime: "#6B7280",
            reactionFill: "#FFFFFF", reactionStroke: "#111827"
        },
        "Manga Shout & Thought": {
            label: "Manga Ink & Action",
            theme: "light",
            geometry: "electric",
            padX: 30, padY: 20, cornerRadius: 6,
            wobblyWaves: 0, wobblyDepth: 0,
            tailStyle: "triangle", tailLength: 42, tailStartWidth: 2.6, tailAngle: -8, tailCurve: 30,
            strokeStyle: "variable", strokeWidth: 5, strokeMinWidth: 2, strokeMaxWidth: 8, dotGap: 12,
            animStyle: "rovi",
            font: "Roboto (Google / Android)", bubbleGap: 26,
            screenBg: "#FFFDF5",
            sentFill: "#FFEDD5", sentStroke: "#0F172A", sentText: "#0F172A", sentTime: "#7C2D12",
            receivedFill: "#FFFFFF", receivedStroke: "#0F172A", receivedText: "#0F172A", receivedTime: "#475569",
            reactionFill: "#FEF08A", reactionStroke: "#0F172A"
        },
        "Hand-Drawn Wobbly": {
            label: "Hand-Drawn Sketch",
            theme: "light",
            geometry: "wobbly",
            padX: 28, padY: 18, cornerRadius: 20,
            wobblyWaves: 8, wobblyDepth: 18,
            tailStyle: "curved_triangle", tailLength: 34, tailStartWidth: 2.2, tailAngle: 10, tailCurve: 40,
            strokeStyle: "solid", strokeWidth: 3.5, strokeMinWidth: 2, strokeMaxWidth: 6, dotGap: 12,
            animStyle: "clementine",
            font: "Open Sans", bubbleGap: 24,
            screenBg: "#FEF9EF",
            sentFill: "#BAE6FD", sentStroke: "#1E293B", sentText: "#0F172A", sentTime: "#334155",
            receivedFill: "#FFFFFF", receivedStroke: "#1E293B", receivedText: "#0F172A", receivedTime: "#64748B",
            reactionFill: "#FFFBEB", reactionStroke: "#1E293B"
        },
        "Neon Cyber Comic": {
            label: "Neon Dark Mode",
            theme: "dark",
            geometry: "electric",
            padX: 28, padY: 18, cornerRadius: 4,
            wobblyWaves: 0, wobblyDepth: 0,
            tailStyle: "lightning", tailLength: 40, tailStartWidth: 2.2, tailAngle: 14, tailCurve: 35,
            strokeStyle: "solid", strokeWidth: 3.5, strokeMinWidth: 2, strokeMaxWidth: 7, dotGap: 12,
            animStyle: "rovi",
            font: "Inter", bubbleGap: 24,
            screenBg: "#0B0F19",
            sentFill: "#1E1B4B", sentStroke: "#38BDF8", sentText: "#F8FAFC", sentTime: "#7DD3FC",
            receivedFill: "#111827", receivedStroke: "#F472B6", receivedText: "#F8FAFC", receivedTime: "#F9A8D4",
            reactionFill: "#1E293B", reactionStroke: "#38BDF8"
        },
        "Whisper & Ink": {
            label: "Midnight Whisper",
            theme: "dark",
            geometry: "rounded",
            padX: 24, padY: 16, cornerRadius: 22,
            wobblyWaves: 6, wobblyDepth: 10,
            tailStyle: "clouds", tailLength: 36, tailStartWidth: 2.0, tailAngle: 12, tailCurve: 40,
            strokeStyle: "dotted", strokeWidth: 3.5, strokeMinWidth: 2, strokeMaxWidth: 6, dotGap: 12,
            animStyle: "sparse_dotted",
            font: "Roboto (Google / Android)", bubbleGap: 24,
            screenBg: "#0F172A",
            sentFill: "#1E293B", sentStroke: "#94A3B8", sentText: "#F1F5F9", sentTime: "#94A3B8",
            receivedFill: "#172554", receivedStroke: "#60A5FA", receivedText: "#EFF6FF", receivedTime: "#93C5FD",
            reactionFill: "#1E293B", reactionStroke: "#94A3B8"
        },
        "Bubble Lines Pop": {
            label: "Stepped Bubble Lines",
            theme: "light",
            geometry: "bubble_lines",
            padX: 22, padY: 14, cornerRadius: 16,
            wobblyWaves: 0, wobblyDepth: 0,
            tailStyle: "triangle", tailLength: 32, tailStartWidth: 2.2, tailAngle: 10, tailCurve: 40,
            strokeStyle: "solid", strokeWidth: 3.5, strokeMinWidth: 2, strokeMaxWidth: 6, dotGap: 12,
            animStyle: "bloat",
            font: "SF Pro (Apple / iOS)", bubbleGap: 22,
            screenBg: "#FFFFFF",
            sentFill: "#DCFCE7", sentStroke: "#14532D", sentText: "#14532D", sentTime: "#166534",
            receivedFill: "#F3F4F6", receivedStroke: "#1F2937", receivedText: "#111827", receivedTime: "#6B7280",
            reactionFill: "#FFFFFF", reactionStroke: "#14532D"
        }
    };

    var PRESETS = cloneObject(DEFAULT_PRESETS);
    var presetKeys = [];
    function updatePresetKeys() {
        presetKeys = [];
        for (var k in PRESETS) {
            if (PRESETS.hasOwnProperty(k)) presetKeys.push(k);
        }
    }
    updatePresetKeys();

    function makeFallbackFolder(pathStr) {
        return {
            fsName: pathStr || ".",
            exists: false,
            create: function () {},
            getFiles: function () { return []; }
        };
    }

    function getScriptBaseFolder() {
        try {
            if (typeof File !== "undefined" && typeof $ !== "undefined" && $.fileName) {
                var sf = new File($.fileName);
                if (sf && sf.parent && sf.parent.exists) return sf.parent;
            }
        } catch (e) {}
        try {
            if (typeof Folder !== "undefined" && Folder.myDocuments) return Folder.myDocuments;
        } catch (e2) {}
        return makeFallbackFolder(".");
    }

    function loadPresetsFromFile() {
        try {
            var base = getScriptBaseFolder();
            var pFolderPath = (base && base.fsName ? base.fsName : ".") + "/message bubble presets";
            if (typeof Folder !== "undefined") {
                var pf = new Folder(pFolderPath);
                if (!pf.exists) { try { pf.create(); } catch (e) {} }
            }
            if (typeof File !== "undefined") {
                var f = new File(pFolderPath + "/presets.json");
                if (f.exists) {
                    f.encoding = "UTF-8";
                    if (f.open("r")) {
                        var raw = f.read();
                        f.close();
                        var parsed = JSONSafe.parse(raw);
                        if (parsed && typeof parsed === "object") {
                            var prMap = parsed.presets ? parsed.presets : parsed;
                            for (var k in prMap) {
                                if (prMap.hasOwnProperty(k) && k !== "$schema" && k !== "description" && k !== "version") {
                                    PRESETS[k] = prMap[k];
                                }
                            }
                            updatePresetKeys();
                            return true;
                        }
                    }
                }
            }
        } catch (eLoad) {}
        return false;
    }
    loadPresetsFromFile();

    // Built-in fallback conversations (matching /conversation/*.json)
    var DEFAULT_CONVERSATIONS = {
        "comic_hero_banter.json": {
            "version": "2.0",
            "header": {
                "title": "Hero Banter & Rooftop Rescue (Comic Showcase)",
                "contactName": "Captain Volt",
                "preset": "Manga Shout & Thought",
                "theme": "light",
                "initialTimestamp": "16:40",
                "timeFormat": "24h",
                "showTimestamps": true,
                "realDelayBetweenBubbles": 1.0,
                "fakeDelayBetweenBubbles": "+00:01",
                "showReactions": true,
                "reactionDelay": 0.45,
                "seed": 77421,
                "typography": { "fontFamily": "Roboto (Google / Android)", "emojiFont": "Auto (Preset Default)", "textWrap": "pretty", "maxBubbleWidth": 320, "textSize": 20, "leadingPercent": 110, "bubbleGap": 26 },
                "balloon": { "geometry": "rounded", "padX": 26, "padY": 18, "cornerRadius": 22, "tailStyle": "curved_triangle", "tailLength": 38, "tailStartWidth": 2.4, "tailAngle": 10, "tailCurve": 45 },
                "appearance": {
                    "fillEnabled": true, "fillOpacity": 100, "strokeStyle": "variable", "strokeWidth": 4.5, "strokeMinWidth": 2, "strokeMaxWidth": 7.5,
                    "colors": { "sentFill": "#FFE066", "sentStroke": "#0F172A", "sentText": "#0F172A", "sentTime": "#78350F", "receivedFill": "#FFFFFF", "receivedStroke": "#0F172A", "receivedText": "#0F172A", "receivedTime": "#475569", "reactionFill": "#FEF08A", "reactionStroke": "#0F172A" }
                },
                "screen": { "visible": true, "opacity": 100, "width": 460, "height": 820, "innerPadding": 24, "backgroundColor": "#FFFDF5", "cornerRadius": 36, "autoScroll": true, "clipOverflow": true, "useScreenAsMask": true, "scrollDurationFrames": 8 },
                "animation": { "animStyle": "clementine", "enableIn": true, "inTime": 0.45, "enableOut": false, "outTime": 0.45, "readTime": 2.0, "linkReadTime": true, "secPer25": 1.2, "textAnimationEffect": "none" }
            },
            "messages": [
                { "id": "hero_01", "type": "received", "text": "Uh oh... Doctor Static just shorted out the downtown grid! ⚡", "realDelay": 0.3, "balloon": { "geometry": "electric", "tailStyle": "lightning", "fillColor": "#E0F2FE" }, "reactions": [{ "emoji": "😱", "count": 1, "delay": 0.4 }] },
                { "id": "hero_02", "type": "sent", "text": "WATCH OUT ABOVE!! Incoming mega-drone!! 💥", "realDelay": 1.1, "timestamp": "+00:01", "textEffect": "shake", "balloon": { "geometry": "explosion", "tailStyle": "triangle", "spikeCount": 16, "spikeDepth": 70, "fillColor": "#FCA5A5", "animStyle": "rovi" }, "reactions": [{ "emoji": "💥", "count": 2, "delay": 0.45 }, { "emoji": "🔥", "count": 1, "delay": 0.65 }] },
                { "id": "hero_03", "type": "received", "text": "Wait... did I remember to turn off the toaster before flying out? 🤔", "realDelay": 1.4, "timestamp": "+00:01", "balloon": { "geometry": "cloud", "tailStyle": "clouds", "cloudPuffs": 12, "cloudDepth": 42, "fillColor": "#F8FAFC" }, "reactions": [{ "emoji": "😂", "count": 3, "delay": 0.5 }] },
                { "id": "hero_04", "type": "sent", "text": "Focus, Volt! Left flank is wide open — hit the relay switch!", "realDelay": 1.2, "timestamp": "+00:01", "balloon": { "geometry": "rounded", "tailStyle": "curved_triangle" } },
                { "id": "hero_05", "type": "received", "text": "ZAP! Grid's back online and the drone is toast! ⚡😎", "realDelay": 1.5, "timestamp": "+00:02", "textEffect": "nod", "balloon": { "geometry": "electric", "tailStyle": "lightning", "fillColor": "#DCFCE7" }, "reactions": [{ "emoji": "⚡", "count": 2, "delay": 0.35 }, { "emoji": "🎉", "count": 1, "delay": 0.55 }] },
                { "id": "hero_06", "type": "sent", "text": "BOOM! Cleanest save all week. Tacos on me tonight! 🌮🙌", "realDelay": 1.1, "timestamp": "+00:01", "balloon": { "geometry": "bubble_lines", "tailStyle": "curved_triangle" }, "reactions": [{ "emoji": "❤️", "count": 1, "delay": 0.4 }, { "emoji": "🌮", "count": 2, "delay": 0.6 }] }
            ]
        },
        "comic_midnight_mission.json": {
            "version": "2.0",
            "header": {
                "title": "Midnight Studio Whisper (Dark Comic Demo)",
                "contactName": "Nora Vance",
                "preset": "Whisper & Ink",
                "theme": "dark",
                "initialTimestamp": "23:54",
                "timeFormat": "24h",
                "showTimestamps": true,
                "realDelayBetweenBubbles": 1.0,
                "fakeDelayBetweenBubbles": "+00:01",
                "showReactions": true,
                "reactionDelay": 0.45,
                "seed": 91034,
                "typography": { "fontFamily": "Inter", "emojiFont": "Auto (Preset Default)", "textWrap": "pretty", "maxBubbleWidth": 320, "textSize": 20, "leadingPercent": 110, "bubbleGap": 24 },
                "balloon": { "geometry": "wobbly", "padX": 24, "padY": 16, "cornerRadius": 20, "wobblyWaves": 8, "wobblyDepth": 14, "tailStyle": "curved_triangle", "tailLength": 36, "tailStartWidth": 2.2, "tailAngle": 10, "tailCurve": 40 },
                "appearance": {
                    "fillEnabled": true, "fillOpacity": 100, "strokeStyle": "solid", "strokeWidth": 3.5,
                    "colors": { "sentFill": "#1E1B4B", "sentStroke": "#38BDF8", "sentText": "#F8FAFC", "sentTime": "#7DD3FC", "receivedFill": "#111827", "receivedStroke": "#F472B6", "receivedText": "#F8FAFC", "receivedTime": "#F9A8D4", "reactionFill": "#1E293B", "reactionStroke": "#38BDF8" }
                },
                "screen": { "visible": true, "opacity": 100, "width": 460, "height": 820, "innerPadding": 24, "backgroundColor": "#0B0F19", "cornerRadius": 36, "autoScroll": true, "clipOverflow": true, "useScreenAsMask": true, "scrollDurationFrames": 8 },
                "animation": { "animStyle": "sparse_dotted", "enableIn": true, "inTime": 0.45, "enableOut": false, "outTime": 0.45, "readTime": 2.0, "linkReadTime": true, "secPer25": 1.2, "textAnimationEffect": "none" }
            },
            "messages": [
                { "id": "mid_01", "type": "received", "text": "psst... are the render nodes still awake? 🤫", "realDelay": 0.3, "balloon": { "geometry": "rounded", "strokeStyle": "dotted", "tailStyle": "clouds" }, "reactions": [{ "emoji": "👀", "count": 1, "delay": 0.4 }] },
                { "id": "mid_02", "type": "sent", "text": "All 4 GPUs humming quietly at 62°C. Last shot finishes in 90 seconds!", "realDelay": 1.2, "timestamp": "+00:01", "balloon": { "geometry": "blocky", "tailStyle": "curved_triangle", "animStyle": "bloat" }, "reactions": [{ "emoji": "🚀", "count": 2, "delay": 0.45 }] },
                { "id": "mid_03", "type": "received", "text": "Wait... did we actually pull off a zero-bug midnight launch?!", "realDelay": 1.5, "timestamp": "+00:02", "textEffect": "shake", "balloon": { "geometry": "electric", "tailStyle": "lightning", "animStyle": "rovi" }, "reactions": [{ "emoji": "🤞", "count": 1, "delay": 0.35 }, { "emoji": "☕", "count": 2, "delay": 0.55 }] },
                { "id": "mid_04", "type": "sent", "text": "100% green across every comp. Uploading the master reel now! ✨", "realDelay": 1.1, "timestamp": "+00:01", "textEffect": "nod", "reactions": [{ "emoji": "🔥", "count": 3, "delay": 0.4 }] },
                { "id": "mid_05", "type": "received", "text": "Legend. Get some sleep — espresso is on me tomorrow morning! ☕🌙", "realDelay": 1.3, "timestamp": "+00:02", "reactions": [{ "emoji": "❤️", "count": 1, "delay": 0.4 }] }
            ]
        },
        "rcs_home_invitation.json": {
            "version": "2.0",
            "header": {
                "title": "Home Check-in & Dinner (Comic Chat Demo)",
                "contactName": "Maya Lin",
                "preset": "Classic Comic Chat",
                "theme": "light",
                "initialTimestamp": "14:20",
                "timeFormat": "24h",
                "showTimestamps": true,
                "realDelayBetweenBubbles": 1.0,
                "fakeDelayBetweenBubbles": "+00:01",
                "showReactions": true,
                "reactionDelay": 0.45,
                "seed": 48271,
                "typography": { "fontFamily": "Roboto (Google / Android)", "emojiFont": "Auto (Preset Default)", "textWrap": "pretty", "maxBubbleWidth": 320, "textSize": 20, "leadingPercent": 110, "bubbleGap": 22 },
                "balloon": { "geometry": "rounded", "padX": 26, "padY": 18, "cornerRadius": 22, "tailStyle": "curved_triangle", "tailLength": 36, "tailStartWidth": 2.4, "tailAngle": 12, "tailCurve": 45 },
                "appearance": {
                    "fillEnabled": true, "fillOpacity": 100, "strokeStyle": "solid", "strokeWidth": 4,
                    "colors": { "sentFill": "#FFE066", "sentStroke": "#111827", "sentText": "#111827", "sentTime": "#4B5563", "receivedFill": "#FFFFFF", "receivedStroke": "#111827", "receivedText": "#111827", "receivedTime": "#6B7280", "reactionFill": "#FFFFFF", "reactionStroke": "#111827" }
                },
                "screen": { "visible": true, "opacity": 100, "width": 460, "height": 820, "innerPadding": 24, "backgroundColor": "#F8FAFC", "cornerRadius": 36, "autoScroll": true, "clipOverflow": true, "useScreenAsMask": true, "scrollDurationFrames": 8 },
                "animation": { "animStyle": "clementine", "enableIn": true, "inTime": 0.45, "enableOut": false, "outTime": 0.45, "readTime": 2.0, "linkReadTime": true, "secPer25": 1.2, "textAnimationEffect": "none" }
            },
            "messages": [
                { "id": "rcs_01", "type": "sent", "text": "Just wrapped up the edit at the studio! Heading back now 🎬✨", "realDelay": 0.2 },
                { "id": "rcs_02", "type": "received", "text": "Hey, are you at home?", "realDelay": 2.0, "timestamp": "+00:02" },
                { "id": "rcs_03", "type": "sent", "text": "Just unlocked the front door! Why, what's up? 🔑🏠", "realDelay": 1.2, "timestamp": "+00:01" },
                { "id": "rcs_04", "type": "received", "text": "Look outside on the porch, I dropped off iced lattes and croissants ☕🥐", "realDelay": 1.8, "timestamp": "14:26", "reactions": [{ "emoji": "☕", "count": 1, "delay": 0.4 }, { "emoji": "❤️", "count": 1, "delay": 0.6 }] },
                { "id": "rcs_05", "type": "sent", "text": "NO WAY!! You are an absolute lifesaver 😭🙌", "realDelay": 1.0, "timestamp": "+00:01", "textEffect": "nod", "balloon": { "geometry": "explosion", "spikeCount": 14, "spikeDepth": 65, "fillColor": "#FEF08A" }, "reactions": [{ "emoji": "🙌", "count": 1, "delay": 0.4 }] },
                { "id": "rcs_06", "type": "received", "text": "Haha enjoy! Did you finish rendering the motion graphics reel?", "realDelay": 1.5, "timestamp": "+00:02" },
                { "id": "rcs_07", "type": "sent", "text": "Yep! Exporting the final ProRes master right now. Want to preview it tonight? 🚀", "realDelay": 1.2, "timestamp": "+00:01" },
                { "id": "rcs_08", "type": "received", "text": "100%! Come by around 7pm and we'll order pizza 🍕🔥", "realDelay": 1.5, "timestamp": "+00:04", "reactions": [{ "emoji": "🍕", "count": 2, "delay": 0.45 }] }
            ]
        }
    };

    var conversationList = []; // { label, sourceType, fileObj, projectItem, data }

    function getConversationFolder() {
        var base = getScriptBaseFolder();
        var targetPath = (base && base.fsName ? base.fsName : ".") + "/conversation";
        try {
            if (typeof Folder !== "undefined") {
                var cf = new Folder(targetPath);
                if (!cf.exists) { try { cf.create(); } catch (e) {} }
                return cf;
            }
        } catch (e2) {}
        return makeFallbackFolder(targetPath);
    }

    function scanConversationFolder() {
        conversationList = [];
        var seenNames = {};
        try {
            var folder = getConversationFolder();
            if (folder && folder.exists) {
                var files = folder.getFiles("*.json");
                if (files && files.length) {
                    files.sort(function (a, b) {
                        var na = (a.name || "").toLowerCase();
                        var nb = (b.name || "").toLowerCase();
                        return na < nb ? -1 : (na > nb ? 1 : 0);
                    });
                    for (var i = 0; i < files.length; i++) {
                        var f = files[i];
                        var fname = String(f.name || "");
                        if (fname === "conversation_schema.json") continue;
                        try {
                            f.encoding = "UTF-8";
                            if (f.open("r")) {
                                var txt = f.read();
                                f.close();
                                var data = JSONSafe.parse(txt);
                                if (data && data.messages) {
                                    conversationList.push({
                                        label: fname,
                                        sourceType: "file",
                                        fileObj: f,
                                        projectItem: null,
                                        data: data
                                    });
                                    seenNames[fname] = true;
                                }
                            }
                        } catch (eRead) {}
                    }
                }
            }
        } catch (eFolder) {}

        // Also scan AE Project Panel for .json footage items
        try {
            if (typeof app !== "undefined" && app.project && app.project.items) {
                var pCount = app.project.items.length;
                for (var pi = 1; pi <= pCount; pi++) {
                    var item = app.project.items[pi] || app.project.items[pi - 1];
                    if (item && item instanceof FootageItem && item.file && /\.json$/i.test(item.name)) {
                        var pname = String(item.name);
                        if (pname === "conversation_schema.json") continue;
                        try {
                            var pf = item.file;
                            pf.encoding = "UTF-8";
                            if (pf.open("r")) {
                                var ptxt = pf.read();
                                pf.close();
                                var pdata = JSONSafe.parse(ptxt);
                                if (pdata && pdata.messages) {
                                    conversationList.push({
                                        label: "[AE] " + pname,
                                        sourceType: "project",
                                        fileObj: pf,
                                        projectItem: item,
                                        data: pdata
                                    });
                                }
                            }
                        } catch (eP) {}
                    }
                }
            }
        } catch (eProj) {}

        // Fallback built-in conversations if folder is empty (e.g., browser simulator)
        if (conversationList.length === 0) {
            for (var dk in DEFAULT_CONVERSATIONS) {
                if (DEFAULT_CONVERSATIONS.hasOwnProperty(dk) && !seenNames[dk]) {
                    conversationList.push({
                        label: dk,
                        sourceType: "builtin",
                        fileObj: null,
                        projectItem: null,
                        data: cloneObject(DEFAULT_CONVERSATIONS[dk])
                    });
                }
            }
        }
    }

    // =========================================================================
    // 4. TIMESTAMP, REAL DELAY & REACTION NORMALIZATION ENGINE
    // =========================================================================
    function parseTimeToMinutes(timeStr) {
        if (!timeStr) return 9 * 60 + 41;
        var s = trimStr(String(timeStr)).toUpperCase();
        var isPM = s.indexOf("PM") !== -1;
        var isAM = s.indexOf("AM") !== -1;
        s = s.replace(/AM|PM/g, "");
        s = trimStr(s);
        var parts = s.split(":");
        var hh = parseInt(parts[0], 10);
        var mm = parts.length > 1 ? parseInt(parts[1], 10) : 0;
        if (isNaN(hh)) hh = 9;
        if (isNaN(mm)) mm = 41;
        if (isPM && hh < 12) hh += 12;
        if (isAM && hh === 12) hh = 0;
        hh = ((hh % 24) + 24) % 24;
        mm = ((mm % 60) + 60) % 60;
        return hh * 60 + mm;
    }

    function parseDeltaMinutes(deltaStr) {
        if (!deltaStr) return 1;
        var s = trimStr(String(deltaStr));
        if (s.charAt(0) === "+") s = s.substring(1);
        var parts = s.split(":");
        if (parts.length >= 2) {
            var hh = parseInt(parts[0], 10) || 0;
            var mm = parseInt(parts[1], 10) || 0;
            return hh * 60 + mm;
        }
        var mOnly = parseInt(s, 10);
        return isNaN(mOnly) ? 1 : mOnly;
    }

    function formatMinutesToClock(totalMins, timeFormat) {
        var mins = ((Math.round(totalMins) % 1440) + 1440) % 1440;
        var hh = Math.floor(mins / 60);
        var mm = mins % 60;
        var mmStr = (mm < 10 ? "0" : "") + mm;
        if (timeFormat === "12h") {
            var suffix = (hh >= 12) ? "PM" : "AM";
            var h12 = hh % 12;
            if (h12 === 0) h12 = 12;
            return h12 + ":" + mmStr + " " + suffix;
        }
        var hhStr = (hh < 10 ? "0" : "") + hh;
        return hhStr + ":" + mmStr;
    }

    function normalizeReactionsList(rawReactions, defaultDelay) {
        var out = [];
        if (!rawReactions) return out;
        var arr = (rawReactions instanceof Array || Object.prototype.toString.call(rawReactions) === "[object Array]")
            ? rawReactions
            : [rawReactions];
        for (var i = 0; i < arr.length; i++) {
            var item = arr[i];
            if (!item) continue;
            if (typeof item === "string") {
                var eStr = trimStr(item);
                if (eStr.length > 0) {
                    out.push({ emoji: eStr, count: 1, delay: defaultDelay + i * 0.15 });
                }
            } else if (typeof item === "object" && item.emoji) {
                var cnt = parseInt(item.count, 10);
                if (isNaN(cnt) || cnt < 1) cnt = 1;
                var dly = (item.delay !== undefined && !isNaN(parseFloat(item.delay)))
                    ? Math.max(0, parseFloat(item.delay))
                    : (defaultDelay + i * 0.15);
                out.push({ emoji: String(item.emoji), count: cnt, delay: dly });
            }
        }
        return out;
    }

    function computeConversationSchedule(convData, hdr) {
        var msgs = (convData && convData.messages) ? convData.messages : [];
        var schedule = [];
        var currentTimeSec = 0.0;
        var currentClockMins = parseTimeToMinutes(hdr.initialTimestamp || "14:20");
        var defaultRealDelay = Math.max(0, parseFloat(hdr.realDelayBetweenBubbles) || 1.0);
        var defaultFakeMins = parseDeltaMinutes(hdr.fakeDelayBetweenBubbles || "+00:01");
        var defaultReactionDelay = Math.max(0, parseFloat(hdr.reactionDelay) || 0.45);
        var timeFormat = (hdr.timeFormat === "12h") ? "12h" : "24h";

        for (var i = 0; i < msgs.length; i++) {
            var m = msgs[i] || {};
            var dir = (m.type === "sent" || m.direction === "sent") ? "sent" : "received";
            var textStr = (m.text !== undefined && m.text !== null) ? String(m.text) : "";
            if (textStr.length > 500) textStr = textStr.substring(0, 500);

            var rDelay = (m.realDelay !== undefined && m.realDelay !== null && !isNaN(parseFloat(m.realDelay)))
                ? Math.max(0, parseFloat(m.realDelay))
                : (i === 0 ? 0.2 : defaultRealDelay);
            currentTimeSec += rDelay;

            var tsRaw = (m.timestamp !== undefined && m.timestamp !== null) ? trimStr(String(m.timestamp)) : "";
            if (tsRaw.length > 0) {
                if (tsRaw.charAt(0) === "+") currentClockMins += parseDeltaMinutes(tsRaw);
                else currentClockMins = parseTimeToMinutes(tsRaw);
            } else if (i > 0) {
                currentClockMins += defaultFakeMins;
            }

            var formattedTs = formatMinutesToClock(currentClockMins, timeFormat);
            var nextM = (i + 1 < msgs.length) ? msgs[i + 1] : null;
            var nextDir = nextM ? ((nextM.type === "sent" || nextM.direction === "sent") ? "sent" : "received") : null;
            var smartTailShow = hdr.smartGroupTails ? (nextDir !== dir) : true;
            var showTail = (m.showTail !== undefined) ? Boolean(m.showTail) : smartTailShow;
            var showTs = (m.showTimestamp !== undefined) ? Boolean(m.showTimestamp) : (hdr.showTimestamps !== false);

            var reactions = (hdr.showReactions !== false)
                ? normalizeReactionsList(m.reactions, defaultReactionDelay)
                : [];

            schedule.push({
                index: i,
                id: m.id || ("msg_" + (i + 1)),
                direction: dir,
                text: textStr,
                startTime: currentTimeSec,
                formattedTimestamp: formattedTs,
                showTail: showTail,
                showTimestamp: showTs,
                textWrap: m.textWrap || hdr.textWrap || "pretty",
                textEffect: m.textEffect || hdr.textAnimationEffect || "none",
                balloonOverride: m.balloon || null,
                reactions: reactions
            });
        }
        return schedule;
    }

    // =========================================================================
    // 5. UNICODE EMOJI DETECTION & ADVANCED TEXT WRAPPING
    // =========================================================================
    function isEmojiCodePoint(cp) {
        if (cp >= 0x1F300 && cp <= 0x1FAFF) return true;
        if (cp >= 0x2600 && cp <= 0x27BF) return true;
        if (cp >= 0x2300 && cp <= 0x23FF) return true;
        if (cp >= 0x2B00 && cp <= 0x2BFF) return true;
        if (cp === 0xFE0F || cp === 0x200D || cp === 0x20E3) return true;
        return false;
    }

    function applyEmojiFontRanges(textDoc, str, emojiFontFamily) {
        if (!emojiFontFamily || !textDoc || typeof textDoc.characterRange !== "function") return;
        try {
            var len = str.length;
            var inRun = false;
            var runStart = 0;
            var i = 0;
            while (i < len) {
                var c = str.charCodeAt(i);
                var step = 1;
                var cp = c;
                if (c >= 0xD800 && c <= 0xDBFF && i + 1 < len) {
                    var c2 = str.charCodeAt(i + 1);
                    if (c2 >= 0xDC00 && c2 <= 0xDFFF) {
                        cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
                        step = 2;
                    }
                }
                var isEm = isEmojiCodePoint(cp);
                if (isEm && !inRun) {
                    inRun = true;
                    runStart = i;
                } else if (!isEm && inRun) {
                    try { textDoc.characterRange(runStart, i).font = emojiFontFamily; } catch (eR) {}
                    inRun = false;
                }
                i += step;
            }
            if (inRun) {
                try { textDoc.characterRange(runStart, len).font = emojiFontFamily; } catch (eR2) {}
            }
        } catch (eAll) {}
    }

    function estimateWordWidthPx(word, fontSize) {
        var w = 0;
        for (var i = 0; i < word.length; i++) {
            var ch = word.charAt(i);
            var code = word.charCodeAt(i);
            if (code >= 0xD800 && code <= 0xDBFF) {
                w += fontSize * 1.1;
                i++;
            } else if ("ilIj.,:;|!'`".indexOf(ch) !== -1) {
                w += fontSize * 0.30;
            } else if ("mwMW@#%&".indexOf(ch) !== -1) {
                w += fontSize * 0.86;
            } else if (ch >= "A" && ch <= "Z") {
                w += fontSize * 0.68;
            } else if (ch === " ") {
                w += fontSize * 0.28;
            } else {
                w += fontSize * 0.56;
            }
        }
        return w;
    }

    function wrapTextLines(rawText, maxTextWidthPx, fontSize, wrapMode) {
        var text = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        var paragraphs = text.split("\n");
        var allLines = [];
        var spaceW = fontSize * 0.28;

        for (var p = 0; p < paragraphs.length; p++) {
            var para = trimStr(paragraphs[p]);
            if (para.length === 0) {
                allLines.push("");
                continue;
            }
            if (wrapMode === "none") {
                allLines.push(para);
                continue;
            }
            var words = para.split(/\s+/);
            var greedyLines = [];
            var curLine = words[0];
            var curW = estimateWordWidthPx(words[0], fontSize);

            for (var wi = 1; wi < words.length; wi++) {
                var ww = estimateWordWidthPx(words[wi], fontSize);
                if (curW + spaceW + ww <= maxTextWidthPx) {
                    curLine += " " + words[wi];
                    curW += spaceW + ww;
                } else {
                    greedyLines.push(curLine);
                    curLine = words[wi];
                    curW = ww;
                }
            }
            greedyLines.push(curLine);

            // "balance" or "pretty": avoid single-word orphan on last line or balance 2+ lines
            if ((wrapMode === "balance" || wrapMode === "pretty") && greedyLines.length >= 2) {
                var totalW = 0;
                for (var li = 0; li < words.length; li++) {
                    totalW += estimateWordWidthPx(words[li], fontSize) + (li > 0 ? spaceW : 0);
                }
                var targetLineW = (wrapMode === "balance")
                    ? Math.min(maxTextWidthPx, (totalW / greedyLines.length) * 1.08)
                    : maxTextWidthPx;

                if (wrapMode === "balance") {
                    var balLines = [];
                    var bLine = words[0];
                    var bW = estimateWordWidthPx(words[0], fontSize);
                    for (var bi = 1; bi < words.length; bi++) {
                        var bww = estimateWordWidthPx(words[bi], fontSize);
                        if (bW + spaceW + bww <= targetLineW || balLines.length >= greedyLines.length - 1) {
                            if (bW + spaceW + bww <= maxTextWidthPx) {
                                bLine += " " + words[bi];
                                bW += spaceW + bww;
                            } else {
                                balLines.push(bLine);
                                bLine = words[bi];
                                bW = bww;
                            }
                        } else {
                            balLines.push(bLine);
                            bLine = words[bi];
                            bW = bww;
                        }
                    }
                    balLines.push(bLine);
                    if (balLines.length <= greedyLines.length) greedyLines = balLines;
                } else if (wrapMode === "pretty") {
                    var lastWords = greedyLines[greedyLines.length - 1].split(/\s+/);
                    var prevWords = greedyLines[greedyLines.length - 2].split(/\s+/);
                    if (lastWords.length === 1 && prevWords.length >= 3) {
                        var moved = prevWords.pop();
                        var candLast = moved + " " + lastWords[0];
                        if (estimateWordWidthPx(candLast, fontSize) <= maxTextWidthPx) {
                            greedyLines[greedyLines.length - 2] = prevWords.join(" ");
                            greedyLines[greedyLines.length - 1] = candLast;
                        }
                    }
                }
            }

            for (var gi = 0; gi < greedyLines.length; gi++) {
                allLines.push(greedyLines[gi]);
            }
        }
        return allLines;
    }

    // =========================================================================
    // 6. AE-COMIC-TEXT-BUBBLE GEOMETRY & CUBIC BEZIER ENGINE
    // =========================================================================
    function lerp2D(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }

    function dist2D(a, b) {
        var dx = b[0] - a[0];
        var dy = b[1] - a[1];
        return Math.sqrt(dx * dx + dy * dy);
    }

    function evalCubicPt(p0, out0, in1, p1, t) {
        var c0 = p0;
        var c1 = [p0[0] + out0[0], p0[1] + out0[1]];
        var c2 = [p1[0] + in1[0],  p1[1] + in1[1]];
        var c3 = p1;
        var u = 1 - t;
        var uu = u * u, tt = t * t;
        var uuu = uu * u, ttt = tt * t;
        return [
            uuu * c0[0] + 3 * uu * t * c1[0] + 3 * u * tt * c2[0] + ttt * c3[0],
            uuu * c0[1] + 3 * uu * t * c1[1] + 3 * u * tt * c2[1] + ttt * c3[1]
        ];
    }

    function splitCubicSegment(seg, t) {
        var p0 = seg.p0;
        var p1 = [seg.p0[0] + seg.out0[0], seg.p0[1] + seg.out0[1]];
        var p2 = [seg.p1[0] + seg.in1[0],  seg.p1[1] + seg.in1[1]];
        var p3 = seg.p1;

        var q0 = lerp2D(p0, p1, t);
        var q1 = lerp2D(p1, p2, t);
        var q2 = lerp2D(p2, p3, t);
        var r0 = lerp2D(q0, q1, t);
        var r1 = lerp2D(q1, q2, t);
        var s  = lerp2D(r0, r1, t);

        return [
            { p0: p0, out0: [q0[0] - p0[0], q0[1] - p0[1]], in1: [r0[0] - s[0], r0[1] - s[1]], p1: s },
            { p0: s,  out0: [r1[0] - s[0], r1[1] - s[1]],   in1: [q2[0] - p3[0], q2[1] - p3[1]], p1: p3 }
        ];
    }

    function annotateArcLengths(rawSegs) {
        var out = [];
        var total = 0;
        for (var i = 0; i < rawSegs.length; i++) {
            var sg = rawSegs[i];
            var samples = [0];
            var prev = sg.p0;
            var segLen = 0;
            var steps = 12;
            for (var k = 1; k <= steps; k++) {
                var pt = evalCubicPt(sg.p0, sg.out0, sg.in1, sg.p1, k / steps);
                segLen += dist2D(prev, pt);
                samples.push(segLen);
                prev = pt;
            }
            if (segLen < 0.0001) segLen = 0.0001;
            out.push({
                p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1,
                len: segLen,
                cumStart: total,
                cumEnd: total + segLen,
                samples: samples
            });
            total += segLen;
        }
        for (var j = 0; j < out.length; j++) {
            out[j].totalLen = total;
            out[j].uStart = out[j].cumStart / total;
            out[j].uEnd   = out[j].cumEnd / total;
        }
        return out;
    }

    function arcFractionToBezierT(seg, frac) {
        var target = frac * seg.len;
        var smp = seg.samples;
        var n = smp.length - 1;
        for (var i = 0; i < n; i++) {
            if (target <= smp[i + 1] || i === n - 1) {
                var span = smp[i + 1] - smp[i];
                var local = span > 0.00001 ? (target - smp[i]) / span : 0;
                return (i + local) / n;
            }
        }
        return 1.0;
    }

    function evaluatePerimeterAtU(segs, uRaw) {
        var u = ((uRaw % 1) + 1) % 1;
        var seg = segs[segs.length - 1];
        for (var i = 0; i < segs.length; i++) {
            if (u <= segs[i].uEnd || i === segs.length - 1) {
                seg = segs[i];
                break;
            }
        }
        var uSpan = Math.max(1e-7, seg.uEnd - seg.uStart);
        var frac = Math.max(0, Math.min(1, (u - seg.uStart) / uSpan));
        var t = arcFractionToBezierT(seg, frac);
        var pt = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, t);

        var dt = 0.002;
        var ptA = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, Math.max(0, t - dt));
        var ptB = evalCubicPt(seg.p0, seg.out0, seg.in1, seg.p1, Math.min(1, t + dt));
        var tx = ptB[0] - ptA[0];
        var ty = ptB[1] - ptA[1];
        var tLen = Math.sqrt(tx * tx + ty * ty) || 1;
        tx /= tLen;
        ty /= tLen;
        return {
            point: pt,
            tangent: [tx, ty],
            normal: [ty, -tx]
        };
    }

    function extractSubpathBetweenU(segs, uStartRaw, uEndRaw) {
        var uS = ((uStartRaw % 1) + 1) % 1;
        var uE = ((uEndRaw % 1) + 1) % 1;

        function locate(uVal) {
            for (var i = 0; i < segs.length; i++) {
                if (uVal <= segs[i].uEnd || i === segs.length - 1) {
                    var uSpan = Math.max(1e-7, segs[i].uEnd - segs[i].uStart);
                    var frac = Math.max(0, Math.min(1, (uVal - segs[i].uStart) / uSpan));
                    return { idx: i, t: arcFractionToBezierT(segs[i], frac) };
                }
            }
            return { idx: 0, t: 0 };
        }

        var locS = locate(uS);
        var locE = locate(uE);
        var res = [];

        if (uS <= uE && locS.idx === locE.idx) {
            var sg = segs[locS.idx];
            var firstCut = splitCubicSegment(sg, locS.t)[1];
            var tRel = locS.t < 0.9999 ? (locE.t - locS.t) / (1 - locS.t) : 1;
            var midSeg = splitCubicSegment(firstCut, Math.max(0, Math.min(1, tRel)))[0];
            res.push(midSeg);
            return res;
        }

        var sTail = splitCubicSegment(segs[locS.idx], locS.t)[1];
        if (dist2D(sTail.p0, sTail.p1) > 0.05) res.push(sTail);

        var idx = (locS.idx + 1) % segs.length;
        var guard = 0;
        while (idx !== locE.idx && guard < segs.length + 2) {
            res.push({ p0: segs[idx].p0, out0: segs[idx].out0, in1: segs[idx].in1, p1: segs[idx].p1 });
            idx = (idx + 1) % segs.length;
            guard++;
        }

        var eHead = splitCubicSegment(segs[locE.idx], locE.t)[0];
        if (dist2D(eHead.p0, eHead.p1) > 0.05) res.push(eHead);
        return res;
    }

    function superellipsePoint(theta, a, b, n) {
        var ct = Math.cos(theta);
        var st = Math.sin(theta);
        var sgnX = ct >= 0 ? 1 : -1;
        var sgnY = st >= 0 ? 1 : -1;
        return [
            a * sgnX * Math.pow(Math.abs(ct), 2 / n),
            b * sgnY * Math.pow(Math.abs(st), 2 / n)
        ];
    }

    function buildSmoothBasePerimeter(A, B, nExp) {
        var steps = 64;
        var pts = [];
        for (var i = 0; i < steps; i++) {
            var th = -Math.PI * 0.5 + (i / steps) * Math.PI * 2;
            pts.push(superellipsePoint(th, A, B, nExp));
        }
        var raw = [];
        for (var j = 0; j < steps; j++) {
            var p0 = pts[j];
            var p1 = pts[(j + 1) % steps];
            var pPrev = pts[(j - 1 + steps) % steps];
            var pNext = pts[(j + 2) % steps];
            raw.push({
                p0: p0,
                out0: [(p1[0] - pPrev[0]) / 6, (p1[1] - pPrev[1]) / 6],
                in1:  [(p0[0] - pNext[0]) / 6, (p0[1] - pNext[1]) / 6],
                p1: p1
            });
        }
        return annotateArcLengths(raw);
    }

    function computeIntervalWeights(count, randPct, salt, seedVal) {
        var rFrac = clampNum(randPct, 0, 100, 0) / 100.0;
        var weights = [];
        var sumW = 0;
        for (var i = 0; i < count; i++) {
            var w = 1.0;
            if (rFrac > 0.001) {
                var n = seededRandomSigned(seedVal, salt || 101, i);
                w = Math.max(0.22, 1.0 + n * rFrac * 0.65);
            }
            weights.push(w);
            sumW += w;
        }
        return { weights: weights, sumW: sumW };
    }

    function computePerimeterIntervals(baseSegs, count, randPct, salt, startU, remSpanU, seedVal) {
        var wInfo = computeIntervalWeights(count, randPct, salt, seedVal);
        var intervals = [];
        var cum = 0;
        for (var i = 0; i < count; i++) {
            var w = wInfo.weights[i];
            var u0 = (((startU + (cum / wInfo.sumW) * remSpanU) % 1) + 1) % 1;
            cum += w;
            var u1 = (((startU + (cum / wInfo.sumW) * remSpanU) % 1) + 1) % 1;
            var uMid = (((startU + ((cum - w * 0.5) / wInfo.sumW) * remSpanU) % 1) + 1) % 1;
            var p0 = evaluatePerimeterAtU(baseSegs, u0).point;
            var p1 = evaluatePerimeterAtU(baseSegs, u1).point;
            var evM = evaluatePerimeterAtU(baseSegs, uMid);
            intervals.push({
                u0: u0, u1: u1, uMid: uMid,
                p0: p0, p1: p1,
                chordW: Math.max(4.0, dist2D(p0, p1)),
                midPt: evM.point,
                midNormal: evM.normal
            });
        }
        return intervals;
    }

    function mergeContiguousBlockyLines(lines, maxRelDiff) {
        var out = [];
        for (var i = 0; i < lines.length; i++) {
            var cur = {
                left: lines[i].left, right: lines[i].right,
                top: lines[i].top, bottom: lines[i].bottom,
                w: lines[i].w
            };
            while (i + 1 < lines.length) {
                var nxt = lines[i + 1];
                var mxW = Math.max(cur.w, nxt.w, 1);
                if (Math.abs(cur.w - nxt.w) / mxW <= maxRelDiff) {
                    cur.left   = Math.min(cur.left, nxt.left);
                    cur.right  = Math.max(cur.right, nxt.right);
                    cur.bottom = Math.max(cur.bottom, nxt.bottom);
                    cur.w      = cur.right - cur.left;
                    i++;
                } else {
                    break;
                }
            }
            out.push(cur);
        }
        return out;
    }

    function buildBubbleLinesPerimeterSegments(textW, textH, cfg, lineSpecs) {
        var padX = clampNum(cfg.padX !== undefined ? cfg.padX : 26, 0, 300, 26);
        var padY = clampNum(cfg.padY !== undefined ? cfg.padY : 18, 0, 300, 18);
        var rawRad = clampNum(cfg.cornerRadius !== undefined ? cfg.cornerRadius : 22, 0, 300, 22);
        var minLineGap = 4.0;

        var rects = [];
        if (lineSpecs && lineSpecs.length > 0) {
            for (var i = 0; i < lineSpecs.length; i++) {
                var ls = lineSpecs[i];
                rects.push({
                    left:   ls.left - padX,
                    right:  ls.right + padX,
                    top:    ls.top - padY,
                    bottom: ls.bottom + padY,
                    w:      (ls.right - ls.left) + padX * 2.0
                });
            }
        } else {
            var hw = Math.max(30, (textW || 160) * 0.5 + padX);
            var hh = Math.max(20, (textH || 60) * 0.5 + padY);
            rects.push({ left: -hw, right: hw, top: -hh, bottom: hh, w: hw * 2.0 });
        }

        if (cfg.geometry === "blocky") {
            rects = mergeContiguousBlockyLines(rects, 0.10);
        }

        for (var gi = 0; gi < rects.length - 1; gi++) {
            var cur = rects[gi];
            var nxt = rects[gi + 1];
            var ovL = Math.max(cur.left, nxt.left);
            var ovR = Math.min(cur.right, nxt.right);
            if (ovR - ovL < minLineGap * 2.0) {
                var midX = (ovL + ovR) * 0.5;
                cur.left  = Math.min(cur.left,  midX - minLineGap);
                cur.right = Math.max(cur.right, midX + minLineGap);
                nxt.left  = Math.min(nxt.left,  midX - minLineGap);
                nxt.right = Math.max(nxt.right, midX + minLineGap);
            }
            if (cur.bottom < nxt.top) {
                var midY = (cur.bottom + nxt.top) * 0.5;
                cur.bottom = midY + 1.0;
                nxt.top    = midY - 1.0;
            }
        }

        var n = rects.length;
        if (n === 1) {
            var b0 = rects[0];
            var w0 = Math.max(40, b0.right - b0.left);
            var h0 = Math.max(30, b0.bottom - b0.top);
            var r0 = Math.min(rawRad, w0 * 0.49, h0 * 0.49);
            var k0 = 0.55228475;
            var xL = b0.left, xR = b0.right, yT = b0.top, yB = b0.bottom;
            var raw1 = [];
            if (r0 <= 0.5) {
                raw1.push({ p0: [0, yT],  out0: [0,0], in1: [0,0], p1: [xR, yT] });
                raw1.push({ p0: [xR, yT], out0: [0,0], in1: [0,0], p1: [xR, yB] });
                raw1.push({ p0: [xR, yB], out0: [0,0], in1: [0,0], p1: [xL, yB] });
                raw1.push({ p0: [xL, yB], out0: [0,0], in1: [0,0], p1: [xL, yT] });
                raw1.push({ p0: [xL, yT], out0: [0,0], in1: [0,0], p1: [0, yT] });
            } else {
                var topMid = (xL + xR) * 0.5;
                raw1.push({ p0: [topMid, yT], out0: [0,0], in1: [0,0], p1: [xR - r0, yT] });
                raw1.push({ p0: [xR - r0, yT], out0: [r0 * k0, 0], in1: [0, -r0 * k0], p1: [xR, yT + r0] });
                raw1.push({ p0: [xR, yT + r0], out0: [0,0], in1: [0,0], p1: [xR, yB - r0] });
                raw1.push({ p0: [xR, yB - r0], out0: [0, r0 * k0], in1: [r0 * k0, 0], p1: [xR - r0, yB] });
                raw1.push({ p0: [xR - r0, yB], out0: [0,0], in1: [0,0], p1: [xL + r0, yB] });
                raw1.push({ p0: [xL + r0, yB], out0: [-r0 * k0, 0], in1: [0, r0 * k0], p1: [xL, yB - r0] });
                raw1.push({ p0: [xL, yB - r0], out0: [0,0], in1: [0,0], p1: [xL, yT + r0] });
                raw1.push({ p0: [xL, yT + r0], out0: [0, -r0 * k0], in1: [-r0 * k0, 0], p1: [xL + r0, yT] });
                raw1.push({ p0: [xL + r0, yT], out0: [0,0], in1: [0,0], p1: [topMid, yT] });
            }
            return annotateArcLengths(raw1);
        }

        var yCuts = [rects[0].top];
        for (var yi = 0; yi < n - 1; yi++) {
            yCuts.push((rects[yi].bottom + rects[yi + 1].top) * 0.5);
        }
        yCuts.push(rects[n - 1].bottom);

        var poly = [];
        poly.push([rects[0].left,  yCuts[0]]);
        poly.push([rects[0].right, yCuts[0]]);
        for (var rIdx = 0; rIdx < n - 1; rIdx++) {
            var yStepR = yCuts[rIdx + 1];
            if (Math.abs(rects[rIdx].right - rects[rIdx + 1].right) > 0.5) {
                poly.push([rects[rIdx].right, yStepR]);
                poly.push([rects[rIdx + 1].right, yStepR]);
            }
        }
        poly.push([rects[n - 1].right, yCuts[n]]);
        poly.push([rects[n - 1].left,  yCuts[n]]);
        for (var lIdx = n - 1; lIdx > 0; lIdx--) {
            var yStepL = yCuts[lIdx];
            if (Math.abs(rects[lIdx].left - rects[lIdx - 1].left) > 0.5) {
                poly.push([rects[lIdx].left, yStepL]);
                poly.push([rects[lIdx - 1].left, yStepL]);
            }
        }

        var pLen = poly.length;
        var cleanPoly = [];
        for (var ci = 0; ci < pLen; ci++) {
            var pv = poly[(ci - 1 + pLen) % pLen];
            var cr = poly[ci];
            var nx = poly[(ci + 1) % pLen];
            var d1 = dist2D(pv, cr);
            if (d1 < 0.25) continue;
            var v1x = (cr[0] - pv[0]) / d1, v1y = (cr[1] - pv[1]) / d1;
            var d2 = dist2D(cr, nx);
            if (d2 < 0.25) continue;
            var v2x = (nx[0] - cr[0]) / d2, v2y = (nx[1] - cr[1]) / d2;
            if (Math.abs(v1x * v2y - v1y * v2x) < 0.01 && (v1x * v2x + v1y * v2y) > 0) continue;
            cleanPoly.push(cr);
        }
        poly = cleanPoly;
        pLen = poly.length;

        var rawSegs = [];
        var kappa = 0.55228475;
        var maxR = [];
        for (var vi = 0; vi < pLen; vi++) {
            var pPrev2 = poly[(vi - 1 + pLen) % pLen];
            var pCur2  = poly[vi];
            var pNext2 = poly[(vi + 1) % pLen];
            var lenIn  = dist2D(pPrev2, pCur2);
            var lenOut = dist2D(pCur2, pNext2);
            maxR.push(Math.min(rawRad, lenIn * 0.45, lenOut * 0.45));
        }

        var cornerEntryPts = [], cornerExitPts = [];
        for (var vj = 0; vj < pLen; vj++) {
            var pPv = poly[(vj - 1 + pLen) % pLen];
            var pCr = poly[vj];
            var pNx = poly[(vj + 1) % pLen];
            var rC = maxR[vj];
            var dIn  = dist2D(pPv, pCr) || 1;
            var dOut = dist2D(pCr, pNx) || 1;
            cornerEntryPts.push([pCr[0] - ((pCr[0] - pPv[0]) / dIn) * rC,  pCr[1] - ((pCr[1] - pPv[1]) / dIn) * rC]);
            cornerExitPts.push([pCr[0] + ((pNx[0] - pCr[0]) / dOut) * rC, pCr[1] + ((pNx[1] - pCr[1]) / dOut) * rC]);
        }

        for (var vk = 0; vk < pLen; vk++) {
            var pA = cornerExitPts[vk];
            var pB = cornerEntryPts[(vk + 1) % pLen];
            if (dist2D(pA, pB) > 0.2) {
                rawSegs.push({ p0: pA, out0: [0, 0], in1: [0, 0], p1: pB });
            }
            var nxtIdx = (vk + 1) % pLen;
            var rNxt = maxR[nxtIdx];
            if (rNxt > 0.5) {
                var cV  = poly[nxtIdx];
                var cEn = cornerEntryPts[nxtIdx];
                var cEx = cornerExitPts[nxtIdx];
                rawSegs.push({
                    p0: cEn,
                    out0: [(cV[0] - cEn[0]) * kappa, (cV[1] - cEn[1]) * kappa],
                    in1:  [(cV[0] - cEx[0]) * kappa, (cV[1] - cEx[1]) * kappa],
                    p1: cEx
                });
            }
        }
        return annotateArcLengths(rawSegs);
    }

    function buildElectricPerimeterSegments(textW, textH, cfg, extraPad) {
        var tw = Math.max(40, textW || 160);
        var th = Math.max(30, textH || 60);
        var padX = clampNum(cfg.padX !== undefined ? cfg.padX : 26, 0, 300, 26) + (extraPad || 0);
        var padY = clampNum(cfg.padY !== undefined ? cfg.padY : 18, 0, 300, 18) + (extraPad || 0);
        var hw = tw * 0.5 + padX;
        var hh = th * 0.5 + padY;

        var pointPct = clampNum(cfg.electricPoint !== undefined ? cfg.electricPoint : 58, 10, 150, 58);
        var skewPct  = clampNum(cfg.electricSkew  !== undefined ? cfg.electricSkew  : -22, -75, 75, -22);
        var slant = (pointPct / 100.0) * hh * 0.85;
        var skewY = (skewPct / 100.0) * hh * 0.70;

        var tipY_R = skewY;
        var tipY_L = -skewY;
        var topHalfW = Math.max(hw, tw * 0.5 + padX * 0.65 + slant * Math.max(Math.abs(tipY_R), Math.abs(tipY_L)) / Math.max(1, hh));
        var sideX = topHalfW + slant;

        var verts = [
            [0, -hh], [topHalfW, -hh], [sideX, tipY_R], [topHalfW, hh],
            [-topHalfW, hh], [-sideX, tipY_L], [-topHalfW, -hh]
        ];
        var rawRad = clampNum(cfg.cornerRadius !== undefined ? cfg.cornerRadius : 0, 0, 120, 0);
        var nV = verts.length;

        if (rawRad <= 0.5) {
            var sharp = [];
            for (var si = 0; si < nV; si++) {
                sharp.push({ p0: verts[si], out0: [0, 0], in1: [0, 0], p1: verts[(si + 1) % nV] });
            }
            return annotateArcLengths(sharp);
        }

        var raw = [];
        var kappa = 0.55228475;
        for (var vi = 0; vi < nV; vi++) {
            var pPrev = verts[(vi - 1 + nV) % nV];
            var pCur  = verts[vi];
            var pNext = verts[(vi + 1) % nV];
            var pNext2 = verts[(vi + 2) % nV];
            var lIn  = dist2D(pPrev, pCur) || 1;
            var lOut = dist2D(pCur, pNext) || 1;
            var rCur = (vi === 0) ? 0 : Math.min(rawRad, lIn * 0.42, lOut * 0.42);
            var lNxtOut = dist2D(pNext, pNext2) || 1;
            var rNxt = ((vi + 1) % nV === 0) ? 0 : Math.min(rawRad, lOut * 0.42, lNxtOut * 0.42);

            var pStart = [pCur[0] + ((pNext[0] - pCur[0]) / lOut) * rCur, pCur[1] + ((pNext[1] - pCur[1]) / lOut) * rCur];
            var pEnd   = [pNext[0] - ((pNext[0] - pCur[0]) / lOut) * rNxt, pNext[1] - ((pNext[1] - pCur[1]) / lOut) * rNxt];
            if (dist2D(pStart, pEnd) > 0.2) raw.push({ p0: pStart, out0: [0, 0], in1: [0, 0], p1: pEnd });
            if (rNxt > 0.5) {
                var cEx = [pNext[0] + ((pNext2[0] - pNext[0]) / lNxtOut) * rNxt, pNext[1] + ((pNext2[1] - pNext[1]) / lNxtOut) * rNxt];
                raw.push({
                    p0: pEnd,
                    out0: [(pNext[0] - pEnd[0]) * kappa, (pNext[1] - pEnd[1]) * kappa],
                    in1:  [(pNext[0] - cEx[0]) * kappa,  (pNext[1] - cEx[1]) * kappa],
                    p1: cEx
                });
            }
        }
        return annotateArcLengths(raw);
    }

    function segUnitStartDir(seg) {
        var dx = seg.out0[0], dy = seg.out0[1];
        if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
            dx = seg.p1[0] - seg.p0[0]; dy = seg.p1[1] - seg.p0[1];
        }
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        return [dx / d, dy / d];
    }

    function segUnitEndDir(seg) {
        var dx = -seg.in1[0], dy = -seg.in1[1];
        if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
            dx = seg.p1[0] - seg.p0[0]; dy = seg.p1[1] - seg.p0[1];
        }
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        return [dx / d, dy / d];
    }

    function applyWobblyToPerimeterSegments(baseSegs, cfg, rectCornerGuard) {
        var waves = Math.round(clampNum(cfg.wobblyWaves !== undefined ? cfg.wobblyWaves : 0, 0, 48, 0));
        var depthPct = clampNum(cfg.wobblyDepth !== undefined ? cfg.wobblyDepth : 0, 0, 60, 0);
        if (waves < 1 || depthPct <= 0.05) return baseSegs;

        var widthRandPct = clampNum(cfg.wobblyWidthRand !== undefined ? cfg.wobblyWidthRand : 65, 0, 100, 65);
        var seedVal = sanitizeSeedNumber(cfg.seed, 48271);
        var depthFrac = depthPct / 100.0;
        var outRaw = [];
        var nBase = baseSegs.length;
        var totalPerim = (nBase > 0 && baseSegs[nBase - 1].totalLen) ? baseSegs[nBase - 1].totalLen : 400;

        for (var si = 0; si < nBase; si++) {
            var sg = baseSegs[si];
            var prevSg = baseSegs[(si - 1 + nBase) % nBase];
            var nextSg = baseSegs[(si + 1) % nBase];

            var uPrevEnd   = segUnitEndDir(prevSg);
            var uCurStart  = segUnitStartDir(sg);
            var uCurEnd    = segUnitEndDir(sg);
            var uNextStart = segUnitStartDir(nextSg);
            var startAng = Math.acos(Math.max(-1, Math.min(1, uPrevEnd[0] * uCurStart[0] + uPrevEnd[1] * uCurStart[1])));
            var endAng   = Math.acos(Math.max(-1, Math.min(1, uCurEnd[0]  * uNextStart[0] + uCurEnd[1]  * uNextStart[1])));
            var isSharpStart = (startAng > 0.22);
            var isSharpEnd   = (endAng > 0.22);

            if (rectCornerGuard) {
                var isHoriz = Math.abs(sg.p1[1] - sg.p0[1]) < 0.5 && Math.abs(sg.out0[1]) < 0.5 && Math.abs(sg.in1[1]) < 0.5;
                var isVert  = Math.abs(sg.p1[0] - sg.p0[0]) < 0.5 && Math.abs(sg.out0[0]) < 0.5 && Math.abs(sg.in1[0]) < 0.5;
                if (!isHoriz && !isVert) {
                    outRaw.push({ p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1 });
                    continue;
                }
                isSharpStart = true;
                isSharpEnd   = true;
            }

            var subCount = Math.max(1, Math.round(waves * (sg.len / Math.max(1, totalPerim))));
            if (sg.len < 6.0) {
                outRaw.push({ p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1 });
                continue;
            }

            var wInfo = computeIntervalWeights(subCount, widthRandPct, 401 + si * 17, seedVal);
            var cumW = 0;
            var curSeg = { p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1 };
            var subSegs = [];
            for (var wi = 0; wi < subCount; wi++) {
                if (wi === subCount - 1) {
                    subSegs.push(curSeg);
                } else {
                    var remW = wInfo.sumW - cumW;
                    var frac = wInfo.weights[wi] / Math.max(0.0001, remW);
                    var splitPair = splitCubicSegment(curSeg, Math.max(0.05, Math.min(0.95, frac)));
                    subSegs.push(splitPair[0]);
                    curSeg = splitPair[1];
                    cumW += wInfo.weights[wi];
                }
            }

            var nodeOffsets = [0];
            for (var ni = 1; ni < subCount; ni++) {
                var adjW = Math.min(dist2D(subSegs[ni - 1].p0, subSegs[ni - 1].p1), dist2D(subSegs[ni].p0, subSegs[ni].p1));
                var amp  = adjW * depthFrac * 0.55;
                var rnd  = seededRandomSigned(seedVal, 503, si, ni);
                nodeOffsets.push(amp * rnd);
            }
            nodeOffsets.push(0);

            var displacedPts = [sg.p0];
            var displacedNormals = [[0, 0]];
            for (var pi = 1; pi < subCount; pi++) {
                var pNode = subSegs[pi].p0;
                var dA = segUnitEndDir(subSegs[pi - 1]);
                var dB = segUnitStartDir(subSegs[pi]);
                var tx = dA[0] + dB[0], ty = dA[1] + dB[1];
                var tL = Math.sqrt(tx * tx + ty * ty) || 1;
                var nrm = [ty / tL, -tx / tL];
                displacedNormals.push(nrm);
                displacedPts.push([pNode[0] + nrm[0] * nodeOffsets[pi], pNode[1] + nrm[1] * nodeOffsets[pi]]);
            }
            displacedNormals.push([0, 0]);
            displacedPts.push(sg.p1);

            for (var ki = 0; ki < subCount; ki++) {
                var sub = subSegs[ki];
                var pA = displacedPts[ki];
                var pB = displacedPts[ki + 1];
                var chord = Math.max(2.0, dist2D(pA, pB));
                var hLen = chord * 0.34;
                var dirS = segUnitStartDir(sub);
                var dirE = segUnitEndDir(sub);

                var tanS = [dirS[0], dirS[1]];
                var tanE = [dirE[0], dirE[1]];
                if (!(ki === 0 && isSharpStart)) {
                    var tiltS = seededRandomSigned(seedVal, 601, si, ki) * depthFrac * 0.85;
                    var nS = [dirS[1], -dirS[0]];
                    tanS = [dirS[0] + nS[0] * tiltS, dirS[1] + nS[1] * tiltS];
                    var mS = Math.sqrt(tanS[0] * tanS[0] + tanS[1] * tanS[1]) || 1;
                    tanS[0] /= mS; tanS[1] /= mS;
                }
                if (!(ki === subCount - 1 && isSharpEnd)) {
                    var tiltE = seededRandomSigned(seedVal, 601, si, ki + 1) * depthFrac * 0.85;
                    var nE = [dirE[1], -dirE[0]];
                    tanE = [dirE[0] + nE[0] * tiltE, dirE[1] + nE[1] * tiltE];
                    var mE = Math.sqrt(tanE[0] * tanE[0] + tanE[1] * tanE[1]) || 1;
                    tanE[0] /= mE; tanE[1] /= mE;
                }
                outRaw.push({
                    p0: pA,
                    out0: [tanS[0] * hLen, tanS[1] * hLen],
                    in1:  [-tanE[0] * hLen, -tanE[1] * hLen],
                    p1: pB
                });
            }
        }
        return annotateArcLengths(outRaw);
    }

    function buildBalloonPerimeterSegments(textW, textH, cfg, lineSpecs) {
        var tw = Math.max(40, textW || 160);
        var th = Math.max(30, textH || 60);
        var padX = clampNum(cfg.padX !== undefined ? cfg.padX : 26, 0, 300, 26);
        var padY = clampNum(cfg.padY !== undefined ? cfg.padY : 18, 0, 300, 18);
        var geom = cfg.geometry || "rounded";
        var raw = [];
        var rectCornerGuard = false;

        if (geom === "bubble_lines" || geom === "blocky") {
            var blSegs = buildBubbleLinesPerimeterSegments(tw, th, cfg, lineSpecs);
            return applyWobblyToPerimeterSegments(blSegs, cfg, true);
        }

        if (geom === "electric") {
            var elSegs = buildElectricPerimeterSegments(tw, th, cfg, 0);
            return applyWobblyToPerimeterSegments(elSegs, cfg, false);
        }

        if (geom === "wobbly") {
            var wA = tw * 0.5 + padX;
            var wB = th * 0.5 + padY;
            var wR = Math.min(clampNum(cfg.cornerRadius !== undefined ? cfg.cornerRadius : 22, 0, 300, 22), wA * 0.99, wB * 0.99);
            var wk = 0.55228475;
            if (wR <= 0.5) {
                raw.push({ p0: [0, -wB],  out0: [0,0], in1: [0,0], p1: [wA, -wB] });
                raw.push({ p0: [wA, -wB], out0: [0,0], in1: [0,0], p1: [wA, wB] });
                raw.push({ p0: [wA, wB],  out0: [0,0], in1: [0,0], p1: [-wA, wB] });
                raw.push({ p0: [-wA, wB], out0: [0,0], in1: [0,0], p1: [-wA, -wB] });
                raw.push({ p0: [-wA, -wB],out0: [0,0], in1: [0,0], p1: [0, -wB] });
            } else {
                raw.push({ p0: [0, -wB],          out0: [0,0], in1: [0,0], p1: [wA - wR, -wB] });
                raw.push({ p0: [wA - wR, -wB],    out0: [wR * wk, 0], in1: [0, -wR * wk], p1: [wA, -wB + wR] });
                raw.push({ p0: [wA, -wB + wR],    out0: [0,0], in1: [0,0], p1: [wA, wB - wR] });
                raw.push({ p0: [wA, wB - wR],     out0: [0, wR * wk], in1: [wR * wk, 0], p1: [wA - wR, wB] });
                raw.push({ p0: [wA - wR, wB],     out0: [0,0], in1: [0,0], p1: [-wA + wR, wB] });
                raw.push({ p0: [-wA + wR, wB],    out0: [-wR * wk, 0], in1: [0, wR * wk], p1: [-wA, wB - wR] });
                raw.push({ p0: [-wA, wB - wR],    out0: [0,0], in1: [0,0], p1: [-wA, -wB + wR] });
                raw.push({ p0: [-wA, -wB + wR],   out0: [0, -wR * wk], in1: [-wR * wk, 0], p1: [-wA + wR, -wB] });
                raw.push({ p0: [-wA + wR, -wB],   out0: [0,0], in1: [0,0], p1: [0, -wB] });
            }
            var wBase = annotateArcLengths(raw);
            var wCfg = (cfg.wobblyWaves >= 1 && cfg.wobblyDepth > 0.05)
                ? cfg
                : { wobblyWaves: 8, wobblyDepth: 16, wobblyWidthRand: cfg.wobblyWidthRand !== undefined ? cfg.wobblyWidthRand : 65, seed: cfg.seed };
            return applyWobblyToPerimeterSegments(wBase, wCfg, true);
        }

        // Default: "square" or "rounded"
        var A = tw * 0.5 + padX;
        var B = th * 0.5 + padY;
        var rad = (geom === "square") ? 0 : Math.min(clampNum(cfg.cornerRadius !== undefined ? cfg.cornerRadius : 22, 0, 300, 22), A * 0.99, B * 0.99);
        var k = 0.55228475;
        if (rad <= 0.5) {
            raw.push({ p0: [0, -B],  out0: [0,0], in1: [0,0], p1: [A, -B] });
            raw.push({ p0: [A, -B],  out0: [0,0], in1: [0,0], p1: [A, B] });
            raw.push({ p0: [A, B],   out0: [0,0], in1: [0,0], p1: [-A, B] });
            raw.push({ p0: [-A, B],  out0: [0,0], in1: [0,0], p1: [-A, -B] });
            raw.push({ p0: [-A, -B], out0: [0,0], in1: [0,0], p1: [0, -B] });
        } else {
            raw.push({ p0: [0, -B],        out0: [0,0], in1: [0,0], p1: [A - rad, -B] });
            raw.push({ p0: [A - rad, -B],  out0: [rad * k, 0], in1: [0, -rad * k], p1: [A, -B + rad] });
            raw.push({ p0: [A, -B + rad],  out0: [0,0], in1: [0,0], p1: [A, B - rad] });
            raw.push({ p0: [A, B - rad],   out0: [0, rad * k], in1: [rad * k, 0], p1: [A - rad, B] });
            raw.push({ p0: [A - rad, B],   out0: [0,0], in1: [0,0], p1: [-A + rad, B] });
            raw.push({ p0: [-A + rad, B],  out0: [-rad * k, 0], in1: [0, rad * k], p1: [-A, B - rad] });
            raw.push({ p0: [-A, B - rad],  out0: [0,0], in1: [0,0], p1: [-A, -B + rad] });
            raw.push({ p0: [-A, -B + rad], out0: [0, -rad * k], in1: [-rad * k, 0], p1: [-A + rad, -B] });
            raw.push({ p0: [-A + rad, -B], out0: [0,0], in1: [0,0], p1: [0, -B] });
            rectCornerGuard = true;
        }
        return applyWobblyToPerimeterSegments(annotateArcLengths(raw), cfg, rectCornerGuard);
    }

    function applyWobblyToOpenChain(segs, cfg) {
        var waves = Math.round(clampNum(cfg.wobblyWaves !== undefined ? cfg.wobblyWaves : 0, 0, 48, 0));
        var depthPct = clampNum(cfg.wobblyDepth !== undefined ? cfg.wobblyDepth : 0, 0, 60, 0);
        if (waves < 1 || depthPct <= 0.05 || !segs || segs.length === 0) return segs;

        var widthRandPct = clampNum(cfg.wobblyWidthRand !== undefined ? cfg.wobblyWidthRand : 65, 0, 100, 65);
        var seedVal = sanitizeSeedNumber(cfg.seed, 48271);
        var depthFrac = depthPct / 100.0;
        var outSegs = [];
        var nSeg = segs.length;
        var totalL = 0;
        for (var ti = 0; ti < nSeg; ti++) totalL += Math.max(1, dist2D(segs[ti].p0, segs[ti].p1));

        for (var si = 0; si < nSeg; si++) {
            var sg = segs[si];
            var segLen = Math.max(1, dist2D(sg.p0, sg.p1));
            if (segLen < 6.0) { outSegs.push(sg); continue; }
            var subCount = Math.max(1, Math.round(waves * (segLen / Math.max(1, totalL))));
            var wInfo = computeIntervalWeights(subCount, widthRandPct, 701 + si * 19, seedVal);
            var cumW = 0;
            var curSeg = { p0: sg.p0, out0: sg.out0, in1: sg.in1, p1: sg.p1 };
            var subSegs = [];
            for (var wi = 0; wi < subCount; wi++) {
                if (wi === subCount - 1) subSegs.push(curSeg);
                else {
                    var remW = wInfo.sumW - cumW;
                    var sp = splitCubicSegment(curSeg, Math.max(0.05, Math.min(0.95, wInfo.weights[wi] / Math.max(0.0001, remW))));
                    subSegs.push(sp[0]);
                    curSeg = sp[1];
                    cumW += wInfo.weights[wi];
                }
            }

            var nodePts = [sg.p0];
            for (var ni = 1; ni < subCount; ni++) {
                var adjW = Math.min(dist2D(subSegs[ni - 1].p0, subSegs[ni - 1].p1), dist2D(subSegs[ni].p0, subSegs[ni].p1));
                var amp = adjW * depthFrac * 0.50;
                var dA = segUnitEndDir(subSegs[ni - 1]);
                var dB = segUnitStartDir(subSegs[ni]);
                var tx = dA[0] + dB[0], ty = dA[1] + dB[1];
                var tL = Math.sqrt(tx * tx + ty * ty) || 1;
                var nrm = [ty / tL, -tx / tL];
                var rnd = seededRandomSigned(seedVal, 733, si, ni);
                nodePts.push([subSegs[ni].p0[0] + nrm[0] * amp * rnd, subSegs[ni].p0[1] + nrm[1] * amp * rnd]);
            }
            nodePts.push(sg.p1);

            for (var ki = 0; ki < subCount; ki++) {
                var pA = nodePts[ki], pB = nodePts[ki + 1];
                var chord = Math.max(2.0, dist2D(pA, pB));
                var hLen = chord * 0.33;
                var dirS = segUnitStartDir(subSegs[ki]);
                var dirE = segUnitEndDir(subSegs[ki]);
                outSegs.push({
                    p0: pA,
                    out0: [dirS[0] * hLen, dirS[1] * hLen],
                    in1:  [-dirE[0] * hLen, -dirE[1] * hLen],
                    p1: pB
                });
            }
        }
        return outSegs;
    }

    function buildCloudOrExplosionBasePerimeter(textW, textH, cfg) {
        var tw = Math.max(40, textW || 160);
        var th = Math.max(30, textH || 60);
        var padX = clampNum(cfg.padX !== undefined ? cfg.padX : 26, 0, 300, 26);
        var padY = clampNum(cfg.padY !== undefined ? cfg.padY : 18, 0, 300, 18);
        var geom = cfg.geometry || "cloud";
        if (geom === "cloud") {
            return buildSmoothBasePerimeter(tw * 0.5 + padX + 6, th * 0.5 + padY + 6, 3.4);
        }
        return buildSmoothBasePerimeter(tw * 0.5 + padX * 0.85, th * 0.5 + padY * 0.85, 3.2);
    }

    function buildCloudOrExplosionSegments(baseSegs, cfg, startU, remSpanU) {
        var geom = cfg.geometry || "cloud";
        var raw = [];
        var seedVal = sanitizeSeedNumber(cfg.seed, 48271);

        if (geom === "cloud") {
            var nPuffs = Math.max(6, Math.round(clampNum(cfg.cloudPuffs !== undefined ? cfg.cloudPuffs : 12, 6, 32, 12)));
            var depthPct = clampNum(cfg.cloudDepth !== undefined ? cfg.cloudDepth : 42, 10, 120, 42);
            var puffRandPct = clampNum(cfg.cloudWidthRand !== undefined ? cfg.cloudWidthRand : 20, 0, 100, 20);
            var intervals = computePerimeterIntervals(baseSegs, nPuffs, puffRandPct, 101, startU, remSpanU, seedVal);

            for (var c = 0; c < intervals.length; c++) {
                var iv = intervals[c];
                var puffH = (depthPct / 100.0) * iv.chordW * 0.58;
                var dx = iv.p1[0] - iv.p0[0], dy = iv.p1[1] - iv.p0[1];
                var d = iv.chordW;
                var tx = dx / d, ty = dy / d;
                var nOut = [ty, -tx];
                var hLen = puffH * 1.18;
                raw.push({
                    p0: iv.p0,
                    out0: [nOut[0] * hLen - tx * d * 0.14, nOut[1] * hLen - ty * d * 0.14],
                    in1:  [nOut[0] * hLen + tx * d * 0.14, nOut[1] * hLen + ty * d * 0.14],
                    p1: iv.p1
                });
            }
            return annotateArcLengths(applyWobblyToOpenChain(raw, cfg));
        }

        var nSpikes = Math.max(8, Math.round(clampNum(cfg.spikeCount !== undefined ? cfg.spikeCount : 16, 8, 48, 16)));
        var sDepthPct = clampNum(cfg.spikeDepth !== undefined ? cfg.spikeDepth : 75, 15, 220, 75);
        var spikeRandPct = clampNum(cfg.spikeWidthRand !== undefined ? cfg.spikeWidthRand : 25, 0, 100, 25);
        var sIntervals = computePerimeterIntervals(baseSegs, nSpikes, spikeRandPct, 211, startU, remSpanU, seedVal);

        for (var e = 0; e < sIntervals.length; e++) {
            var siv = sIntervals[e];
            var jitter = 1.0 + 0.12 * Math.sin(e * 2.3 + 0.5);
            var spikeOut = (sDepthPct / 100.0) * siv.chordW * 0.62 * jitter;
            var tip = [siv.midPt[0] + siv.midNormal[0] * spikeOut, siv.midPt[1] + siv.midNormal[1] * spikeOut];
            var bow1 = lerp2D(siv.p0, tip, 0.45);
            var bow2 = lerp2D(tip, siv.p1, 0.55);
            raw.push({
                p0: siv.p0,
                out0: [(bow1[0] - siv.p0[0]) * 0.35, (bow1[1] - siv.p0[1]) * 0.35],
                in1:  [(bow1[0] - tip[0]) * 0.35,    (bow1[1] - tip[1]) * 0.35],
                p1: tip
            });
            raw.push({
                p0: tip,
                out0: [(bow2[0] - tip[0]) * 0.35,    (bow2[1] - tip[1]) * 0.35],
                in1:  [(bow2[0] - siv.p1[0]) * 0.35, (bow2[1] - siv.p1[1]) * 0.35],
                p1: siv.p1
            });
        }
        return annotateArcLengths(applyWobblyToOpenChain(raw, cfg));
    }

    function segmentsToClosedShapeData(segs) {
        var v = [], iT = [], oT = [];
        for (var i = 0; i < segs.length; i++) {
            var cur = segs[i];
            var prev = segs[(i - 1 + segs.length) % segs.length];
            v.push(cur.p0);
            oT.push(cur.out0);
            iT.push(prev.in1);
        }
        return { vertices: v, inTangents: iT, outTangents: oT, closed: true };
    }

    function circleShapeData(cx, cy, r) {
        var k = 0.55228475 * r;
        return {
            vertices:    [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]],
            inTangents:  [[-k, 0], [0, -k], [k, 0], [0, k]],
            outTangents: [[k, 0], [0, k], [-k, 0], [0, -k]],
            closed: true
        };
    }

    function computeBalloonAndTail(textW, textH, cfg, lineSpecs) {
        var geom = cfg.geometry || "rounded";
        var isTailFirstGeom = (geom === "cloud" || geom === "explosion");

        var basePerimeterSegs = isTailFirstGeom ? buildCloudOrExplosionBasePerimeter(textW, textH, cfg) : null;
        var segs = isTailFirstGeom ? null : buildBalloonPerimeterSegments(textW, textH, cfg, lineSpecs);
        var refPerimeterSegs = isTailFirstGeom ? basePerimeterSegs : segs;

        var tailStyle = cfg.tailStyle || "none";
        var isSplicedTail = (tailStyle === "triangle" || tailStyle === "curved_triangle" || tailStyle === "lightning");

        var paddedBoxW = Math.max(40, (textW || 160) + (cfg.padX || 0) * 2.0);
        var paddedBoxH = Math.max(30, (textH || 60) + (cfg.padY || 0) * 2.0);
        var minBoxDim  = Math.min(paddedBoxW, paddedBoxH);
        var refPerimPx = Math.max(600, Math.min(1300, 2.0 * (paddedBoxW + paddedBoxH)));
        var widSlider  = clampNum(cfg.tailStartWidth !== undefined ? cfg.tailStartWidth : 2.4, 0.1, 4.0, 2.4);
        var targetTailWidthPx = Math.max(1.2, Math.min(minBoxDim * 0.65, (widSlider / 100.0) * refPerimPx));
        var maxTailChordPx    = Math.min(minBoxDim * 0.80, targetTailWidthPx * 1.55);

        var posCenterPct = clampNum(cfg.tailPosition !== undefined ? cfg.tailPosition : 56, 0, 100, 56);
        var uMid = ((posCenterPct / 100.0) % 1 + 1) % 1;

        var midEval = evaluatePerimeterAtU(refPerimeterSegs, uMid);
        var pMid = midEval.point;
        var nOut = midEval.normal;

        var tailLen = Math.max(15, cfg.tailLength || 36);
        var arX = pMid[0] / Math.max(20, paddedBoxW * 0.5);
        var arY = pMid[1] / Math.max(15, paddedBoxH * 0.5);
        var rLen = Math.sqrt(arX * arX + arY * arY) || 1;
        var dirX = nOut[0] * 0.68 + (arX / rLen) * 0.32;
        var dirY = nOut[1] * 0.68 + (arY / rLen) * 0.32;
        var dirMag = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
        var baseOutAng = Math.atan2(dirY / dirMag, dirX / dirMag);
        var tipAng = baseOutAng + ((cfg.tailAngle || 0) * Math.PI / 180.0);
        var pTip = [pMid[0] + tailLen * Math.cos(tipAng), pMid[1] + tailLen * Math.sin(tipAng)];

        var span = widSlider / 100.0;
        var uA = ((uMid - span * 0.5) % 1 + 1) % 1;
        var uB = (uMid + span * 0.5) % 1;

        if (isSplicedTail) {
            var hLo = 0.0004, hHi = 0.18;
            for (var bs = 0; bs < 12; bs++) {
                var hMid = (hLo + hHi) * 0.5;
                var pt1 = evaluatePerimeterAtU(refPerimeterSegs, uMid - hMid).point;
                var pt2 = evaluatePerimeterAtU(refPerimeterSegs, uMid + hMid).point;
                var chX = pt2[0] - pt1[0], chY = pt2[1] - pt1[1];
                var chordW = Math.sqrt(chX * chX + chY * chY);
                var cmX = (pt1[0] + pt2[0]) * 0.5, cmY = (pt1[1] + pt2[1]) * 0.5;
                var tvX = pTip[0] - cmX, tvY = pTip[1] - cmY;
                var tvL = Math.sqrt(tvX * tvX + tvY * tvY) || 1;
                var perpW = Math.abs(chX * (tvY / tvL) - chY * (tvX / tvL));
                var effW  = Math.max(perpW, chordW * 0.65);
                if (effW < targetTailWidthPx && chordW < maxTailChordPx) hLo = hMid;
                else hHi = hMid;
            }
            var solvedHalf = (hLo + hHi) * 0.5;
            span = solvedHalf * 2.0;
            uA = ((uMid - solvedHalf) % 1 + 1) % 1;
            uB = (uMid + solvedHalf) % 1;
        }

        var prebuiltOpenChain = null;
        if (isTailFirstGeom) {
            if (isSplicedTail) {
                prebuiltOpenChain = buildCloudOrExplosionSegments(basePerimeterSegs, cfg, uB, 1.0 - span);
                segs = prebuiltOpenChain;
            } else {
                segs = buildCloudOrExplosionSegments(basePerimeterSegs, cfg, 0.0, 1.0);
            }
        }

        var bodyShape = null;
        var extraShapes = [];

        if (tailStyle === "none") {
            bodyShape = segmentsToClosedShapeData(segs);
        } else if (tailStyle === "line") {
            bodyShape = segmentsToClosedShapeData(segs);
            extraShapes.push({
                name: "Tail Line",
                shapeData: { vertices: [pMid, pTip], inTangents: [[0, 0], [0, 0]], outTangents: [[0, 0], [0, 0]], closed: false },
                filled: false, stroked: true, isLine: true
            });
        } else if (tailStyle === "triangle") {
            var bodySub = prebuiltOpenChain ? prebuiltOpenChain : extractSubpathBetweenU(segs, uB, uA);
            var pA = bodySub[bodySub.length - 1].p1;
            var pB = bodySub[0].p0;
            bodySub.push({ p0: pA, out0: [0, 0], in1: [0, 0], p1: pTip });
            bodySub.push({ p0: pTip, out0: [0, 0], in1: [0, 0], p1: pB });
            bodyShape = segmentsToClosedShapeData(bodySub);
        } else if (tailStyle === "curved_triangle") {
            var bodySubC = prebuiltOpenChain ? prebuiltOpenChain : extractSubpathBetweenU(segs, uB, uA);
            var pAC = bodySubC[bodySubC.length - 1].p1;
            var pBC = bodySubC[0].p0;
            var midBase = [(pAC[0] + pBC[0]) * 0.5, (pAC[1] + pBC[1]) * 0.5];
            var vx = pTip[0] - midBase[0], vy = pTip[1] - midBase[1];
            var vL = Math.sqrt(vx * vx + vy * vy) || 1;
            var curveSign = (pTip[0] < 0) ? -1 : 1;
            var curveVal = clampNum(cfg.tailCurve !== undefined ? cfg.tailCurve : 45, -100, 100, 45) / 100.0;
            var sideFactor = curveSign * curveVal;
            var perp = [-vy / vL, vx / vL];
            var bendMag = vL * 0.34 * sideFactor;
            var ctrlA = [lerp2D(pAC, pTip, 0.48)[0] + perp[0] * bendMag, lerp2D(pAC, pTip, 0.48)[1] + perp[1] * bendMag];
            var ctrlB = [lerp2D(pBC, pTip, 0.52)[0] + perp[0] * bendMag * 0.55, lerp2D(pBC, pTip, 0.52)[1] + perp[1] * bendMag * 0.55];
            bodySubC.push({ p0: pAC, out0: [(ctrlA[0] - pAC[0]) * 0.72, (ctrlA[1] - pAC[1]) * 0.72], in1: [(ctrlA[0] - pTip[0]) * 0.72, (ctrlA[1] - pTip[1]) * 0.72], p1: pTip });
            bodySubC.push({ p0: pTip, out0: [(ctrlB[0] - pTip[0]) * 0.72, (ctrlB[1] - pTip[1]) * 0.72], in1: [(ctrlB[0] - pBC[0]) * 0.72, (ctrlB[1] - pBC[1]) * 0.72], p1: pBC });
            bodyShape = segmentsToClosedShapeData(bodySubC);
        } else if (tailStyle === "lightning") {
            var bodySubL = prebuiltOpenChain ? prebuiltOpenChain : extractSubpathBetweenU(segs, uB, uA);
            var pAL = bodySubL[bodySubL.length - 1].p1;
            var pBL = bodySubL[0].p0;
            var mbL = [(pAL[0] + pBL[0]) * 0.5, (pAL[1] + pBL[1]) * 0.5];
            var lx = pTip[0] - mbL[0], ly = pTip[1] - mbL[1];
            var lLen = Math.sqrt(lx * lx + ly * ly) || 1;
            var perpL = [-ly / lLen, lx / lLen];
            var zigDir = (pTip[0] >= 0) ? 1 : -1;
            var baseHalf = Math.max(4, dist2D(pAL, pBL) * 0.5);
            var zAmp = Math.max(baseHalf * 0.9, lLen * 0.22);
            var j1A = [lerp2D(mbL, pTip, 0.42)[0] + perpL[0] * zAmp * zigDir + perpL[0] * baseHalf * 0.35, lerp2D(mbL, pTip, 0.42)[1] + perpL[1] * zAmp * zigDir + perpL[1] * baseHalf * 0.35];
            var j2A = [lerp2D(mbL, pTip, 0.56)[0] - perpL[0] * zAmp * 0.7 * zigDir + perpL[0] * baseHalf * 0.2, lerp2D(mbL, pTip, 0.56)[1] - perpL[1] * zAmp * 0.7 * zigDir + perpL[1] * baseHalf * 0.2];
            var j1B = [lerp2D(mbL, pTip, 0.46)[0] + perpL[0] * zAmp * zigDir - perpL[0] * baseHalf * 0.35, lerp2D(mbL, pTip, 0.46)[1] + perpL[1] * zAmp * zigDir - perpL[1] * baseHalf * 0.35];
            var j2B = [lerp2D(mbL, pTip, 0.60)[0] - perpL[0] * zAmp * 0.7 * zigDir - perpL[0] * baseHalf * 0.2, lerp2D(mbL, pTip, 0.60)[1] - perpL[1] * zAmp * 0.7 * zigDir - perpL[1] * baseHalf * 0.2];
            bodySubL.push({ p0: pAL,  out0: [0,0], in1: [0,0], p1: j1A });
            bodySubL.push({ p0: j1A,  out0: [0,0], in1: [0,0], p1: j2A });
            bodySubL.push({ p0: j2A,  out0: [0,0], in1: [0,0], p1: pTip });
            bodySubL.push({ p0: pTip, out0: [0,0], in1: [0,0], p1: j2B });
            bodySubL.push({ p0: j2B,  out0: [0,0], in1: [0,0], p1: j1B });
            bodySubL.push({ p0: j1B,  out0: [0,0], in1: [0,0], p1: pBL });
            bodyShape = segmentsToClosedShapeData(bodySubL);
        } else if (tailStyle === "clouds") {
            bodyShape = segmentsToClosedShapeData(segs);
            var nC = 3;
            var radii = [Math.max(4, minBoxDim * 0.085), Math.max(3, minBoxDim * 0.06), Math.max(2.5, minBoxDim * 0.038)];
            var fracs = [0.22, 0.56, 0.88];
            for (var ci = 0; ci < nC; ci++) {
                var cPos = lerp2D(pMid, pTip, fracs[ci]);
                extraShapes.push({
                    name: "Thought Cloud " + (ci + 1),
                    shapeData: circleShapeData(cPos[0], cPos[1], radii[ci]),
                    filled: true, stroked: true, strokeScale: Math.max(0.55, 1.0 - ci * 0.14), isLine: false
                });
            }
        } else {
            bodyShape = segmentsToClosedShapeData(segs);
        }

        // Compute exact bounding box of bodyShape + extraShapes for zero-shift precomp & chat alignment
        var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        function scanShapeBounds(sd) {
            if (!sd || !sd.vertices) return;
            for (var i = 0; i < sd.vertices.length; i++) {
                var vx = sd.vertices[i][0], vy = sd.vertices[i][1];
                if (vx < minX) minX = vx;
                if (vx > maxX) maxX = vx;
                if (vy < minY) minY = vy;
                if (vy > maxY) maxY = vy;
                if (sd.inTangents && sd.inTangents[i]) {
                    var ix = vx + sd.inTangents[i][0] * 0.65, iy = vy + sd.inTangents[i][1] * 0.65;
                    if (ix < minX) minX = ix; if (ix > maxX) maxX = ix;
                    if (iy < minY) minY = iy; if (iy > maxY) maxY = iy;
                }
                if (sd.outTangents && sd.outTangents[i]) {
                    var ox = vx + sd.outTangents[i][0] * 0.65, oy = vy + sd.outTangents[i][1] * 0.65;
                    if (ox < minX) minX = ox; if (ox > maxX) maxX = ox;
                    if (oy < minY) minY = oy; if (oy > maxY) maxY = oy;
                }
            }
        }
        scanShapeBounds(bodyShape);
        for (var ei = 0; ei < extraShapes.length; ei++) {
            scanShapeBounds(extraShapes[ei].shapeData);
        }
        if (minX > maxX) { minX = -paddedBoxW * 0.5; maxX = paddedBoxW * 0.5; minY = -paddedBoxH * 0.5; maxY = paddedBoxH * 0.5; }

        return {
            bodyShape: bodyShape,
            extraShapes: extraShapes,
            tipPt: pTip,
            hasTailLead: (tailStyle === "triangle" || tailStyle === "curved_triangle" || tailStyle === "lightning"),
            bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY }
        };
    }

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
        var effStrokeStyle = cfg.strokeStyle || "solid";
        if (isLineOnly && effStrokeStyle === "none") effStrokeStyle = "solid";

        if (effStrokeStyle !== "none") {
            var strokeProp = gContents.addProperty("ADBE Vector Graphic - Stroke");
            var sRgb = hexToRgb(cfg.strokeColor);
            var scProp = strokeProp.property("Color") || strokeProp.property("ADBE Vector Stroke Color");
            if (scProp) scProp.setValue([sRgb[0], sRgb[1], sRgb[2], 1]);

            var useRoundJoin = (cfg.geometry === "rounded" || cfg.geometry === "cloud" || cfg.tailStyle === "curved_triangle" || effStrokeStyle === "dotted" || cfg.animStyle === "sparse_dotted");
            try {
                var lcProp = strokeProp.property("Line Cap") || strokeProp.property("ADBE Vector Stroke Line Cap");
                if (lcProp) lcProp.setValue(2);
                var ljProp = strokeProp.property("Line Join") || strokeProp.property("ADBE Vector Stroke Line Join");
                if (ljProp) ljProp.setValue(useRoundJoin ? 2 : 1);
            } catch (eCap) {}

            var swProp = strokeProp.property("Stroke Width") || strokeProp.property("ADBE Vector Stroke Width");
            if (effStrokeStyle === "solid") {
                if (swProp) swProp.setValue(Math.max(0.5, (cfg.strokeWidth || 4) * sScale));
            } else if (effStrokeStyle === "variable") {
                var minW = Math.min(cfg.strokeMinWidth || 2, cfg.strokeMaxWidth || 7) * sScale;
                var maxW = Math.max(cfg.strokeMinWidth || 2, cfg.strokeMaxWidth || 7) * sScale;
                if (maxW < 0.5) maxW = 0.5;
                if (swProp) swProp.setValue(maxW);
                var ratioPct = Math.max(0, Math.min(100, (minW / maxW) * 100));
                try {
                    var taper = strokeProp.taper || strokeProp.property("ADBE Vector Taper") || strokeProp.property("Taper");
                    if (taper) {
                        var pSL = taper.startLength || taper.property("ADBE Vector Taper Start Length");
                        var pEL = taper.endLength   || taper.property("ADBE Vector Taper End Length");
                        var pSW = taper.startWidth  || taper.property("ADBE Vector Taper Start Width");
                        var pEW = taper.endWidth    || taper.property("ADBE Vector Taper End Width");
                        if (isLineOnly) {
                            if (pSL) pSL.setValue(0); if (pEL) pEL.setValue(100);
                            if (pSW) pSW.setValue(100); if (pEW) pEW.setValue(ratioPct);
                        } else {
                            if (pSL) pSL.setValue(50); if (pEL) pEL.setValue(50);
                            if (pSW) pSW.setValue(ratioPct); if (pEW) pEW.setValue(ratioPct);
                        }
                    }
                } catch (eTaper) {}
            } else if (effStrokeStyle === "dotted") {
                var dotW = Math.max(1, (cfg.strokeWidth || 4) * sScale);
                if (swProp) swProp.setValue(dotW);
                try {
                    var dashes = strokeProp.dashes || strokeProp.property("ADBE Vector Stroke Dashes");
                    if (dashes && typeof dashes.addProperty === "function") {
                        var d1 = dashes.addProperty("ADBE Vector Stroke Dash 1");
                        if (d1) d1.setValue(Math.max(0.5, dotW * 0.25));
                        var g1 = dashes.addProperty("ADBE Vector Stroke Gap 1");
                        if (g1) g1.setValue(Math.max(dotW * 1.6, (cfg.dotGap || 12) * sScale));
                    }
                } catch (eDash) {}
            }

            if (cfg.animStyle === "sparse_dotted" && effStrokeStyle !== "dotted") {
                try {
                    var dashesA = strokeProp.dashes || strokeProp.property("ADBE Vector Stroke Dashes");
                    if (dashesA && typeof dashesA.addProperty === "function") {
                        var da1 = dashesA.property("ADBE Vector Stroke Dash 1") || dashesA.addProperty("ADBE Vector Stroke Dash 1");
                        if (da1) da1.setValue(180);
                        var ga1 = dashesA.property("ADBE Vector Stroke Gap 1") || dashesA.addProperty("ADBE Vector Stroke Gap 1");
                        if (ga1) ga1.setValue(0);
                    }
                } catch (eDashA) {}
            }
        }
        return grp;
    }

    // =========================================================================
    // 7. CHAT SCREEN, SCROLL & BUBBLE ANIMATION EXPRESSIONS
    // =========================================================================
    function computeScreenRectData(w, h, r) {
        var hw = w / 2, hh = h / 2;
        var rad = Math.max(0, Math.min(r, hw, hh));
        var k = 0.55228475 * rad;
        if (rad <= 0.5) {
            return {
                v: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]],
                i: [[0,0],[0,0],[0,0],[0,0]],
                o: [[0,0],[0,0],[0,0],[0,0]]
            };
        }
        return {
            v: [
                [-hw + rad, -hh], [hw - rad, -hh],
                [hw, -hh + rad],  [hw, hh - rad],
                [hw - rad, hh],   [-hw + rad, hh],
                [-hw, hh - rad],  [-hw, -hh + rad]
            ],
            i: [[-k, 0], [0, 0], [0, -k], [0, 0], [k, 0], [0, 0], [0, k], [0, 0]],
            o: [[0, 0], [k, 0], [0, 0], [0, k], [0, 0], [-k, 0], [0, 0], [0, -k]]
        };
    }

    var SCREEN_PATH_EXPR = [
        "try {",
        "  var ctrl = thisComp.layer('Chat_Master_Controller');",
        "  var w = Math.max(120, ctrl.effect('Screen Width')('Slider'));",
        "  var h = Math.max(160, ctrl.effect('Screen Height')('Slider'));",
        "  var r = Math.max(0, Math.min(ctrl.effect('Screen Corner Radius')('Slider'), w/2, h/2));",
        "  var hw = w/2; var hh = h/2; var k = 0.55228475 * r;",
        "  if (r <= 0.5) {",
        "    createPath([[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]], [], [], true);",
        "  } else {",
        "    createPath([[-hw+r,-hh],[hw-r,-hh],[hw,-hh+r],[hw,hh-r],[hw-r,hh],[-hw+r,hh],[-hw,hh-r],[-hw,-hh+r]], [[-k,0],[0,0],[0,-k],[0,0],[k,0],[0,0],[0,k],[0,0]], [[0,0],[k,0],[0,0],[0,k],[0,0],[-k,0],[0,0],[0,-k]], true);",
        "  }",
        "} catch(e) { value; }"
    ].join("\n");

    var SCREEN_OPACITY_EXPR = [
        "try {",
        "  var ctrl = thisComp.layer('Chat_Master_Controller');",
        "  var show = ctrl.effect('Show Chat Screen')('Checkbox');",
        "  var op = ctrl.effect('Screen Opacity')('Slider');",
        "  show ? Math.max(0, Math.min(100, op)) : 0;",
        "} catch(e) { value; }"
    ].join("\n");

    function buildScrollControllerExpr(scrollMeta) {
        var metaJson = JSONSafe.stringify(scrollMeta, false);
        return [
            "try {",
            "  var ctrl = thisComp.layer('Chat_Master_Controller');",
            "  var autoSc = ctrl.effect('Auto Scroll on Overflow')('Checkbox');",
            "  var h = Math.max(160, ctrl.effect('Screen Height')('Slider'));",
            "  var pad = Math.max(0, ctrl.effect('Screen Inner Padding')('Slider'));",
            "  var smoothFrames = Math.max(1, ctrl.effect('Scroll Smoothness (frames)')('Slider'));",
            "  var manualY = ctrl.effect('Manual Scroll Offset Y')('Slider');",
            "  var dur = smoothFrames * thisComp.frameDuration;",
            "  var innerH = Math.max(60, h - 2 * pad);",
            "  var meta = " + metaJson + ";",
            "  var scrollY = 0;",
            "  if (autoSc) {",
            "    var prevTarget = 0;",
            "    for (var i = 0; i < meta.length; i++) {",
            "      var st = meta[i].startTime;",
            "      var target = Math.max(0, meta[i].bottomEdgeRelTop - innerH);",
            "      if (time >= st) {",
            "        var p = Math.min(1, (time - st) / dur);",
            "        var eOut = 1 - Math.pow(1 - p, 3);",
            "        scrollY = prevTarget + (target - prevTarget) * eOut;",
            "        prevTarget = target;",
            "      } else { break; }",
            "    }",
            "  }",
            "  [0, -scrollY + manualY];",
            "} catch(e) { value; }"
        ].join("\n");
    }

    function buildBubbleClipOpacityExpr(bubbleH) {
        return [
            "try {",
            "  var mCtrl = thisComp.layer('Chat_Master_Controller');",
            "  var sCtrl = thisComp.layer('Chat_Scroll_Controller');",
            "  var clip = mCtrl.effect('Clip Bubbles Outside Screen')('Checkbox');",
            "  var useMask = mCtrl.effect('Use Screen as Mask')('Checkbox');",
            "  if (!clip && !useMask) { value; }",
            "  else {",
            "    var h = mCtrl.effect('Screen Height')('Slider');",
            "    var pad = useMask ? 0 : mCtrl.effect('Screen Inner Padding')('Slider');",
            "    var scrollY = sCtrl.transform.position[1];",
            "    var curY = transform.position[1] + scrollY;",
            "    var halfH = " + (bubbleH * 0.5).toFixed(2) + ";",
            "    var topLimit = -h/2 + pad;",
            "    var botLimit = h/2 - pad;",
            "    if (curY + halfH < topLimit - 10 || curY - halfH > botLimit + 10) 0;",
            "    else if (curY - halfH < topLimit) Math.max(0, Math.min(100, ((curY + halfH - topLimit) / (halfH * 2)) * 100));",
            "    else value;",
            "  }",
            "} catch(e) { value; }"
        ].join("\n");
    }

    // =========================================================================
    // 8. CORE AE HELPER & COMIC CHAT GENERATOR
    // =========================================================================
    function safeSetExpression(prop, expr) {
        try {
            if (prop && prop.canSetExpression) prop.expression = expr;
        } catch (e) {}
    }

    function addControl(fxParade, matchName, ctrlName, defaultVal) {
        var ctrl = fxParade.addProperty(matchName);
        ctrl.name = ctrlName;
        var valProp = ctrl.property(1);
        if (valProp) valProp.setValue(defaultVal);
        return ctrl;
    }

    function getLayer(comp, nameOrIdx) {
        try { return comp.layer(nameOrIdx); } catch (e) { return null; }
    }

    function getCompLayerCount(comp) {
        if (!comp) return 0;
        if (typeof comp.numLayers === "number") return comp.numLayers;
        if (comp.layers && typeof comp.layers.length === "number") return comp.layers.length;
        return 0;
    }

    function removeExistingChatRig(comp) {
        try {
            var count = getCompLayerCount(comp);
            for (var i = count; i >= 1; i--) {
                var lyr = getLayer(comp, i);
                var nm = (lyr && lyr.name) ? lyr.name : "";
                if (
                    nm === "Chat_Master_Controller" ||
                    nm === "Chat_Scroll_Controller" ||
                    nm === "Chat_Screen_BG" ||
                    nm.indexOf("bubble_") === 0
                ) {
                    try { lyr.remove(); } catch (eRem) {}
                }
            }
        } catch (e) {}
    }

    function buildEffectiveMsgConfig(hdr, msgItem, stateColors) {
        var isSent = (msgItem.direction === "sent");
        var ov = msgItem.balloonOverride || {};
        var cfg = {
            geometry: ov.geometry || hdr.geometry || "rounded",
            padX: (ov.padX !== undefined) ? ov.padX : (hdr.padX !== undefined ? hdr.padX : 26),
            padY: (ov.padY !== undefined) ? ov.padY : (hdr.padY !== undefined ? hdr.padY : 18),
            cornerRadius: (ov.cornerRadius !== undefined) ? ov.cornerRadius : (hdr.cornerRadius !== undefined ? hdr.cornerRadius : 22),
            electricPoint: (ov.electricPoint !== undefined) ? ov.electricPoint : (hdr.electricPoint !== undefined ? hdr.electricPoint : 58),
            electricSkew: (ov.electricSkew !== undefined) ? ov.electricSkew : (hdr.electricSkew !== undefined ? hdr.electricSkew : -22),
            cloudPuffs: (ov.cloudPuffs !== undefined) ? ov.cloudPuffs : (hdr.cloudPuffs !== undefined ? hdr.cloudPuffs : 12),
            cloudDepth: (ov.cloudDepth !== undefined) ? ov.cloudDepth : (hdr.cloudDepth !== undefined ? hdr.cloudDepth : 42),
            cloudWidthRand: (ov.cloudWidthRand !== undefined) ? ov.cloudWidthRand : (hdr.cloudWidthRand !== undefined ? hdr.cloudWidthRand : 20),
            spikeCount: (ov.spikeCount !== undefined) ? ov.spikeCount : (hdr.spikeCount !== undefined ? hdr.spikeCount : 16),
            spikeDepth: (ov.spikeDepth !== undefined) ? ov.spikeDepth : (hdr.spikeDepth !== undefined ? hdr.spikeDepth : 75),
            spikeWidthRand: (ov.spikeWidthRand !== undefined) ? ov.spikeWidthRand : (hdr.spikeWidthRand !== undefined ? hdr.spikeWidthRand : 25),
            wobblyWaves: (ov.wobblyWaves !== undefined) ? ov.wobblyWaves : (hdr.wobblyWaves !== undefined ? hdr.wobblyWaves : 0),
            wobblyDepth: (ov.wobblyDepth !== undefined) ? ov.wobblyDepth : (hdr.wobblyDepth !== undefined ? hdr.wobblyDepth : 0),
            wobblyWidthRand: (ov.wobblyWidthRand !== undefined) ? ov.wobblyWidthRand : (hdr.wobblyWidthRand !== undefined ? hdr.wobblyWidthRand : 65),
            tailStyle: msgItem.showTail ? (ov.tailStyle || hdr.tailStyle || "curved_triangle") : "none",
            tailPosition: isSent ? 38 : 62,
            tailLength: (ov.tailLength !== undefined) ? ov.tailLength : (hdr.tailLength !== undefined ? hdr.tailLength : 36),
            tailStartWidth: (ov.tailStartWidth !== undefined) ? ov.tailStartWidth : (hdr.tailStartWidth !== undefined ? hdr.tailStartWidth : 2.4),
            tailAngle: (ov.tailAngle !== undefined) ? ov.tailAngle : (hdr.tailAngle !== undefined ? hdr.tailAngle : 12),
            tailCurve: (ov.tailCurve !== undefined) ? ov.tailCurve : (hdr.tailCurve !== undefined ? hdr.tailCurve : 45),
            fillEnabled: (ov.fillEnabled !== undefined) ? ov.fillEnabled : (hdr.fillEnabled !== false),
            fillColor: ov.fillColor || rgbToHex(isSent ? stateColors.sentFill : stateColors.receivedFill),
            fillOpacity: (ov.fillOpacity !== undefined) ? ov.fillOpacity : (hdr.fillOpacity !== undefined ? hdr.fillOpacity : 100),
            strokeStyle: ov.strokeStyle || hdr.strokeStyle || "solid",
            strokeColor: ov.strokeColor || rgbToHex(isSent ? stateColors.sentStroke : stateColors.receivedStroke),
            strokeWidth: (ov.strokeWidth !== undefined) ? ov.strokeWidth : (hdr.strokeWidth !== undefined ? hdr.strokeWidth : 4),
            strokeMinWidth: (ov.strokeMinWidth !== undefined) ? ov.strokeMinWidth : (hdr.strokeMinWidth !== undefined ? hdr.strokeMinWidth : 2),
            strokeMaxWidth: (ov.strokeMaxWidth !== undefined) ? ov.strokeMaxWidth : (hdr.strokeMaxWidth !== undefined ? hdr.strokeMaxWidth : 7),
            dotGap: (ov.dotGap !== undefined) ? ov.dotGap : (hdr.dotGap !== undefined ? hdr.dotGap : 12),
            animStyle: ov.animStyle || hdr.animStyle || "clementine",
            enableIn: (ov.enableIn !== undefined) ? ov.enableIn : (hdr.enableIn !== false),
            inTime: (ov.inTime !== undefined) ? ov.inTime : (hdr.inTime !== undefined ? hdr.inTime : 0.45),
            enableOut: (ov.enableOut !== undefined) ? ov.enableOut : Boolean(hdr.enableOut),
            outTime: (ov.outTime !== undefined) ? ov.outTime : (hdr.outTime !== undefined ? hdr.outTime : 0.45),
            readTime: (ov.readTime !== undefined) ? ov.readTime : (hdr.readTime !== undefined ? hdr.readTime : 2.0),
            textColor: ov.textColor || rgbToHex(isSent ? stateColors.sentText : stateColors.receivedText),
            timeColor: ov.timeColor || rgbToHex(isSent ? stateColors.sentTime : stateColors.receivedTime),
            seed: sanitizeSeedNumber((hdr.seed || 48271) + msgItem.index * 7919, 48271)
        };
        return cfg;
    }

    function applyComicBalloonAnimations(comp, textLayer, balloonLayer, cfg, startTime, charCount, roviLayer) {
        var anim = cfg.animStyle || "none";
        var inDur = cfg.enableIn ? Math.max(0.05, cfg.inTime || 0.45) : 0;
        var outDur = cfg.enableOut ? Math.max(0.05, cfg.outTime || 0.45) : 0;
        var readDur = Math.max(0.5, cfg.readTime || 2.0);
        var tInEnd = startTime + inDur;
        var tOutStart = tInEnd + readDur;
        var tOutEnd = tOutStart + outDur;

        // 1. Typewriter Animator on Text Layer (skip in AE_JS_builder static preview so text is immediately visible)
        var isBrowserPreview = (typeof window !== "undefined" && typeof window.aeRenderer !== "undefined");
        if (!isBrowserPreview && cfg.enableIn && anim !== "none") {
            try {
                var txtProps = textLayer.property("ADBE Text Properties");
                var animators = txtProps.property("ADBE Text Animators");
                var twAnim = animators.addProperty("ADBE Text Animator");
                twAnim.name = "Comic Typewriter Animator";
                var opProp = twAnim.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity");
                opProp.setValue(0);
                var sel = twAnim.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
                var startProp = sel.property("ADBE Text Percent Start");
                startProp.setValue(0);
                safeSetExpression(startProp, [
                    "var st = " + startTime.toFixed(3) + ";",
                    "var dur = " + inDur.toFixed(3) + ";",
                    "if (time < st) 0;",
                    "else if (time >= st + dur) 100;",
                    "else ((time - st) / dur) * 100;"
                ].join("\n"));
            } catch (eTw) {}
        }

        // 2. Balloon Shape Entrance / Exit
        var bTr = balloonLayer.property("ADBE Transform Group");
        var bOp = bTr.property("ADBE Opacity");
        var bSc = bTr.property("ADBE Scale");
        var tOp = textLayer.property("ADBE Transform Group").property("ADBE Opacity");

        if (!cfg.enableIn && !cfg.enableOut) return;

        // Pre-start visibility
        var visExpr = [
            "var st = " + startTime.toFixed(3) + ";",
            "var enOut = " + (cfg.enableOut ? "1" : "0") + ";",
            "var outEnd = " + tOutEnd.toFixed(3) + ";",
            "if (time < st) 0;",
            "else if (enOut && time > outEnd) 0;",
            "else 100;"
        ].join("\n");
        safeSetExpression(tOp, visExpr);

        if (anim === "none") {
            // Snappy comic pop-in
            safeSetExpression(bOp, visExpr);
            safeSetExpression(bSc, [
                "var st = " + startTime.toFixed(3) + ";",
                "var dur = " + Math.max(0.12, inDur * 0.6).toFixed(3) + ";",
                "if (time < st) [0, 0];",
                "else if (time >= st + dur) [100, 100];",
                "else {",
                "  var p = (time - st) / dur;",
                "  var s = (p < 0.7) ? (p / 0.7) * 112 : 112 - ((p - 0.7) / 0.3) * 12;",
                "  [s, s];",
                "}"
            ].join("\n"));
            return;
        }

        if (anim === "clementine" || anim === "rovi") {
            // Add Trim Paths to Balloon Layer so stroke grows smoothly
            try {
                var rVec = balloonLayer.property("ADBE Root Vectors Group");
                var trim = rVec.addProperty("ADBE Vector Filter - Trim");
                trim.name = "Comic Trim Paths";
                var tEnd = trim.property("ADBE Vector Trim End");
                safeSetExpression(tEnd, [
                    "var st = " + startTime.toFixed(3) + ";",
                    "var dur = " + inDur.toFixed(3) + ";",
                    "if (time < st) 0;",
                    "else if (time >= st + dur) 100;",
                    "else (1 - Math.pow(1 - (time - st) / dur, 3)) * 100;"
                ].join("\n"));
            } catch (eTrim) {}

            safeSetExpression(bOp, [
                "var st = " + startTime.toFixed(3) + ";",
                "var dur = " + inDur.toFixed(3) + ";",
                "var enOut = " + (cfg.enableOut ? "1" : "0") + ";",
                "var outSt = " + tOutStart.toFixed(3) + ";",
                "var outDur = " + Math.max(0.05, outDur).toFixed(3) + ";",
                "if (time < st) 0;",
                "else if (enOut && time > outSt) Math.max(0, (1 - (time - outSt) / outDur) * 100);",
                "else Math.min(100, ((time - st) / Math.max(0.05, dur * 0.65)) * 100);"
            ].join("\n"));

            if (roviLayer) {
                safeSetExpression(roviLayer.property("ADBE Transform Group").property("ADBE Opacity"), [
                    "var st = " + startTime.toFixed(3) + ";",
                    "var dur = " + inDur.toFixed(3) + ";",
                    "if (time < st) 0;",
                    "else if (time >= st + dur) 100;",
                    "else ((time - st) / dur) * 100;"
                ].join("\n"));
            }
        } else if (anim === "bloat") {
            safeSetExpression(bOp, visExpr);
            safeSetExpression(bSc, [
                "var st = " + startTime.toFixed(3) + ";",
                "var dur = " + inDur.toFixed(3) + ";",
                "if (time < st) [0, 100];",
                "else if (time >= st + dur) [100, 100];",
                "else {",
                "  var p = (time - st) / dur;",
                "  var e = 1 - Math.pow(1 - p, 3);",
                "  [Math.max(2, e * 100), 100];",
                "}"
            ].join("\n"));
        } else if (anim === "sparse_dotted") {
            safeSetExpression(bOp, [
                "var st = " + startTime.toFixed(3) + ";",
                "var dur = " + inDur.toFixed(3) + ";",
                "if (time < st) 0;",
                "else if (time >= st + dur) 100;",
                "else ((time - st) / dur) * 100;"
            ].join("\n"));
        }
    }

    function applyTextEffectAnimator(textLayer, effectName, startTime) {
        if (!effectName || effectName === "none") return;
        try {
            var txtProps = textLayer.property("ADBE Text Properties");
            var animators = txtProps.property("ADBE Text Animators");
            var fxAnim = animators.addProperty("ADBE Text Animator");
            fxAnim.name = "Comic_Text_Effect_" + effectName;
            var aProps = fxAnim.property("ADBE Text Animator Properties");
            var posP = aProps.addProperty("ADBE Text Position 3D");
            var rotP = aProps.addProperty("ADBE Text Rotation");
            var opP  = aProps.addProperty("ADBE Text Opacity");
            posP.setValue([0, 0, 0]);
            rotP.setValue(0);
            opP.setValue(100);

            if (effectName === "nod") {
                safeSetExpression(posP, "var t = Math.max(0, time - " + startTime.toFixed(3) + "); var dec = Math.exp(-t * 1.4); [0, Math.sin(t * 14) * 3.5 * dec, 0];");
            } else if (effectName === "shake") {
                safeSetExpression(posP, "var t = Math.max(0, time - " + startTime.toFixed(3) + "); var dec = Math.exp(-t * 1.5); [Math.sin(t * 42) * 3.0 * dec, Math.cos(t * 35) * 2.0 * dec, 0];");
                safeSetExpression(rotP, "var t = Math.max(0, time - " + startTime.toFixed(3) + "); var dec = Math.exp(-t * 1.5); Math.sin(t * 38) * 3.5 * dec;");
            } else if (effectName === "blink") {
                safeSetExpression(opP, "var t = Math.max(0, time - " + startTime.toFixed(3) + "); (Math.sin(t * 10) > 0) ? 100 : 25;");
            }
        } catch (eFx) {}
    }

    function createComicChatBubblePrecomp(comp, msgItem, hdr, fontObj, emojiFontObj, stateColors, trackW, scrollCtrl) {
        var isSent = (msgItem.direction === "sent");
        var cfg = buildEffectiveMsgConfig(hdr, msgItem, stateColors);

        var textSizeVal = clampNum(hdr.textSize, 10, 96, 20);
        var leadPctVal  = clampNum(hdr.leadingPercent, 70, 180, 110);
        var leadPxVal   = Math.round(textSizeVal * (leadPctVal / 100));
        var maxBubbleW  = clampNum(hdr.maxBubbleWidth, 120, 900, 320);
        var maxTextW    = Math.max(60, maxBubbleW - cfg.padX * 2);

        // Wrap text lines (AE-advanced-text-wrap)
        var lines = wrapTextLines(msgItem.text, maxTextW, textSizeVal, msgItem.textWrap);
        var wrappedText = lines.join("\n");

        var maxMeasuredLineW = 0;
        var lineSpecs = [];
        var lineTopCursor = 0;
        for (var li = 0; li < lines.length; li++) {
            var lw = Math.max(12, estimateWordWidthPx(lines[li], textSizeVal));
            if (lw > maxMeasuredLineW) maxMeasuredLineW = lw;
            lineSpecs.push({ lw: lw, top: lineTopCursor, bottom: lineTopCursor + leadPxVal });
            lineTopCursor += leadPxVal;
        }
        var textW = Math.max(36, Math.min(maxTextW, Math.ceil(maxMeasuredLineW)));
        var tsExtraH = msgItem.showTimestamp ? Math.round(textSizeVal * 0.72) : 0;
        var textH = Math.max(leadPxVal, lines.length * leadPxVal + tsExtraH);

        // Center lineSpecs around [0, 0] for bubble_lines / blocky
        var totalLinesH = lines.length * leadPxVal;
        for (var lsi = 0; lsi < lineSpecs.length; lsi++) {
            var spec = lineSpecs[lsi];
            var halfW = spec.lw * 0.5;
            if (isSent) {
                spec.left  = textW * 0.5 - spec.lw;
                spec.right = textW * 0.5;
            } else {
                spec.left  = -textW * 0.5;
                spec.right = -textW * 0.5 + spec.lw;
            }
            spec.top    = -textH * 0.5 + lsi * leadPxVal;
            spec.bottom = spec.top + leadPxVal;
        }

        // Compute AE-comic-text-bubble geometry
        var geoResult = computeBalloonAndTail(textW, textH, cfg, lineSpecs);
        var bnd = geoResult.bounds;

        // Account for Emoji Reactions below the balloon
        var hasReactions = (msgItem.reactions && msgItem.reactions.length > 0);
        var reactionExtraBottom = hasReactions ? 22 : 0;
        var strokePad = Math.max(4, (cfg.strokeWidth || 4) + 2);

        var leftExt   = Math.max(20, -bnd.minX + strokePad);
        var rightExt  = Math.max(20,  bnd.maxX + strokePad);
        var topExt    = Math.max(20, -bnd.minY + strokePad);
        var bottomExt = Math.max(20,  bnd.maxY + strokePad + reactionExtraBottom);

        var precompW = Math.ceil(leftExt + rightExt + 24);
        var precompH = Math.ceil(topExt + bottomExt + 24);
        var originX = leftExt + 12;
        var originY = topExt + 12;

        // 1. Create Balloon Shape Layer centered at [originX, originY]
        var balloonLayer = comp.layers.addShape();
        balloonLayer.name = "Comic Balloon";
        var bRoot = balloonLayer.property("ADBE Root Vectors Group");
        populateVectorGroup(bRoot, "Balloon Body", geoResult.bodyShape, cfg, { filled: true });
        for (var ei = 0; ei < geoResult.extraShapes.length; ei++) {
            var es = geoResult.extraShapes[ei];
            populateVectorGroup(bRoot, es.name, es.shapeData, cfg, { filled: es.filled, isLine: es.isLine, strokeScale: es.strokeScale });
        }
        var bTr = balloonLayer.property("ADBE Transform Group");
        bTr.property("ADBE Anchor Point").setValue([0, 0, 0]);
        bTr.property("ADBE Position").setValue([originX, originY, 0]);

        // 2. Create Message Text Layer & Center Anchor (AE-Align-AnchorPoint zero-shift)
        var textLayer = comp.layers.addText(wrappedText);
        textLayer.name = "Message_Text";
        try {
            var tProp = textLayer.property("Source Text");
            var tDoc = tProp.value;
            tDoc.fontSize = textSizeVal;
            tDoc.fillColor = hexToRgb(cfg.textColor);
            tDoc.leading = leadPxVal;
            tDoc.justification = isSent ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY;
            if (fontObj && fontObj.aeCandidates && fontObj.aeCandidates.length > 0) {
                for (var fc = 0; fc < fontObj.aeCandidates.length; fc++) {
                    try { tDoc.font = fontObj.aeCandidates[fc]; break; } catch (eF) {}
                }
            }
            applyEmojiFontRanges(tDoc, wrappedText, emojiFontObj ? emojiFontObj.family : "NotoColorEmoji");
            tProp.setValue(tDoc);
        } catch (eTxt) {}

        var tTr = textLayer.property("ADBE Transform Group");
        try {
            var tRect = textLayer.sourceRectAtTime(0, false);
            var ax = tRect.left + tRect.width * 0.5;
            var ay = tRect.top + tRect.height * 0.5;
            tTr.property("ADBE Anchor Point").setValue([ax, ay, 0]);
        } catch (eRect) {
            tTr.property("ADBE Anchor Point").setValue([0, 0, 0]);
        }
        tTr.property("ADBE Position").setValue([originX, originY - tsExtraH * 0.45, 0]);

        // 3. Optional Timestamp Layer inside bottom of balloon
        var createdLayers = [textLayer, balloonLayer];
        var timeLayer = null;
        if (msgItem.showTimestamp) {
            var timeSize = Math.max(10, Math.round(textSizeVal * 0.50));
            timeLayer = comp.layers.addText(msgItem.formattedTimestamp);
            timeLayer.name = "Timecode_Text";
            try {
                var tsProp = timeLayer.property("Source Text");
                var tsDoc = tsProp.value;
                tsDoc.fontSize = timeSize;
                tsDoc.fillColor = hexToRgb(cfg.timeColor);
                tsDoc.justification = isSent ? ParagraphJustification.RIGHT_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY;
                if (fontObj && fontObj.aeCandidates && fontObj.aeCandidates.length > 0) {
                    try { tsDoc.font = fontObj.aeCandidates[0]; } catch (eTf) {}
                }
                tsProp.setValue(tsDoc);
            } catch (eTs) {}
            var tsTr = timeLayer.property("ADBE Transform Group");
            tsTr.property("ADBE Anchor Point").setValue([0, 0, 0]);
            var tsX = isSent ? (originX + textW * 0.5) : (originX - textW * 0.5);
            var tsY = originY + textH * 0.5 - Math.round(timeSize * 0.15);
            tsTr.property("ADBE Position").setValue([tsX, tsY, 0]);
            safeSetExpression(tsTr.property("ADBE Opacity"), "time < " + msgItem.startTime.toFixed(3) + " ? 0 : 80;");
            createdLayers.unshift(timeLayer);
        }

        // 4. Emoji Reactions Pills (anchored along bottom edge of balloon)
        if (hasReactions) {
            var reactFillHex = rgbToHex(stateColors.reactionFill);
            var reactStrokeHex = rgbToHex(stateColors.reactionStroke);
            var pillCursorX = isSent ? (originX - textW * 0.5 + 18) : (originX + textW * 0.5 - 18);
            var pillY = originY + textH * 0.5 + cfg.padY + 2;
            var emojiSize = Math.max(13, Math.round(textSizeVal * 0.72));

            for (var ri = 0; ri < msgItem.reactions.length; ri++) {
                var rObj = msgItem.reactions[ri];
                var rText = rObj.count > 1 ? (rObj.emoji + " " + rObj.count) : rObj.emoji;
                var pillW = Math.max(28, rObj.count > 1 ? 42 : 28);
                var pillH = Math.max(22, Math.round(emojiSize * 1.45));
                var rStart = msgItem.startTime + rObj.delay;

                var pillLayer = comp.layers.addShape();
                pillLayer.name = "Reaction_Pill_" + (ri + 1);
                var pRoot = pillLayer.property("ADBE Root Vectors Group");
                var pGrp = pRoot.addProperty("ADBE Vector Group");
                pGrp.name = "Pill_BG";
                var pVecs = pGrp.property("ADBE Vectors Group");
                var pRect = pVecs.addProperty("ADBE Vector Shape - Rect");
                pRect.property("ADBE Vector Rect Size").setValue([pillW, pillH]);
                pRect.property("ADBE Vector Rect Roundness").setValue(pillH * 0.5);
                var pFill = pVecs.addProperty("ADBE Vector Graphic - Fill");
                var rfRgb = hexToRgb(reactFillHex);
                pFill.property("ADBE Vector Fill Color").setValue([rfRgb[0], rfRgb[1], rfRgb[2], 1]);
                var pStroke = pVecs.addProperty("ADBE Vector Graphic - Stroke");
                var rsRgb = hexToRgb(reactStrokeHex);
                pStroke.property("ADBE Vector Stroke Color").setValue([rsRgb[0], rsRgb[1], rsRgb[2], 1]);
                pStroke.property("ADBE Vector Stroke Width").setValue(2);

                var pTr = pillLayer.property("ADBE Transform Group");
                pTr.property("ADBE Position").setValue([pillCursorX, pillY, 0]);

                var bounceExpr = [
                    "var st = " + rStart.toFixed(3) + ";",
                    "var dur = 0.24;",
                    "if (time < st) [0, 0];",
                    "else if (time >= st + dur) [100, 100];",
                    "else {",
                    "  var p = (time - st) / dur;",
                    "  var s = (p < 0.65) ? (p / 0.65) * 118 : 118 - ((p - 0.65) / 0.35) * 18;",
                    "  [s, s];",
                    "}"
                ].join("\n");
                safeSetExpression(pTr.property("ADBE Scale"), bounceExpr);
                safeSetExpression(pTr.property("ADBE Opacity"), "time < " + rStart.toFixed(3) + " ? 0 : 100;");

                var rTxtLayer = comp.layers.addText(rText);
                rTxtLayer.name = "Reaction_Text_" + (ri + 1);
                try {
                    var rtProp = rTxtLayer.property("Source Text");
                    var rtDoc = rtProp.value;
                    rtDoc.fontSize = emojiSize;
                    rtDoc.fillColor = hexToRgb("#111827");
                    rtDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
                    applyEmojiFontRanges(rtDoc, rText, emojiFontObj ? emojiFontObj.family : "NotoColorEmoji");
                    rtProp.setValue(rtDoc);
                } catch (eRt) {}
                rTxtLayer.parent = pillLayer;
                var rtTr = rTxtLayer.property("ADBE Transform Group");
                rtTr.property("ADBE Anchor Point").setValue([0, 0, 0]);
                rtTr.property("ADBE Position").setValue([0, Math.round(emojiSize * 0.36), 0]);

                createdLayers.unshift(pillLayer);
                createdLayers.unshift(rTxtLayer);

                pillCursorX += isSent ? (pillW + 6) : -(pillW + 6);
            }
        }

        // 5. Apply Comic Balloon Animations & Text Effects
        applyComicBalloonAnimations(comp, textLayer, balloonLayer, cfg, msgItem.startTime, msgItem.text.length, null);
        applyTextEffectAnimator(textLayer, msgItem.textEffect, msgItem.startTime);

        // 6. Precompose into zero-shift precomp & position in Chat Track
        var indices = [];
        for (var ci = 0; ci < createdLayers.length; ci++) {
            indices.push(createdLayers[ci].index);
        }
        var numStr = (msgItem.index + 1 < 10 ? "0" : "") + (msgItem.index + 1);
        var preCompName = "bubble_" + numStr + "_" + generateHexId(4);
        var visualH = topExt + bottomExt;

        try {
            var preComp = comp.layers.precompose(indices, preCompName, true);
            preComp.width = precompW;
            preComp.height = precompH;
            var preCompLayer = getLayer(comp, preCompName);
            if (preCompLayer && scrollCtrl) {
                preCompLayer.parent = scrollCtrl;
                preCompLayer.label = isSent ? 9 : 11;
                var pcTr = preCompLayer.property("ADBE Transform Group");
                pcTr.property("ADBE Anchor Point").setValue([originX, originY, 0]);
                var xPos = isSent ? (trackW * 0.5 - rightExt) : (-trackW * 0.5 + leftExt);
                // yPos is passed in via caller or updated after return
                pcTr.property("ADBE Position").setValue([xPos, 0, 0]);
                safeSetExpression(pcTr.property("ADBE Opacity"), buildBubbleClipOpacityExpr(visualH));
                return {
                    preCompLayer: preCompLayer,
                    xPos: xPos,
                    topExt: topExt,
                    bottomExt: bottomExt,
                    visualH: visualH
                };
            }
        } catch (ePre) {}

        return { preCompLayer: null, xPos: 0, topExt: topExt, bottomExt: bottomExt, visualH: visualH };
    }

    // =========================================================================
    // 9. SCRIPTUI PANEL CONSTRUCTION (6 TABS + TOP BAR + FOOTER)
    // =========================================================================
    function createUI(thisObj) {
        var win = (thisObj instanceof Panel)
            ? thisObj
            : new Window("palette", SCRIPT_NAME + " " + SCRIPT_VERSION, undefined, { resizeable: true });

        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 6;
        win.margins = 10;

        // Top Bar: Conversation Selector + Preset Selector
        var pnlTop = win.add("panel", undefined, "Conversation & Comic Preset");
        pnlTop.orientation = "column";
        pnlTop.alignChildren = ["fill", "top"];
        pnlTop.spacing = 5;
        pnlTop.margins = 8;

        var rowConv = pnlTop.add("group");
        rowConv.orientation = "row";
        rowConv.alignChildren = ["left", "center"];
        rowConv.add("statictext", undefined, "Script:");
        var ddConv = rowConv.add("dropdownlist", undefined, []);
        ddConv.preferredSize = [220, 22];
        var btnRescan = rowConv.add("button", undefined, "Rescan");
        btnRescan.preferredSize = [56, 22];
        var btnOpenFolder = rowConv.add("button", undefined, "Folder");
        btnOpenFolder.preferredSize = [52, 22];
        var btnSaveHdr = rowConv.add("button", undefined, "Save JSON");
        btnSaveHdr.preferredSize = [72, 22];

        var rowPreset = pnlTop.add("group");
        rowPreset.orientation = "row";
        rowPreset.alignChildren = ["left", "center"];
        rowPreset.add("statictext", undefined, "Preset:");
        var ddPreset = rowPreset.add("dropdownlist", undefined, presetKeys);
        ddPreset.preferredSize = [220, 22];
        ddPreset.selection = 0;

        // Main Tabbed Panel
        var tpanel = win.add("tabbedpanel");
        tpanel.alignChildren = ["fill", "fill"];

        // ---------------------------------------------------------------------
        // TAB 1: CHAT & TIMING
        // ---------------------------------------------------------------------
        var tabChat = tpanel.add("tab", undefined, "Chat & Timing");
        tabChat.orientation = "column";
        tabChat.alignChildren = ["fill", "top"];
        tabChat.spacing = 6;
        tabChat.margins = 10;

        var gTitle = tabChat.add("group");
        gTitle.add("statictext", undefined, "Title:").preferredSize = [90, 18];
        var inpTitle = gTitle.add("edittext", undefined, "Hero Banter & Rooftop Rescue");
        inpTitle.preferredSize = [240, 22];

        var gTime = tabChat.add("group");
        var chkShowTs = gTime.add("checkbox", undefined, "Show Timestamps");
        chkShowTs.value = true;
        gTime.add("statictext", undefined, "Start:");
        var inpInitTs = gTime.add("edittext", undefined, "14:20");
        inpInitTs.preferredSize = [65, 22];
        var ddTimeFmt = gTime.add("dropdownlist", undefined, ["24h", "12h"]);
        ddTimeFmt.selection = 0;

        var gDelays = tabChat.add("group");
        gDelays.add("statictext", undefined, "Real Delay (s):").preferredSize = [95, 18];
        var inpRealDelay = gDelays.add("edittext", undefined, "1.0");
        inpRealDelay.preferredSize = [55, 22];
        gDelays.add("statictext", undefined, "Fake Delay:");
        var inpFakeDelay = gDelays.add("edittext", undefined, "+00:01");
        inpFakeDelay.preferredSize = [65, 22];

        var gReact = tabChat.add("group");
        var chkShowReact = gReact.add("checkbox", undefined, "Show Emoji Reactions");
        chkShowReact.value = true;
        gReact.add("statictext", undefined, "Delay (s):");
        var inpReactDelay = gReact.add("edittext", undefined, "0.45");
        inpReactDelay.preferredSize = [55, 22];

        var gSeed = tabChat.add("group");
        gSeed.add("statictext", undefined, "Seed:").preferredSize = [95, 18];
        var inpSeed = gSeed.add("edittext", undefined, "48271");
        inpSeed.preferredSize = [95, 22];
        var btnShuffleSeed = gSeed.add("button", undefined, "Re-Shuffle");
        btnShuffleSeed.preferredSize = [80, 22];

        // ---------------------------------------------------------------------
        // TAB 2: BALLOON (AE-comic-text-bubble)
        // ---------------------------------------------------------------------
        var tabBalloon = tpanel.add("tab", undefined, "Balloon");
        tabBalloon.orientation = "column";
        tabBalloon.alignChildren = ["fill", "top"];
        tabBalloon.spacing = 6;
        tabBalloon.margins = 10;

        var gGeom = tabBalloon.add("group");
        gGeom.add("statictext", undefined, "Geometry:").preferredSize = [90, 18];
        var geomLabels = [];
        for (var gi = 0; gi < GEOMETRY_OPTIONS.length; gi++) geomLabels.push(GEOMETRY_OPTIONS[gi].label);
        var ddGeom = gGeom.add("dropdownlist", undefined, geomLabels);
        ddGeom.preferredSize = [190, 22];
        ddGeom.selection = 0;

        var gPad = tabBalloon.add("group");
        gPad.add("statictext", undefined, "Pad X / Y:").preferredSize = [90, 18];
        var inpPadX = gPad.add("edittext", undefined, "26"); inpPadX.preferredSize = [48, 22];
        var inpPadY = gPad.add("edittext", undefined, "18"); inpPadY.preferredSize = [48, 22];
        gPad.add("statictext", undefined, "Radius:");
        var inpRadius = gPad.add("edittext", undefined, "22"); inpRadius.preferredSize = [48, 22];

        var gWobbly = tabBalloon.add("group");
        gWobbly.add("statictext", undefined, "Wobbly Waves:").preferredSize = [90, 18];
        var inpWobWaves = gWobbly.add("edittext", undefined, "0"); inpWobWaves.preferredSize = [48, 22];
        gWobbly.add("statictext", undefined, "Depth %:");
        var inpWobDepth = gWobbly.add("edittext", undefined, "0"); inpWobDepth.preferredSize = [48, 22];

        var gTail = tabBalloon.add("group");
        gTail.add("statictext", undefined, "Tail Style:").preferredSize = [90, 18];
        var tailLabels = [];
        for (var ti = 0; ti < TAIL_STYLE_OPTIONS.length; ti++) tailLabels.push(TAIL_STYLE_OPTIONS[ti].label);
        var ddTailStyle = gTail.add("dropdownlist", undefined, tailLabels);
        ddTailStyle.preferredSize = [150, 22];
        ddTailStyle.selection = 0;
        var chkSmartTail = gTail.add("checkbox", undefined, "Smart Group");
        chkSmartTail.value = false;

        var gTailDim = tabBalloon.add("group");
        gTailDim.add("statictext", undefined, "Tail Len / Curve:").preferredSize = [95, 18];
        var inpTailLen = gTailDim.add("edittext", undefined, "36"); inpTailLen.preferredSize = [48, 22];
        var inpTailCurve = gTailDim.add("edittext", undefined, "45"); inpTailCurve.preferredSize = [48, 22];
        gTailDim.add("statictext", undefined, "Width:");
        var inpTailWidth = gTailDim.add("edittext", undefined, "2.4"); inpTailWidth.preferredSize = [44, 22];

        // ---------------------------------------------------------------------
        // TAB 3: STYLE & COLORS
        // ---------------------------------------------------------------------
        var tabStyle = tpanel.add("tab", undefined, "Style & Colors");
        tabStyle.orientation = "column";
        tabStyle.alignChildren = ["fill", "top"];
        tabStyle.spacing = 6;
        tabStyle.margins = 10;

        var gFont = tabStyle.add("group");
        gFont.add("statictext", undefined, "Font:").preferredSize = [70, 18];
        var fontNames = [];
        for (var fi = 0; fi < FONTS.length; fi++) fontNames.push(FONTS[fi].name);
        var ddFont = gFont.add("dropdownlist", undefined, fontNames);
        ddFont.preferredSize = [170, 22];
        ddFont.selection = 0;
        var ddWrap = gFont.add("dropdownlist", undefined, TEXT_WRAP_OPTIONS);
        ddWrap.preferredSize = [80, 22];
        ddWrap.selection = 0;

        var gEmojiFont = tabStyle.add("group");
        gEmojiFont.add("statictext", undefined, "Emoji Font:").preferredSize = [70, 18];
        var eFontNames = [];
        for (var efi = 0; efi < EMOJI_FONTS.length; efi++) eFontNames.push(EMOJI_FONTS[efi].name);
        var ddEmojiFont = gEmojiFont.add("dropdownlist", undefined, eFontNames);
        ddEmojiFont.preferredSize = [200, 22];
        ddEmojiFont.selection = 0;

        var gTypo = tabStyle.add("group");
        gTypo.add("statictext", undefined, "Text Size:").preferredSize = [70, 18];
        var inpTextSize = gTypo.add("edittext", undefined, "20"); inpTextSize.preferredSize = [42, 22];
        gTypo.add("statictext", undefined, "Max W:");
        var inpMaxW = gTypo.add("edittext", undefined, "320"); inpMaxW.preferredSize = [48, 22];
        gTypo.add("statictext", undefined, "Gap:");
        var inpGap = gTypo.add("edittext", undefined, "22"); inpGap.preferredSize = [42, 22];

        var gStroke = tabStyle.add("group");
        gStroke.add("statictext", undefined, "Stroke:").preferredSize = [70, 18];
        var strokeLabels = [];
        for (var si = 0; si < STROKE_STYLE_OPTIONS.length; si++) strokeLabels.push(STROKE_STYLE_OPTIONS[si].label);
        var ddStroke = gStroke.add("dropdownlist", undefined, strokeLabels);
        ddStroke.preferredSize = [140, 22];
        ddStroke.selection = 0;
        gStroke.add("statictext", undefined, "Width:");
        var inpStrokeW = gStroke.add("edittext", undefined, "4"); inpStrokeW.preferredSize = [42, 22];

        var stateColors = {
            sentFill:       hexToRgb("#FFE066"),
            sentStroke:     hexToRgb("#111827"),
            sentText:       hexToRgb("#111827"),
            sentTime:       hexToRgb("#4B5563"),
            receivedFill:   hexToRgb("#FFFFFF"),
            receivedStroke: hexToRgb("#111827"),
            receivedText:   hexToRgb("#111827"),
            receivedTime:   hexToRgb("#6B7280"),
            reactionFill:   hexToRgb("#FFFFFF"),
            reactionStroke: hexToRgb("#111827"),
            screenBg:       hexToRgb("#F8FAFC")
        };

        var gColSent = tabStyle.add("group");
        gColSent.add("statictext", undefined, "Sent Fill / Stroke:").preferredSize = [110, 18];
        var inpSentFill = gColSent.add("edittext", undefined, "#FFE066"); inpSentFill.preferredSize = [72, 22];
        var inpSentStroke = gColSent.add("edittext", undefined, "#111827"); inpSentStroke.preferredSize = [72, 22];
        var inpSentText = gColSent.add("edittext", undefined, "#111827"); inpSentText.preferredSize = [72, 22];

        var gColRec = tabStyle.add("group");
        gColRec.add("statictext", undefined, "Recv Fill / Stroke:").preferredSize = [110, 18];
        var inpRecFill = gColRec.add("edittext", undefined, "#FFFFFF"); inpRecFill.preferredSize = [72, 22];
        var inpRecStroke = gColRec.add("edittext", undefined, "#111827"); inpRecStroke.preferredSize = [72, 22];
        var inpRecText = gColRec.add("edittext", undefined, "#111827"); inpRecText.preferredSize = [72, 22];

        var gColReact = tabStyle.add("group");
        gColReact.add("statictext", undefined, "Reaction Fill / Ink:").preferredSize = [110, 18];
        var inpReactFill = gColReact.add("edittext", undefined, "#FFFFFF"); inpReactFill.preferredSize = [72, 22];
        var inpReactStroke = gColReact.add("edittext", undefined, "#111827"); inpReactStroke.preferredSize = [72, 22];

        // ---------------------------------------------------------------------
        // TAB 4: SCREEN
        // ---------------------------------------------------------------------
        var tabScreen = tpanel.add("tab", undefined, "Screen");
        tabScreen.orientation = "column";
        tabScreen.alignChildren = ["fill", "top"];
        tabScreen.spacing = 6;
        tabScreen.margins = 10;

        var gScrVis = tabScreen.add("group");
        var chkScrVis = gScrVis.add("checkbox", undefined, "Show Chat Screen"); chkScrVis.value = true;
        var chkScrMask = gScrVis.add("checkbox", undefined, "Use Screen as Mask"); chkScrMask.value = true;

        var gScrDim = tabScreen.add("group");
        gScrDim.add("statictext", undefined, "W x H:").preferredSize = [70, 18];
        var inpScrW = gScrDim.add("edittext", undefined, "460"); inpScrW.preferredSize = [55, 22];
        var inpScrH = gScrDim.add("edittext", undefined, "820"); inpScrH.preferredSize = [55, 22];
        gScrDim.add("statictext", undefined, "Pad:");
        var inpScrPad = gScrDim.add("edittext", undefined, "24"); inpScrPad.preferredSize = [42, 22];
        gScrDim.add("statictext", undefined, "Rad:");
        var inpScrRad = gScrDim.add("edittext", undefined, "36"); inpScrRad.preferredSize = [42, 22];

        var gScrCol = tabScreen.add("group");
        gScrCol.add("statictext", undefined, "BG Hex:").preferredSize = [70, 18];
        var inpScrBg = gScrCol.add("edittext", undefined, "#F8FAFC"); inpScrBg.preferredSize = [75, 22];
        gScrCol.add("statictext", undefined, "Opacity %:");
        var inpScrOp = gScrCol.add("edittext", undefined, "100"); inpScrOp.preferredSize = [48, 22];

        var gScrScroll = tabScreen.add("group");
        var chkAutoScroll = gScrScroll.add("checkbox", undefined, "Auto-Scroll"); chkAutoScroll.value = true;
        var chkClipOverflow = gScrScroll.add("checkbox", undefined, "Clip Overflow"); chkClipOverflow.value = true;
        gScrScroll.add("statictext", undefined, "Frames:");
        var inpScrollFrames = gScrScroll.add("edittext", undefined, "8"); inpScrollFrames.preferredSize = [42, 22];

        // ---------------------------------------------------------------------
        // TAB 5: ANIMATION
        // ---------------------------------------------------------------------
        var tabAnim = tpanel.add("tab", undefined, "Animation");
        tabAnim.orientation = "column";
        tabAnim.alignChildren = ["fill", "top"];
        tabAnim.spacing = 6;
        tabAnim.margins = 10;

        var gAnimStyle = tabAnim.add("group");
        gAnimStyle.add("statictext", undefined, "Balloon Anim:").preferredSize = [90, 18];
        var animLabels = [];
        for (var ai = 0; ai < ANIM_STYLE_OPTIONS.length; ai++) animLabels.push(ANIM_STYLE_OPTIONS[ai].label);
        var ddAnimStyle = gAnimStyle.add("dropdownlist", undefined, animLabels);
        ddAnimStyle.preferredSize = [210, 22];
        ddAnimStyle.selection = 0;

        var gInOut = tabAnim.add("group");
        var chkEnableIn = gInOut.add("checkbox", undefined, "Fade/Draw In (s):"); chkEnableIn.value = true;
        var inpInTime = gInOut.add("edittext", undefined, "0.45"); inpInTime.preferredSize = [50, 22];
        var chkEnableOut = gInOut.add("checkbox", undefined, "Out (s):"); chkEnableOut.value = false;
        var inpOutTime = gInOut.add("edittext", undefined, "0.45"); inpOutTime.preferredSize = [50, 22];

        var gTextFx = tabAnim.add("group");
        gTextFx.add("statictext", undefined, "Text Effect:").preferredSize = [90, 18];
        var ddTextFx = gTextFx.add("dropdownlist", undefined, TEXT_EFFECT_OPTIONS);
        ddTextFx.preferredSize = [120, 22];
        ddTextFx.selection = 0;

        // ---------------------------------------------------------------------
        // TAB 6: HELP & COMPANION TOOLS
        // ---------------------------------------------------------------------
        var tabHelp = tpanel.add("tab", undefined, "Help & Tools");
        tabHelp.orientation = "column";
        tabHelp.alignChildren = ["fill", "top"];
        tabHelp.spacing = 6;
        tabHelp.margins = 10;

        var helpDesc = tabHelp.add("statictext", undefined,
            "Powered by AE-comic-text-bubble, AE-text-precomp, AE-Align-AnchorPoint,\nAE-advanced-text-wrap, AE-replace-color-emojis & AE-Text-Highlight.\nAdd 'reactions': [{'emoji':'❤️','count':1,'delay':0.4}] to any message!",
            { multiline: true }
        );
        helpDesc.preferredSize = [320, 56];

        var gLinks1 = tabHelp.add("group");
        var btnLnkComic = gLinks1.add("button", undefined, "AE-comic-text-bubble");
        var btnLnkPrecomp = gLinks1.add("button", undefined, "AE-text-precomp");
        var btnLnkAlign = gLinks1.add("button", undefined, "AE-Align-AnchorPoint");

        var gLinks2 = tabHelp.add("group");
        var btnLnkEmojis = gLinks2.add("button", undefined, "AE-replace-color-emojis");
        var btnLnkWrap = gLinks2.add("button", undefined, "AE-advanced-text-wrap");
        var btnLnkDemo = gLinks2.add("button", undefined, "Live Web Demo");

        // Footer Actions
        var pnlFooter = win.add("panel", undefined, "Generate");
        pnlFooter.orientation = "column";
        pnlFooter.alignChildren = ["fill", "top"];
        pnlFooter.spacing = 6;
        pnlFooter.margins = 8;

        var chkReplace = pnlFooter.add("checkbox", undefined, "Replace existing chat rig in active comp");
        chkReplace.value = true;

        var gBtns = pnlFooter.add("group");
        gBtns.orientation = "row";
        gBtns.alignChildren = ["fill", "center"];
        var btnGenerate = gBtns.add("button", undefined, "Generate Scripted Comic Chat");
        btnGenerate.preferredSize = [220, 30];
        var btnRemove = gBtns.add("button", undefined, "Remove Chat Rig");
        btnRemove.preferredSize = [120, 30];

        // ---------------------------------------------------------------------
        // UI <-> STATE SYNC HELPERS
        // ---------------------------------------------------------------------
        function selectDropdownById(dd, optsArr, targetId) {
            for (var i = 0; i < optsArr.length; i++) {
                if (optsArr[i].id === targetId) { dd.selection = i; return; }
            }
            dd.selection = 0;
        }

        function applyPresetToUI(pName) {
            var p = PRESETS[pName];
            if (!p) return;
            selectDropdownById(ddGeom, GEOMETRY_OPTIONS, p.geometry || "rounded");
            inpPadX.text = String(p.padX !== undefined ? p.padX : 26);
            inpPadY.text = String(p.padY !== undefined ? p.padY : 18);
            inpRadius.text = String(p.cornerRadius !== undefined ? p.cornerRadius : 22);
            inpWobWaves.text = String(p.wobblyWaves !== undefined ? p.wobblyWaves : 0);
            inpWobDepth.text = String(p.wobblyDepth !== undefined ? p.wobblyDepth : 0);
            selectDropdownById(ddTailStyle, TAIL_STYLE_OPTIONS, p.tailStyle || "curved_triangle");
            inpTailLen.text = String(p.tailLength !== undefined ? p.tailLength : 36);
            inpTailWidth.text = String(p.tailStartWidth !== undefined ? p.tailStartWidth : 2.4);
            inpTailCurve.text = String(p.tailCurve !== undefined ? p.tailCurve : 45);
            selectDropdownById(ddStroke, STROKE_STYLE_OPTIONS, p.strokeStyle || "solid");
            inpStrokeW.text = String(p.strokeWidth !== undefined ? p.strokeWidth : 4);
            selectDropdownById(ddAnimStyle, ANIM_STYLE_OPTIONS, p.animStyle || "clementine");
            inpGap.text = String(p.bubbleGap !== undefined ? p.bubbleGap : 22);

            if (p.sentFill) inpSentFill.text = p.sentFill;
            if (p.sentStroke) inpSentStroke.text = p.sentStroke;
            if (p.sentText) inpSentText.text = p.sentText;
            if (p.receivedFill) inpRecFill.text = p.receivedFill;
            if (p.receivedStroke) inpRecStroke.text = p.receivedStroke;
            if (p.receivedText) inpRecText.text = p.receivedText;
            if (p.reactionFill) inpReactFill.text = p.reactionFill;
            if (p.reactionStroke) inpReactStroke.text = p.reactionStroke;
            if (p.screenBg) inpScrBg.text = p.screenBg;
        }

        function loadHeaderToUI(data) {
            if (!data || !data.header) return;
            var h = data.header;
            inpTitle.text = h.title || "Scripted Comic Chat";
            chkShowTs.value = (h.showTimestamps !== false);
            inpInitTs.text = h.initialTimestamp || "14:20";
            ddTimeFmt.selection = (h.timeFormat === "12h") ? 1 : 0;
            inpRealDelay.text = String(h.realDelayBetweenBubbles !== undefined ? h.realDelayBetweenBubbles : 1.0);
            inpFakeDelay.text = h.fakeDelayBetweenBubbles || "+00:01";
            chkShowReact.value = (h.showReactions !== false);
            inpReactDelay.text = String(h.reactionDelay !== undefined ? h.reactionDelay : 0.45);
            inpSeed.text = String(h.seed !== undefined ? h.seed : 48271);

            if (h.preset && PRESETS[h.preset]) {
                for (var pi = 0; pi < presetKeys.length; pi++) {
                    if (presetKeys[pi] === h.preset) { ddPreset.selection = pi; break; }
                }
            }

            var b = h.balloon || {};
            selectDropdownById(ddGeom, GEOMETRY_OPTIONS, b.geometry || "rounded");
            inpPadX.text = String(b.padX !== undefined ? b.padX : 26);
            inpPadY.text = String(b.padY !== undefined ? b.padY : 18);
            inpRadius.text = String(b.cornerRadius !== undefined ? b.cornerRadius : 22);
            inpWobWaves.text = String(b.wobblyWaves !== undefined ? b.wobblyWaves : 0);
            inpWobDepth.text = String(b.wobblyDepth !== undefined ? b.wobblyDepth : 0);
            selectDropdownById(ddTailStyle, TAIL_STYLE_OPTIONS, b.tailStyle || "curved_triangle");
            chkSmartTail.value = Boolean(b.smartGroupTails);
            inpTailLen.text = String(b.tailLength !== undefined ? b.tailLength : 36);
            inpTailCurve.text = String(b.tailCurve !== undefined ? b.tailCurve : 45);
            inpTailWidth.text = String(b.tailStartWidth !== undefined ? b.tailStartWidth : 2.4);

            var ty = h.typography || {};
            if (ty.fontFamily) {
                for (var fi = 0; fi < FONTS.length; fi++) {
                    if (FONTS[fi].name === ty.fontFamily) { ddFont.selection = fi; break; }
                }
            }
            if (ty.textWrap) {
                for (var wi = 0; wi < TEXT_WRAP_OPTIONS.length; wi++) {
                    if (TEXT_WRAP_OPTIONS[wi] === ty.textWrap) { ddWrap.selection = wi; break; }
                }
            }
            inpTextSize.text = String(ty.textSize !== undefined ? ty.textSize : 20);
            inpMaxW.text = String(ty.maxBubbleWidth !== undefined ? ty.maxBubbleWidth : 320);
            inpGap.text = String(ty.bubbleGap !== undefined ? ty.bubbleGap : 22);

            var ap = h.appearance || {};
            selectDropdownById(ddStroke, STROKE_STYLE_OPTIONS, ap.strokeStyle || "solid");
            inpStrokeW.text = String(ap.strokeWidth !== undefined ? ap.strokeWidth : 4);
            var cols = ap.colors || {};
            inpSentFill.text = cols.sentFill || "#FFE066";
            inpSentStroke.text = cols.sentStroke || "#111827";
            inpSentText.text = cols.sentText || "#111827";
            inpRecFill.text = cols.receivedFill || "#FFFFFF";
            inpRecStroke.text = cols.receivedStroke || "#111827";
            inpRecText.text = cols.receivedText || "#111827";
            inpReactFill.text = cols.reactionFill || "#FFFFFF";
            inpReactStroke.text = cols.reactionStroke || "#111827";

            var sc = h.screen || {};
            chkScrVis.value = (sc.visible !== false);
            chkScrMask.value = (sc.useScreenAsMask !== false);
            inpScrW.text = String(sc.width !== undefined ? sc.width : 460);
            inpScrH.text = String(sc.height !== undefined ? sc.height : 820);
            inpScrPad.text = String(sc.innerPadding !== undefined ? sc.innerPadding : 24);
            inpScrRad.text = String(sc.cornerRadius !== undefined ? sc.cornerRadius : 36);
            inpScrBg.text = sc.backgroundColor || "#F8FAFC";
            inpScrOp.text = String(sc.opacity !== undefined ? sc.opacity : 100);
            chkAutoScroll.value = (sc.autoScroll !== false);
            chkClipOverflow.value = (sc.clipOverflow !== false);
            inpScrollFrames.text = String(sc.scrollDurationFrames !== undefined ? sc.scrollDurationFrames : 8);

            var an = h.animation || {};
            selectDropdownById(ddAnimStyle, ANIM_STYLE_OPTIONS, an.animStyle || "clementine");
            chkEnableIn.value = (an.enableIn !== false);
            inpInTime.text = String(an.inTime !== undefined ? an.inTime : 0.45);
            chkEnableOut.value = Boolean(an.enableOut);
            inpOutTime.text = String(an.outTime !== undefined ? an.outTime : 0.45);
            if (an.textAnimationEffect) {
                for (var ei = 0; ei < TEXT_EFFECT_OPTIONS.length; ei++) {
                    if (TEXT_EFFECT_OPTIONS[ei] === an.textAnimationEffect) { ddTextFx.selection = ei; break; }
                }
            }
        }

        function getDropdownIdx(dd) {
            if (!dd || dd.selection === null || dd.selection === undefined) return 0;
            if (typeof dd.selection === "number") return dd.selection;
            if (dd.selection.index !== undefined) return dd.selection.index;
            return 0;
        }
        function getDropdownText(dd, fallback) {
            if (!dd || dd.selection === null || dd.selection === undefined) return fallback;
            if (typeof dd.selection === "number" && dd.items && dd.items[dd.selection]) return dd.items[dd.selection].text;
            if (dd.selection.text !== undefined) return dd.selection.text;
            return fallback;
        }

        function collectHeaderFromUI() {
            stateColors.sentFill       = hexToRgb(inpSentFill.text);
            stateColors.sentStroke     = hexToRgb(inpSentStroke.text);
            stateColors.sentText       = hexToRgb(inpSentText.text);
            stateColors.receivedFill   = hexToRgb(inpRecFill.text);
            stateColors.receivedStroke = hexToRgb(inpRecStroke.text);
            stateColors.receivedText   = hexToRgb(inpRecText.text);
            stateColors.reactionFill   = hexToRgb(inpReactFill.text);
            stateColors.reactionStroke = hexToRgb(inpReactStroke.text);
            stateColors.screenBg       = hexToRgb(inpScrBg.text);

            var gIdx = getDropdownIdx(ddGeom);
            var tIdx = getDropdownIdx(ddTailStyle);
            var sIdx = getDropdownIdx(ddStroke);
            var aIdx = getDropdownIdx(ddAnimStyle);
            var fIdx = getDropdownIdx(ddFont);
            var wIdx = getDropdownIdx(ddWrap);
            var tfIdx = getDropdownIdx(ddTextFx);

            return {
                title: inpTitle.text,
                preset: getDropdownText(ddPreset, "Classic Comic Chat"),
                showTimestamps: chkShowTs.value,
                initialTimestamp: inpInitTs.text,
                timeFormat: (getDropdownIdx(ddTimeFmt) === 1) ? "12h" : "24h",
                realDelayBetweenBubbles: clampNum(inpRealDelay.text, 0, 60, 1.0),
                fakeDelayBetweenBubbles: inpFakeDelay.text,
                showReactions: chkShowReact.value,
                reactionDelay: clampNum(inpReactDelay.text, 0, 30, 0.45),
                seed: sanitizeSeedNumber(inpSeed.text, 48271),
                geometry: GEOMETRY_OPTIONS[gIdx].id,
                padX: clampNum(inpPadX.text, 0, 200, 26),
                padY: clampNum(inpPadY.text, 0, 200, 18),
                cornerRadius: clampNum(inpRadius.text, 0, 200, 22),
                wobblyWaves: clampNum(inpWobWaves.text, 0, 48, 0),
                wobblyDepth: clampNum(inpWobDepth.text, 0, 60, 0),
                tailStyle: TAIL_STYLE_OPTIONS[tIdx].id,
                smartGroupTails: chkSmartTail.value,
                tailLength: clampNum(inpTailLen.text, 10, 200, 36),
                tailCurve: clampNum(inpTailCurve.text, -100, 100, 45),
                tailStartWidth: clampNum(inpTailWidth.text, 0.1, 4.0, 2.4),
                font: FONTS[fIdx].name,
                textWrap: TEXT_WRAP_OPTIONS[wIdx],
                textSize: clampNum(inpTextSize.text, 10, 96, 20),
                maxBubbleWidth: clampNum(inpMaxW.text, 120, 900, 320),
                bubbleGap: clampNum(inpGap.text, 0, 200, 22),
                strokeStyle: STROKE_STYLE_OPTIONS[sIdx].id,
                strokeWidth: clampNum(inpStrokeW.text, 0.5, 40, 4),
                screenVisible: chkScrVis.value,
                useScreenAsMask: chkScrMask.value,
                screenWidth: clampNum(inpScrW.text, 120, 3840, 460),
                screenHeight: clampNum(inpScrH.text, 160, 3840, 820),
                screenInnerPadding: clampNum(inpScrPad.text, 0, 200, 24),
                screenCornerRadius: clampNum(inpScrRad.text, 0, 400, 36),
                screenOpacity: clampNum(inpScrOp.text, 0, 100, 100),
                autoScroll: chkAutoScroll.value,
                clipToScreen: chkClipOverflow.value,
                scrollSmoothnessFrames: clampNum(inpScrollFrames.text, 1, 120, 8),
                animStyle: ANIM_STYLE_OPTIONS[aIdx].id,
                enableIn: chkEnableIn.value,
                inTime: clampNum(inpInTime.text, 0.05, 10, 0.45),
                enableOut: chkEnableOut.value,
                outTime: clampNum(inpOutTime.text, 0.05, 10, 0.45),
                textAnimationEffect: TEXT_EFFECT_OPTIONS[tfIdx]
            };
        }

        function refreshConversationDropdown() {
            scanConversationFolder();
            ddConv.removeAll();
            for (var i = 0; i < conversationList.length; i++) {
                ddConv.add("item", conversationList[i].label);
            }
            if (conversationList.length > 0) {
                ddConv.selection = 0;
                loadHeaderToUI(conversationList[0].data);
            }
        }
        refreshConversationDropdown();

        // Event Bindings
        ddConv.onChange = function () {
            var idx = getDropdownIdx(ddConv);
            var entry = conversationList[idx];
            if (entry && entry.data) loadHeaderToUI(entry.data);
        };
        ddPreset.onChange = function () {
            var pTxt = getDropdownText(ddPreset, "");
            if (pTxt) applyPresetToUI(pTxt);
        };
        btnRescan.onClick = refreshConversationDropdown;
        btnOpenFolder.onClick = function () {
            try {
                var cf = getConversationFolder();
                if (cf && typeof cf.execute === "function") cf.execute();
            } catch (e) {}
        };
        btnSaveHdr.onClick = function () {
            var entry = conversationList[getDropdownIdx(ddConv)];
            if (!entry || !entry.fileObj) {
                alert("Built-in demo conversations cannot be overwritten in-place. Place a .json file in /conversation/ to save.");
                return;
            }
            try {
                var hdr = collectHeaderFromUI();
                var d = entry.data;
                d.header.title = hdr.title;
                d.header.preset = hdr.preset;
                d.header.showTimestamps = hdr.showTimestamps;
                d.header.initialTimestamp = hdr.initialTimestamp;
                d.header.timeFormat = hdr.timeFormat;
                d.header.realDelayBetweenBubbles = hdr.realDelayBetweenBubbles;
                d.header.fakeDelayBetweenBubbles = hdr.fakeDelayBetweenBubbles;
                d.header.showReactions = hdr.showReactions;
                d.header.reactionDelay = hdr.reactionDelay;
                d.header.seed = hdr.seed;
                entry.fileObj.encoding = "UTF-8";
                if (entry.fileObj.open("w")) {
                    entry.fileObj.write(JSONSafe.stringify(d, true));
                    entry.fileObj.close();
                }
            } catch (eSave) { alert("Error saving JSON: " + eSave); }
        };
        btnShuffleSeed.onClick = function () {
            inpSeed.text = String(generateRandomSeedNumber(parseInt(inpSeed.text, 10)));
        };

        btnLnkComic.onClick   = function () { openExternalUrl(COMIC_BUBBLE_URL); };
        btnLnkPrecomp.onClick = function () { openExternalUrl(PRECOMP_URL); };
        btnLnkAlign.onClick   = function () { openExternalUrl(ALIGN_URL); };
        btnLnkEmojis.onClick  = function () { openExternalUrl(EMOJIS_URL); };
        btnLnkWrap.onClick    = function () { openExternalUrl(WRAP_URL); };
        btnLnkDemo.onClick    = function () { openExternalUrl(LIVE_DEMO_URL); };

        btnRemove.onClick = function () {
            var comp = app.project.activeItem;
            if (!comp || !(comp instanceof CompItem)) return;
            app.beginUndoGroup("Remove Scripted Comic Chat");
            removeExistingChatRig(comp);
            app.endUndoGroup();
        };

        btnGenerate.onClick = function () {
            var entry = conversationList[getDropdownIdx(ddConv)];
            if (!entry) {
                alert("Please select a conversation .JSON first.");
                return;
            }
            var hdr = collectHeaderFromUI();
            var schedule = computeConversationSchedule(entry.data, hdr);
            if (schedule.length === 0) {
                alert("The selected conversation has no messages.");
                return;
            }

            var lastItem = schedule[schedule.length - 1];
            var totalTimelineNeeded = lastItem.startTime + 4.5;

            var comp = app.project.activeItem;
            if (!comp || !(comp instanceof CompItem)) {
                var cw = Math.max(1920, hdr.screenWidth + 160);
                var ch = Math.max(1080, hdr.screenHeight + 160);
                comp = app.project.items.addComp("Scripted_Comic_Chat_Comp", cw, ch, 1.0, Math.max(12, Math.ceil(totalTimelineNeeded)), 30);
                comp.openInViewer();
            } else if (comp.duration < totalTimelineNeeded) {
                try { comp.duration = Math.ceil(totalTimelineNeeded); } catch (eD) {}
            }

            app.beginUndoGroup("Generate Scripted Comic Chat");
            try {
                if (chkReplace.value) removeExistingChatRig(comp);

                var fontObj = FONTS[getDropdownIdx(ddFont)] || FONTS[0];
                var emojiFontObj = EMOJI_FONTS[getDropdownIdx(ddEmojiFont)] || EMOJI_FONTS[0];

                var screenW = hdr.screenWidth;
                var screenH = hdr.screenHeight;
                var screenPad = hdr.screenInnerPadding;
                var trackW = Math.max(120, screenW - 2 * screenPad);

                // 1. Chat_Master_Controller
                var masterCtrl = comp.layers.addNull();
                masterCtrl.name = "Chat_Master_Controller";
                masterCtrl.label = 10;
                var mTr = masterCtrl.property("ADBE Transform Group");
                mTr.property("ADBE Anchor Point").setValue([0, 0, 0]);
                mTr.property("ADBE Position").setValue([comp.width / 2, comp.height / 2, 0]);

                var mFx = masterCtrl.property("ADBE Effect Parade");
                addControl(mFx, "ADBE Checkbox Control", "Show Chat Screen",            hdr.screenVisible ? 1 : 0);
                addControl(mFx, "ADBE Checkbox Control", "Use Screen as Mask",         hdr.useScreenAsMask ? 1 : 0);
                addControl(mFx, "ADBE Slider Control",   "Screen Opacity",              hdr.screenOpacity);
                addControl(mFx, "ADBE Slider Control",   "Screen Width",                screenW);
                addControl(mFx, "ADBE Slider Control",   "Screen Height",               screenH);
                addControl(mFx, "ADBE Slider Control",   "Screen Inner Padding",        screenPad);
                addControl(mFx, "ADBE Slider Control",   "Screen Corner Radius",        hdr.screenCornerRadius);
                addControl(mFx, "ADBE Color Control",    "Screen Background Color",     stateColors.screenBg);
                addControl(mFx, "ADBE Checkbox Control", "Auto Scroll on Overflow",     hdr.autoScroll ? 1 : 0);
                addControl(mFx, "ADBE Checkbox Control", "Clip Bubbles Outside Screen", hdr.clipToScreen ? 1 : 0);
                addControl(mFx, "ADBE Slider Control",   "Scroll Smoothness (frames)",  hdr.scrollSmoothnessFrames);
                addControl(mFx, "ADBE Slider Control",   "Manual Scroll Offset Y",      0);

                // 2. Chat_Screen_BG
                var screenLayer = comp.layers.addShape();
                screenLayer.name = "Chat_Screen_BG";
                screenLayer.label = 14;
                screenLayer.parent = masterCtrl;
                var scrVecs = screenLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
                var scrPath = scrVecs.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape");
                var scrData = computeScreenRectData(screenW, screenH, hdr.screenCornerRadius);
                var scrShape = new ShapeClass();
                scrShape.vertices = scrData.v; scrShape.inTangents = scrData.i; scrShape.outTangents = scrData.o; scrShape.closed = true;
                scrPath.setValue(scrShape);
                safeSetExpression(scrPath, SCREEN_PATH_EXPR);

                var scrFillCol = scrVecs.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color");
                scrFillCol.setValue(stateColors.screenBg);
                safeSetExpression(scrFillCol, "try { thisComp.layer('Chat_Master_Controller').effect('Screen Background Color')('Color'); } catch(e) { value; }");

                var scrTr = screenLayer.property("ADBE Transform Group");
                scrTr.property("ADBE Position").setValue([0, 0, 0]);
                scrTr.property("ADBE Opacity").setValue(hdr.screenVisible ? hdr.screenOpacity : 0);
                safeSetExpression(scrTr.property("ADBE Opacity"), SCREEN_OPACITY_EXPR);

                // 3. Chat_Scroll_Controller
                var scrollCtrl = comp.layers.addNull();
                scrollCtrl.name = "Chat_Scroll_Controller";
                scrollCtrl.label = 13;
                scrollCtrl.parent = masterCtrl;
                var scTr = scrollCtrl.property("ADBE Transform Group");
                scTr.property("ADBE Position").setValue([0, 0, 0]);

                // 4. Generate Comic Bubbles + Reactions
                var currentTopRelScreenTop = 0;
                var scrollMeta = [];
                for (var bi = 0; bi < schedule.length; bi++) {
                    var msgItem = schedule[bi];
                    var res = createComicChatBubblePrecomp(comp, msgItem, hdr, fontObj, emojiFontObj, stateColors, trackW, scrollCtrl);
                    var yCenter = (-screenH * 0.5) + screenPad + currentTopRelScreenTop + res.topExt;
                    if (res.preCompLayer) {
                        res.preCompLayer.property("ADBE Transform Group").property("ADBE Position").setValue([res.xPos, yCenter, 0]);
                    }
                    var bottomEdgeRelTop = currentTopRelScreenTop + res.visualH;
                    scrollMeta.push({ startTime: msgItem.startTime, bottomEdgeRelTop: bottomEdgeRelTop });
                    currentTopRelScreenTop += res.visualH + hdr.bubbleGap;
                }

                safeSetExpression(scTr.property("ADBE Position"), buildScrollControllerExpr(scrollMeta));

                try {
                    masterCtrl.moveToBeginning();
                    scrollCtrl.moveAfter(masterCtrl);
                    screenLayer.moveToEnd();
                } catch (eOrd) {}

                // In AE_JS_builder live demo, jump playhead to end of conversation so all bubbles, text & reactions are visible
                try {
                    if (typeof window !== "undefined" && window.aeRenderer && window.aeRenderer.comp) {
                        var previewT = lastItem.startTime + 1.2;
                        window.aeRenderer.comp.time = previewT;
                        if (typeof window.aeRenderer.render === "function") {
                            window.aeRenderer.render();
                        }
                    }
                } catch (ePrev) {}
            } catch (eGen) {
                alert("Error generating comic chat: " + eGen.toString());
            }
            app.endUndoGroup();
        };

        win.onResizing = win.onResize = function () { this.layout.resize(); };
        if (win instanceof Window) {
            win.center();
            win.show();
        } else {
            win.layout.layout(true);
        }
        return win;
    }

    createUI(thisObj);

})(this);
