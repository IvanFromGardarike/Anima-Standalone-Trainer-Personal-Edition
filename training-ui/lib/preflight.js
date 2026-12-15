const os = require('node:os');
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);

// Never suggest closing system services, training runtimes or unknown executables.
const apps = new Set('chrome msedge firefox brave opera discord telegram steamwebhelper spotify photoshop blender obs64 obs vlc slack teams ms-teams'.split(' '));
async function read(command, args) {
    try {
        return (await run(command, args, { windowsHide: true, timeout: 8000 })).stdout.trim();
    } catch { return null; }
}

function summarize(gpuText, computeText, processes, free, total) {
    const gpus = [];
    for (const line of (gpuText || '').split('\n')) {
        const [index, uuid, size, available] = line.split(',').map(s => s.trim());
        if (!uuid || !(+size > 0 && +available >= 0 && +available <= +size)) continue;
        gpus.push({ index, uuid, size: +size, free: +available });
    }
    const names = new Map(), rows = new Map();
    for (const [pid, exe, ram] of processes) {
        const name = exe.toLowerCase().replace(/\.exe$/, '');
        if (!apps.has(name)) continue;
        names.set(+pid, name);
        if (!rows.has(name)) rows.set(name, { name, ram: 0, vram: {} });
        rows.get(name).ram += Math.round(ram / 1048576);
    }
    let coverage = false;
    for (const line of (computeText || '').split('\n')) {
        const [uuid, pid, used] = line.split(',').map(s => s.trim());
        const gpu = gpus.find(g => g.uuid === uuid);
        if (!gpu || !used || !(+used >= 0 && +used <= gpu.size - gpu.free)) continue;
        coverage = true;
        const row = rows.get(names.get(+pid));
        if (row) row.vram[gpu.index] = (row.vram[gpu.index] || 0) + Number(used);
    }
    const result = [];
    for (const row of rows.values()) {
        for (const gpu of gpus) {
            if (row.vram[gpu.index] > gpu.size - gpu.free) delete row.vram[gpu.index];
        }
        const pressure = gpus.filter(g => g.free < g.size * .15 && row.vram[g.index] >= 512);
        row.reason = pressure.length ? 'Low VRAM on GPU ' + pressure.map(g => g.index).join(', ')
            : free < total * .15 && row.ram >= 1024 ? 'Low system RAM' : '';
        if (row.reason || row.ram >= 256 || Object.values(row.vram).some(v => v >= 128)) result.push(row);
    }
    result.sort((a,b) => Number(!!b.reason) - Number(!!a.reason) || b.ram - a.ram);
    return { free, total, coverage, gpus: gpus.map(({uuid,...g}) => g), rows: result };
}

async function scan() {
    const win = process.platform === 'win32';
    const query = fields => read('nvidia-smi', [fields, '--format=csv,noheader,nounits']);
    const [gpu, compute, raw] = await Promise.all([
        query('--query-gpu=index,uuid,memory.total,memory.free'),
        query('--query-compute-apps=gpu_uuid,pid,used_memory'),
        win ? read('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
            'Get-Process | ForEach-Object { "{0} {1} {2}" -f $_.Id,$_.WorkingSet64,$_.ProcessName }'])
            : read('ps', ['-axo', 'pid=,rss=,comm='])
    ]);
    const processes = [];
    for (const line of (raw || '').split('\n')) {
        const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
        if (m) processes.push([m[1], m[3].split('/').pop(), +m[2] * (win ? 1 : 1024)]);
    }
    return { ...summarize(gpu, compute, processes, Math.round(os.freemem()/1048576),
        Math.round(os.totalmem()/1048576)), processData: processes.length > 0 };
}

let pending;
function handler(req, res) {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
    if (!local.includes(req.socket.remoteAddress) ||
        !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '') ||
        req.get('X-Trainer-Check') !== '1') return res.sendStatus(403);
    res.set('Cache-Control', 'no-store');
    pending ??= scan().finally(() => { pending = null; });
    pending.then(data => res.json(data)).catch(() => res.sendStatus(503));
}
module.exports = { handler, summarize, scan };
