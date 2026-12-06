import { useLocale } from '../locale/LocaleProvider';
import { GameText, GameArtworkCredit } from './GameText';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createLearningQuestion, LEARNING_GAMES, type Game, type GameId, type LearningLevel, type LearningProgress, type Question } from './curriculum';
import { useSessionTracker, type SessionMeasurement } from './useSessionTracker';
import { resetActivityViewport } from './activityViewport';

export type LearningResult = { gameId: GameId; level: LearningLevel; independentCorrect: number; attempts: number; status: 'completed' | 'paused'; roundsCompleted: number; measurement: SessionMeasurement };
type ExitRef = { current: (() => void) | null };
type Props = { progress: LearningProgress; onLegacy: (id: 'numbers' | 'matching') => void; onComplete: (result: LearningResult) => void; audioEnabled: boolean; volume: number; exitRef: ExitRef };
const AREAS = ['Todas', 'Números', 'Atención', 'Memoria', 'Lenguaje', 'Vida diaria'];
const LEVELS = ['Explorar', 'Practicar', 'Desafío'];

// A tapped library card disappears on selection. Move focus to the new screen
// and reset again after layout so mobile scrolling cannot retain the old offset.
function useGameScreen(screen: unknown) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    resetActivityViewport();
    const frame = window.requestAnimationFrame(resetActivityViewport);
    return () => window.cancelAnimationFrame(frame);
  }, [screen]);
  return heading;
}

export default function LearningHub({ progress, onLegacy, onComplete, audioEnabled, volume, exitRef }: Props) {
  const { t } = useLocale();
  const [area, setArea] = useState('Todas'), [level, setLevel] = useState<LearningLevel>(1);
  const [selected, setSelected] = useState<Game | null>(null), [session, setSession] = useState(0);
  const [showGuide, setShowGuide] = useState(false);
  const heading = useGameScreen(selected);
  if (selected) return <LearningSession key={`${selected.id}-${level}-${session}`} game={selected} level={level} audioEnabled={audioEnabled} volume={volume} exitRef={exitRef} onExit={() => setSelected(null)} onAgain={() => setSession(n => n + 1)} onComplete={onComplete} />;
  return <section className="np-learning" aria-label={t("Biblioteca de 25 juegos")}>
    <header className="np-learning-hero"><span aria-hidden="true"><GameText text="🌱" /></span><div><p className="np-learning-eyebrow">{t("Aprender, descubrir y volver a intentar")}</p><h3 ref={heading} tabIndex={-1}>{t("25 juegos para explorar")}</h3><p>{t("Elegí una actividad. Sin reloj, sin perder vidas y con ayuda cuando la necesites.")}</p></div></header>
    <div className="np-learning-levels" role="group" aria-label={t("Nivel de los juegos nuevos")}>{LEVELS.map((label, i) => <button type="button" key={label} aria-pressed={level === i + 1} onClick={() => setLevel((i + 1) as LearningLevel)}>{i + 1}. {t(label)}</button>)}</div>
    <p className="np-learning-small">Podés cambiar de nivel libremente. Los dos juegos originales conservan su funcionamiento; los 23 nuevos ofrecen estos tres niveles.</p>
    <div className="np-learning-filters" role="group" aria-label={t("Área de aprendizaje")}>{AREAS.map(label => <button type="button" key={label} aria-pressed={area === label} onClick={() => setArea(label)}>{t(label)}</button>)}</div>
    <button type="button" className="np-learning-link" aria-expanded={showGuide} onClick={() => setShowGuide(v => !v)}>Guía para acompañar y ver avances</button>
    {showGuide && <aside className="np-learning-guide"><h4>Una experiencia breve y acompañada</h4><p>Empezá con una actividad, ofrecé ayuda y dejá que el niño elija cuándo descansar. El nivel no es una edad ni una evaluación.</p><p>Los avances completos y hasta 200 sesiones cerradas desde los botones del juego se guardan en el perfil cifrado. «Sin ayuda» significa respuesta correcta al primer intento sin abrir la pista; no detecta la ayuda que dé un adulto.</p><p>Se registra tiempo visible y enfocado, excluyendo pestañas ocultas o sin foco. Los tiempos incluyen lectura, reflexión y memoria. No son mediciones clínicas. Si cerrás la pestaña o cambiás de perfil, la sesión en curso puede no registrarse.</p></aside>}
    <div className="np-learning-grid">{LEARNING_GAMES.filter(game => area === 'Todas' || game.area === area).map(game => {
      const record = progress[game.id];
      return <article key={game.id} className="np-learning-card"><span className="np-learning-icon" aria-hidden="true">{<GameText text={game.icon} />}</span><p className="np-learning-eyebrow">{t(game.area)}</p><h4>{t(game.title)}</h4><p>{game.objective}</p>{record && <p className="np-learning-progress">{record.sessions} sesión(es) · nivel máximo {record.highestLevel}</p>}<button type="button" onClick={() => { if (game.id === 'numbers' || game.id === 'matching') onLegacy(game.id); else setSelected(game); }}>{t('Jugar:')} {t(game.title)}</button></article>;
    })}</div><GameArtworkCredit />
  </section>;
}

