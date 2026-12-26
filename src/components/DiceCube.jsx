import React, { useEffect, useRef, useState } from 'react';
import { sound } from '../utils/sound.js';
import { haptic } from '../utils/native.js';

const PIP_MAP = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Exact CSS 3D resting rotations that bring face 1..6 directly toward the viewer (+Z)
// Standard die opposite mapping: 1↔6, 2↔5, 3↔4
const TARGET_ANGLES = {
  1: { rx: 0, ry: 0, rz: 0 },
  2: { rx: -90, ry: 0, rz: 0 },
  3: { rx: 0, ry: -90, rz: 0 },
  4: { rx: 0, ry: 90, rz: 0 },
  5: { rx: 90, ry: 0, rz: 0 },
  6: { rx: 0, ry: 180, rz: 0 },
};

const FACES = [1, 2, 3, 4, 5, 6];

function clampFace(v) {
  return v >= 1 && v <= 6 ? v : 6;
}

function easeOutCubic(t) {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeOutQuint(t) {
  const u = 1 - t;
  return 1 - u * u * u * u * u;
}

// Compute the nearest angle >= minValue that is congruent to target mod 360
function nextForwardAngle(current, targetMod, extraTurns) {
  const normCurrent = current % 360;
  let delta = ((targetMod - normCurrent) % 360 + 360) % 360;
  if (delta < 90) delta += 360;
  return current + extraTurns * 360 + delta;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function triggerHaptic(pattern) {
  // Route through the native bridge first (real device haptics on Android).
  if (Array.isArray(pattern)) {
    haptic(pattern.length > 1 ? 'heavy' : 'medium');
  } else {
    haptic('light');
  }
}

export function DiceCube({
  value = 6,
  rolling = false,
  rollTarget = null,
  rollNonce = 0,
  canRoll = false,
  dimmed = false,
  onClick,
  onLand,
  label = 'Roll dice',
  skin = 'ivory',
}) {
  const cubeRef = useRef(null);
  const shadowRef = useRef(null);
  const rafRef = useRef(null);
  const onLandRef = useRef(onLand);
  onLandRef.current = onLand;

  // Live 3D state kept outside React renders for silky 60/120fps physics
  const poseRef = useRef({
    rx: TARGET_ANGLES[clampFace(value)].rx,
    ry: TARGET_ANGLES[clampFace(value)].ry,
    rz: 0,
  });
  const phaseRef = useRef('idle'); // 'idle' | 'waiting' | 'settling'
  const settleNonceRef = useRef(-1);
  const spinVelRef = useRef({ vx: 720, vy: 940, vz: 320 });
  const waitingStartRef = useRef(0);
  const waitingTimeRef = useRef(0);
  const lastFrameRef = useRef(0);
  const settleDataRef = useRef(null);

  const [showSixBurst, setShowSixBurst] = useState(false);
  const [settledFace, setSettledFace] = useState(() => clampFace(value));
  const [isVisuallyRolling, setIsVisuallyRolling] = useState(false);

  const applyTransform = (rx, ry, rz, liftY, scaleX, scaleY, scaleZ, shadowScale, shadowOpacity) => {
    const cube = cubeRef.current;
    const shadow = shadowRef.current;
    if (cube) {
      cube.style.transform =
        `translate3d(0, ${liftY.toFixed(2)}px, 0) ` +
        `scale3d(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}, ${scaleZ.toFixed(3)}) ` +
        `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    }
    if (shadow) {
      shadow.style.transform = `translate(-50%, 0) scale(${shadowScale.toFixed(3)})`;
      shadow.style.opacity = shadowOpacity.toFixed(3);
    }
  };

  // Stop any running animation frame loop safely
  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  // Keep resting orientation synced when completely idle
  useEffect(() => {
    const cleanVal = clampFace(value);
    if (!rolling && phaseRef.current === 'idle') {
      const target = TARGET_ANGLES[cleanVal];
      poseRef.current = { rx: target.rx, ry: target.ry, rz: 0 };
      setSettledFace(cleanVal);
      setIsVisuallyRolling(false);
      applyTransform(target.rx, target.ry, 0, 0, 1, 1, 1, 1, 0.38);
    }
  }, [value, rolling]);

  // Physics loop driver
  useEffect(() => {
    if (!rolling) {
      stopLoop();
      phaseRef.current = 'idle';
      setIsVisuallyRolling(false);
      const cleanVal = clampFace(value);
      const target = TARGET_ANGLES[cleanVal];
      poseRef.current = { rx: target.rx, ry: target.ry, rz: 0 };
      setSettledFace(cleanVal);
      applyTransform(target.rx, target.ry, 0, 0, 1, 1, 1, 1, 0.38);
      return undefined;
    }

    const validTarget = rollTarget >= 1 && rollTarget <= 6 ? rollTarget : null;
    const reduced = prefersReducedMotion();

    // Randomize spin direction per throw so no two rolls look identical
    const pickSpinVelocities = () => {
      const dirX = Math.random() < 0.5 ? -1 : 1;
      const dirY = Math.random() < 0.5 ? -1 : 1;
      const dirZ = Math.random() < 0.5 ? -1 : 1;
      return {
        vx: dirX * (640 + Math.random() * 260),
        vy: dirY * (780 + Math.random() * 320),
        vz: dirZ * (220 + Math.random() * 190),
      };
    };

    const startWaiting = () => {
      stopLoop();
      phaseRef.current = 'waiting';
      setIsVisuallyRolling(true);
      setShowSixBurst(false);
      spinVelRef.current = pickSpinVelocities();
      waitingStartRef.current = performance.now();
      lastFrameRef.current = waitingStartRef.current;

      const tickWait = (now) => {
        if (phaseRef.current !== 'waiting') return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
        lastFrameRef.current = now;
        const elapsed = (now - waitingStartRef.current) / 1000;
        waitingTimeRef.current = elapsed;

        const vel = spinVelRef.current;
        poseRef.current.rx += vel.vx * dt;
        poseRef.current.ry += vel.vy * dt;
        poseRef.current.rz += vel.vz * dt;

        // Smooth lift & hovering tumble while waiting for authoritative roll result
        const liftProgress = Math.min(1, elapsed / 0.14);
        const bob = Math.sin(elapsed * 11) * 3.2;
        const liftY = reduced ? 0 : -(18 * easeOutCubic(liftProgress) + bob);
        const scale = reduced ? 1 : 1 + 0.2 * easeOutCubic(liftProgress);
        const shadowScale = reduced ? 1 : Math.max(0.54, 1 - 0.36 * liftProgress - bob * 0.015);
        const shadowOpacity = reduced ? 0.38 : Math.max(0.16, 0.38 - 0.18 * liftProgress);

        applyTransform(
          poseRef.current.rx,
          poseRef.current.ry,
          poseRef.current.rz,
          liftY,
          scale,
          scale,
          scale,
          shadowScale,
          shadowOpacity
        );

        rafRef.current = requestAnimationFrame(tickWait);
      };

      rafRef.current = requestAnimationFrame(tickWait);
    };

    const startSettling = (targetFace, fromWaiting) => {
      stopLoop();
      phaseRef.current = 'settling';
      settleNonceRef.current = rollNonce;
      setIsVisuallyRolling(true);
      setShowSixBurst(false);

      const target = TARGET_ANGLES[targetFace];
      const startPose = { ...poseRef.current };

      const dirX = Math.random() < 0.5 ? -1 : 1;
      const dirY = Math.random() < 0.5 ? -1 : 1;
      const extraX = reduced ? 1 : fromWaiting ? 1 : 2;
      const extraY = reduced ? 1 : fromWaiting ? 1 : 2;

      const endRx =
        dirX > 0
          ? nextForwardAngle(startPose.rx, target.rx, extraX)
          : -nextForwardAngle(-startPose.rx, -target.rx, extraX);
      const endRy =
        dirY > 0
          ? nextForwardAngle(startPose.ry, target.ry, extraY)
          : -nextForwardAngle(-startPose.ry, -target.ry, extraY);

      const endRz =
        Math.round(startPose.rz / 360) * 360 +
        (fromWaiting ? 0 : (Math.random() < 0.5 ? 1 : -1) * 360);

      const durationMs = reduced ? 320 : fromWaiting ? 820 : 1080;
      const wobbleSign = Math.random() < 0.5 ? 1 : -1;
      const lateralThrow = fromWaiting ? 0 : (Math.random() - 0.5) * 8;

      settleDataRef.current = {
        startTime: performance.now(),
        durationMs,
        fromWaiting,
        startPose,
        endRx,
        endRy,
        endRz,
        targetFace,
        wobbleSign,
        lateralThrow,
        bounced1: false,
        bounced2: false,
      };

      const tickSettle = (now) => {
        const d = settleDataRef.current;
        if (!d || phaseRef.current !== 'settling') return;
        const p = Math.min(1, (now - d.startTime) / d.durationMs);

        // Rotation curve: energetic spin slowing smoothly into exact face by p=0.84,
        // with a crisp micro-wobble settle from 0.84..1.0
        let rx;
        let ry;
        let rz;
        if (p < 0.84) {
          const rp = p / 0.84;
          const eased = easeOutQuint(rp);
          rx = d.startPose.rx + (d.endRx - d.startPose.rx) * eased;
          ry = d.startPose.ry + (d.endRy - d.startPose.ry) * eased;
          rz = d.startPose.rz + (d.endRz - d.startPose.rz) * eased;
        } else {
          const wp = (p - 0.84) / 0.16;
          const damped = Math.sin(wp * Math.PI * 2) * (1 - wp);
          rx = d.endRx + damped * (reduced ? 0 : 7 * d.wobbleSign);
          ry = d.endRy - damped * (reduced ? 0 : 5 * d.wobbleSign);
          rz = d.endRz + damped * (reduced ? 0 : 4 * d.wobbleSign);
        }

        // Height / Ballistic Arc & Double Bounce
        let liftY = 0;
        let scaleX = 1;
        let scaleY = 1;
        let scaleZ = 1;
        let shadowScale = 1;
        let shadowOpacity = 0.38;

        if (!reduced) {
          if (!d.fromWaiting && p < 0.11) {
            // Brief tactile anticipation press before launch
            const ap = Math.sin((p / 0.11) * Math.PI);
            liftY = 2.5 * ap;
            scaleX = 1 + 0.08 * ap;
            scaleY = 1 - 0.1 * ap;
            scaleZ = 1 + 0.06 * ap;
            shadowScale = 1 + 0.08 * ap;
            shadowOpacity = 0.44;
          } else {
            const arcStart = d.fromWaiting ? 0 : 0.11;
            const mp = (p - arcStart) / (1 - arcStart);

            if (mp < 0.66) {
              // Main airborne arc
              const fp = mp / 0.66;
              const h = d.fromWaiting
                ? Math.cos(fp * Math.PI * 0.5) * 18 + Math.sin(fp * Math.PI) * 6
                : Math.sin(fp * Math.PI) * 24;
              liftY = -h;
              const boost = h / 24;
              scaleX = 1 + 0.24 * boost;
              scaleY = 1 + 0.24 * boost;
              scaleZ = 1 + 0.24 * boost;
              shadowScale = Math.max(0.52, 1 - 0.42 * boost);
              shadowOpacity = Math.max(0.14, 0.38 - 0.22 * boost);
            } else if (mp < 0.86) {
              // First impact squash & rebound hop
              if (!d.bounced1) {
                d.bounced1 = true;
                sound.playDiceBounce(1.0);
              }
              const bp = (mp - 0.66) / 0.2;
              const h = Math.sin(bp * Math.PI) * 7.5;
              liftY = -h;
              const impact = bp < 0.22 ? Math.sin((bp / 0.22) * Math.PI) : 0;
              scaleX = 1 + 0.09 * impact;
              scaleY = 1 - 0.09 * impact;
              scaleZ = 1 + 0.06 * impact;
              shadowScale = 1 + 0.08 * impact - (h / 7.5) * 0.16;
              shadowOpacity = 0.44 - (h / 7.5) * 0.1;
            } else {
              // Second tiny settle bounce
              if (!d.bounced2) {
                d.bounced2 = true;
                sound.playDiceBounce(0.45);
              }
              const sp = (mp - 0.86) / 0.14;
              const h = Math.sin(sp * Math.PI) * 2.4;
              liftY = -h;
              const impact = sp < 0.3 ? Math.sin((sp / 0.3) * Math.PI) : 0;
              scaleX = 1 + 0.035 * impact;
              scaleY = 1 - 0.035 * impact;
              scaleZ = 1 + 0.025 * impact;
              shadowScale = 1 + 0.03 * impact - (h / 2.4) * 0.05;
              shadowOpacity = 0.4 - (h / 2.4) * 0.04;
            }
          }
        }

        // Subtle horizontal shift decaying to 0 during flight
        const driftX = reduced ? 0 : Math.sin(p * Math.PI) * (1 - p) * d.lateralThrow;

        poseRef.current = { rx, ry, rz };
        const cube = cubeRef.current;
        const shadow = shadowRef.current;
        if (cube) {
          cube.style.transform =
            `translate3d(${driftX.toFixed(2)}px, ${liftY.toFixed(2)}px, 0) ` +
            `scale3d(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}, ${scaleZ.toFixed(3)}) ` +
            `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        }
        if (shadow) {
          shadow.style.transform = `translate(calc(-50% + ${(driftX * 0.5).toFixed(2)}px), 0) scale(${shadowScale.toFixed(3)})`;
          shadow.style.opacity = shadowOpacity.toFixed(3);
        }

        if (p < 1) {
          rafRef.current = requestAnimationFrame(tickSettle);
          return;
        }

        // Exact final settle snap (mathematically identical to last frame)
        const finalTarget = TARGET_ANGLES[d.targetFace];
        poseRef.current = { rx: finalTarget.rx, ry: finalTarget.ry, rz: 0 };
        applyTransform(finalTarget.rx, finalTarget.ry, 0, 0, 1, 1, 1, 1, 0.38);
        phaseRef.current = 'idle';
        setSettledFace(d.targetFace);
        setIsVisuallyRolling(false);

        if (d.targetFace === 6) {
          setShowSixBurst(true);
          triggerHaptic([14, 28, 22]);
          setTimeout(() => setShowSixBurst(false), 650);
        } else {
          triggerHaptic(12);
        }

        onLandRef.current?.(d.targetFace);
      };

      rafRef.current = requestAnimationFrame(tickSettle);
    };

    if (validTarget === null) {
      if (phaseRef.current !== 'waiting') {
        startWaiting();
      }
    } else if (phaseRef.current !== 'settling' || settleNonceRef.current !== rollNonce) {
      const wasWaiting = phaseRef.current === 'waiting';
      startSettling(validTarget, wasWaiting);
    }

    return () => {
      // Keep RAF running when transitioning smoothly from waiting → settling via same effect dep update;
      // actual cleanup handled on unmount or when rolling becomes false.
    };
  }, [rolling, rollTarget, rollNonce, value]);

  // Cleanup RAF on unmount
  useEffect(() => () => stopLoop(), []);

  const ariaLabel = canRoll
    ? label
    : isVisuallyRolling || rolling
      ? 'Rolling dice'
      : `Dice showing ${settledFace}`;

  return (
    <button
      type="button"
      className={`dice-btn dice-skin-${skin} ${isVisuallyRolling || rolling ? 'rolling' : ''} ${canRoll ? 'can-roll' : ''} ${dimmed ? 'dimmed' : ''} ${showSixBurst ? 'six-landed' : ''}`}
      onClick={canRoll ? onClick : undefined}
      disabled={!canRoll}
      aria-label={ariaLabel}
      data-rolling={isVisuallyRolling || rolling ? 'true' : 'false'}
      data-value={isVisuallyRolling || rolling ? undefined : String(settledFace)}
      title={canRoll ? 'Click or press Space to roll' : undefined}
    >
      <span className="dice-stage" aria-hidden="true">
        {showSixBurst && <span className="dice-six-burst" />}
        <span ref={shadowRef} className="dice-shadow" />
        <span ref={cubeRef} className="dice-cube-3d">
          {/* Solid internal bevel core planes so zero gaps show at any 3D angle */}
          <span className="dice-core dice-core-xy" />
          <span className="dice-core dice-core-xz" />
          <span className="dice-core dice-core-yz" />

          {FACES.map((face) => {
            const pips = PIP_MAP[face];
            return (
              <span key={face} className={`dice-face-3d dice-face-${face}`}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((slot) =>
                  pips.includes(slot) ? (
                    <span
                      key={slot}
                      className={`dice-pip-3d ${face === 1 ? 'accent-red pip-large' : ''}`}
                    />
                  ) : (
                    <span key={slot} />
                  )
                )}
              </span>
            );
          })}
        </span>
      </span>
    </button>
  );
}
