'use client';

import {
  GAME_CONFIG,
  type ChapterIntro,
  type ChapterSummary,
  type EndingView,
  type PlayState,
  type SceneView,
} from '@su-viet/shared';
import { BookOpen, Flag, Pause } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { AssetStore } from './asset-store';
import type { PlayBackend } from './backend';
import { ChoicePanel } from './choice';
import { Dialogue, SceneTitle } from './dialogue';
import {
  hasSeen,
  hasSeenGuide,
  loadSettings,
  markGuideSeen,
  markSeen,
  saveSettings,
  type Settings,
} from './memory';
import { GuideDialog, PauseDialog, SettingsDialog } from './menus';
import { ReportDialog } from './report-dialog';
import { ReliableSender, type Trouble } from './reliable';
import { flushRetries } from './retry-outbox';
import { SceneCanvas, type SceneCanvasProps } from './scene-canvas';
import {
  EndingScreen,
  ExitLabel,
  IntroScreen,
  LoadingScreen,
  MessageScreen,
  NoWebGLScreen,
  SummaryScreen,
} from './screens';
import { AmbientSound } from './sound';
import { SourceList } from './sources';
import { useLeaveGuard } from './use-leave-guard';
import { supportsWebGL } from './webgl';
import { RestartDialog } from '@/components/site/chapter-list';
import { LoginForm } from '@/components/site/login-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { toApiError, type ApiError } from '@/lib/api';

type Phase =
  | { name: 'opening' }
  | { name: 'no-webgl' }
  | { name: 'intro' }
  | { name: 'dialogue'; scene: SceneView }
  | { name: 'choice'; scene: SceneView; chosenId?: number }
  | { name: 'ending'; scene: SceneView; ending: EndingView; requestKey: string }
  | { name: 'summary'; summary: ChapterSummary }
  | { name: 'trial-end' }
  | { name: 'problem'; error: ApiError };

/** An answer whose result never arrived; it can be asked for again with the same key. */
interface FailedAnswer {
  scene: SceneView;
  optionId: number;
  requestKey: string;
  error: ApiError;
}

export interface GameProps {
  backend: PlayBackend;
  /** Email of the signed-in player, for logging in again after the session expired. */
  email?: string;
  onExit: () => void;
  /** Shown when the guest trial is over. */
  trialEnd?: React.ReactNode;
  /** Replaced in unit tests, where there is no WebGL. */
  Canvas?: ComponentType<SceneCanvasProps>;
  checkWebGL?: () => boolean;
}

