// The narrated supercuts: the silent film of a language (supercut.mjs) with
// music of the film's length (music.mjs) and Lyra's lines (narration.json,
// spoken into video/voice/<lang>/<id>.wav, see the huepattl-tts-on-ai-pc
// skill), the music ducked under the voice.
//
//   node video/soundtrack.mjs [--music minimal,deep]
//
// For every silent film video/out/silent/unterlumen-supercut-<lang>-<format>.mp4
// writes video/out/unterlumen-supercut-<lang>-<format>-<music>.mp4.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const LEAD = 0.25; // a line starts just after its scene's cut
const BAR = 2;      // seconds: 4/4 at 120 BPM, as supercut.mjs

const args = process.argv.slice(2);
const musicArg = args.indexOf('--music');
const musics = musicArg >= 0 ? args[musicArg + 1].split(',') : ['minimal', 'deep'];
const lines = JSON.parse(readFileSync(path.join(HERE, 'narration.json'), 'utf8'));

const SILENT = path.join(OUT, 'silent');
const films = readdirSync(SILENT).filter(f => /^unterlumen-supercut-[a-z]{2}-(landscape|portrait|square)\.mp4$/.test(f));
if (!films.length) throw new Error('No film in video/out: npm run supercut first.');
for (const name of films) {
    const film = path.join(SILENT, name);
    const lang = name.split('-')[2];
    const timing = JSON.parse(readFileSync(film.replace(/\.mp4$/, '.json'), 'utf8'));
    // Each line at its scene, or just after the line before while that one
    // still speaks; then, from the end back, early enough that the next
    // line and the film's end come after it. A line marked optional is left
    // out where it does not fit without speaking over another.
    const end = timing.bars * BAR - 0.3;
    const lengthOf = file => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]));
    const place = (chosen) => {
        let free = 0;
        const out = chosen.map((l) => {
            const at = Math.max(timing.starts[l.at] + LEAD, free + 0.2);
            free = at + l.length;
            return { ...l, at };
        });
        let next = end + 0.2;
        for (let i = out.length - 1; i >= 0; i--) {
            out[i].at = Math.min(out[i].at, next - 0.2 - out[i].length);
            next = out[i].at;
        }
        const fits = out.every((v, i) => v.at >= (i ? out[i - 1].at + out[i - 1].length + 0.1 : 0));
        return { out, fits };
    };
    const all = [...lines].sort((a, b) => (timing.starts[a.at] ?? 1e9) - (timing.starts[b.at] ?? 1e9)).map((l) => {
        const file = path.join(HERE, 'voice', lang, `${l.id}.wav`);
        if (!existsSync(file)) throw new Error(`${file} is missing: speak narration.json first.`);
        if (!(l.at in timing.starts)) throw new Error(`No scene "${l.at}" in ${film}.`);
        return { file, length: lengthOf(file), text: l[lang], optional: l.optional, at: l.at };
    });
    let { out: voices, fits } = place(all);
    if (!fits) ({ out: voices, fits } = place(all.filter(l => !l.optional)));
    if (!fits) throw new Error(`${name}: the lines do not fit; shorten one.`);
    // Subtitles of what Lyra says, for YouTube and anyone watching without sound.
    const stamp = t => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',');
    writeFileSync(path.join(OUT, name.replace(/\.mp4$/, '.srt')),
        voices.map((v, i) => `${i + 1}\n${stamp(v.at)} --> ${stamp(v.at + v.length)}\n${v.text}\n`).join('\n'));
    for (const music of musics) {
        const wav = path.join(SILENT, `music-${music}-${timing.bars}.wav`);
        execFileSync('node', [path.join(HERE, 'music.mjs'), music, String(timing.bars), wav], { stdio: 'ignore' });
        const inputs = ['-i', film, '-i', wav, ...voices.flatMap(v => ['-i', v.file])];
        const delayed = voices.map((v, i) => `[${i + 2}:a]aresample=48000,adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`);
        const filter = [
            ...delayed,
            `${voices.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0,asplit=2[voice][key]`,
            '[1:a]aresample=48000,volume=0.55[bed]',
            // The music steps back while Lyra speaks, and comes back after.
            '[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=500[ducked]',
            '[ducked][voice]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]',
        ].join(';');
        const out = path.join(OUT, name.replace(/\.mp4$/, `-${music}.mp4`));
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter,
            '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out]);
        console.log(`  ${path.relative(path.join(HERE, '..', '..'), out)}`);
    }
}
