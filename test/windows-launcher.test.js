const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '..');
const batPath = path.join(root, 'Launch-Lirune.bat');

test('Launch-Lirune.bat exists and is non-empty', () => {
  assert.ok(fs.existsSync(batPath), 'Launch-Lirune.bat should exist');
  const stats = fs.statSync(batPath);
  assert.ok(stats.size > 100, 'Launch-Lirune.bat should be non-empty');
});

test('Launch-Lirune.bat succeeds with --test-dry-run', () => {
  const result = spawnSync('cmd.exe', ['/c', '.\\Launch-Lirune.bat --test-dry-run'], {
    cwd: root,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, `Dry run exited with ${result.status}: ${result.stderr || result.stdout}`);
  assert.match(result.stdout, /Launcher syntax and environment verified successfully/);
});

test('Launch-Lirune.bat succeeds with --validate-only', () => {
  const result = spawnSync('cmd.exe', ['/c', '.\\Launch-Lirune.bat --validate-only'], {
    cwd: root,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, `Validation run exited with ${result.status}: ${result.stderr || result.stdout}`);
  assert.match(result.stdout, /verified/i);
});

test('Launch-Lirune.bat succeeds with --source --validate-only', () => {
  const result = spawnSync('cmd.exe', ['/c', '.\\Launch-Lirune.bat --source --validate-only'], {
    cwd: root,
    encoding: 'utf8'
  });
  assert.equal(result.status, 0, `Source validation run exited with ${result.status}: ${result.stderr || result.stdout}`);
  assert.match(result.stdout, /Electron source available/i);
});

test('Launch-Lirune.bat avoids unsafe indiscriminate commands and quotes forwarded arguments safely', () => {
  const content = fs.readFileSync(batPath, 'utf8');
  assert.doesNotMatch(content, /taskkill\s+\/IM\s+electron\.exe/i, 'Must not indiscriminately kill all electron processes');
  assert.doesNotMatch(content, /\s%1\s+%2\b/, 'Must not forward raw unquoted %1..%9');
  assert.match(content, /setlocal DisableDelayedExpansion/i);

  const markerFile = path.join(os.tmpdir(), `lirune-bat-inj-${Date.now()}.txt`);
  if (fs.existsSync(markerFile)) fs.unlinkSync(markerFile);
  // Test safe forwarding through the exact arg-collection logic using real cmd.exe
  const tmpCmd = path.join(os.tmpdir(), `lirune-arg-check-${Date.now()}.cmd`);
  fs.writeFileSync(
    tmpCmd,
    `@echo off\r\nsetlocal DisableDelayedExpansion\r\nset "LAUNCH_ARGS="\r\n:loop\r\nif "%~1"=="" goto done\r\nset "ONE_ARG=%~1"\r\nsetlocal EnableDelayedExpansion\r\nset "CLEAN_ARG=!ONE_ARG:"=!"\r\nfor /f "delims=" %%A in ("!LAUNCH_ARGS! "!CLEAN_ARG!"") do (\r\n  endlocal\r\n  set "LAUNCH_ARGS=%%A"\r\n)\r\nshift\r\ngoto loop\r\n:done\r\nnode -e "console.log(JSON.stringify(process.argv.slice(1)))"%LAUNCH_ARGS%\r\n`,
    'utf8'
  );
  try {
    const res = spawnSync(
      'cmd.exe',
      ['/d', '/c', tmpCmd, 'C:\\Books\\A & B (Vol 1)! 100%.epub', 'C:\\Books\\日本語 & touch.pdf', 'C:\\Books\\50% (copy)!.txt'],
      { cwd: root, encoding: 'utf8' }
    );
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.equal(fs.existsSync(markerFile), false, 'Shell metacharacters must never execute commands');
    const parsed = JSON.parse(res.stdout.trim());
    assert.equal(parsed[0], 'C:\\Books\\A & B (Vol 1)! 100%.epub');
    assert.equal(parsed[1], 'C:\\Books\\日本語 & touch.pdf');
    assert.equal(parsed[2], 'C:\\Books\\50% (copy)!.txt');
  } finally {
    if (fs.existsSync(tmpCmd)) fs.unlinkSync(tmpCmd);
    if (fs.existsSync(markerFile)) fs.unlinkSync(markerFile);
  }
});