function MemoryBoard({ symbols, onSolved, onFirstResponse, onAttempt }: { symbols: string[]; onSolved: (attempts: number, assisted: boolean) => void; onFirstResponse: () => void; onAttempt: () => void }) {
  const [tiles] = useState(() => {
    const list = [...symbols, ...symbols];
    // Permute once per board; positions stay fixed while playing.
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  });
  const [open, setOpen] = useState<number[]>([]), [matched, setMatched] = useState<number[]>([]), [look, setLook] = useState(false);
  const [message, setMessage] = useState('Abrí dos tarjetas para buscar una pareja.');
  const attempts = useRef(0), assisted = useRef(false), finished = useRef(false);
  function choose(index: number) {
    if (look || finished.current || open.length === 2 || open.includes(index) || matched.includes(index)) return;
    onFirstResponse();
    const next = [...open, index]; setOpen(next);
    if (next.length !== 2) return;
    attempts.current++;
    onAttempt();
    if (tiles[next[0]] === tiles[next[1]]) {
      const found = [...matched, ...next]; setMatched(found); setOpen([]); setMessage('¡Encontraste una pareja!');
      if (found.length === tiles.length) { finished.current = true; onSolved(attempts.current, assisted.current || attempts.current > symbols.length); }
    } else setMessage('Son diferentes. Podés ocultarlas y volver a intentar.');
  }
  return <div><div className="np-learning-memory">{tiles.map((symbol, i) => { const revealed = look || open.includes(i) || matched.includes(i); return <button type="button" key={i} aria-label={`Tarjeta ${i + 1}: ${revealed ? symbol : 'oculta'}`} aria-pressed={open.includes(i)} disabled={matched.includes(i) || look || finished.current} onClick={() => choose(i)}>{revealed ? <GameText text={symbol} /> : '✦'}</button>; })}</div><p role="status">{message}</p>{open.length === 2 && <button className="np-learning-primary" type="button" onClick={() => { setOpen([]); setMessage('Buscá otra pareja.'); }}>Volver a ocultar</button>}<button type="button" className="np-learning-secondary" onClick={() => { assisted.current = true; setLook(v => !v); }}>{look ? 'Ocultar para seguir' : 'Mirar todas con ayuda'}</button></div>;
}

