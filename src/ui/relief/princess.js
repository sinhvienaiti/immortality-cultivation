// xa399 • Tóc quanh đầu nối vào 12 dải xa391. Dùng chung WebGL2 với hồ sen.
const rad = Math.PI / 180, { sin, cos, atan2 } = Math;
function ramp(a, b, x) {
    const v = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return v * v * (3 - 2 * v);
}
const arc = (x, a, b, c, d)=>ramp(a, b, x) * ramp(d, c, x);
function phrase(t, spans, start = 0) {
    const period = spans.reduce((a, b)=>a + b, 0);
    let x = ((t - start) % period + period) % period, i = 0;
    while(i + 1 < spans.length && x >= spans[i])x -= spans[i++];
    return {
        x,
        i,
        u: x / spans[i]
    };
}
const breaths = [
    4.82,
    5.27,
    4.24,
    4.91,
    5.38,
    4.56,
    5.2
];
const moves = [
    3.82,
    3.39,
    4.07,
    3.61,
    3.24,
    4.12,
    3.63,
    3.18
];
const tilt = [
    1.06,
    -.87,
    .98,
    -1.1,
    .83,
    -.94,
    1.02,
    -.82
];
function balance(t) {
    const { i, u } = phrase(t, moves);
    return tilt[i] + (tilt[(i + 1) % 8] - tilt[i]) * ramp(.015, .96, u);
}
function breeze(t) {
    const { i, u } = phrase(t, [
        5.05,
        3.82,
        6.23,
        4.09,
        5.49,
        4.68,
        6.16
    ], .04);
    return [
        .89,
        .57,
        .98,
        .45,
        .84,
        .66,
        .92
    ][i] * (.86 * arc(u, 0, .38, .42, .97) + .14 * arc(u, .31, .52, .57, 1)) + .055 * sin(2.43 * t + .4 * sin(1.56 * t));
}
export function point(m, b, x, y) {
    const j = b * 6;
    return [
        m[j] * x + m[j + 2] * y + m[j + 4],
        m[j + 1] * x + m[j + 3] * y + m[j + 5]
    ];
}
const cycles = [
    4.72,
    5.31,
    6.4,
    4.15,
    5.87,
    4.95,
    6.1
], strength = [
    1,
    .83,
    .97,
    .74,
    .95,
    .92,
    .81
];
const span = cycles.reduce((a, b)=>a + b);
export function wind(t) {
    let x = ((t + 1.66) % span + span) % span, i = 0;
    while(i + 1 < cycles.length && x >= cycles[i])x -= cycles[i++];
    const u = x / cycles[i];
    return strength[i] * (.835 * arc(u, i === 0 || i === 3 ? .158 : .095, i === 0 || i === 3 ? .258 : .296, .352, .894) + .165 * arc(u, .226, .493, .515, .73));
}
function windRig(info, m) {
    const N = info.N, dt = 1 / 120;
    const rows = Object.entries(info.ribbons), pixels = new Float32Array(rows.length * (N + 1) * 4);
    const random = Float32Array.from({
        length: 521
    }, (_, i)=>Math.sin((i + 8) * 175.977) * 47613.41 % 1);
    function noise(t) {
        const a = Math.floor(t), k = (a % 521 + 521) % 521;
        return random[k] + (random[(k + 1) % 521] - random[k]) * ramp(0, 1, t - a);
    }
    const chains = rows.map(([key, r], i)=>{
        const points = r.chain.map(([x, y])=>[
                1024 * x,
                1536 * y
            ]);
        const [x, y] = points[0];
        const fields = Array.from({
            length: N + 1
        }, (_, j)=>{
            const q = j / N, [px, py] = points[j];
            return {
                x: px,
                y: py,
                dx: px - points[Math.max(0, j - 1)][0],
                dy: py - points[Math.max(0, j - 1)][1],
                mass: .85 + .36 * q + .08 * (i % 4),
                stiff: 215 - 133 * q,
                lag: r.delay + (915 - px) * .00083 + q * r.lag,
                theta: 0,
                v: 0,
                fold: 0,
                z: 0
            };
        });
        return {
            key,
            r,
            i,
            fields,
            x,
            y,
            xx: x,
            yy: y,
            ox: x,
            oy: y
        };
    });
    function step(t, init) {
        for (const c of chains){
            const { r, i, fields, x, y } = c;
            const [a, b] = point(m, r.parent, x, y);
            if (init) {
                c.ox = c.xx = a;
                c.oy = c.yy = b;
            }
            const ax = (a - 2 * c.xx + c.ox) / (dt * dt), ay = (b - 2 * c.yy + c.oy) / (dt * dt);
            c.ox = c.xx;
            c.oy = c.yy;
            c.xx = a;
            c.yy = b;
            for(let j = 1; j <= N; j++){
                const p = fields[j], q = j / N, u = t - p.lag, g = wind(u);
                const gust = g + .147 * noise(u * (.92 + .064 * (i % 7)) + i * 7.1) + .09 * noise(1.64 * u + 1.33 * i + q * .48);
                const force = (.51 + .97 * q) * gust;
                const gravity = (.55 + .88 * q) * (i < 13 ? .48 : .568);
                const inertia = (ax * p.dy - ay * p.dx) / Math.max(1, Math.hypot(p.dx, p.dy));
                const target = r.gain * (force - gravity + .49 * (wind(u - .75) - g) * (q - .52) * 3.6) + Math.tanh(inertia / 85) * .006 * q;
                const k = p.stiff / p.mass, drag = 1.94 * Math.sqrt(k);
                const twist = wind(u + .35) - wind(u - .39) + .36 * noise(1.52 * u + i * .93);
                if (init) {
                    p.theta = target;
                    p.v = p.z = 0;
                    p.fold = twist;
                }
                p.v += dt * (k * (target - p.theta) - drag * p.v);
                p.theta += dt * p.v;
                p.z += dt * (k * (twist - p.fold) - drag * p.z);
                p.fold += dt * p.z;
            }
        }
    }
    function output(alpha, dt2) {
        let l = 0;
        for (const { fields, r, i, key, x, y } of chains){
            const [rx, ry] = point(m, r.parent, x, y);
            let a = rx, b = ry;
            const rootAngle = atan2(m[r.parent * 6 + 1], m[r.parent * 6]);
            for(let j = 0; j <= N; j++){
                const p = fields[j], q = j / N;
                const rot = p.theta + p.v * dt2 + rootAngle * (1 - q) ** 4;
                const projection = 1 + (i === 13 ? -.026 : i >= 13 ? .023 : .011) * Math.tanh(2.6 * p.fold) * q;
                a += (p.dx * cos(rot) - p.dy * sin(rot)) * projection;
                b += (p.dx * sin(rot) + p.dy * cos(rot)) * projection;
                pixels[l++] = (a - p.x) * alpha;
                pixels[l++] = (b - p.y) * alpha;
                pixels[l++] = p.fold * alpha * q;
                pixels[l++] = alpha * (p.theta / r.gain) * q;
            }
        }
        return pixels;
    }
    return {
        step,
        output,
        wind,
        noise
    };
}
function nearHair(info, v, cloth) {
    const start = info.ranges.dau[0], end = info.ranges.con17[1];
    const hair = new Float32Array(4 * info.vertices), data = [], seams = [];
    const axes = [
        [
            1,
            .23
        ],
        [
            .93,
            .45
        ],
        [
            .88,
            .49
        ],
        [
            .62,
            .84
        ],
        [
            .85,
            .46
        ],
        [
            .45,
            .94
        ],
        [
            .48,
            .82
        ],
        [
            .38,
            .97
        ],
        [
            .68,
            .85
        ],
        [
            .72,
            .82
        ],
        [
            .57,
            1
        ],
        [
            .85,
            .56
        ],
        [
            1,
            .14
        ],
        [
            .99,
            .18
        ],
        [
            1,
            .09
        ]
    ];
    const bins = 17, fields = new Float32Array(33 * bins * 3);
    const clamp = (x)=>Math.max(0, Math.min(1, x));
    const coat = (x, y)=>ramp(583, 594, x) * ramp(610, 597, x) * ramp(332, 379, y) * ramp(427, 399, y);
    for (const [key, [a, b]] of Object.entries(info.ranges)){
        if (a < start || a >= end) continue;
        const id = Number(key.slice(3)), extra = key.startsWith('lon'), fine = key.startsWith('con'), join = key.startsWith('noi');
        const front = key === 'tocTruoc' || extra && id >= 12;
        for(let k = a; k < b; k++){
            const x = v[k * 16] * 1024, y = v[k * 16 + 1] * 1536;
            let amp = 0, t = 0, i = 0;
            if (fine) {
                i = id + 15;
                const horizontal = [
                    0,
                    1,
                    2,
                    3,
                    13,
                    16
                ].includes(id), axis = horizontal ? 0 : 1;
                t = clamp((v[k * 16 + axis] - v[a * 16 + axis]) / (v[(b - 1) * 16 + axis] - v[a * 16 + axis]));
                amp = (id < 5 ? 4.2 : id < 13 ? 2.4 : 6.6) * (.76 + .09 * (id % 6)) * t * (1.4 - .4 * t);
                if (id >= 5 && id < 13) amp *= ramp(0, .45, t);
            } else if (front) {
                i = extra ? id : 12;
                t = clamp((y - 415) / 113);
                amp = 14.7 * ramp(425, 477, y) * ramp(518, 477, y);
                if (extra) amp *= [
                    .96,
                    1.05,
                    1.17
                ][id - 12];
            } else if (x < 624) {
                const outer = ramp(580, 572, x) * ramp(364, 395, y);
                const inner = coat(x, y);
                const fringe = ramp(593, 600, x) * ramp(610, 600, x) * ramp(333, 365, y) * ramp(402, 376, y);
                i = extra ? id : x < 579 ? 3 : 1;
                amp = (outer * 4.9 + inner * 4.2 + fringe * 1.55) * ramp(335, 388, y) ** .6;
                amp *= ramp(450, 421, y);
                amp *= 1 - arc(x, 566, 576, 590, 596) * arc(y, 339, 345, 375, 383);
                amp *= 1 - arc(x, 566, 576, 584, 591) * arc(y, 372, 379, 417, 423);
                t = clamp((y - 333) / 108);
                if (extra) amp *= [
                    1.1,
                    .96,
                    1.11,
                    1.14,
                    .94
                ][id];
                if (join) {
                    const first = info.ranges['toc' + id][0];
                    let stride = 1;
                    while(v[(first + stride) * 16 + 1] === v[first * 16 + 1])stride++;
                    let near = first;
                    for(let j = first; j < first + stride; j++)if (Math.abs(x - v[j * 16] * 1024) < .001) near = j;
                    const q = (y - v[first * 16 + 1] * 1536) / ((v[(first + stride) * 16 + 1] - v[first * 16 + 1]) * 1536);
                    const w = ramp(-4, 0, q);
                    amp = (3 + 1.8 * (id % 3) * .5) * ramp(380, 420, y) * (1 - w);
                    if (w) seams.push(k, near, near + stride, q, w);
                }
            } else {
                const line = 338 + .23 * (x - 642) + .005 * (x - 642) ** 2;
                const temple = ramp(625, 665, x) * ramp(318, 325, y) * ramp(line + 6, line - 1, y) * ramp(689, 676, x);
                const wave = ramp(652, 687, x) * ramp(334 + .53 * (x - 660), 344 + .53 * (x - 660), y) * ramp(375 + .68 * (x - 680), 365 + .68 * (x - 680), y);
                const side = ramp(690, 707, x) * ramp(350, 390, y);
                const tip = ramp(698, 735, x) * ramp(382, 448, y);
                const low = ramp(688, 712, x) * ramp(393, 456, y) * ramp(489, 450, y);
                amp = Math.max(temple * 2.3, wave * 4.3, side * 4.65 + Math.max(tip * 7.2, low * 6.1));
                amp *= 1 - arc(x, 665, 670, 696, 701) * arc(y, 308, 316, 340, 345);
                amp *= 1 - ramp(683, 687, x) * ramp(704, 693, x) * ramp(347, 339, y);
                amp *= 1 - ramp(691, 684, x) * ramp(366, 378, y);
                amp *= 1 - ramp(680, 672, x) * ramp(346, 354, y);
                amp *= 1 - ramp(457, 480, y) * ramp(746, 725, x);
                i = extra ? id : 9;
                t = clamp(((x - 625) * .53 + (y - 328) * .78) / 151);
                if (extra) amp *= [
                    1.03,
                    .97,
                    1.12,
                    .94,
                    1.09,
                    1.14,
                    .93
                ][id - 5];
            }
            if (amp > 0) {
                const f = t * (bins - 1), j = Math.min(bins - 2, Math.floor(f));
                const [dx, dy] = fine ? id < 4 ? [
                    .55,
                    .96
                ] : id < 13 ? [
                    1,
                    .18
                ] : [
                    .63,
                    .92
                ] : axes[i];
                data.push(4 * k, 3 * (i * bins + j), f - j, amp * dx, amp * dy, Math.min(1, amp / 3) * (fine ? .2 : 1));
            }
        }
    }
    const d = Float32Array.from(data), seam = Float32Array.from(seams);
    const ids = Array.from(new Set(Array.from(seam).filter((_, i)=>i % 5 === 1 || i % 5 === 2)));
    const saved = new Float32Array(ids.length * 16);
    for(let i = 0; i < ids.length; i++)saved.set(v.subarray(16 * ids[i], 16 * ids[i] + 16), 16 * i);
    for(let i = 0; i < seam.length; i += 5)for(let j = 1; j < 3; j++)seam[i + j] = ids.indexOf(seam[i + j]);
    v = saved;
    function update(t, alpha, m, silk) {
        hair.fill(0, 4 * start, 4 * end);
        const lean = (u)=>{
            const { i, x } = phrase(u, [
                10.72,
                12.47,
                9.44,
                13.22,
                11.43,
                12.02
            ], 3.03);
            return balance(u) + 3.42 * Math.tanh((1.94 * balance(u - .3) + (i % 2 === 0 ? 1 : -1) * 4.96 * arc(x, .08, 1.23, 1.47, 3.08) - .22 * sin(1.34 * u)) / 2.66);
        };
        const inertia = (lean(t) - lean(t - .21)) * .093;
        for(let i = 0, k = 0; i < 33; i++)for(let j = 0; j < bins; j++){
            const f = j / (bins - 1), u = t - .024 * (i * 7 % 9) - f * (.19 + .014 * (i % 6));
            const g = cloth.wind(u), n = cloth.noise(u * (1.22 + .073 * (i % 7)) + i * 4.72);
            const lift = g - cloth.wind(u - .34);
            const force = .77 - 1.63 * g - .19 * lift + (i < 15 ? .18 : .32) * n + inertia;
            fields[k++] = force * alpha;
            fields[k++] = (force + .16 * cloth.noise(1.9 * u + i * 7.2)) * alpha;
            fields[k++] = (.46 * force + .38 * lift + .21 * n) * alpha;
        }
        for(let j = 0; j < d.length; j += 6){
            const o = d[j], k = d[j + 1], f = d[j + 2];
            hair[o] = d[j + 3] * (fields[k] + f * (fields[k + 3] - fields[k]));
            hair[o + 1] = d[j + 4] * (fields[k + 1] + f * (fields[k + 4] - fields[k + 1]));
            hair[o + 2] = d[j + 5] * (fields[k + 2] + f * (fields[k + 5] - fields[k + 2]));
            hair[o + 3] = d[j + 5] * alpha;
        }
        function delta(k, h) {
            const o = k * 16, x = v[o] * 1024, y = v[o + 1] * 1536;
            const f = v[o + 13] * 24, j = Math.min(23, Math.floor(f)), l = (v[o + 12] - 1) * 100 + j * 4;
            const base = m[30 + h] * x + m[32 + h] * y + m[34 + h];
            const z = silk[l + 2] + (f - j) * (silk[l + 6] - silk[l + 2]);
            return ((h ? y : x) - base + silk[l + h] + (f - j) * (silk[l + 4 + h] - silk[l + h]) + (h ? 3.2 : 1.9) * z * v[o + 14]) * v[o + 15];
        }
        for(let j = 0; j < seam.length; j += 5){
            const o = 4 * seam[j], q = seam[j + 3], w = seam[j + 4];
            for(let h = 0; h < 2; h++)hair[o + h] += w * ((1 - q) * delta(seam[j + 1], h) + q * delta(seam[j + 2], h));
        }
        return hair;
    }
    return {
        update,
        bytes: saved.byteLength + hair.byteLength + d.byteLength + seam.byteLength + fields.byteLength,
        start,
        end
    };
}

