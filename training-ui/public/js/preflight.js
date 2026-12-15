(() => {
    const field = id => document.getElementById(id);
    const report = field('pf-report');
    const plan = field('pf-plan');
    let snapshot;
    function add(parent, tag, text) {
        const node = document.createElement(tag);
        node.textContent = text;
        parent.append(node);
        return node;
    }
    function render(data) {
        report.replaceChildren();
        const devices = data.gpus.map(g => 'GPU ' + g.index + ': ' + g.free + ' / ' + g.size);
        add(report, 'strong', 'Free / total MiB · RAM ' + data.free + ' / ' + data.total +
            ' · ' + (devices.join(' · ') || 'GPU unavailable'));
        add(report, 'p', (data.coverage ? 'VRAM includes reported compute processes only.' :
            'Per-app VRAM unavailable.') + ' RAM is summed working set and may include shared pages. Only selected apps are listed.').className = 'hint';
        if (!data.processData || !data.rows.length) {
            add(report, 'p', data.processData ? 'No matching high-memory apps detected.' : 'Process data unavailable.');
            return;
        }
        const table = add(report, 'table', '');
        table.style.cssText = 'width:100%;text-align:left;border-spacing:0 6px;font-size:.95rem';
        function row(type, values) {
            const tr = table.insertRow();
            for (const value of values) {
                add(tr, type, value).style.cssText = 'padding:6px;border-bottom:1px solid var(--border)';
            }
        }
        row('th', ['Application', 'RAM MiB', 'VRAM MiB', 'Recommendation']);
        for (const app of data.rows) {
            const usage = Object.entries(app.vram).map(([gpu, mb]) => 'GPU ' + gpu + ': ' + mb);
            row('td', [app.name, app.ram, usage.join(', ') || '—',
                app.reason ? app.reason + ' · Strongly recommended to close if unused' : 'No action needed']);
            if (app.reason) table.rows[table.rows.length - 1].style.fontWeight = '700';
        }
    }
    field('pf-scan').onclick = async function () {
        this.disabled = true;
        snapshot = null;
        plan.textContent = '';
        report.textContent = 'Checking memory…';
        try {
            const response = await fetch('/api/preflight', { headers: { 'X-Trainer-Check': '1' } });
            if (!response.ok) throw Error();
            const data = await response.json();
            render(data);
            snapshot = { data, time: Date.now() };
        } catch {
            report.textContent = 'Check unavailable. Open Trainer on localhost and try again.';
        } finally { this.disabled = false; }
    };
    field('pf-estimate').onclick = () => {
        const batch = Number(field('cfg-batch-size').value);
        const accum = Number(field('cfg-grad-acc').value);
        const peak = Number(field('pf-peak').value);
        const seconds = Number(field('pf-time').value);
        const messages = [];
        if (![batch, accum].every(n => Number.isSafeInteger(n) && n > 0) ||
            field('cfg-resolution').value.includes(',')) {
            plan.textContent = 'Use one resolution and a single positive integer batch and accumulation value.';
            return;
        }
        const calc = adCalc();
        if (calc && seconds > 0) {
            const minutes = Math.ceil(calc.steps * seconds / 60);
            messages.push('Estimated training time for ' + calc.steps + ' recommended steps: ' +
                Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min, excluding caching, samples and saves.');
        } else messages.push('Enter images, epochs and seconds per step for a time estimate.');
        const gpus = snapshot?.data.gpus;
        if (!snapshot || Date.now() - snapshot.time > 60000 || !gpus.length) {
            messages.push('Refresh GPU memory to check batch size.');
        } else if (gpus.length !== 1 || field('cfg-resolution').value.trim() === '') {
            messages.push('Batch guidance requires one GPU and one resolution.');
        } else if (!(peak > 0)) {
            messages.push('Enter measured peak VRAM for batch guidance.');
        } else {
            const budget = Math.floor(gpus[0].free * .9);
            messages.push('Budget with 10% reserve: ' + budget + ' MiB.');
            if (peak <= budget) messages.push('Keep batch ' + batch + ' based on the measured peak.');
            else if (batch > 1) messages.push('Over budget. Test batch 1 with accumulation ' +
                batch * accum + ' to preserve effective batch. Recheck peak and timing.');
            else messages.push('Over budget at batch 1. Free VRAM or lower resolution and retest.');
        }
        plan.textContent = messages.join(' ');
    };
    document.addEventListener('input', () => { plan.textContent = ''; });
    field('job-list').addEventListener('click', () => {
        field('pf-peak').value = field('pf-time').value = plan.textContent = '';
    });
})();
