const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize, handler } = require('../lib/preflight');

test('groups browser processes, ignores runtimes and impossible GPU readings', () => {
    const data = summarize('0, gpu, 12000, 8000', 'gpu, 1, 30000',
        [[1,'chrome.exe',2**30],[2,'Chrome',2**30],[3,'python',2**32]], 1000, 16000);
    assert.deepEqual(data.rows, [{name:'chrome',ram:2048,vram:{},reason:'Low system RAM'}]);
    assert.equal(data.coverage, false);
});
test('warns only when GPU memory is tight', () => {
    const report = free => summarize('0, gpu, 12000, ' + free, 'gpu, 4, 800',
        [[4,'blender',0]], 8000,16000).rows[0];
    assert.equal(report(5000).reason, '');
    assert.equal(report(500).reason, 'Low VRAM on GPU 0');
});
test('rejects remote clients', () => {
    assert.equal(handler({socket:{remoteAddress:'192.168.1.5'}}, {sendStatus:n=>n}),403);
});