export function actor(info, vertices) {
    const m = new Float32Array(info.bones * 6), p = info.anchors.map(([x, y])=>[
            x * 1024,
            y * 1536
        ]);
    function bone(b, [x, y], [u, v], angle) {
        const c = cos(angle), s = sin(angle), j = 6 * b;
        m[j] = c;
        m[j + 1] = s;
        m[j + 2] = -s;
        m[j + 3] = c;
        m[j + 4] = u - x * c + y * s;
        m[j + 5] = v - x * s - y * c;
    }
    const angle = (b)=>atan2(m[6 * b + 1], m[6 * b]);
    function child(id, parent, a) {
        bone(id, p[id], point(m, parent, ...p[id]), a + angle(parent));
    }
    function body(t, reduced) {
        const f = reduced ? 0 : 1, { u } = phrase(t, breaths, -.56);
        const air = arc(u, 0, .4, .434, 1) * (reduced ? .49 : 1);
        const lean = f * balance(t), hip = -1.6 * f * balance(t + .16), wind = breeze(t);
        const { i, x } = phrase(t, [
            10.72,
            12.47,
            9.44,
            13.22,
            11.43,
            12.02
        ], 3.03);
        const nod = arc(x, .08, 1.23, 1.47, 3.08), sign = i % 2 === 0 ? 1 : -1;
        const head = f * (1.94 * balance(t - .3) + sign * 4.96 * nod - .22 * sin(1.34 * t));
        const turn = 3.42 * Math.tanh(head / 2.66);
        const shift = f * sign * 2.96 * nod;
        bone(0, p[0], p[0], 0);
        bone(1, p[1], [
            671 + hip,
            708
        ], -lean * .21 * rad);
        bone(2, p[2], [
            671 + hip,
            708
        ], lean * rad);
        bone(3, p[2], [
            671 + hip,
            708 - 3 * air
        ], lean * rad);
        child(4, 3, .4 * turn * rad);
        const n = point(m, 4, ...p[5]);
        n[1] += shift;
        bone(5, p[5], n, rad * (lean + turn));
        child(18, 3, -.003 * air);
        child(19, 3, .003 * air);
        m[18 * 6 + 4] -= 1.19 * air;
        m[19 * 6 + 4] += 1.19 * air;
        const arm = (d)=>f * (1.58 * balance(t - d) + .41 * sin(1.77 * (t - d) + .36 * sin(.93 * t)));
        child(7, 3, rad * (-.53 * arm(.14)));
        child(8, 7, rad * (1.23 * arm(.34) + f * 1.04 * wind));
        const umbrella = f * 1.8 * Math.tanh((1.28 * balance(t - .53) - .64 * wind + .12 * sin(t * 1.45)) / 1.23);
        bone(9, p[9], point(m, 8, ...p[9]), umbrella * rad);
        bone(6, p[6], point(m, 9, ...p[6]), umbrella * rad);
        child(39, 6, rad * f * 1.04 * breeze(t - .23));
        child(10, 3, rad * 1.58 * arm(.18));
        child(11, 10, -rad * 1.57 * arm(.43));
        child(12, 11, rad * 1.77 * arm(.72));
        for(let j = 0; j < 5; j++){
            const a = t - .13 * j;
            child(13 + j, 12, rad * f * (j === 0 ? -.36 : 1) * (2.22 * balance(a - .83) + 1.2 * sin(2.16 * a + .4 * sin(a))));
        }
        return {
            air,
            lean,
            turn,
            umbrella,
            wind,
            shift
        };
    }
    const cloth = windRig(info, m), locks = nearHair(info, vertices, cloth);
    const swing = new Float64Array(19), speed = swing.slice(), last = swing.slice(), prior = swing.slice();
    const lights = new Float32Array(17), dt = 1 / 120;
    let frame = -Infinity, was = false;
    function step(at, init) {
        body(at, false);
        cloth.step(at, init);
        for(let j = 0; j < 19; j++){
            const [parent, length] = info.hang[j], id = 20 + j;
            const pos = point(m, parent, ...p[id])[0], len = length * 1536;
            if (init) {
                last[j] = prior[j] = pos;
                swing[j] = speed[j] = 0;
            }
            const acceleration = (pos - 2 * last[j] + prior[j]) / (dt * dt);
            prior[j] = last[j];
            last[j] = pos;
            const gravity = 5420 / len, drag = j < 15 ? 2.06 : 2.7;
            const wind = breeze(at - .043 * (j % 5)) * (j < 15 ? 228 : 115);
            speed[j] += dt * ((acceleration + wind) / len - gravity * sin(swing[j]) - drag * speed[j]);
            swing[j] += dt * speed[j];
        }
    }
    function pose(t, reduce = false, rest = false) {
        const reduced = false;
        const target = Math.floor(t / dt);
        if (!reduced) {
            if (was || target < frame || target - frame > 120) {
                frame = target - 360;
                step(frame * dt, true);
            }
            while(frame < target)step(++frame * dt, false);
        }
        was = reduced;
        const state = body(t, reduced);
        for(let j = 0; j < 19; j++){
            const [parent] = info.hang[j], id = 20 + j;
            const theta = reduced ? 0 : swing[j] + speed[j] * (t - frame * dt);
            bone(id, p[id], point(m, parent, ...p[id]), theta);
            if (j < 17) {
                const phase = sin(t * (1.36 + .053 * j) + j * 2.41 + theta * 6);
                lights[j] = reduced ? 0 : Math.pow(Math.max(0, phase), 140) * Math.min(1, .18 + Math.abs(speed[j]) * 8);
            }
        }
        for(let i = 0; i < info.paths.length; i++){
            const [x, y, u, v, id, lag, dx, dy] = info.paths[i];
            const root = [
                x * 1024,
                y * 1536
            ], origin = point(m, id, ...root);
            for(let j = 0; j <= 12; j++){
                const q = j / 12, a = t - lag * q, amp = q * q * (1.65 - .65 * q) * (reduced ? .16 : 1);
                const gust = amp * (breeze(a) + .069 * sin(3.76 * a + i) + .05 * sin(1.97 * a + .3 * i));
                const follow = angle(id) * (1 - q) ** 3;
                const mid = [
                    root[0] + (u - x) * 1024 * q,
                    root[1] + (v - y) * 1536 * q
                ];
                const carry = 1 - .6 * q * q;
                const tip = [
                    mid[0] + (origin[0] - root[0]) * carry + dx * 1024 * gust,
                    mid[1] + (origin[1] - root[1]) * carry + dy * 1536 * gust
                ];
                tip[0] -= (mid[1] - root[1]) * follow;
                tip[1] += (mid[0] - root[0]) * follow;
                bone(40 + i * 13 + j, mid, tip, follow);
            }
        }
        const blink = reduced ? 0 : arc(phrase(t, [
            10.54,
            12.25,
            8.86,
            13.12,
            9.32
        ], 4.19).x, 0, .085, .117, .248);
        const alpha = rest ? 0 : reduce ? .25 : 1;
        const silk = cloth.output(alpha, t - frame * dt);
        if (alpha < 1) {
            for(let i = 0; i < m.length; i++){
                const v = i % 6 === 0 || i % 6 === 3 ? 1 : 0;
                m[i] = v + alpha * (m[i] - v);
            }
            for(let i = 0; i < lights.length; i++)lights[i] *= alpha;
        }
        return {
            hair: locks.update(t, alpha, m, silk),
            ...state,
            blink: blink * alpha,
            m,
            lights,
            silk,
            alpha
        };
    }
    return Object.assign(pose, { locks });
}
const vertex = (n)=>`#version 300 es
layout(location=4) in vec4 drift;
out vec2 glow;
layout(location=0) in vec4 rest;
layout(location=1) in vec4 ids;
layout(location=2) in vec4 weights;
layout(location=3) in vec4 track;
uniform highp sampler2D silk;
out vec3 sheen;
out vec2 threadUV;
uniform float amount;
uniform mat3x2 bones[${n}];
uniform vec4 box;
uniform vec3 gems[17];
out vec2 uv;
out vec2 local;
flat out vec3 gem;
flat out int part;
void main(){
  mat3x2 m=bones[int(ids.x)]*weights.x+bones[int(ids.y)]*weights.y+
           bones[int(ids.z)]*weights.z+bones[int(ids.w)]*weights.w;
  local=rest.xy*vec2(1024.,1536.);
  vec2 q=m*vec3(local,1.);
  sheen=vec3(0.);
  threadUV=vec2(0.);
  if(track.x>0.){
    int i=int(track.x)-1;
    float f=24.*track.y;
    int j=min(int(f),23);
    vec4 d=mix(texelFetch(silk,ivec2(j,i),0),texelFetch(silk,ivec2(j+1,i),0),f-float(j));
    float side=track.z;
    vec2 extra=vec2(0.);
    if(abs(side)>1.4){
      threadUV=vec2(sign(side),1.+amount);
      extra=vec2(4.,8.)*sin(17.*abs(side)+f*.285)*d.z;
    }else{
      float twist=d.z*side;
      extra=i==13?vec2(4.*twist,side*(40.*d.z+12.*d.w)):
       i<13?vec2(1.9,3.2)*twist:i<19?vec2(6.,10.)*twist:vec2(3.,2.)*twist;
      sheen=vec3(d.z,d.w,side)*track.w;
      if(i<13)sheen*=.33;
    }
    q=mix(q,local+d.xy+extra,track.w);
  }
  // Cờ ở đỉnh, dùng kênh trống ngoài sợi. Viền trời không đi vào chỗ ráp.
  if(threadUV.y==0. && rest.z>=0.){
    bool arm=track.x==23. || track.x==24.;
    bool body=track.x==0. && (ids.x<=5. || ids.x==18. || ids.x==19.);
    if(ids.x==6. || ids.x==39.){
      // Bàn tay ôm cán dù, cổ tay nằm trên cổ tay áo.
      threadUV.y=-smoothstep(516.,531.,local.y)*(1.-smoothstep(591.,608.,local.y));
    }
    if(arm || body){
      float join=(1.-smoothstep(546.,570.,local.y))*smoothstep(392.,414.,local.y)
        *smoothstep(585.,600.,local.x)*(1.-smoothstep(761.,777.,local.x));
      threadUV.x=join;
      threadUV.y=-max(join,arm ? 1.-smoothstep(553.,568.,local.y) : 0.);
    }
  }
  q+=drift.xy;
  glow=drift.zw;
  gl_Position=vec4((box.xy+q*box.zw)*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=rest.zw;
  part=int(ids.x);
  gem=part>=20&&part<37?gems[part-20]:vec3(0.);
}`;
const frag = `#version 300 es
precision highp float;
uniform sampler2D figures;
uniform sampler2D locks;
in vec2 glow;
uniform float blink;
uniform vec2 pixel;
in vec2 uv;
in vec2 local;
flat in vec3 gem;
flat in int part;
in vec3 sheen;
in vec2 threadUV;
uniform vec3 strand[5];
out vec4 color;
// Lọn và sợi dùng hoành độ âm để chọn ảnh riêng.
vec4 layer(vec2 coord){
 return uv.x<0.?texture(locks,vec2(-coord.x,coord.y)):texture(figures,coord);
}
void main(){

 if(threadUV.y>=1.){
   float fade=sin(3.141593*uv.x)*(.235+.15*uv.y)*(threadUV.y-1.)*(1.-smoothstep(.0,.98,abs(threadUV.x)));
   color=vec4(strand[int(uv.y*5.+.1)],1.)*fade;return;
 }
 color=layer(uv);
 if(glow.y>0.){
   float band=cos(.163*local.y-.068*local.x+glow.x*2.9);
   color.rgb=min(vec3(color.a),color.rgb*(1.+.105*glow.x+.052*band*glow.y));
 }
 // Màu đã nhân alpha. Giữ màu tranh ở da nối, chỉ hắt sáng trên biên ngoài.
 color.rgb*=mix(vec3(.955,.986,1.),vec3(1.),threadUV.x);
 if(threadUV.y>-.999){
   float moon=max(0.,color.a-layer(uv-vec2(pixel.x*2.,0.)).a);
   float lamp=max(0.,color.a-layer(uv+vec2(pixel.x*2.,0.)).a);
   color.rgb=min(vec3(color.a),color.rgb+(1.+threadUV.y)*
      (vec3(.025,.097,.19)*moon+vec3(.18,.082,.02)*lamp));
 }
 if(sheen.x!=0. || sheen.y!=0.){
   float crease=sin(.023*local.x+.034*local.y+2.4*sheen.y+sheen.z*2.);
   float shine=smoothstep(.48,.94,color.r)*smoothstep(.03,.63,sheen.x)*(.45+.55*smoothstep(.17,.95,crease));
   float tilt=clamp(1.+.12*sheen.x*(.65+crease)+.072*sheen.y*sheen.z+.12*shine,.85,1.2);
   color.rgb=min(vec3(color.a),color.rgb*tilt);
 }

 if(part==5 && uv.x>=0. && blink>0.){
   vec2 p=local.x<641.?local-vec2(625.,385.):local-vec2(659.6,369.6);
   float x=p.x/10.4;
   float h=max(0.,1.-x*x);
   float y=p.y+.36*p.x;
   float rise=-3.6*h,fall=3.55*h;
   if(abs(x)<1. && y>-10. && y<fall+2.){
     float line=mix(rise,fall-.55,blink);
     float offset=(line-rise)*smoothstep(-10.,line,y);
     float lid=1.-smoothstep(line+.05,line+1.25,y);
     vec4 skin=texture(figures,uv-vec2(0.,pixel.y*offset));
     color=mix(color,skin,lid*smoothstep(0.,.3,h));
   }
 }
 if(gem.z>0.){
   vec2 d=local-gem.xy;
   float hot=smoothstep(.28,.78,color.r);
   color.rgb=min(vec3(color.a),color.rgb*(1.+gem.z*hot*1.38*exp(-dot(d,d)/21.)));
 }
}`;
export async function princessStage(gl, base) {
    const get = async (name)=>{
        const r = await fetch(new URL(name, base));
        if (!r.ok) throw Error(name + ' ' + r.status);
        return r;
    };
    const info = await (await get('luoi.json')).json();
    const raw = await (await get('luoi.bin')).arrayBuffer(), size = info.vertices * 64;
    const pose = actor(info, new Float32Array(raw, 0, size / 4)), program = gl.createProgram();
    for (const [kind, src] of [
        [
            gl.VERTEX_SHADER,
            vertex(info.bones)
        ],
        [
            gl.FRAGMENT_SHADER,
            frag
        ]
    ]){
        const sh = gl.createShader(kind);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(program, sh);
        gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    const loc = (name)=>gl.getUniformLocation(program, name);
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(raw, 0, size), gl.STATIC_DRAW);
    for(let i = 0; i < 4; i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, 16 * i);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(raw, size), gl.STATIC_DRAW);
    const hb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, hb);
    gl.bufferData(gl.ARRAY_BUFFER, info.vertices * 16, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 16, 0);
    gl.bindVertexArray(null);
    const textures = [], texels = [];
    async function texture(name) {
        const im = await createImageBitmap(await (await get(name)).blob(), {
            premultiplyAlpha: 'premultiply',
            colorSpaceConversion: 'none'
        });
        const tex = gl.createTexture();
        textures.push(tex);
        texels.push(im.width * im.height);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        im.close();
    }
    await texture('lop.png');
    await texture('mai.png');
    const plate = (await (await get('lop.json')).json()).dau[0];
    gl.useProgram(program);
    gl.uniform1i(loc('figures'), 0);
    gl.uniform1i(loc('locks'), 3);
    gl.uniform2f(loc('pixel'), plate[6] / plate[2] / 1024, plate[7] / plate[3] / 1536);
    const fabric = gl.createTexture(), rows = Object.keys(info.ribbons).length;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, fabric);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, info.N + 1, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.uniform1i(loc('silk'), 2);
    gl.uniform3fv(loc('strand'), new Float32Array([
        0.5882,
        0.4039,
        0.3686,
        0.5686,
        0.4078,
        0.3608,
        0.4,
        0.3098,
        0.298,
        0.3294,
        0.251,
        0.2353,
        0.1608,
        0.149,
        0.1765
    ]));
    const amount = loc('amount');
    const bones = loc('bones'), box = loc('box'), blink = loc('blink'), gems = loc('gems');
    const glints = new Float32Array(51);
    for(let i = 0; i < 17; i++){
        glints[3 * i] = info.hang[i][2] * 1024 - 1.6;
        glints[3 * i + 1] = info.hang[i][3] * 1536 - 1;
    }
    const bytes = raw.byteLength + pose.locks.bytes + info.vertices * 16 + 4 * (texels[0] + texels[1] + info.bones * 6 + 51 + rows * (info.N + 1) * 8 + 65536);
    function draw(t, { rect = [
        0,
        0,
        1,
        1
    ], rest = false, reduced = false } = {}) {
        const state = pose(t, reduced, rest);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, hb);
        const { start, end } = pose.locks;
        gl.bufferSubData(gl.ARRAY_BUFFER, start * 16, state.hair, start * 4, (end - start) * 4);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, textures[1]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[0]);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, fabric);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, info.N + 1, rows, gl.RGBA, gl.FLOAT, state.silk);
        gl.uniform1f(amount, state.alpha);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniformMatrix3x2fv(bones, false, state.m);
        gl.uniform4f(box, rect[0], rect[1], rect[2] / 1024, rect[3] / 1536);
        gl.uniform1f(blink, state.blink);
        for(let i = 0; i < 17; i++)glints[3 * i + 2] = state.lights[i];
        gl.uniform3fv(gems, glints);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawElements(gl.TRIANGLES, info.triangles * 3 - 6, gl.UNSIGNED_INT, 24);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
        return state;
    }
    function dispose() {
        gl.deleteTexture(fabric);
        textures.forEach((tex)=>gl.deleteTexture(tex));
        gl.deleteBuffer(hb);
        gl.deleteBuffer(vb);
        gl.deleteBuffer(ib);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
    }
    return {
        draw,
        dispose,
        bytes,
        texels,
        info
    };
}