export function Game(props: GameProps) {
  const { backend, onExit, Canvas = SceneCanvas, checkWebGL = supportsWebGL } = props;
  const [phase, setPhase] = useState<Phase>({ name: 'opening' });
  const [chapter, setChapter] = useState<ChapterIntro>();
  const [progress, setProgress] = useState(0);
  const [starting, setStarting] = useState(false);
  const [trouble, setTrouble] = useState<{ kind: Trouble; what: string }>();
  const [failedAnswer, setFailedAnswer] = useState<FailedAnswer>();
  const [notice, setNotice] = useState<string>();
  const [menu, setMenu] = useState<
    'pause' | 'guide' | 'settings' | 'sources' | 'leave' | 'report'
  >();
  const [restarting, setRestarting] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [lineIndex, setLineIndex] = useState(0);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [settingsSaved, setSettingsSaved] = useState(true);
  const [slow, setSlow] = useState<'unasked' | 'asking' | 'refused'>('unasked');
  const [store] = useState(() => new AssetStore());
  /** One answer at a time, even for clicks faster than React (US-14 AC3). */
  const answering = useRef(false);
  /** Ignores answers to requests made before the game was reopened or closed. */
  const generation = useRef(0);

  const sender = useMemo(
    () => new ReliableSender((kind, what) => setTrouble(kind ? { kind, what } : undefined)),
    [],
  );

  const enterScene = useCallback((scene: SceneView, atChoicePoint = false) => {
    setSceneReady(false);
    setLineIndex(0);
    setPhase(atChoicePoint ? { name: 'choice', scene } : { name: 'dialogue', scene });
  }, []);

  const showSummary = useCallback(async () => {
    const summary = await sender.send('tổng kết chương', () => backend.summary());
    setPhase({ name: 'summary', summary });
  }, [backend, sender]);

  const enter = useCallback(
    async (state: PlayState) => {
      if (state.contentUpdated) {
        setNotice('Chương đã được cập nhật nên bạn được đưa về điểm chọn hợp lệ gần nhất.');
      }
      if (state.scene) enterScene(state.scene, state.atChoicePoint);
      else await showSummary();
    },
    [enterScene, showSummary],
  );

  /** Opens the chapter where the player should be: intro, save point or summary. */
  const open = useCallback(async () => {
    generation.current += 1;
    const mine = generation.current;
    const isOld = () => mine !== generation.current;
    answering.current = false;
    setFailedAnswer(undefined);
    setNotice(undefined);
    setProgress(0);
    if (!checkWebGL()) return setPhase({ name: 'no-webgl' });
    setPhase({ name: 'opening' });
    try {
      const loaded = await backend.chapter();
      const status = await backend.status();
      if (isOld()) return;
      setChapter(loaded);
      if (status === 'completed') return await showSummary();
      // Everything is downloaded before the chapter counts as started (US-09 AC2).
      await store.load(loaded.preload, (part) => !isOld() && setProgress(part));
      if (isOld()) return;
      if (status === 'playing') return await enter(await backend.continue());
      if (loaded.intro) {
        const opening = loaded.preload[0] && (await store.scene(loaded.preload[0]));
        const picture = opening?.cover && (await store.pictureUrl(opening.cover));
        if (isOld()) return;
        setCover(picture);
        return setPhase({ name: 'intro' });
      }
      await enter(await backend.start());
    } catch (reason) {
      if (!isOld()) setPhase({ name: 'problem', error: toApiError(reason) });
    }
  }, [backend, checkWebGL, enter, showSummary, store]);

  useEffect(() => {
    void open();
    return () => {
      generation.current += 1;
    };
  }, [open]);

  useEffect(() => () => store.release(), [store]);

  // When the network returns, continue at once instead of waiting for the next attempt.
  useEffect(() => {
    const onOnline = () => {
      sender.resume();
      if (backend.userId !== null) void flushRetries(backend.userId);
    };
    onOnline();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [sender, backend.userId]);

  const start = async () => {
    setStarting(true);
    try {
      await enter(await backend.start());
    } catch (reason) {
      setPhase({ name: 'problem', error: toApiError(reason) });
    } finally {
      setStarting(false);
    }
  };

  const reachChoice = useCallback(
    (scene: SceneView) => {
      markSeen(backend.userId, scene.lines);
      setPhase({ name: 'choice', scene });
      const mine = generation.current;
      // The player may already think about the answer while this is being saved.
      sender
        .send('điểm lưu', () => backend.reach(scene.choicePoint.choicePointId))
        .catch((reason: unknown) => {
          const error = toApiError(reason);
          if (mine !== generation.current || answering.current) return;
          if (error.status < 500) setPhase({ name: 'problem', error });
          else setNotice('Chưa lưu được điểm chơi này. Điểm lưu trước đó vẫn còn.');
        });
    },
    [backend, sender],
  );

  const sendAnswer = async (scene: SceneView, optionId: number, requestKey: string) => {
    const mine = generation.current;
    setFailedAnswer(undefined);
    setPhase({ name: 'choice', scene, chosenId: optionId });
    try {
      const pointId = scene.choicePoint.choicePointId;
      const result = await sender.send('lựa chọn vừa rồi', () =>
        backend.answer(pointId, optionId, requestKey),
      );
      if (mine !== generation.current) return;
      if (!result.correct) {
        setPhase({ name: 'ending', scene, ending: result.ending, requestKey });
      } else if (backend.mode === 'trial') {
        setPhase({ name: 'trial-end' });
      } else if (result.completed) {
        await showSummary();
      } else {
        enterScene(await sender.send('cảnh kế tiếp', () => backend.scene(result.nextSceneId)));
      }
    } catch (reason) {
      if (mine !== generation.current) return;
      const error = toApiError(reason);
      if (error.status >= 500) setFailedAnswer({ scene, optionId, requestKey, error });
      else setPhase({ name: 'problem', error });
    } finally {
      if (mine === generation.current) answering.current = false;
    }
  };

  const choose = (scene: SceneView, optionId: number) => {
    if (answering.current) return;
    answering.current = true;
    void sendAnswer(scene, optionId, crypto.randomUUID());
  };

  const inScene = phase.name === 'dialogue' || phase.name === 'choice' || phase.name === 'ending';
  const loginNeeded = trouble?.kind === 'login';
  const paused =
    menu !== undefined ||
    phase.name === 'ending' ||
    loginNeeded ||
    failedAnswer !== undefined ||
    slow === 'asking';

  const changeSettings = (next: Settings) => {
    setSettings(next);
    setSettingsSaved(saveSettings(next));
  };

  /** The scene file tells more than the 3D view needs: portraits, sound, cover. */
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const [cover, setCover] = useState<string>();
  const [sound] = useState(() => new AmbientSound());
  useEffect(() => sound.setVolume(settings.muted ? 0 : settings.volume / 100), [sound, settings]);
  const assetPath = inScene ? phase.scene.asset.path : undefined;
  useEffect(() => {
    if (!inScene || !sceneReady) return;
    let current = true;
    const prepare = async () => {
      const loaded = await store.scene(phase.scene.asset);
      if (!current) return;
      sound.play(loaded);
      const urls = await Promise.all(
        Object.entries(loaded.portraits).map(async ([name, path]) => [
          name,
          await store.pictureUrl(path),
        ]),
      );
      if (current) setPortraits(Object.fromEntries(urls) as Record<string, string>);
    };
    // Without sound or portraits the scene can still be played.
    prepare().catch(() => undefined);
    return () => {
      current = false;
      sound.stop();
    };
    // Restart the sound only when another scene file is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetPath, sceneReady, sound, store]);

  useLeaveGuard(inScene, () => setMenu('leave'));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // An open dialog handles Esc by itself.
      if (event.key !== 'Escape' || event.defaultPrevented || paused || !inScene) return;
      event.preventDefault();
      setMenu('pause');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, inScene]);

  const onReady = useCallback(() => {
    setSceneReady(true);
    if (!hasSeenGuide()) setMenu('guide');
  }, []);
  const closeGuide = () => {
    markGuideSeen();
    setMenu(undefined);
  };

  const scene = inScene ? phase.scene : undefined;
  const isDialogue = phase.name === 'dialogue';
  const moment = useMemo(() => {
    if (!scene) return undefined;
    return isDialogue
      ? { at: lineIndex, speaker: scene.lines[lineIndex]?.speaker ?? null }
      : { at: 'choice' as const, speaker: null };
  }, [scene, isDialogue, lineIndex]);
  const onDialogueDone = useCallback(() => {
    if (scene) reachChoice(scene);
  }, [scene, reachChoice]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-river">
      {backend.mode === 'preview' && (
        <p className="absolute top-0 left-1/2 z-30 -translate-x-1/2 rounded-b-md bg-marigold px-4 py-1 font-semibold">
          Xem trước, không lưu tiến trình
        </p>
      )}

      {phase.name === 'opening' && <LoadingScreen progress={progress} />}
      {phase.name === 'no-webgl' && <NoWebGLScreen onExit={onExit} />}
      {phase.name === 'intro' && chapter && (
        <IntroScreen
          chapter={chapter}
          cover={cover}
          busy={starting}
          onStart={() => void start()}
          onExit={onExit}
        />
      )}
      {phase.name === 'problem' && (
        <ProblemScreen
          error={phase.error}
          onReload={() => void open()}
          onRestart={() => setRestarting(true)}
          onExit={onExit}
        />
      )}
      {phase.name === 'summary' && (
        <SummaryScreen
          summary={phase.summary}
          onRestart={() => (backend.mode === 'play' ? setRestarting(true) : void open())}
          onExit={onExit}
        />
      )}
      {phase.name === 'trial-end' && props.trialEnd}

      {scene && (
        <>
          <Canvas
            asset={scene.asset}
            store={store}
            paused={paused}
            quality={settings.quality}
            moment={moment}
            onReady={onReady}
            onSlow={() =>
              setSlow((s) => (s === 'unasked' && settings.quality !== 'low' ? 'asking' : s))
            }
          />
          {sceneReady && isDialogue && lineIndex === 0 && !paused && (
            <SceneTitle key={scene.sceneId} title={scene.title} />
          )}
          {/* The ending covers the scene, so the controls behind it must not take focus. */}
          <div
            hidden={phase.name === 'ending'}
            className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between gap-4 p-4 [&[hidden]]:hidden"
          >
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 self-stretch">
              <h1 className="mr-auto rounded-md bg-ink/85 px-3 py-2 font-bold text-white">
                {scene.title}
              </h1>
              {backend.report && (
                <Button size="small" onClick={() => setMenu('report')}>
                  <Flag aria-hidden className="size-4" /> Báo lỗi
                </Button>
              )}
              <Button size="small" onClick={() => setMenu('sources')}>
                <BookOpen aria-hidden className="size-4" /> Nguồn
              </Button>
              <Button size="small" onClick={() => setMenu('pause')}>
                <Pause aria-hidden className="size-4" /> Tạm dừng
              </Button>
            </div>
            <div className="pointer-events-auto">
              {sceneReady && isDialogue && (
                <Dialogue
                  key={scene.sceneId}
                  lines={scene.lines}
                  paused={paused}
                  canSkip={hasSeen(backend.userId, scene.lines)}
                  portraits={portraits}
                  onDone={onDialogueDone}
                  onLine={setLineIndex}
                />
              )}
              {sceneReady && phase.name === 'choice' && !failedAnswer && (
                <ChoicePanel
                  key={scene.choicePoint.choicePointId}
                  point={scene.choicePoint}
                  chosenId={phase.chosenId}
                  onChoose={(optionId) => choose(scene, optionId)}
                />
              )}
            </div>
          </div>
          {phase.name === 'ending' && (
            <EndingScreen
              ending={phase.ending}
              onRetry={() => {
                void backend.retry(scene.choicePoint.choicePointId, phase.requestKey);
                setPhase({ name: 'choice', scene });
              }}
              extra={
                backend.report && (
                  <Button
                    variant="outline"
                    className="border-white text-white hover:bg-white hover:text-river"
                    onClick={() => setMenu('report')}
                  >
                    Báo lỗi
                  </Button>
                )
              }
            />
          )}
        </>
      )}

      <div className="absolute inset-x-4 top-20 z-30 mx-auto grid max-w-xl gap-2">
        {trouble && !loginNeeded && (
          <Notice
            kind="error"
            action={
              <Button size="small" onClick={sender.resume}>
                Thử ngay
              </Button>
            }
          >
            {trouble.kind === 'offline' ? 'Mất kết nối mạng.' : 'Máy chủ đang gặp sự cố.'} Chưa lưu
            được: {trouble.what}. Game đang tự thử lại.
          </Notice>
        )}
        {notice && (
          <Notice
            action={
              <Button size="small" onClick={() => setNotice(undefined)}>
                Đã hiểu
              </Button>
            }
          >
            {notice}
          </Notice>
        )}
      </div>

      {backend.report && scene && (
        <ReportDialog
          open={menu === 'report'}
          onSend={(report) =>
            backend.report!({
              ...report,
              ...(phase.name === 'ending'
                ? { endingId: phase.ending.endingId }
                : { sceneId: scene.sceneId }),
            })
          }
          onClose={() => setMenu(undefined)}
        />
      )}
      <PauseDialog
        open={menu === 'pause'}
        onResume={() => setMenu(undefined)}
        onGuide={() => setMenu('guide')}
        onSettings={() => setMenu('settings')}
        onExit={onExit}
      />
      <GuideDialog open={menu === 'guide'} onClose={closeGuide} />
      <SettingsDialog
        open={menu === 'settings'}
        settings={settings}
        saved={settingsSaved}
        onChange={changeSettings}
        onClose={() => setMenu(undefined)}
      />
      <Dialog
        open={menu === 'sources'}
        title="Nguồn của cảnh này"
        onClose={() => setMenu(undefined)}
      >
        <SourceList sources={scene?.sources ?? []} />
      </Dialog>
      <Dialog
        open={menu === 'leave'}
        title="Rời khỏi game?"
        description={
          backend.mode === 'play'
            ? 'Lần sau bấm Tiếp tục, bạn sẽ vào lại điểm lưu gần nhất.'
            : 'Lượt chơi này không được lưu. Lần sau bạn sẽ bắt đầu lại từ đầu.'
        }
        onClose={() => setMenu(undefined)}
      >
        <DialogActions>
          <Button variant="outline" onClick={onExit}>
            Rời game
          </Button>
          <Button onClick={() => setMenu(undefined)}>Ở lại chơi</Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={slow === 'asking'}
        title="Hình đang bị chậm"
        description={`Tốc độ khung hình dưới ${GAME_CONFIG.minFps} hình/giây. Giảm chất lượng đồ họa để chơi mượt hơn?`}
        onClose={() => setSlow('refused')}
      >
        <DialogActions>
          <Button variant="outline" onClick={() => setSlow('refused')}>
            Giữ nguyên
          </Button>
          <Button
            onClick={() => {
              changeSettings({ ...settings, quality: 'low' });
              setSlow('refused');
            }}
          >
            Giảm đồ họa
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={loginNeeded}
        title="Phiên đăng nhập đã hết hạn"
        description="Đăng nhập lại để chơi tiếp. Vị trí và lựa chọn vừa rồi của bạn vẫn được giữ."
      >
        <LoginForm
          {...(props.email ? { email: props.email } : {})}
          onLoggedIn={() => {
            setTrouble(undefined);
            sender.resume();
          }}
        />
      </Dialog>
      <Dialog
        open={failedAnswer !== undefined}
        title="Chưa nhận được kết quả"
        description="Máy chủ không trả được kết quả của lựa chọn này."
      >
        <DialogActions>
          <Button
            variant="outline"
            onClick={() => {
              if (failedAnswer) setPhase({ name: 'choice', scene: failedAnswer.scene });
              setFailedAnswer(undefined);
            }}
          >
            Quay lại điểm chọn
          </Button>
          <Button
            onClick={() => {
              if (!failedAnswer) return;
              answering.current = true;
              void sendAnswer(failedAnswer.scene, failedAnswer.optionId, failedAnswer.requestKey);
            }}
          >
            Thử lại
          </Button>
        </DialogActions>
      </Dialog>
      <RestartDialog
        chapter={restarting && chapter ? chapter : undefined}
        onClose={() => setRestarting(false)}
        onRestarted={() => void open()}
      />
    </div>
  );
}

function ProblemScreen(props: {
  error: ApiError;
  onReload: () => void;
  onRestart: () => void;
  onExit: () => void;
}) {
  const exit = (
    <Button variant="primary" onClick={props.onExit}>
      <ExitLabel />
    </Button>
  );
  const { code, message } = props.error;
  if (code === 'CHAPTER_NOT_FOUND' || code === 'CHAPTER_COMING_SOON') {
    return (
      <MessageScreen
        title={code === 'CHAPTER_COMING_SOON' ? 'Chương sắp ra mắt' : 'Chương không khả dụng'}
        actions={exit}
      >
        <p>
          {code === 'CHAPTER_COMING_SOON'
            ? message
            : 'Chương này không tồn tại hoặc đang tạm đóng. Nếu bạn đã chơi, tiến trình vẫn còn nguyên.'}
        </p>
      </MessageScreen>
    );
  }
  if (code === 'PREVIEW_IMPOSSIBLE') {
    return (
      <MessageScreen title="Chưa xem trước được" actions={exit}>
        <p>{message}</p>
      </MessageScreen>
    );
  }
  if (code === 'SAVE_BROKEN') {
    return (
      <MessageScreen
        title="Điểm lưu bị lỗi"
        actions={
          <>
            <Button variant="primary" onClick={props.onRestart}>
              Chơi lại từ đầu
            </Button>
            {exit}
          </>
        }
      >
        <p>{message}</p>
      </MessageScreen>
    );
  }
  const changed = code === 'PROGRESS_CHANGED' || code === 'SCENE_NOT_REACHED';
  return (
    <MessageScreen
      title={changed ? 'Tiến trình đã thay đổi' : 'Không tải được chương'}
      actions={
        <>
          <Button variant="primary" onClick={props.onReload}>
            {changed ? 'Tải tiến trình mới nhất' : 'Thử lại'}
          </Button>
          <Button variant="ghost" className="text-white hover:bg-white/15" onClick={props.onExit}>
            <ExitLabel />
          </Button>
        </>
      }
    >
      <p>
        {changed
          ? 'Bạn đã chơi tiếp chương này ở một tab hoặc thiết bị khác. Tải lại để đi tiếp từ đó.'
          : message}
      </p>
    </MessageScreen>
  );
}
