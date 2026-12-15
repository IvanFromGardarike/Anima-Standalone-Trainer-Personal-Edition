const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRuntimeManager } = require('../lib/runtimes');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'trainer-test-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const calls = [];
    let busy = false, fail = false, saved = '';
    const manager = createRuntimeManager(root, () => busy, async (_, exe, args) => {
        calls.push(args);
        if (args[1] === 'venv') {
            const bin = path.join(args[2], process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
            fs.mkdirSync(path.dirname(bin), {recursive:true});
            fs.writeFileSync(bin, '');
        }
        if (fail && args[0] === '-c') throw Error('GPU unavailable');
    });
    function start(key) { manager.start(key, saved, dir => { saved = dir; }); }
    async function wait() {
        while (manager.running) await new Promise(resolve => setImmediate(resolve));
        return manager.info(saved);
    }
    return { calls, start, wait, busy() { busy = true; }, fail() { fail = true; }, get saved() { return saved; } };
}

test('install once and recheck when switching back', async t => {
    const f = fixture(t);
    for (const key of ['cu130','cu134','cu130']) {
        f.start(key);
        const info = await f.wait();
        assert.equal(info.options.find(o => o.active).key, key);
    }
    assert.deepEqual(f.calls.filter(a => a[1] === 'pip').map(a => a.at(-1)),
        ['requirements-cu130.txt','requirements-cu134.txt']);
    assert.equal(f.calls.filter(a => a[0] === '-c').length, 3);
});
test('failed GPU probe leaves previous config alone', async t => {
    const f = fixture(t);
    f.start('cu128'); await f.wait();
    const before = f.saved;
    f.fail(); f.start('cu130');
    assert.match((await f.wait()).error, /GPU unavailable/);
    assert.equal(f.saved, before);
});
test('rejects unknown profiles, simultaneous saves and busy trainer', async t => {
    const f = fixture(t);
    assert.throws(() => f.start('../other'));
    f.start('cu130');
    assert.throws(() => f.start('cu134'));
    f.busy();
    assert.match((await f.wait()).error, /busy/);
    assert.equal(f.saved, '');
    assert.throws(() => f.start('cu128'));
});
