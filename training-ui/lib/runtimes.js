const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const profiles = {
    cu128: ['12.8', '2.7.0', '0.22.0'],
    cu130: ['13.0', '2.10.0', '0.25.0'],
    cu134: ['13.4', '2.15.0', '0.29.2'],
};

const probe = [
    'import torch, torchvision, accelerate, sys',
    'assert torch.version.cuda == sys.argv[1], torch.version.cuda',
    'assert torch.__version__.split("+")[0] == sys.argv[2], torch.__version__',
    'assert torchvision.__version__.split("+")[0] == sys.argv[3], torchvision.__version__',
    'assert torch.cuda.is_available(), "CUDA unavailable"',
    'x=torch.ones((16,16),device="cuda",requires_grad=True)',
    '(x @ x).sum().backward()',
    'assert torch.isfinite(x.grad).all().item()',
    'print(torch.cuda.get_device_name(), torch.__version__)',
].join('\n');

function python(dir) {
    return path.join(dir, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
}

function execute(cwd, exe, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(exe, args, { cwd, windowsHide: true, stdio: ['ignore','pipe','pipe'],
            env: { ...process.env, PYTHONNOUSERSITE: '1', PIP_NO_INPUT: '1', PYTHONOPTIMIZE: '0' } });
        let log = '';
        const collect = chunk => { log = (log + chunk).slice(-1800); };
        child.stdout.on('data', collect);
        child.stderr.on('data', collect);
        child.on('error', reject);
        child.on('close', code => {
            if (code === 0) return resolve(log.trim());
            console.error('Trainer runtime:', log);
            reject(new Error('Runtime check or installation failed. See the Trainer server console for details.'));
        });
    });
}

function createRuntimeManager(root, busy, run = execute) {
    const base = path.join(root, 'venv');
    const folder = key => path.join(root, 'venv-' + key);
    function baseKey() {
        try {
            const lib = path.join(base, process.platform === 'win32' ? 'Lib' : 'lib');
            const site = process.platform === 'win32' ? lib :
                path.join(lib, fs.readdirSync(lib).find(n => /^python3\.\d+$/.test(n)));
            const version = fs.readFileSync(path.join(site, 'site-packages', 'torch', 'version.py'), 'utf8');
            return Object.keys(profiles).find(k => version.includes(profiles[k][1] + '+' + k));
        } catch { return undefined; }
    }
    const original = baseKey();
    let status = { id: 0, running: false };
    const installed = key => fs.existsSync(path.join(folder(key), '.trainer-ready'));
    function info(current) {
        const options = Object.keys(profiles).map(key => ({
            key, ready: installed(key) || key === original,
            active: !!current && (path.resolve(current) === folder(key) ||
                (key === original && path.resolve(current) === base))
        }));
        return { ...status, options };
    }

    async function prepare(key, current, task) {
        const test = dir => run(root, python(dir), ['-c', probe, ...profiles[key]]);
        // Reuse the original setup only if it actually matches. Never modify it.
        if (fs.existsSync(python(base)) && (key === original || (!original && key === 'cu128'))) {
            task.message = 'Checking the original environment…';
            try { await test(base); return base; }
            catch { /* use the isolated profile below */ }
        }
        const dir = folder(key);
        const marker = path.join(dir, '.trainer-managed');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir);
            fs.writeFileSync(marker, key);
        }
        if (fs.lstatSync(dir).isSymbolicLink() || !fs.existsSync(marker) ||
            fs.readFileSync(marker, 'utf8') !== key) {
            throw new Error('Existing unmanaged folder: ' + dir + '. Choose Custom path to use it.');
        }
        if (!installed(key) || !fs.existsSync(python(dir))) {
            if (current && path.resolve(current) === dir) throw new Error('Switch away from this environment before repair.');
            task.message = 'Creating isolated Python environment…';
            const seed = fs.existsSync(python(base)) ? python(base) : process.platform === 'win32' ? 'python' : 'python3';
            await run(root, seed, ['-m', 'venv', dir]);
            task.message = 'Installing PyTorch and dependencies. First setup may take several minutes…';
            const req = key === 'cu128' ? 'requirements.txt' : 'requirements-' + key + '.txt';
            await run(root, python(dir), ['-m','pip','install','--disable-pip-version-check','-r',req]);
        }
        task.message = 'Checking PyTorch, CUDA and GPU gradients…';
        await test(dir);
        fs.writeFileSync(path.join(dir, '.trainer-ready'), key);
        return dir;
    }

    function start(key, current, commit) {
        if (!Object.hasOwn(profiles, key)) throw new Error('Unknown CUDA profile');
        if (status.running || busy()) throw new Error('Stop training, generation and the active queue before switching.');
        const task = status = { id: status.id + 1, key, running: true, message: 'Preparing runtime…' };
        prepare(key, current, task).then(dir => {
            if (busy()) throw new Error('Trainer became busy. Save again when idle.');
            commit(dir);
            task.message = 'CUDA ' + profiles[key][0] + ' ready';
        }).catch(error => {
            task.error = error.message;
        }).finally(() => { task.running = false; });
        return task.id;
    }
    return { start, info, get running() { return status.running; } };
}

module.exports = { createRuntimeManager, probe };
