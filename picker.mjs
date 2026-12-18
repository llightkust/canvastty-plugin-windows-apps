import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

// No interpolation. The native picker, not the web card, supplies the file name.
const dialog = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$d = New-Object Windows.Forms.OpenFileDialog
$d.Title = 'Windows Apps - Select an executable to RUN'
$d.Filter = 'Windows application (*.exe)|*.exe'
$d.DereferenceLinks = $false
$d.RestoreDirectory = $true
if ($d.ShowDialog() -ne 'OK') { exit 2 }
$file = Get-Item -LiteralPath $d.FileName
if ($file.Extension -ne '.exe' -or $file.PSIsContainer -or $file.FullName -notmatch '^[A-Za-z]:\\') { exit 3 }
$info = New-Object Diagnostics.ProcessStartInfo
$info.UseShellExecute = $false
$info.FileName = $file.FullName
$info.WorkingDirectory = $file.DirectoryName
$info.EnvironmentVariables.Remove('ELECTRON_RUN_AS_NODE')
$info.EnvironmentVariables.Remove('ELECTRON_NO_ASAR')
[Diagnostics.Process]::Start($info).Dispose()
`;
let active;
const send = message => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
for await (const line of createInterface({ input: process.stdin })) {
  let request;
  try { request = JSON.parse(line); } catch { continue; }
  const { id, method, params } = request ?? {};
  if (method === 'canvastty.shutdown') break;
  if (id == null) continue;
  if (method !== 'pick' || (params != null && (typeof params !== 'object' || Array.isArray(params) || Object.keys(params).length))) {
    send({ id, error: { code: -32602, message: 'Only pick without parameters is supported' } });
    continue;
  }
  if (active || process.platform !== 'win32') {
    send({ id, error: { code: -32000, message: active ? 'Picker already open' : 'Windows only' } });
    continue;
  }
  const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  active = spawn(exe, ['-NoProfile', '-NonInteractive', '-STA', '-Command', dialog], { windowsHide: true, stdio: 'ignore' });
  active.on('error', () => {}); // close follows a failed spawn, too
  active.once('close', code => {
    active = undefined;
    const data = code === 0 ? 'started' : code === 2 ? 'cancelled' : 'failed';
    send({ method: 'event', params: { event: 'picker', data } });
  });
  send({ id, result: true });
}
active?.kill();