function LearningSession({ game, level, onExit, onAgain, onComplete, audioEnabled, volume, exitRef }: { game: Game; level: LearningLevel; onExit: () => void; onAgain: () => void; onComplete: (result: LearningResult) => void; audioEnabled: boolean; volume: number; exitRef: ExitRef }) {
  const [round, setRound] = useState(0), [phase, setPhase] = useState<'answer' | 'feedback' | 'done'>('answer');
  const { locale, t } = useLocale();
  const q = createLearningQuestion(game.id, level, round, t);
  const [hint, setHint] = useState(false), [feedback, setFeedback] = useState(''), [step, setStep] = useState(0), [revealed, setRevealed] = useState(true);
  const attempts = useRef(0), roundAttempts = useRef(0), independent = useRef(0), helped = useRef(false), reported = useRef(false), locked = useRef(false);
  const completedRounds = useRef(0);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  const [speechMessage, setSpeechMessage] = useState('');
  const tracker = useSessionTracker();
  const heading = useGameScreen(`${round}-${phase === 'done'}`);
  useEffect(() => { tracker.start(); return () => tracker.discard(); }, []);
  function record(status: 'completed' | 'paused') {
    if (reported.current) return;
    const measurement = tracker.finish();
    if (!measurement) return;
    reported.current = true;
    onComplete({ gameId: game.id, level, independentCorrect: independent.current, attempts: attempts.current, status, roundsCompleted: completedRounds.current, measurement });
  }
  useEffect(() => {
    const leave = () => record('paused');
    exitRef.current = leave;
    return () => { if (exitRef.current === leave) exitRef.current = null; };
  });
  useEffect(() => () => { if (speech.current) { speech.current.onend = null; speech.current.onerror = null; window.speechSynthesis?.cancel(); } speech.current = null; }, []);
  function read() {
    if (!audioEnabled) return;
    try {
      if (!('speechSynthesis' in window)) throw new Error('unavailable');
      window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(q.prompt); utterance.lang = ['count', 'add', 'subtract', 'next', 'missing'].includes(game.id) ? ({ es: 'es-AR', en: 'en-US', fr: 'fr-FR' } as const)[locale] : 'es-AR'; utterance.volume = Math.min(1, Math.max(0, volume / 100)); speech.current = utterance;
      utterance.onend = () => { if (speech.current === utterance) speech.current = null; };
      utterance.onerror = () => setSpeechMessage('No pudimos leerla. Podés pedirle a un adulto que la lea.');
      setSpeechMessage(''); window.speechSynthesis.speak(utterance);
    } catch { setSpeechMessage('La voz no está disponible. Podés leer la consigna con un adulto.'); }
  }
  function solved() {
    if (locked.current) return;
    locked.current = true;
    if (!helped.current && roundAttempts.current === (q.sequence?.length || 1)) independent.current++;
    completedRounds.current = round + 1;
    if (round === 4) record('completed');
    setPhase('feedback');
  }
  function choose(answer: string) {
    if (phase !== 'answer' || locked.current || (game.id === 'sequence' && revealed)) return;
    tracker.firstResponse();
    attempts.current++; roundAttempts.current++;
    const expected = q.sequence ? q.sequence[step] : q.answer;
    if (answer !== expected) { helped.current = true; setFeedback('Podés volver a intentar. Mirá la consigna o pedí una pista.'); return; }
    setFeedback('¡Ese es!');
    if (q.sequence && step < q.sequence.length - 1) setStep(n => n + 1); else { if (q.sequence) setStep(q.sequence.length); solved(); }
  }
  function next() {
    if (phase !== 'feedback') return;
    if (round === 4) {
      record('completed');
      setPhase('done'); return;
    }
    const nextRound = round + 1; setRound(nextRound);
    tracker.beginRound();
    roundAttempts.current = 0; helped.current = false; locked.current = false; setHint(false); setFeedback(''); setStep(0); setRevealed(true); setPhase('answer');
    if (speech.current) window.speechSynthesis?.cancel(); speech.current = null;
  }
  if (phase === 'done') return <section className="np-learning np-learning-finish" aria-label={t("Sesión educativa completada")}><span aria-hidden="true"><GameText text="🌟" /></span><h3 ref={heading} tabIndex={-1}>{t("¡Completaste cinco desafíos!")}</h3><p>{t(game.title)} · nivel {level}: {LEVELS[level - 1]}.</p><p>{independent.current} de 5 al primer intento sin abrir pistas. También aprender con ayuda está bien.</p><aside><h4>{t("Para llevar a la vida diaria")}</h4><p>{game.practice}</p></aside><p className="np-learning-small">El registro se incorporó al perfil de esta sesión. Revisá el aviso de guardado cifrado antes de cerrar.</p><div className="np-learning-actions"><button type="button" className="np-learning-primary" onClick={onAgain}>Practicar otra vez</button><button type="button" className="np-learning-secondary" onClick={onExit}>Elegir otro juego</button></div></section>;
  return <section className="np-learning" aria-label={t("Juego: {game}").replace("{game}", t(game.title))}>
    <div className="np-learning-session-head"><button type="button" className="np-learning-secondary" onClick={() => { record('paused'); onExit(); }}>{t("Pausar y volver")}</button><span>{t("Desafío {round} de 5 · Nivel {level}").replace("{round}", String(round + 1)).replace("{level}", String(level))}</span></div>
    <h3 ref={heading} tabIndex={-1}>{<GameText text={game.icon} />} {t(game.title)}</h3><p className="np-learning-objective">{game.objective}</p>
    <article className="np-learning-question"><h4>{<GameText text={q.prompt} />}</h4><button className="np-learning-link" type="button" disabled={!audioEnabled} onClick={read}>{audioEnabled ? <><GameText text="🔊" /> {t("Leer consigna")}</> : t('Sonido desactivado')}</button>{speechMessage && <p role="status">{t(speechMessage)}</p>}
      {q.visual && <div className="np-learning-stimulus">{<GameText text={q.visual} />}</div>}
      {q.grid && <div className="np-learning-position" role="img" aria-label={`Cuadrícula de tres filas y tres columnas. Estrella ${q.answer}.`}>{q.grid.map((item, i) => <span key={i}>{<GameText text={item} />}</span>)}</div>}
      {q.sequence && <><p>Pasos realizados: {step} de {q.sequence.length}.</p>{game.id === 'sequence' && <><div className="np-learning-stimulus">{revealed ? <GameText text={q.sequence.join(' → ')} /> : t('Camino oculto')}</div><button className="np-learning-secondary" type="button" disabled={phase !== 'answer'} onClick={() => { if (!revealed) { helped.current = true; setHint(true); } setRevealed(v => !v); }}>{revealed ? t('Estoy listo: ocultar y empezar') : t('Volver a mirar con ayuda')}</button></>}</>}
      {q.memory ? <MemoryBoard key={round} symbols={q.memory} onFirstResponse={() => tracker.firstResponse()} onAttempt={() => { attempts.current++; }} onSolved={(_total, assisted) => { if (locked.current) return; roundAttempts.current = 1; helped.current = assisted; solved(); }} /> : <div className="np-learning-choices">{q.options.map(option => <button type="button" key={option.id} disabled={phase !== 'answer' || (game.id === 'sequence' && revealed)} onClick={() => choose(option.id)}>{option.color && <span className="np-learning-color" style={{ background: option.color }} aria-hidden="true" />}{option.visual && <span className="np-learning-option-visual" style={{ fontSize: option.size || 42 }} aria-hidden="true">{<GameText text={option.visual} />}</span>}<span>{<GameText text={option.text} />}</span></button>)}</div>}
      {phase === 'answer' && !q.memory && <button type="button" className="np-learning-link" onClick={() => { helped.current = true; setHint(true); }}>{t("Necesito una pista")}</button>}
      {hint && <p className="np-learning-hint">{game.id === 'routine' && q.sequence ? `El próximo paso es: ${q.sequence[step]}.` : <GameText text={q.hint} />}</p>}
      {(phase === 'feedback' || feedback) && <p role="status" className="np-learning-feedback"><GameText text={phase === 'feedback' ? q.explanation : t(feedback)} /></p>}
      {phase === 'feedback' && <button type="button" className="np-learning-primary" onClick={next}>{round === 4 ? t('Ver cierre de la sesión') : t('Siguiente desafío')}</button>}
    </article><p className="np-learning-small">{t("Podés descansar cuando quieras. No hay penalización ni límite de tiempo.")}</p><GameArtworkCredit />
  </section>;
}
