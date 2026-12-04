// server-text.js — the server's error messages in the interface's language.
//
// The server words every error in English (its log stays English). What a
// person sees goes through serverText: a whole sentence it knows is said
// again in their words; a message with a name in it is matched by its
// pattern; a chain "what failed: why" is translated link by link; and the
// system's own causes at the end ("permission denied") are translated while
// the path before them stays. Anything else is shown as the server said it.
// The English sentence is the key in de.js, as for every other text.

// [pattern, key, names of the captured parts]. A captured part named
// "reason" or "cause" is translated as server text itself.
const SERVER_PATTERNS = [
    [/^(?:destination|channel) not found: (.+)$/, 'Destination not found: {name}', ['name']],
    [/^photo not found: (.+)$/, 'Photo not found: {name}', ['name']],
    [/^the gallery cannot move to (.+?): (.+)$/, 'The gallery cannot move to {name}: {reason}.', ['name', 'reason']],
    [/^another installation already shares this folder as "(.+)"; join it instead$/, 'Another installation already shares this folder as "{name}"; join it instead.', ['name']],
    [/^the day "(.+)" is not a date like 2024-05-01$/, 'The day "{day}" is not a date like 2024-05-01.', ['day']],
    [/^the download from (\S+) is not the expected file \(checksum (\S+)\)$/, 'The download from {host} is not the expected file (checksum {sum}).', ['host', 'sum']],
    [/^(.+) is not there; if it is on a network share or a disk, connect it and try again$/, '{path} is not there. If it is on a network share or a disk, connect it and try again.', ['path']],
    [/^(.+) is not shared by another installation$/, '{name} is not shared by another installation.', ['name']],
];

// The system's causes, which end a chain after a path or an operation.
const SYSTEM_CAUSES = [
    'permission denied', 'no such file or directory', 'no space left on device', 'read-only file system',
    'file exists', 'is a directory', 'not a directory', 'directory not empty', 'connection refused',
    'operation timed out', 'i/o timeout', 'network is unreachable', 'input/output error',
];

function serverText(text) {
    const s = String(text ?? '').trim();
    if (!s) return s;
    return serverSentence(s) ?? serverPattern(s) ?? serverChain(s) ?? serverCause(s) ?? s;
}

function serverKnows(s) {
    return Object.prototype.hasOwnProperty.call(I18n.words(), s);
}

// A whole sentence de.js knows, with or without its full stop.
function serverSentence(s) {
    if (serverKnows(s)) return t(s);
    const bare = s.replace(/\.$/, '');
    if (bare !== s && serverKnows(bare)) return t(bare);
    return null;
}

function serverPattern(s) {
    for (const [re, key, names] of SERVER_PATTERNS) {
        const m = re.exec(s);
        if (!m) continue;
        const vars = {};
        names.forEach((name, i) => { vars[name] = name === 'reason' || name === 'cause' ? serverText(m[i + 1]) : m[i + 1]; });
        return t(key, vars);
    }
    return null;
}

// "what failed: why" — the first link must be known, the rest is translated
// as far as it can be. "a; b" likewise, when each half is known.
function serverChain(s) {
    const colon = s.indexOf(': ');
    if (colon > 0) {
        const head = serverSentence(s.slice(0, colon));
        if (head !== null) return `${head}: ${serverText(s.slice(colon + 2))}`;
    }
    const semi = s.indexOf('; ');
    if (semi > 0) {
        const a = serverSentence(s.slice(0, semi));
        const b = serverSentence(s.slice(semi + 2));
        if (a !== null && b !== null) return `${a}; ${b}`;
    }
    return null;
}

// "open /Volumes/nas/x.xmp: permission denied" — the cause in the
// interface's words, what it happened to as it was.
function serverCause(s) {
    const lower = s.toLowerCase();
    for (const cause of SYSTEM_CAUSES) {
        if (lower.endsWith(cause) && serverKnows(cause)) {
            return s.slice(0, s.length - cause.length) + t(cause);
        }
    }
    return null;
}
