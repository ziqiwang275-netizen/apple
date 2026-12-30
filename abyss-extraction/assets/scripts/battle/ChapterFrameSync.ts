import { VERSION, game, sys } from 'cc';

// Creator 3.8.8 Web Pacer 用 floor((now - start) / period) 限帧。
// 60 Hz 下，16 / 17 ms 交替的回调可能被分到同一格，紧接着又跨过一格。
// 此处仅在已观察到该现象时把采样点移到格子中间，不接管 RAF、tick 或游戏计时。
type WebPacer388 = {
    _ccprivate$_startTime: number;
    _ccprivate$_frameTime: number;
    _ccprivate$_frameCount: number;
    _ccprivate$_isPlaying: boolean;
};

export function watchChapterFrames(): (() => void) | undefined {
    if (!sys.isBrowser || VERSION !== '3.8.8' || game.frameRate !== 60 ||
        typeof requestAnimationFrame !== 'function' || typeof cancelAnimationFrame !== 'function') return;
    // 没有公开的调度相位接口。引擎升级、字段不匹配、原生平台均沿用原调度。
    const owner = game as unknown as { _pacer?: WebPacer388 };
    const pacer = owner._pacer;
    const period = 1000 / 60;
    if (!pacer || pacer._ccprivate$_frameTime !== period ||
        !Number.isFinite(pacer._ccprivate$_startTime) || !Number.isFinite(pacer._ccprivate$_frameCount)) return;

    let lastStamp = 0, lastCount = -1, start = 0, samples = 0;
    let request = 0;
    const check = (stamp: number) => {
        if (owner._pacer !== pacer || pacer._ccprivate$_frameTime !== period) return;
        const elapsed = stamp - lastStamp;
        const count = pacer._ccprivate$_frameCount;
        // 排除高刷、低帧、切后台和恢复后的间断，不对真正的慢帧作补帧。
        if (!pacer._ccprivate$_isPlaying || elapsed < 13 || elapsed > 21 || count < lastCount) {
            start = stamp;
            samples = 0;
        } else if (++samples >= 6 && count === lastCount && Math.abs((stamp - start) / samples - period) < .65) {
            const phase = (performance.now() - pacer._ccprivate$_startTime) / period;
            const offset = phase - Math.floor(phase) - .5;
            if (Math.abs(offset) > .2) pacer._ccprivate$_startTime += offset * period;
            start = stamp;
            samples = 0;
        }
        lastStamp = stamp;
        lastCount = count;
        request = requestAnimationFrame(check);
    };
    request = requestAnimationFrame(check);
    return () => cancelAnimationFrame(request);
}
