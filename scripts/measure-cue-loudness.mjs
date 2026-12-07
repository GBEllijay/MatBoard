/**
 * ffmpeg volumedetect for the two recorded cues the round timer actually plays.
 * Exits 0 when both are clean (not hard-limited): about -17 to -23 dB mean, peak
 * between -2.5 and -0.75 dB, mono 44.1 kHz 192 kbps mp3.
 * Prints a JSON array on stdout. Run: node scripts/measure-cue-loudness.mjs
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const targets = [
  {
    file: 'public/sounds/combate.mp3',
    sampleRate: 44100,
    channels: 1,
    bitRate: 192000,
  },
  {
    file: 'public/sounds/parou-stop-gaming-mic.mp3',
    sampleRate: 44100,
    channels: 1,
    bitRate: 192000,
  },
];

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8' });
  if (result.error && result.error.code === 'ENOENT') {
    fail(`${cmd} is not installed; cue loudness cannot be measured.`);
  }
  return result;
}

const ffmpeg = run('ffmpeg', ['-version']);
if (ffmpeg.status !== 0) fail(ffmpeg.stderr || 'ffmpeg failed');

const rows = [];
for (const target of targets) {
  const absolute = path.join(root, target.file);
  const detected = run('ffmpeg', ['-hide_banner', '-i', absolute, '-af', 'volumedetect', '-f', 'null', '-']);
  const text = `${detected.stdout}\n${detected.stderr}`;
  const mean = text.match(/mean_volume:\s*(-?\d+(?:\.\d+)?) dB/);
  const max = text.match(/max_volume:\s*(-?\d+(?:\.\d+)?) dB/);
  if (!mean || !max) fail(`volumedetect did not report levels for ${target.file}\n${text}`);
  const probed = run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'a:0',
    '-show_entries', 'stream=codec_name,sample_rate,channels,bit_rate',
    '-of', 'json',
    absolute,
  ]);
  if (probed.status !== 0) fail(probed.stderr || `ffprobe failed for ${target.file}`);
  const stream = JSON.parse(probed.stdout).streams?.[0] ?? {};
  const row = {
    file: target.file,
    meanDb: Number(mean[1]),
    maxDb: Number(max[1]),
    codec: stream.codec_name,
    sampleRate: Number(stream.sample_rate),
    channels: Number(stream.channels),
    bitRate: Number(stream.bit_rate),
  };
  rows.push(row);
  const meanOk = row.meanDb <= -17 && row.meanDb >= -23;
  const peakOk = row.maxDb <= -0.75 && row.maxDb >= -2.5;
  const formatOk = row.codec === 'mp3'
    && row.sampleRate === target.sampleRate
    && row.channels === target.channels
    && Math.abs(row.bitRate - target.bitRate) <= 8000;
  if (!meanOk || !peakOk || !formatOk) {
    process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
    fail(`${target.file} is outside the mat loudness target or changed format`);
  }
}

process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
