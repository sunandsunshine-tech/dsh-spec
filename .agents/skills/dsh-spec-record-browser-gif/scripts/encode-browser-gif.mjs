#!/usr/bin/env node
// Generated from package/dsh-spec-record-browser-gif/encode-browser-gif.ts by `pnpm run skill:build`; edit the source and rebuild. Bundled third-party code is covered by the skill-root THIRD_PARTY_NOTICES.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as setTimeout$1 } from "node:timers/promises";
// ../../scripts/command.ts
/**
* Bounded command execution shared by repository checks and test fixtures.
*
* Owned commands run in their own process group. A timeout sends SIGTERM to the group, waits for
* the configured grace period, sends SIGKILL if any member remains, and waits for quiescence
* before reporting ERR_COMMAND_TIMEOUT. POSIX synchronous callers use a detached direct command
* when they do not need an immediate spawn callback; Windows and callback-bearing calls use a
* short-lived supervisor. The explicit leaf path intentionally owns only its direct child.
*/
const ERR_COMMAND_TIMEOUT = "ERR_COMMAND_TIMEOUT";
const ERR_COMMAND_STDIN = "ERR_COMMAND_STDIN";
const ERR_COMMAND_TERMINATION = "ERR_COMMAND_TERMINATION";
const COMMAND_TERMINATION_WAIT_MS = 2e3;
const WINDOWS_PROCESS_CONTROL_TIMEOUT_MS = 2e3;
const COMMAND_CAPTURE_LIMIT = 67108864;
/** An expected execution-budget failure with stable machine-readable identity and details. */
var CommandTimeoutError = class extends Error {
	code = ERR_COMMAND_TIMEOUT;
	boundary;
	command;
	timeoutMs;
	stdout;
	stderr;
	constructor(options) {
		super(`${options.boundary} command exceeded ${options.timeoutMs} ms: ${options.command}`, { cause: options.cause });
		this.name = "CommandTimeoutError";
		this.boundary = options.boundary;
		this.command = options.command;
		this.timeoutMs = options.timeoutMs;
		this.stdout = options.stdout;
		this.stderr = options.stderr;
	}
};
/** An owned process tree did not reach quiescence after its direct command exited. */
var CommandTerminationError = class extends Error {
	code = ERR_COMMAND_TERMINATION;
	boundary;
	command;
	constructor(options) {
		super(`${options.boundary} command process tree did not reach quiescence: ${options.command}`, { cause: options.cause });
		this.name = "CommandTerminationError";
		this.boundary = options.boundary;
		this.command = options.command;
	}
};
/** An expected stdin-transfer failure with a stable identity across synchronous supervision. */
var CommandStdinError = class extends Error {
	code = ERR_COMMAND_STDIN;
	boundary;
	command;
	constructor(options) {
		super(`${options.boundary} command stdin transfer failed: ${options.cause.message}`, { cause: options.cause });
		this.name = "CommandStdinError";
		this.boundary = options.boundary;
		this.command = options.command;
	}
};
/** Build the foreign failure retained as the cause of a timeout. */
function commandTimeoutCause(options) {
	const error = new Error(options.termination, options.cause === void 0 ? void 0 : { cause: options.cause });
	error.name = "CommandTimeoutCause";
	error.code = "ETIMEDOUT";
	error.status = options.status;
	error.signal = options.signal;
	return error;
}
/** Serialize the stable, portable portion of a command timeout. */
function commandTimeoutEnvelope(error) {
	return {
		code: error.code,
		boundary: error.boundary,
		command: error.command,
		timeoutMs: error.timeoutMs,
		stdout: error.stdout,
		stderr: error.stderr,
		cause: errorCauseDetails(error.cause)
	};
}
/** Serialize an error cause without exposing arbitrary Error properties. */
function errorCauseDetails(cause) {
	if (cause instanceof Error) {
		const details = cause;
		const envelope = {
			name: cause.name,
			message: cause.message,
			...typeof cause.code === "string" ? { code: cause.code } : {},
			...typeof details.status === "number" || details.status === null ? { status: details.status } : {},
			...typeof details.signal === "string" || details.signal === null ? { signal: details.signal } : {}
		};
		if (cause.cause !== void 0) envelope.cause = errorCauseDetails(cause.cause);
		if (cause instanceof AggregateError) envelope.errors = cause.errors.map(errorCauseDetails);
		return envelope;
	}
	return {
		name: typeof cause,
		message: String(cause)
	};
}
/** Run one command under a timeout and process-tree ownership. */
async function runCommand(options) {
	validateCommandOptions(options);
	const command = renderCommand(options);
	const maxBuffer = options.maxBuffer ?? COMMAND_CAPTURE_LIMIT;
	const child = spawn(options.command, [...options.args ?? []], {
		cwd: options.cwd,
		env: options.env,
		detached: process.platform !== "win32",
		windowsHide: true,
		stdio: [
			"pipe",
			"pipe",
			"pipe"
		]
	});
	try {
		if (child.pid !== void 0) options.onSpawn?.(child.pid);
	} catch (error) {
		const cleanupFailure = await terminateProcessTree(child, options.graceMs, options.killWaitMs);
		if (cleanupFailure === void 0) throw error;
		throw new AggregateError([error, cleanupFailure], `command spawn observer failed and process-tree cleanup also failed: ${cleanupFailure.message}`);
	}
	let stdinError;
	child.stdin.on("error", (error) => {
		stdinError ??= error;
	});
	const stdout = new BoundedCapture(maxBuffer);
	const stderr = new BoundedCapture(maxBuffer);
	child.stdout.on("data", (chunk) => stdout.add(chunk));
	child.stderr.on("data", (chunk) => stderr.add(chunk));
	if (options.input === void 0) child.stdin.end();
	else child.stdin.end(options.input);
	let timedOut = false;
	let termination;
	let spawnError;
	let settleTerminationFailure = () => void 0;
	const terminationFailure = new Promise((resolve) => {
		settleTerminationFailure = resolve;
	});
	const startTermination = () => {
		termination ??= terminateProcessTree(child, options.graceMs, options.killWaitMs);
		termination.then((error) => {
			if (error !== void 0) {
				child.stdin.destroy();
				child.stdout.destroy();
				child.stderr.destroy();
				child.unref();
				settleTerminationFailure(error);
			}
		});
		return termination;
	};
	const directExit = new Promise((resolve) => {
		child.once("exit", (status, signal) => {
			if (!timedOut && processTreeAlive(child.pid)) startTermination();
			resolve({
				status,
				signal
			});
		});
	});
	const spawnFailure = new Promise((resolve) => {
		child.once("error", (error) => {
			spawnError = error;
			resolve({
				kind: "spawn",
				error
			});
		});
	});
	const timer = setTimeout(() => {
		timedOut = true;
		startTermination();
	}, options.timeoutMs);
	timer.unref();
	child.once("exit", () => clearTimeout(timer));
	const closure = new Promise((resolve, reject) => {
		child.once("close", (status, signal) => resolve({
			status,
			signal
		}));
		child.once("error", reject);
	}).catch((error) => {
		if (spawnError === void 0) spawnError = error instanceof Error ? error : new Error(String(error));
		return {
			status: null,
			signal: null
		};
	});
	const first = await Promise.race([
		directExit.then((result) => ({
			kind: "exit",
			result
		})),
		terminationFailure.then((error) => ({
			kind: "termination",
			error
		})),
		spawnFailure
	]);
	clearTimeout(timer);
	if (first.kind === "spawn") throw first.error;
	if (first.kind === "termination") {
		if (timedOut) throw new CommandTimeoutError({
			boundary: options.boundary,
			command,
			timeoutMs: options.timeoutMs,
			stdout: sanitize(options, stdout.text()),
			stderr: sanitize(options, stderr.text()),
			cause: commandTimeoutCause({
				status: null,
				signal: null,
				termination: `command exceeded its execution budget; process-tree cleanup failed: ${first.error.message}`,
				cause: first.error
			})
		});
		throw new CommandTerminationError({
			boundary: options.boundary,
			command,
			cause: first.error
		});
	}
	const terminationError = termination === void 0 ? void 0 : await termination;
	if (spawnError !== void 0 && !timedOut) throw spawnError;
	if (terminationError !== void 0 && !timedOut) throw new CommandTerminationError({
		boundary: options.boundary,
		command,
		cause: terminationError
	});
	if (stdinError !== void 0 && !timedOut) throw new CommandStdinError({
		boundary: options.boundary,
		command,
		cause: stdinError
	});
	const closed = await closure;
	if (timedOut) {
		const cause = commandTimeoutCause({
			status: closed.status,
			signal: closed.signal,
			termination: terminationError === void 0 ? "command exceeded its execution budget and its process tree exited" : `command exceeded its execution budget; process-tree cleanup failed: ${terminationError.message}`,
			...terminationError === void 0 ? {} : { cause: terminationError }
		});
		throw new CommandTimeoutError({
			boundary: options.boundary,
			command,
			timeoutMs: options.timeoutMs,
			stdout: sanitize(options, stdout.text()),
			stderr: sanitize(options, stderr.text()),
			cause
		});
	}
	return {
		command,
		status: closed.status,
		signal: closed.signal,
		stdout: stdout.value(),
		stderr: stderr.value()
	};
}
function validateCommandOptions(options) {
	if (options.boundary.trim() === "") throw new TypeError("command boundary must be non-empty");
	if (options.command.trim() === "") throw new TypeError("command must be non-empty");
	if (!Number.isSafeInteger(options.timeoutMs) || options.timeoutMs <= 0) throw new TypeError("command timeoutMs must be a positive integer");
	for (const [name, value] of [
		["graceMs", options.graceMs],
		["killWaitMs", options.killWaitMs],
		["maxBuffer", options.maxBuffer]
	]) if (value !== void 0 && (!Number.isSafeInteger(value) || value < 0)) throw new TypeError(`command ${name} must be a non-negative integer`);
}
function renderCommand(options) {
	return options.displayCommand ?? [options.command, ...options.args ?? []].map(quoteArgument).join(" ");
}
function quoteArgument(value) {
	return /^[A-Za-z0-9_./:=@+-]+$/.test(value) ? value : JSON.stringify(value);
}
function sanitize(options, value) {
	return options.sanitizeOutput === void 0 ? value : options.sanitizeOutput(value);
}
var BoundedCapture = class {
	chunks = [];
	retained = 0;
	limit;
	constructor(limit) {
		this.limit = limit;
	}
	add(chunk) {
		if (this.retained >= this.limit) return;
		const remaining = this.limit - this.retained;
		const kept = chunk.length <= remaining ? chunk : chunk.subarray(0, remaining);
		this.chunks.push(Buffer.from(kept));
		this.retained += kept.length;
	}
	value() {
		return Buffer.concat(this.chunks);
	}
	text() {
		return this.value().toString("utf8");
	}
};
function processTreeAlive(pid) {
	if (pid === void 0) return false;
	if (process.platform === "win32") {
		const result = spawnSync("tasklist", [
			"/FI",
			`PID eq ${pid}`,
			"/NH"
		], {
			encoding: "utf8",
			windowsHide: true,
			timeout: WINDOWS_PROCESS_CONTROL_TIMEOUT_MS
		});
		if (result.error !== void 0) throw result.error;
		return result.status === 0 && result.stdout.includes(String(pid));
	}
	try {
		process.kill(-pid, 0);
		return true;
	} catch (error) {
		return errorCode$1(error) !== "ESRCH";
	}
}
async function terminateProcessTree(child, graceMs = 500, killWaitMs = COMMAND_TERMINATION_WAIT_MS) {
	const pid = child.pid;
	if (pid === void 0) return void 0;
	try {
		if (process.platform === "win32") {
			taskkill(pid, false);
			if (await waitForWindowsExit(child, pid, graceMs)) return void 0;
			taskkill(pid, true);
			if (await waitForWindowsExit(child, pid, killWaitMs)) return void 0;
			return /* @__PURE__ */ new Error(`process tree ${pid} remained after forced termination`);
		}
		if (!processTreeAlive(pid)) return void 0;
		signalPosixGroup(pid, "SIGTERM");
		if (await waitForPosixGroupExit(pid, graceMs)) return void 0;
		signalPosixGroup(pid, "SIGKILL");
		if (await waitForPosixGroupExit(pid, killWaitMs)) return void 0;
		return /* @__PURE__ */ new Error(`process group ${pid} remained after SIGKILL`);
	} catch (error) {
		return error instanceof Error ? error : new Error(String(error));
	}
}
function signalPosixGroup(pid, signal) {
	try {
		process.kill(-pid, signal);
	} catch (error) {
		if (errorCode$1(error) !== "ESRCH") throw error;
	}
}
async function waitForPosixGroupExit(pid, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (!processTreeAlive(pid)) return true;
		await setTimeout$1(Math.min(25, Math.max(1, deadline - Date.now())));
	}
	return !processTreeAlive(pid);
}
function taskkill(pid, force) {
	const args = [
		"/PID",
		String(pid),
		"/T",
		...force ? ["/F"] : []
	];
	const result = spawnSync("taskkill", args, {
		encoding: "utf8",
		windowsHide: true,
		timeout: WINDOWS_PROCESS_CONTROL_TIMEOUT_MS
	});
	if (result.error !== void 0) throw result.error;
	if (result.status !== 0 && !/not found|no running instance/i.test(`${result.stdout}${result.stderr}`)) throw new Error(result.stderr.trim() || `taskkill exited with status ${String(result.status)}`);
}
async function waitForWindowsExit(child, pid, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (child.exitCode !== null || child.signalCode !== null || !processTreeAlive(pid)) return true;
		await setTimeout$1(Math.min(25, Math.max(1, deadline - Date.now())));
	}
	return child.exitCode !== null || child.signalCode !== null || !processTreeAlive(pid);
}
function errorCode$1(error) {
	if (typeof error !== "object" || error === null || !("code" in error)) return void 0;
	const code = error.code;
	return typeof code === "string" ? code : void 0;
}
// encode-browser-gif.ts
/**
* SPDX-License-Identifier: MIT
*
* Adapted from DeepSeek Harness `record-browser-gif/scripts/encode_gif.py` at the pinned
* `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`); the skill-root
* THIRD_PARTY_NOTICES names the source and relation.
*/
const USAGE = `usage: encode-browser-gif.mjs <input> <output.gif> [options]

Encode one browser video or ordered screenshots into a verified GIF.

options:
  --pattern <pattern>      screenshot filename pattern using * and ? (default: *.png)
  --durations <list>       one screenshot hold or one positive duration per frame
  --start <seconds>        video trim start (default: 0)
  --end <seconds>          video trim end (default: video duration)
  --speed <multiplier>     video playback speed (default: 1)
  --final-hold <seconds>   extra final video-frame hold (default: 2)
  --fps <1..30>            encoded frames per second (default: 10)
  --max-width <pixels>     maximum output width (default: 1200)
  --colors <4..256>        palette colors (default: 128)
  --max-bytes <bytes>      maximum output size (default: 5 MiB)
  --force                  replace an existing output only after validation succeeds
  --help, -h               print this help and exit 0

exit: 0 verified GIF written · 1 input, media, encoding or validation failure · 2 usage error
`;
const DEFAULT_MAX_BYTES = 5242880;
const MEDIA_PREFLIGHT_TIMEOUT_MS = 3e3;
const MEDIA_PROBE_TIMEOUT_MS = 5e3;
const MEDIA_ENCODE_TIMEOUT_MS = 1e4;
var UsageError = class extends Error {};
var MediaError = class extends Error {};
function numberValue(value, label, minimum, integer = false) {
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < minimum || integer && !Number.isInteger(parsed)) throw new UsageError(`${label} must be a ${integer ? "positive integer" : "finite number"} at least ${minimum}`);
	return parsed;
}
function optionalNumber(value, label, minimum) {
	return value === void 0 ? void 0 : numberValue(value, label, minimum);
}
function optionValue(values, name, fallback) {
	const value = values[name];
	return typeof value === "string" ? value : fallback;
}
function parseOptions(args) {
	let values;
	let positionals;
	try {
		const parsed = parseArgs({
			args,
			allowPositionals: true,
			options: {
				pattern: { type: "string" },
				durations: { type: "string" },
				start: { type: "string" },
				end: { type: "string" },
				speed: { type: "string" },
				"final-hold": { type: "string" },
				fps: { type: "string" },
				"max-width": { type: "string" },
				colors: { type: "string" },
				"max-bytes": { type: "string" },
				force: { type: "boolean" },
				help: {
					type: "boolean",
					short: "h"
				}
			},
			strict: true
		});
		values = parsed.values;
		positionals = parsed.positionals;
	} catch (error) {
		throw new UsageError(error instanceof Error ? error.message : String(error));
	}
	if (values.help === true) return void 0;
	if (positionals.length !== 2) throw new UsageError("input and output are required");
	const start = optionalNumber(values.start, "--start", 0) ?? 0;
	const speed = optionalNumber(values.speed, "--speed", Number.MIN_VALUE) ?? 1;
	const finalHold = optionalNumber(values["final-hold"], "--final-hold", 0) ?? 2;
	const fps = numberValue(optionValue(values, "fps", "10"), "--fps", 1, true);
	if (fps > 30) throw new UsageError("--fps must not exceed 30");
	const colors = numberValue(optionValue(values, "colors", "128"), "--colors", 4, true);
	if (colors > 256) throw new UsageError("--colors must not exceed 256");
	return {
		input: resolve(positionals[0]),
		output: resolve(positionals[1]),
		pattern: optionValue(values, "pattern", "*.png"),
		patternSpecified: values.pattern !== void 0,
		durations: values.durations,
		durationsSpecified: values.durations !== void 0,
		start,
		startSpecified: values.start !== void 0,
		end: optionalNumber(values.end, "--end", Number.MIN_VALUE),
		endSpecified: values.end !== void 0,
		speed,
		speedSpecified: values.speed !== void 0,
		finalHold,
		finalHoldSpecified: values["final-hold"] !== void 0,
		fps,
		maxWidth: numberValue(optionValue(values, "max-width", "1200"), "--max-width", 1, true),
		colors,
		maxBytes: numberValue(optionValue(values, "max-bytes", String(DEFAULT_MAX_BYTES)), "--max-bytes", 1, true),
		force: values.force === true
	};
}
async function run(command, args, boundary, timeoutMs) {
	const result = await runCommand({
		boundary,
		command,
		args,
		timeoutMs,
		maxBuffer: 67108864,
		displayCommand: [command, ...args].join(" ")
	});
	if (result.status !== 0) throw new MediaError(result.stderr.toString("utf8").trim() || result.stdout.toString("utf8").trim() || `${command} exited with status ${String(result.status)}`);
	return result.stdout;
}
async function findBinary(name) {
	try {
		await run(name, ["-version"], `browser-gif-${name}-preflight`, MEDIA_PREFLIGHT_TIMEOUT_MS);
	} catch (error) {
		if (error instanceof CommandTimeoutError) throw error;
		if (errorCode(error) === "ENOENT") throw new MediaError(`required binary ${JSON.stringify(name)} is not available on PATH`);
		throw new MediaError(error instanceof Error ? error.message : String(error));
	}
	return name;
}
async function probe(ffprobe, path) {
	const output = (await run(ffprobe, [
		"-v",
		"error",
		"-select_streams",
		"v:0",
		"-show_entries",
		"stream=width,height,nb_frames,duration,r_frame_rate,codec_name:format=duration",
		"-of",
		"json",
		path
	], "browser-gif-ffprobe", MEDIA_PROBE_TIMEOUT_MS)).toString("utf8");
	let parsed;
	try {
		parsed = JSON.parse(output);
	} catch (error) {
		throw new MediaError(`media probe returned invalid JSON: ${String(error)}`);
	}
	if (!isObject(parsed)) throw new MediaError("media probe returned a non-object");
	const streams = parsed.streams;
	const format = parsed.format;
	if (!Array.isArray(streams) || streams.length !== 1 || !isObject(streams[0]) || !isObject(format)) throw new MediaError(`expected one video stream in ${path}`);
	return {
		stream: streams[0],
		format
	};
}
function isObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function positiveIntegerField(stream, key, path) {
	const value = Number(stream[key]);
	if (!Number.isInteger(value) || value <= 0) throw new MediaError(`missing positive ${key} for ${path}`);
	return value;
}
function formatDuration(details, path) {
	const value = Number(details.format.duration);
	if (!Number.isFinite(value) || value <= 0) throw new MediaError(`missing positive duration for ${path}`);
	return value;
}
function globRegExp(pattern) {
	if (pattern === "" || pattern.includes("/") || pattern.includes("\\")) throw new UsageError("--pattern must be a non-empty filename pattern without a directory");
	const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replaceAll("?", ".");
	return new RegExp(`^${escaped}$`);
}
function screenshotFrames(source, pattern) {
	const matcher = globRegExp(pattern);
	const frames = readdirSync(source).filter((name) => matcher.test(name)).map((name) => join(source, name)).filter((path) => statSync(path).isFile()).sort();
	if (frames.length < 2) throw new MediaError(`expected at least two screenshot frames in ${source}`);
	return frames;
}
function parseDurations(value, count) {
	const parts = value.split(",").map((part) => part.trim());
	if (parts.length === 0 || parts.some((part) => part === "")) throw new UsageError("--durations must be a number or a comma-separated list of numbers");
	const durations = parts.map((part) => numberValue(part, "--durations value", Number.MIN_VALUE));
	if (durations.length === 1) return new Array(count).fill(durations[0]);
	if (durations.length !== count) throw new UsageError(`--durations supplied ${durations.length} values for ${count} frames`);
	return durations;
}
function ffconcatQuote(path) {
	if (/[\r\n]/.test(path)) throw new MediaError(`frame path contains a newline: ${path}`);
	return `'${path.replaceAll("'", "'\\''")}'`;
}
function concatManifest(frames, durations) {
	const lines = ["ffconcat version 1.0"];
	for (const [index, frame] of frames.entries()) {
		lines.push(`file ${ffconcatQuote(frame)}`);
		lines.push(`duration ${durations[index].toFixed(6)}`);
	}
	lines.push(`file ${ffconcatQuote(frames.at(-1))}`);
	return lines.join("\n") + "\n";
}
function replaceValidated(temporary, output, force) {
	if (existsSync(output) && !force) throw new MediaError(`output already exists (pass --force to replace it): ${output}`);
	try {
		renameSync(temporary, output);
	} catch (error) {
		throw new MediaError(`could not publish ${output}: ${error instanceof Error ? error.message : String(error)}`);
	}
}
function pathIdentity(path) {
	const absolute = resolve(path);
	let canonical = absolute;
	try {
		canonical = realpathSync.native(absolute);
	} catch {}
	return process.platform === "win32" ? canonical.toLowerCase() : canonical;
}
function samePath(first, second) {
	return pathIdentity(first) === pathIdentity(second);
}
function cleanupTemporary(paths) {
	const failures = [];
	for (const [path, recursive] of paths) try {
		rmSync(path, {
			force: true,
			recursive
		});
	} catch (error) {
		failures.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
	}
	return failures;
}
async function encode(options) {
	if (!existsSync(options.input)) throw new MediaError(`input does not exist: ${options.input}`);
	if (extname(options.output).toLowerCase() !== ".gif") throw new UsageError("output must end in .gif");
	if (existsSync(options.output) && !options.force) throw new MediaError(`output already exists (pass --force to replace it): ${options.output}`);
	if (existsSync(options.output) && !statSync(options.output).isFile()) throw new MediaError(`output must be a regular file path: ${options.output}`);
	const sourceStat = statSync(options.input);
	const isVideo = sourceStat.isFile();
	if (!isVideo && !sourceStat.isDirectory()) throw new MediaError(`input must be a video file or frame directory: ${options.input}`);
	if (samePath(options.input, options.output)) throw new UsageError("output path must differ from input");
	let screenshotInput;
	if (!isVideo) {
		if (options.startSpecified || options.endSpecified || options.speedSpecified || options.finalHoldSpecified) throw new UsageError("--start, --end, --speed and --final-hold require a video file");
		const frames = screenshotFrames(options.input, options.pattern);
		if (frames.some((frame) => samePath(frame, options.output))) throw new UsageError("output path must not be one of the input frames");
		screenshotInput = {
			frames,
			durations: parseDurations(options.durations ?? "2", frames.length)
		};
	}
	const ffmpeg = await findBinary("ffmpeg");
	const ffprobe = await findBinary("ffprobe");
	const temporaryRoot = mkdtempSync(join(tmpdir(), "browser-gif-"));
	const temporary = join(dirname(options.output), `.${basename(options.output)}.${process.pid}.${Date.now()}.tmp.gif`);
	const cleanupPaths = [[temporaryRoot, true], [temporary, false]];
	let result;
	try {
		mkdirSync(dirname(options.output), { recursive: true });
		const details = {};
		let expectedDuration;
		let inputs;
		let timing = "";
		let hold = "";
		if (isVideo) {
			if (options.patternSpecified || options.durationsSpecified) throw new UsageError("--pattern and --durations require a screenshot directory");
			const sourceDuration = formatDuration(await probe(ffprobe, options.input), options.input);
			const end = options.end ?? sourceDuration;
			if (!(options.start < end && end <= sourceDuration)) throw new UsageError(`video trim must satisfy 0 <= start < end <= ${sourceDuration.toFixed(3)}`);
			if ((end - options.start) / options.speed < 2 / options.fps) throw new UsageError("video selection must span at least two output frames before the final hold");
			expectedDuration = (end - options.start) / options.speed + options.finalHold;
			Object.assign(details, {
				sourceVideo: options.input,
				sourceDurationSeconds: sourceDuration,
				startSeconds: options.start,
				endSeconds: end,
				speed: options.speed,
				finalHoldSeconds: options.finalHold
			});
			inputs = ["-i", options.input];
			timing = `trim=start=${options.start}:end=${end},setpts=(PTS-STARTPTS)/${options.speed},`;
			hold = `,tpad=stop_mode=clone:stop_duration=${options.finalHold}`;
		} else {
			const { frames, durations } = screenshotInput;
			const dimensions = /* @__PURE__ */ new Set();
			for (const frame of frames) {
				const stream = (await probe(ffprobe, frame)).stream;
				dimensions.add(`${positiveIntegerField(stream, "width", frame)}x${positiveIntegerField(stream, "height", frame)}`);
			}
			if (dimensions.size !== 1) throw new MediaError(`all frames must have identical dimensions, got ${[...dimensions].join(", ")}`);
			expectedDuration = durations.reduce((sum, duration) => sum + duration, 0);
			const manifest = join(temporaryRoot, "frames.ffconcat");
			writeFileSync(manifest, concatManifest(frames, durations));
			inputs = [
				"-f",
				"concat",
				"-safe",
				"0",
				"-i",
				manifest
			];
			Object.assign(details, { sourceFrames: frames.length });
		}
		const scale = `scale='min(${options.maxWidth},iw)':-2:flags=lanczos`;
		const filters = `${timing}fps=${options.fps},${scale}${hold},split[base][palette_input];[palette_input]palettegen=max_colors=${options.colors}:stats_mode=full[palette];[base][palette]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle`;
		await run(ffmpeg, [
			"-hide_banner",
			"-loglevel",
			"error",
			...inputs,
			"-vf",
			filters,
			"-loop",
			"0",
			"-t",
			expectedDuration.toFixed(6),
			"-y",
			temporary
		], "browser-gif-ffmpeg-encode", MEDIA_ENCODE_TIMEOUT_MS);
		const encoded = await probe(ffprobe, temporary);
		const width = positiveIntegerField(encoded.stream, "width", temporary);
		const height = positiveIntegerField(encoded.stream, "height", temporary);
		const frames = positiveIntegerField(encoded.stream, "nb_frames", temporary);
		const actualDuration = formatDuration(encoded, temporary);
		const tolerance = Math.max(.2, 2 / options.fps);
		if (Math.abs(actualDuration - expectedDuration) > tolerance) throw new MediaError(`expected about ${expectedDuration.toFixed(3)}s, encoded ${actualDuration.toFixed(3)}s`);
		if (width > options.maxWidth) throw new MediaError(`expected width at most ${options.maxWidth}, encoded ${width}`);
		if (frames < 2) throw new MediaError(`expected an animated GIF, encoded ${frames} frame`);
		const bytes = statSync(temporary).size;
		if (bytes > options.maxBytes) throw new MediaError(`output is ${bytes} bytes, above --max-bytes ${options.maxBytes}`);
		result = {
			output: options.output,
			...details,
			encodedFrames: frames,
			width,
			height,
			durationSeconds: actualDuration,
			fps: options.fps,
			bytes
		};
		const cleanupFailures = cleanupTemporary([[temporaryRoot, true]]);
		if (cleanupFailures.length > 0) throw new MediaError(`cleanup failed before publication: ${cleanupFailures.join("; ")}`);
		replaceValidated(temporary, options.output, options.force);
	} catch (error) {
		const cleanupFailures = cleanupTemporary(cleanupPaths);
		if (cleanupFailures.length > 0) {
			const detail = `cleanup also failed: ${cleanupFailures.join("; ")}`;
			if (error instanceof Error) {
				error.message += `; ${detail}`;
				throw error;
			}
			throw new MediaError(`${String(error)}; ${detail}`);
		}
		throw error;
	}
	const cleanupFailures = cleanupTemporary(cleanupPaths);
	if (result === void 0) throw new MediaError("encoding produced no result");
	if (cleanupFailures.length > 0) Object.assign(result, { cleanupWarnings: cleanupFailures });
	return result;
}
async function main() {
	try {
		const options = parseOptions(process.argv.slice(2));
		if (options === void 0) {
			console.log(USAGE.trimEnd());
			return;
		}
		console.log(JSON.stringify(await encode(options), null, 2));
	} catch (error) {
		if (error instanceof CommandTimeoutError) {
			console.error(`encode-browser-gif.mjs: ${JSON.stringify(commandTimeoutEnvelope(error))}`);
			process.exitCode = 1;
			return;
		}
		const usage = error instanceof UsageError;
		console.error(`encode-browser-gif.mjs: ${error instanceof Error ? error.message : String(error)}`);
		if (usage) console.error("run \"encode-browser-gif.mjs --help\" for usage");
		process.exitCode = usage ? 2 : 1;
	}
}
function errorCode(error) {
	if (typeof error !== "object" || error === null || !("code" in error)) return void 0;
	const code = error.code;
	return typeof code === "string" ? code : void 0;
}
function isMainEntry() {
	const entry = process.argv[1];
	if (entry === void 0) return false;
	try {
		const invoked = realpathSync(entry);
		const modulePath = realpathSync(fileURLToPath(import.meta.url));
		return process.platform === "win32" ? invoked.toLowerCase() === modulePath.toLowerCase() : invoked === modulePath;
	} catch (error) {
		if (errorCode(error) === "ENOENT") return false;
		throw error;
	}
}
if (isMainEntry()) await main();
export { MEDIA_ENCODE_TIMEOUT_MS, MEDIA_PREFLIGHT_TIMEOUT_MS, MEDIA_PROBE_TIMEOUT_MS };
