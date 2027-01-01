// 戦闘指揮所のコンソールの映像。協同攻撃の見せ場の 1 枚目（coop.js の brief）で、席に着いた人の目で見せる。
// 球で目標を選ぶ → 照光ボタンを押す → 発射ボタンの覆いを開ける → 押す、までを手が動く。形も表示も架空の物。実在の装置の写しではない。
// 絵は、前もって描き出した連番。横長（m/con-l.bin）と縦長（m/con-p.bin）があり、画面の向きに合う方だけを読む（まとめ方は game/tools/console.py）。
// 1 つのファイルの中身：コマの数、コマごとの大きさ（どれも 4 バイトで、下の桁から）、その後に WebP をつないだ物。
// 動画の形にしないのは、音と動きの時刻をそろえるためと、動画を自動で流せない端末があるため
const Con = (() => {
  // 動きの時刻（秒）。映像を作り直したら、ここも合わせる。T は映像を見せる長さで、発射ボタンを押したら、すぐ次のカットへ移る
  const FPS = 24, HOOK = 1.2, LID = [1.9, 2.16], PUSH = 2.72, T = PUSH + .45, NEAR = 6;
  // B：横長（l）と縦長（p）。im は開いたコマ、job は開きかけ。now はいま出している方、at はそのコマの番号。miss は読めなかった回数
  const B = {}, miss = {}, side = a => a < 1 ? 'p' : 'l', ready = a => !!B[side(a)]?.ok; let now = null, at = -1, cv = null, g = null, tx = null, cue = 0, t0 = 0;
  // コマを 1 枚開く。開けなかったコマは空のままにして、前のコマを出し続ける
  const open = (q, i) => i >= q.n || i in q.im ? null : q.job[i] ||= createImageBitmap(q.cut(i)).catch(e => { console.warn(e); return null; }).then(m => { q.im[i] = m; delete q.job[i]; });
  // i 番から先を開く。開きかけは 4 枚まで（遅い端末で、もう過ぎたコマの順番待ちを作らないため）。閉じる時も、頭の 3 コマは次の回のために残す
  const ahead = (q, i) => { for (let k = i; k < i + NEAR && Object.keys(q.job).length < 4; k++) open(q, k); }, shut = (q, f) => { for (const k in q.im) if (k > 2 && f(+k)) { q.im[k]?.close(); delete q.im[k]; } };
  // 画面の向きに合う方を裏で読み、頭の 3 コマを開いておく。読めなければ、20 秒置いて、1 つの戦闘で 3 回まで読む
  function want(a = VW() / VH()) {
    const k = side(a); if (B[k]) return; const q = B[k] = { im: {}, job: {} };
    fetch(asset(`m/con-${k}.bin`)).then(r => { if (!r.ok) throw Error(`con-${k}：${r.status}`); return r.arrayBuffer(); }).then(b => {
      const d = new DataView(b), p = [4 + (q.n = d.getUint32(0, true)) * 4]; for (let i = 0; i < q.n; i++) p.push(p[i] + d.getUint32(4 + i * 4, true)); if (p[q.n] !== b.byteLength) throw Error(`con-${k}：長さが合わない`);
      q.cut = i => new Blob([new Uint8Array(b, p[i], p[i + 1] - p[i])], { type: 'image/webp' }); return Promise.all([0, 1, 2].map(i => open(q, i)));
    }).then(() => { if (!q.im[0]) throw Error(`con-${k}：1 コマ目を開けない`); q.ok = 1; }).catch(e => { console.warn(e); miss[k] = (miss[k] || 0) + 1; if (miss[k] < 3) setTimeout(() => { if (B[k] === q) delete B[k]; }, 2e4); });
  }
  // 次の戦闘では、3 回読めずにやめた方をまた読む（読み直しの途中の物は、そのまま待つ）
  const fresh = () => { for (const k in miss) { if (miss[k] > 2) delete B[k]; delete miss[k]; } };
  // 音：球、目標の選択、照光ボタン（押す・戻る）、覆い（指が掛かる・開き切る・跳ね返る）、発射ボタン
  const say = (...a) => () => Snd.play(...a), CUE = [[.05, say('tick', .35)], [.22, say('tick', .3)], [.4, say('tick', .3)], [.6, () => Snd.blip(1560, .06, .04)], [HOOK, () => { Snd.play('ok', .7); Snd.blip(980, .08, .035); }], [HOOK + .1, say('tick', .3)], [LID[0], say('tick', .4)], [LID[1], say('ok', .5)], [LID[1] + .07, say('tick', .4)], [PUSH, () => { Snd.play('ok', 1.1); Snd.play('clunk', .3); Snd.blip(540, .32, .05, 'square'); }]];
  function paint(m) {
    if (!cv || cv.width !== m.width || cv.height !== m.height) { cv = document.createElement('canvas'); cv.width = m.width; cv.height = m.height; g = cv.getContext('2d', { alpha: false }); tx?.dispose(); tx = new THREE.CanvasTexture(cv); tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; }
    g.drawImage(m, 0, 0); tx.needsUpdate = true;
  }
  const swap = q => { if (now && now !== q) shut(now, () => true); now = q; at = -1; };
  // 始まって t 秒の絵を返す。開くのが間に合わなければ前のコマのままにし、開いた所から追いつく
  function frame(a, t) {
    const fit = ready(a) ? B[side(a)] : null, i = Math.floor(t * FPS + .01), last = q => Math.min(q.n - 1, i); if (!fit) want(a);
    if (t < t0) { cue = 0; at = -1; if (fit) swap(fit); } t0 = t; // 次の回が始まった
    // 途中で画面の向きが変わったら、合う方で、いま出している番号より先のコマが開くまで、いまの方を続ける
    if (fit && fit !== now) { ahead(fit, i); if (!now || Object.keys(fit.im).some(k => k >= at && k <= i && fit.im[k])) swap(fit); } if (!now) return null; ahead(now, i);
    for (let k = last(now); k > at; k--) if (now.im[k]) { paint(now.im[k]); at = k; break; }
    shut(now, k => k < i - 2 || k > i + NEAR); // 描いてから閉じる。先に閉じると、遅れて開いたコマが一度も出ない
    while (cue < CUE.length && t >= CUE[cue][0]) CUE[cue++][1](); return tx;
  }
  return { want, fresh, ready, frame, T, FPS, get at() { return at; }, get wide() { return !!cv && cv.width > cv.height; } };
})();
